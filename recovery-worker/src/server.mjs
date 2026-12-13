import { createServer } from "node:http"
import { spawn } from "node:child_process"
import { createReadStream, createWriteStream } from "node:fs"
import { appendFile, lstat, mkdtemp, open, realpath, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pipeline } from "node:stream/promises"
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto"
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { Upload } from "@aws-sdk/lib-storage"

const BACKUP_RETENTION_DAYS = 30
const AUDIT_RETENTION_DAYS = 365
const MAX_BODY_BYTES = 16 * 1024
const ENCRYPTION_MAGIC = Buffer.from("SIAPOS01")
const ENCRYPTION_HEADER_SIZE = ENCRYPTION_MAGIC.length + 12
const ENCRYPTION_TAG_SIZE = 16
const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isAuthorizedToken(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
}

function publicJob(job) {
  const result = {
    id: job.id,
    type: job.type,
    status: job.status,
    progress: job.progress,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    target: job.target,
  }
  if (typeof job.backupId === "string") result.backupId = job.backupId
  if (typeof job.safetyBackupId === "string") result.safetyBackupId = job.safetyBackupId
  if (typeof job.error === "string") result.error = job.error
  if (job.backup && typeof job.backup === "object") result.backup = job.backup
  return result
}

function isJobRecord(job, expectedId) {
  return Boolean(
    job &&
    typeof job === "object" &&
    job.id === expectedId &&
    JOB_ID_PATTERN.test(expectedId) &&
    ["backup", "restore"].includes(job.type) &&
    typeof job.actorId === "string" &&
    job.actorId.length <= 200 &&
    ["queued", "running", "completed", "failed"].includes(job.status) &&
    typeof job.createdAt === "string" &&
    job.target
  )
}

export function readWorkerConfig(env = process.env) {
  const databaseUrl =
    env.SUPABASE_DIRECT_URL || env.SUPABASE_DATABASE_URL || env.DATABASE_URL
  const required = {
    databaseUrl,
    workerToken: env.DATABASE_RECOVERY_WORKER_TOKEN,
    s3Endpoint: env.BACKUP_S3_ENDPOINT,
    s3AccessKeyId: env.BACKUP_S3_ACCESS_KEY_ID,
    s3SecretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY,
    backupBucket: env.BACKUP_BUCKET,
    auditBucket: env.BACKUP_AUDIT_BUCKET,
    encryptionKey: env.BACKUP_ENCRYPTION_KEY,
    targetLabel: env.RECOVERY_TARGET_LABEL,
  }
  if (Object.values(required).some((value) => !value)) {
    throw new Error("Required recovery worker configuration is missing.")
  }
  if (required.workerToken.length < 32) {
    throw new Error("Recovery worker token must contain at least 32 characters.")
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(required.encryptionKey)) {
    throw new Error("Backup encryption key must be base64 encoded.")
  }
  const encryptionKey = Buffer.from(required.encryptionKey, "base64")
  if (
    encryptionKey.length !== 32 ||
    encryptionKey.toString("base64") !== required.encryptionKey
  ) {
    throw new Error("Backup encryption key must decode to 32 bytes.")
  }

  let parsedDatabaseUrl
  let parsedS3Endpoint
  try {
    parsedDatabaseUrl = new URL(databaseUrl)
    parsedS3Endpoint = new URL(required.s3Endpoint)
  } catch {
    throw new Error("Recovery worker URL configuration is invalid.")
  }
  if (!["postgres:", "postgresql:"].includes(parsedDatabaseUrl.protocol)) {
    throw new Error("Recovery database URL must use PostgreSQL.")
  }
  if (
    parsedS3Endpoint.protocol !== "https:" ||
    parsedS3Endpoint.username ||
    parsedS3Endpoint.password ||
    parsedS3Endpoint.search ||
    parsedS3Endpoint.hash
  ) {
    throw new Error("Backup storage endpoint must use HTTPS.")
  }
  if (
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(required.backupBucket) ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(required.auditBucket)
  ) {
    throw new Error("Recovery storage bucket names are invalid.")
  }
  if (required.backupBucket === required.auditBucket) {
    throw new Error("Backup archives and audit events must use separate buckets.")
  }
  if (required.targetLabel.length > 100) {
    throw new Error("Recovery target label is too long.")
  }
  if (
    !parsedDatabaseUrl.hostname ||
    !parsedDatabaseUrl.pathname.slice(1) ||
    !parsedDatabaseUrl.username ||
    !parsedDatabaseUrl.password
  ) {
    throw new Error("Recovery database URL must include a host and database name.")
  }

  const environment = env.RECOVERY_ENVIRONMENT
  if (!["staging", "production"].includes(environment)) {
    throw new Error("RECOVERY_ENVIRONMENT must be staging or production.")
  }
  const productionRestoreEnabled =
    environment === "production" && env.RECOVERY_PRODUCTION_RESTORE_ENABLED === "true"
  const restoreEnabled =
    env.RECOVERY_RESTORE_ENABLED === "true" &&
    (environment === "staging" || productionRestoreEnabled)
  const port = Number(env.PORT || 8080)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Recovery worker port is invalid.")
  }

  return {
    database: {
      host: parsedDatabaseUrl.hostname,
      port: parsedDatabaseUrl.port || "5432",
      user: decodeURIComponent(parsedDatabaseUrl.username),
      password: decodeURIComponent(parsedDatabaseUrl.password),
      name: decodeURIComponent(parsedDatabaseUrl.pathname.slice(1)),
      sslMode: "verify-full",
    },
    workerToken: required.workerToken,
    encryptionKey,
    s3Endpoint: parsedS3Endpoint.toString().replace(/\/$/, ""),
    s3AccessKeyId: required.s3AccessKeyId,
    s3SecretAccessKey: required.s3SecretAccessKey,
    backupBucket: required.backupBucket,
    auditBucket: required.auditBucket,
    targetLabel: required.targetLabel,
    environment,
    restoreEnabled,
    port,
  }
}

