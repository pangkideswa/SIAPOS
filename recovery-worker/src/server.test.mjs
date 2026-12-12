import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { Readable } from "node:stream"
import {
  createRecoveryWorker,
  decryptBackupFile,
  encryptBackupFile,
  isAuthorizedToken,
  readWorkerConfig,
} from "./server.mjs"

const baseEnvironment = {
  SUPABASE_DIRECT_URL: "postgresql://backup:secret@db.example.supabase.co:5432/postgres",
  DATABASE_RECOVERY_WORKER_TOKEN: "a".repeat(48),
  BACKUP_S3_ENDPOINT: "https://project.supabase.co/storage/v1/s3",
  BACKUP_S3_ACCESS_KEY_ID: "test-access",
  BACKUP_S3_SECRET_ACCESS_KEY: "test-secret",
  BACKUP_BUCKET: "siapos-backups",
  BACKUP_AUDIT_BUCKET: "siapos-recovery-audit",
  BACKUP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  RECOVERY_TARGET_LABEL: "Staging database",
  RECOVERY_ENVIRONMENT: "staging",
  RECOVERY_RESTORE_ENABLED: "true",
}

function createRequest({ method = "GET", url = "/v1/config", token, body } = {}) {
  const request = Readable.from(body === undefined ? [] : [JSON.stringify(body)])
  request.method = method
  request.url = url
  request.headers = token ? { authorization: `Bearer ${token}` } : {}
  return request
}

function createResponse() {
  return {
    statusCode: undefined,
    body: "",
    writeHead(statusCode) {
      this.statusCode = statusCode
    },
    end(body) {
      this.body = body
    },
  }
}

test("worker tokens are compared without accepting different lengths", () => {
  const expected = "worker-token-value-long-enough-to-use"
  assert.equal(isAuthorizedToken(expected, expected), true)
  assert.equal(isAuthorizedToken(`${expected}x`, expected), false)
  assert.equal(isAuthorizedToken(undefined, expected), false)
})

test("worker requires TLS storage and separate archive/audit buckets", () => {
  assert.throws(() => readWorkerConfig({
    ...baseEnvironment,
    BACKUP_S3_ENDPOINT: "http://project.supabase.co/storage/v1/s3",
  }), /HTTPS/)
  assert.throws(() => readWorkerConfig({
    ...baseEnvironment,
    BACKUP_AUDIT_BUCKET: baseEnvironment.BACKUP_BUCKET,
  }), /separate buckets/)
})

test("production restore remains disabled without the extra production approval flag", () => {
  const config = readWorkerConfig({
    ...baseEnvironment,
    RECOVERY_ENVIRONMENT: "production",
    RECOVERY_PRODUCTION_RESTORE_ENABLED: "false",
  })
  assert.equal(config.restoreEnabled, false)

  const enabled = readWorkerConfig({
    ...baseEnvironment,
    RECOVERY_ENVIRONMENT: "production",
    RECOVERY_PRODUCTION_RESTORE_ENABLED: "true",
  })
  assert.equal(enabled.restoreEnabled, true)
})

test("unauthenticated requests cannot query recovery configuration", async () => {
  let storageCalls = 0
  const worker = createRecoveryWorker({
    config: readWorkerConfig(baseEnvironment),
    s3Client: { send: async () => { storageCalls += 1 } },
  })
  const response = createResponse()

  await worker.handleRequest(createRequest(), response)

  assert.equal(response.statusCode, 401)
  assert.equal(JSON.parse(response.body).message, "Unauthorized")
  assert.equal(storageCalls, 0)
})

test("restore requires an enabled target and exact confirmation", async () => {
  let storageCalls = 0
  const worker = createRecoveryWorker({
    config: readWorkerConfig(baseEnvironment),
    s3Client: { send: async () => { storageCalls += 1 } },
  })
  const response = createResponse()

  await worker.handleRequest(createRequest({
    method: "POST",
    url: "/v1/jobs",
    token: baseEnvironment.DATABASE_RECOVERY_WORKER_TOKEN,
    body: {
      type: "restore",
      actorId: "superadmin-1",
      backupId: "3eb3e0f6-3f1e-49ab-ae4d-a4eb3458edbe",
      confirmTarget: "Production database",
    },
  }), response)

  assert.equal(response.statusCode, 400)
  assert.equal(storageCalls, 0)
})

test("backup encryption detects modified ciphertext", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "recovery-worker-test-"))
  const originalPath = path.join(directory, "source.dump")
  const encryptedPath = path.join(directory, "archive.enc")
  const restoredPath = path.join(directory, "restored.dump")
  const modifiedPath = path.join(directory, "modified.enc")
  const key = Buffer.alloc(32, 9)
  const original = Buffer.from("sample SIAPOS backup archive")

  try {
    await writeFile(originalPath, original)
    await encryptBackupFile(originalPath, encryptedPath, key)
    await decryptBackupFile(encryptedPath, restoredPath, key)
    assert.deepEqual(await readFile(restoredPath), original)

    const modified = await readFile(encryptedPath)
    modified[20] ^= 0x01
    await writeFile(modifiedPath, modified)
    await assert.rejects(decryptBackupFile(modifiedPath, path.join(directory, "tampered.dump"), key))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
