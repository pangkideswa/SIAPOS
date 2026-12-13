import "server-only"
import { z } from "zod"
import type { AppsScriptCategory } from "@/lib/storage/apps-script-storage-policy"
export { appsScriptCategories, type AppsScriptCategory } from "@/lib/storage/apps-script-storage-policy"

const platformCategories = new Set<AppsScriptCategory>(["platform_branding", "database_backups"])
const responseSchema = z.object({
  status: z.enum(["success", "error"]),
  code: z.string().optional(),
  message: z.string().optional(),
  deleted: z.boolean().optional(),
  fileId: z.string().optional(),
  file: z.object({
    fileId: z.string().min(10), fileName: z.string(), mimeType: z.string(), size: z.number().nonnegative(),
    fileUrl: z.string().url(), downloadUrl: z.string().url(), category: z.string(), schoolId: z.string(),
  }).optional(),
})
const healthSchema = z.object({ status: z.literal("ok"), service: z.string().min(1), version: z.string().min(1), timestamp: z.string().datetime() })

export interface DriveStoredFile {
  fileId: string
  fileName: string
  mimeType: string
  size: number
  fileUrl: string
  downloadUrl: string
  category: AppsScriptCategory
  schoolId: string
}

function configuration() {
  const rawUrl = process.env.GDRIVE_APPS_SCRIPT_URL
  const secret = process.env.GDRIVE_APPS_SCRIPT_SECRET
  if (!rawUrl || !secret || secret.length < 32) throw new Error("Apps Script storage belum dikonfigurasi dengan aman.")
  const url = new URL(rawUrl)
  if (url.protocol !== "https:" || url.hostname !== "script.google.com" || !url.pathname.startsWith("/macros/s/") || !url.pathname.endsWith("/exec") || url.search || url.hash) {
    throw new Error("URL Apps Script storage tidak valid.")
  }
  return { url, secret }
}

function scope(category: AppsScriptCategory, schoolId?: string) {
  if (platformCategories.has(category)) return "platform"
  if (!schoolId || !/^[A-Za-z0-9_-]{1,64}$/.test(schoolId)) throw new Error("School scope wajib untuk kategori ini.")
  return schoolId
}

async function call(payload: Record<string, unknown>) {
  const { url, secret } = configuration()
  const response = await fetch(url, {
    method: "POST", redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(30_000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...payload, secret }),
  })
  if (!response.ok) throw new Error("Apps Script storage tidak merespons dengan benar.")
  const parsed = responseSchema.safeParse(await response.json())
  if (!parsed.success) throw new Error("Respons Apps Script storage tidak valid.")
  if (parsed.data.status === "error") throw new Error(parsed.data.message || "Operasi Google Drive gagal.")
  return parsed.data
}

export async function uploadToAppsScript(input: {
  category: AppsScriptCategory; schoolId?: string; ownerId?: string; fileName: string; mimeType: string; bytes: Uint8Array
}): Promise<DriveStoredFile> {
  if (!input.bytes.byteLength || input.bytes.byteLength > 8 * 1024 * 1024) throw new Error("Ukuran file harus 1 byte sampai 8 MB.")
  const result = await call({ action: "upload", category: input.category, schoolId: scope(input.category, input.schoolId),
    ownerId: input.ownerId ?? "", fileName: input.fileName, mimeType: input.mimeType,
    base64: Buffer.from(input.bytes).toString("base64") })
  if (!result.file) throw new Error("Apps Script tidak mengembalikan metadata file.")
  return { ...result.file, category: input.category }
}

export async function deleteFromAppsScript(input: { category: AppsScriptCategory; schoolId?: string; fileId: string }) {
  await call({ action: "delete", category: input.category, schoolId: scope(input.category, input.schoolId), fileId: input.fileId })
}

export async function getAppsScriptFileInfo(input: { category: AppsScriptCategory; schoolId?: string; fileId: string }) {
  const result = await call({ action: "info", category: input.category, schoolId: scope(input.category, input.schoolId), fileId: input.fileId })
  if (!result.file) throw new Error("Apps Script tidak mengembalikan metadata file.")
  return { ...result.file, category: input.category } as DriveStoredFile
}

export function isAppsScriptStorageConfigured() {
  try { configuration(); return true } catch { return false }
}

export async function checkAppsScriptStorageHealth() {
  const { url } = configuration()
  const response = await fetch(url, { method: "GET", redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Accept: "application/json" } })
  if (!response.ok) throw new Error("Apps Script storage tidak merespons.")
  const parsed = healthSchema.safeParse(await response.json())
  if (!parsed.success) throw new Error("Health check Apps Script tidak valid.")
  return parsed.data
}
