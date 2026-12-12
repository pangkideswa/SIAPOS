import "server-only"
import { NextRequest } from "next/server"
import { apiError, ok } from "@/lib/api-utils"
import { requireApiUser } from "@/auth/api-authorization"
import { createSignedUploadUrl, BUCKETS } from "@/lib/storage/supabase-server"
import path from "path"
import crypto from "crypto"
import { z } from "zod"

const MAX_FILE_SIZE = 2 * 1024 * 1024 // 2MB
const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/svg+xml", "image/x-icon"]),
  size: z.number().int().positive().max(MAX_FILE_SIZE),
  settingKey: z.enum(["logo_sekolah", "favicon"]),
}).strict()

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
}

export async function POST(request: NextRequest) {
  try {
    await requireApiUser("super_admin", "admin")
    const parsed = uploadSchema.safeParse(await request.json())
    if (!parsed.success) return apiError(new Error("Invalid settings image upload request."), 400)
    const { filename, contentType, settingKey } = parsed.data
    const ext = path.extname(filename).toLowerCase()
    if (MIME_BY_EXTENSION[ext] !== contentType) {
      return apiError(new Error("File extension does not match its image type."), 400)
    }

    const storagePath = `settings/${settingKey}-${crypto.randomUUID()}${ext}`
    
    const uploadData = await createSignedUploadUrl(BUCKETS.SCHOOL, storagePath)
    
    const { getPublicUrl } = await import("@/lib/storage/supabase-server")
    const publicUrl = getPublicUrl(BUCKETS.SCHOOL, storagePath)

    return ok({
       uploadUrl: uploadData.signedUrl,
       storagePath,
       publicUrl,
       token: uploadData.token
    })
  } catch (error) {
    return apiError(error)
  }
}
