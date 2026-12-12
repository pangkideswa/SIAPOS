import "server-only"
import { NextRequest } from "next/server"
import { apiError, ok } from "@/lib/api-utils"
import { requireAdmin } from "@/auth/api-authorization"
import { createSignedUploadUrl, BUCKETS } from "@/lib/storage/supabase-server"
import path from "path"
import crypto from "crypto"
import { z } from "zod"

const MAX_FILE_SIZE = 2 * 1024 * 1024 // 2MB
const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().positive().max(MAX_FILE_SIZE),
  teacherId: z.number().int().positive().optional(),
}).strict()

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin() // only admin can update teacher avatars
    const parsed = uploadSchema.safeParse(await request.json())
    if (!parsed.success) return apiError(new Error("Invalid avatar upload request."), 400)
    const { filename, contentType, teacherId } = parsed.data
    const ext = path.extname(filename).toLowerCase()
    if (MIME_BY_EXTENSION[ext] !== contentType) {
      return apiError(new Error("File extension does not match its image type."), 400)
    }

    const namespace = teacherId === undefined ? `temp-${crypto.randomUUID()}` : String(teacherId)
    const storagePath = `teachers/${namespace}/avatar-${crypto.randomUUID()}${ext}`
    
    const uploadData = await createSignedUploadUrl(BUCKETS.AVATARS, storagePath)

    return ok({
       uploadUrl: uploadData.signedUrl,
       storagePath,
       token: uploadData.token
    })
  } catch (error) {
    return apiError(error)
  }
}