function databaseEnvironment(database) {
  return {
    PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
    HOME: process.env.HOME || tmpdir(),
    LANG: "C.UTF-8",
    PGHOST: database.host,
    PGPORT: database.port,
    PGUSER: database.user,
    PGPASSWORD: database.password,
    PGDATABASE: database.name,
    PGSSLMODE: database.sslMode,
  }
}

async function removeOwnedTempDirectory(directory) {
  const allowedRoot = await realpath(tmpdir())
  const target = await realpath(directory)
  const targetStat = await lstat(directory)
  const relativePath = path.relative(allowedRoot, target)
  if (
    targetStat.isSymbolicLink() ||
    !targetStat.isDirectory() ||
    !relativePath ||
    path.dirname(target) !== allowedRoot ||
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath) ||
    !path.basename(target).startsWith("siapos-recovery-")
  ) {
    throw new Error("Recovery temporary directory is not safe to remove.")
  }
  await rm(target, { recursive: true, force: true })
}

function runPgCommand(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env,
      stdio: ["ignore", "ignore", "ignore"],
    })
    child.once("error", () => reject(new Error(`${command} could not be started.`)))
    child.once("close", (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} exited with status ${code ?? "unknown"}.`))
    })
  })
}

async function encryptFile(inputPath, outputPath, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(ENCRYPTION_MAGIC)
  const output = createWriteStream(outputPath, { flags: "wx" })
  output.write(ENCRYPTION_MAGIC)
  output.write(iv)
  await pipeline(createReadStream(inputPath), cipher, output)
  await appendFile(outputPath, cipher.getAuthTag())
}

async function decryptFile(inputPath, outputPath, key) {
  const fileInfo = await stat(inputPath)
  const minSize = ENCRYPTION_HEADER_SIZE + ENCRYPTION_TAG_SIZE
  if (fileInfo.size <= minSize) throw new Error("Encrypted backup is invalid.")

  const handle = await open(inputPath, "r")
  const header = Buffer.alloc(ENCRYPTION_HEADER_SIZE)
  const tag = Buffer.alloc(ENCRYPTION_TAG_SIZE)
  try {
    const headerResult = await handle.read(header, 0, header.length, 0)
    const tagResult = await handle.read(tag, 0, tag.length, fileInfo.size - tag.length)
    if (headerResult.bytesRead !== header.length || tagResult.bytesRead !== tag.length) {
      throw new Error("Encrypted backup is incomplete.")
    }
  } finally {
    await handle.close()
  }

  if (!header.subarray(0, ENCRYPTION_MAGIC.length).equals(ENCRYPTION_MAGIC)) {
    throw new Error("Encrypted backup format is invalid.")
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    header.subarray(ENCRYPTION_MAGIC.length)
  )
  decipher.setAAD(ENCRYPTION_MAGIC)
  decipher.setAuthTag(tag)
  await pipeline(
    createReadStream(inputPath, {
      start: ENCRYPTION_HEADER_SIZE,
      end: fileInfo.size - ENCRYPTION_TAG_SIZE - 1,
    }),
    decipher,
    createWriteStream(outputPath, { flags: "wx" })
  )
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error("Request body is too large.")
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    throw new Error("Request body is not valid JSON.")
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  })
  response.end(JSON.stringify(body))
}

async function listAllObjects(client, bucket, prefix) {
  const objects = []
  let continuationToken
  do {
    const result = await client.send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken,
    }))
    objects.push(...(result.Contents || []))
    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined
  } while (continuationToken)
  return objects
}

export function createRecoveryWorker({ config, s3Client, runCommand = runPgCommand }) {
  let activeJobId = null
  const pgEnv = databaseEnvironment(config.database)

  async function recordEvent(job, event, details = {}) {
    const key = `events/${job.id}/${Date.now()}-${randomUUID()}.json`
    await s3Client.send(new PutObjectCommand({
      Bucket: config.auditBucket,
      Key: key,
      ContentType: "application/json",
      Body: JSON.stringify({
        jobId: job.id,
        type: job.type,
        event,
        timestamp: new Date().toISOString(),
        target: config.targetLabel,
        environment: config.environment,
        actorId: job.actorId,
        ...details,
      }),
    }))
  }

  async function saveJob(job, event, details = {}) {
    job.updatedAt = new Date().toISOString()
    await s3Client.send(new PutObjectCommand({
      Bucket: config.auditBucket,
      Key: `jobs/${job.id}/status.json`,
      ContentType: "application/json",
      Body: JSON.stringify(job),
    }))
    await recordEvent(job, event, details)
  }

  async function createDump(directory, key, job) {
    const dumpPath = path.join(directory, `${randomUUID()}.dump`)
    const encryptedPath = `${dumpPath}.enc`
    try {
      await runCommand("pg_dump", [
        "--format=custom",
        "--schema=public",
        "--no-owner",
        "--no-acl",
        "--file",
        dumpPath,
      ], pgEnv)
      await encryptFile(dumpPath, encryptedPath, config.encryptionKey)
      const fileInfo = await stat(encryptedPath)
      const upload = new Upload({
        client: s3Client,
        params: {
          Bucket: config.backupBucket,
          Key: key,
          Body: createReadStream(encryptedPath),
          ContentType: "application/octet-stream",
          Metadata: { "job-id": job.id, encryption: "aes-256-gcm-v1" },
        },
        partSize: 8 * 1024 * 1024,
        queueSize: 2,
        leavePartsOnError: false,
      })
      await upload.done()
      return { sizeBytes: fileInfo.size }
    } finally {
      await rm(dumpPath, { force: true })
      await rm(encryptedPath, { force: true })
    }
  }

  async function pruneExpiredObjects() {
    const now = Date.now()
    for (const [bucket, prefix, retentionDays] of [
      [config.backupBucket, "backups/", BACKUP_RETENTION_DAYS],
      [config.backupBucket, "safety/", BACKUP_RETENTION_DAYS],
      [config.auditBucket, "events/", AUDIT_RETENTION_DAYS],
      [config.auditBucket, "jobs/", AUDIT_RETENTION_DAYS],
    ]) {
      const cutoff = now - retentionDays * 24 * 60 * 60 * 1000
      const expired = (await listAllObjects(s3Client, bucket, prefix))
        .filter((object) => object.Key && object.LastModified && object.LastModified.getTime() < cutoff)
      for (let index = 0; index < expired.length; index += 1000) {
        await s3Client.send(new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: expired.slice(index, index + 1000).map(({ Key }) => ({ Key })),
            Quiet: true,
          },
        }))
      }
    }
  }

  async function listBackups() {
    await pruneExpiredObjects()
    const [regularBackups, safetyBackups] = await Promise.all([
      listAllObjects(s3Client, config.backupBucket, "backups/"),
      listAllObjects(s3Client, config.backupBucket, "safety/"),
    ])
    return [...regularBackups, ...safetyBackups]
      .filter(({ Key }) => Key && /^(backups|safety)\/[0-9a-f-]{36}\.dump$/i.test(Key))
      .map(({ Key, LastModified, Size }) => ({
        id: Key.split("/")[1].replace(/\.dump$/, ""),
        type: Key.startsWith("safety/") ? "pre-restore" : "manual",
        createdAt: LastModified?.toISOString() ?? null,
        sizeBytes: Size ?? 0,
      }))
      .sort((left, right) => (right.createdAt || "").localeCompare(left.createdAt || ""))
  }

  async function persistJob(job, event, details = {}) {
    try {
      await saveJob(job, event, details)
    } catch {
      console.error(JSON.stringify({ event: "recovery_audit_write_failed", jobId: job.id }))
      throw new Error("Recovery job state could not be safely recorded.")
    }
  }

  async function recoverInterruptedJobs() {
    const records = (await listAllObjects(s3Client, config.auditBucket, "jobs/"))
      .filter(({ Key }) => Key && /^jobs\/[0-9a-f-]{36}\/status\.json$/i.test(Key))
    for (const record of records) {
      const expectedId = record.Key.match(/^jobs\/([0-9a-f-]{36})\/status\.json$/i)?.[1]
      if (!expectedId) continue
      const result = await s3Client.send(new GetObjectCommand({
        Bucket: config.auditBucket,
        Key: record.Key,
      }))
      if (!result.Body) throw new Error("Recovery job state is unreadable.")
      const chunks = []
      for await (const chunk of result.Body) chunks.push(chunk)
      const job = JSON.parse(Buffer.concat(chunks).toString("utf8"))
      if (!isJobRecord(job, expectedId) || job.target !== config.targetLabel) {
        throw new Error("Recovery job state is invalid.")
      }
      if (!["queued", "running"].includes(job.status)) continue
      job.status = "failed"
      job.progress = "interrupted"
      job.error = "Worker restarted during this operation; verify the database state before retrying."
      await persistJob(job, "interrupted")
    }
  }

  async function runJob(job) {
    let directory
    try {
      directory = await mkdtemp(path.join(tmpdir(), "siapos-recovery-"))
      job.status = "running"
      job.progress = job.type === "backup" ? "creating_dump" : "creating_safety_backup"
      await persistJob(job, "started")
      if (job.type === "backup") {
        const key = `backups/${job.id}.dump`
        const { sizeBytes } = await createDump(directory, key, job)
        job.backup = {
          id: job.id,
          type: "manual",
          createdAt: new Date().toISOString(),
          sizeBytes,
        }
      } else {
        const safetyBackupId = randomUUID()
        await createDump(directory, `safety/${safetyBackupId}.dump`, job)
        job.safetyBackupId = safetyBackupId

        job.progress = "downloading_selected_backup"
        await persistJob(job, "safety_backup_created", { safetyBackupId })
        let backupKey
        for (const prefix of ["backups", "safety"]) {
          const candidate = `${prefix}/${job.backupId}.dump`
          try {
            await s3Client.send(new HeadObjectCommand({
              Bucket: config.backupBucket,
              Key: candidate,
            }))
            backupKey = candidate
            break
          } catch (error) {
            if (
              error?.name === "NotFound" ||
              error?.$metadata?.httpStatusCode === 404
            ) {
              continue
            }
            throw error
          }
        }
        if (!backupKey) throw new Error("Selected backup was not found.")
        const result = await s3Client.send(new GetObjectCommand({
          Bucket: config.backupBucket,
          Key: backupKey,
        }))
        const encryptedPath = path.join(directory, `${randomUUID()}.enc`)
        const restorePath = path.join(directory, `${randomUUID()}.dump`)
        if (!result.Body) throw new Error("Backup object has no readable body.")
        await pipeline(result.Body, createWriteStream(encryptedPath, { flags: "wx" }))
        await decryptFile(encryptedPath, restorePath, config.encryptionKey)
        await rm(encryptedPath, { force: true })

        job.progress = "restoring_database"
        await persistJob(job, "restore_started")
        await runCommand("pg_restore", [
          "--clean",
          "--if-exists",
          "--schema=public",
          "--no-owner",
          "--no-acl",
          "--exit-on-error",
          "--single-transaction",
          "--dbname",
          config.database.name,
          restorePath,
        ], pgEnv)
        await rm(restorePath, { force: true })
      }
      job.status = "completed"
      job.progress = "complete"
      await persistJob(job, "completed", job.backup ? { backupId: job.backup.id } : {})
    } catch {
      job.status = "failed"
      job.progress = "failed"
      job.error = "Recovery operation failed. Check worker logs for the job ID."
      try {
        await persistJob(job, "failed")
      } catch {
        console.error(JSON.stringify({ event: "recovery_job_failed_audit_unavailable", jobId: job.id }))
      }
      console.error(JSON.stringify({ event: "recovery_job_failed", jobId: job.id }))
    } finally {
      try {
        if (directory) await removeOwnedTempDirectory(directory)
      } catch {
        console.error(JSON.stringify({ event: "recovery_temp_cleanup_failed", jobId: job.id }))
      } finally {
        activeJobId = null
      }
    }
  }

  async function handleRequest(request, response) {
    const url = new URL(request.url, "http://worker.local")
    if (request.method === "GET" && url.pathname === "/health") {
      return sendJson(response, 200, { ok: true })
    }
    if (!isAuthorizedToken(request.headers.authorization?.replace(/^Bearer\s+/i, ""), config.workerToken)) {
      return sendJson(response, 401, { message: "Unauthorized" })
    }

    if (request.method === "GET" && url.pathname === "/v1/config") {
      return sendJson(response, 200, {
        targetLabel: config.targetLabel,
        environment: config.environment,
        restoreEnabled: config.restoreEnabled,
      })
    }
    if (request.method === "GET" && url.pathname === "/v1/backups") {
      try {
        return sendJson(response, 200, { backups: await listBackups() })
      } catch {
        return sendJson(response, 503, { message: "Backup storage is unavailable." })
      }
    }
    if (request.method === "POST" && url.pathname === "/v1/jobs") {
      let body
      try {
        body = await readJsonBody(request)
      } catch {
        return sendJson(response, 400, { message: "Invalid request body." })
      }
      if (!body || !["backup", "restore"].includes(body.type) ||
        typeof body.actorId !== "string" || body.actorId.length > 200) {
        return sendJson(response, 400, { message: "Invalid recovery operation." })
      }
      if (body.type === "restore" &&
        (!config.restoreEnabled || body.confirmTarget !== config.targetLabel ||
          typeof body.backupId !== "string" || !JOB_ID_PATTERN.test(body.backupId))) {
        return sendJson(response, 400, { message: "Restore confirmation or backup selection is invalid." })
      }
      if (activeJobId) {
        return sendJson(response, 409, { message: "Another recovery operation is already running." })
      }

      const job = {
        id: randomUUID(),
        type: body.type,
        backupId: body.type === "restore" ? body.backupId : undefined,
        actorId: body.actorId,
        status: "queued",
        progress: "queued",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        target: config.targetLabel,
      }
      activeJobId = job.id
      try {
        await persistJob(job, "queued")
      } catch {
        activeJobId = null
        return sendJson(response, 503, { message: "Recovery job could not be safely recorded." })
      }
      void runJob(job)
      return sendJson(response, 202, { job: publicJob(job) })
    }

    const jobMatch = url.pathname.match(/^\/v1\/jobs\/([0-9a-f-]{36})$/i)
    if (request.method === "GET" && jobMatch && JOB_ID_PATTERN.test(jobMatch[1])) {
      try {
        const result = await s3Client.send(new GetObjectCommand({
          Bucket: config.auditBucket,
          Key: `jobs/${jobMatch[1]}/status.json`,
        }))
        if (!result.Body) return sendJson(response, 404, { message: "Recovery job was not found." })
        const chunks = []
        for await (const chunk of result.Body) chunks.push(chunk)
        const job = JSON.parse(Buffer.concat(chunks).toString("utf8"))
        if (!isJobRecord(job, jobMatch[1]) || job.target !== config.targetLabel) {
          return sendJson(response, 404, { message: "Recovery job was not found." })
        }
        return sendJson(response, 200, { job: publicJob(job) })
      } catch {
        return sendJson(response, 404, { message: "Recovery job was not found." })
      }
    }

    return sendJson(response, 404, { message: "Not found." })
  }

  return {
    handleRequest,
    listBackups,
    pruneExpiredObjects,
    recoverInterruptedJobs,
  }
}

export {
  decryptFile as decryptBackupFile,
  encryptFile as encryptBackupFile,
}

async function start() {
  const config = readWorkerConfig()
  const s3Client = new S3Client({
    endpoint: config.s3Endpoint,
    region: process.env.BACKUP_S3_REGION || "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.s3AccessKeyId,
      secretAccessKey: config.s3SecretAccessKey,
    },
  })
  const worker = createRecoveryWorker({ config, s3Client })
  await worker.recoverInterruptedJobs()
  const runMaintenance = () => {
    void worker.pruneExpiredObjects().catch(() => {
      console.error(JSON.stringify({ event: "recovery_retention_cleanup_failed" }))
    })
  }
  runMaintenance()
  setInterval(runMaintenance, 24 * 60 * 60 * 1000).unref()
  const server = createServer((request, response) => {
    void worker.handleRequest(request, response).catch(() => {
      if (!response.headersSent) sendJson(response, 500, { message: "Recovery worker error." })
      else response.destroy()
    })
  })
  server.listen(config.port, "0.0.0.0", () => {
    console.log(JSON.stringify({
      event: "recovery_worker_started",
      port: config.port,
      environment: config.environment,
      restoreEnabled: config.restoreEnabled,
    }))
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  start().catch(() => {
    console.error(JSON.stringify({ event: "recovery_worker_startup_failed" }))
    process.exitCode = 1
  })
}
