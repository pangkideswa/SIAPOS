import "server-only"
import { AppError } from "@/lib/api-utils"
import { z } from "zod"

export const databaseBackupSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["manual", "pre-restore"]),
  createdAt: z.string().datetime().nullable(),
  sizeBytes: z.number().int().nonnegative(),
})

export type DatabaseBackup = z.infer<typeof databaseBackupSchema>

export const recoveryJobSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["backup", "restore"]),
  backupId: z.string().uuid().optional(),
  safetyBackupId: z.string().uuid().optional(),
  status: z.enum(["queued", "running", "completed", "failed"]),
  progress: z.string(),
  error: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  target: z.string().min(1).max(100),
  backup: databaseBackupSchema.optional(),
})

export type RecoveryJob = z.infer<typeof recoveryJobSchema>

export const recoveryWorkerConfigurationSchema = z.object({
  targetLabel: z.string().min(1).max(100),
  environment: z.enum(["staging", "production"]),
  restoreEnabled: z.boolean(),
})

export type RecoveryWorkerConfiguration = z.infer<
  typeof recoveryWorkerConfigurationSchema
>

export const recoveryWorkerBackupsSchema = z.object({
  backups: z.array(databaseBackupSchema),
})

function getWorkerEndpoint(pathname: string) {
  const rawUrl = process.env.DATABASE_RECOVERY_WORKER_URL
  const token = process.env.DATABASE_RECOVERY_WORKER_TOKEN
  if (!rawUrl || !token || token.length < 32) {
    throw new AppError("Layanan pemulihan database belum dikonfigurasi.", 503)
  }

  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new AppError("Konfigurasi layanan pemulihan tidak valid.", 503)
  }
  const localHttp = process.env.NODE_ENV !== "production" &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  if (
    (url.protocol !== "https:" && !localHttp) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new AppError("Konfigurasi layanan pemulihan tidak valid.", 503)
  }

  return { url: new URL(pathname, url.toString().endsWith("/") ? url : `${url}/`), token }
}

export async function callRecoveryWorker<T>(
  pathname: string,
  schema: z.ZodType<T>,
  init?: RequestInit
): Promise<T> {
  const { url, token } = getWorkerEndpoint(pathname)
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    })
  } catch {
    console.error("Recovery worker request failed.")
    throw new AppError("Layanan pemulihan database tidak merespons.", 503)
  }

  let payload: { message?: unknown; [key: string]: unknown }
  try {
    payload = await response.json()
  } catch {
    throw new AppError("Layanan pemulihan mengirim respons yang tidak valid.", 502)
  }
  if (!response.ok) {
    const message = typeof payload.message === "string"
      ? payload.message
      : "Operasi pemulihan database gagal."
    throw new AppError(message, response.status >= 500 ? 502 : response.status)
  }
  const parsed = schema.safeParse(payload)
  if (!parsed.success) {
    console.error("Recovery worker returned an invalid response.")
    throw new AppError("Layanan pemulihan mengirim respons yang tidak valid.", 502)
  }
  return parsed.data
}
