import "server-only"
import path from "path"
import crypto from "crypto"
import { NextRequest } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/auth/session"
import { apiError, ok, unauthorized } from "@/lib/api-utils"
import { BUCKETS, createSignedUploadUrl } from "@/lib/storage/supabase-server"

const schema = z.object({ filename: z.string().trim().min(1).max(255), contentType: z.enum(["image/jpeg", "image/png", "image/webp"]), size: z.number().int().positive().max(2 * 1024 * 1024) }).strict()
const mime: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) return unauthorized()
    const input = schema.parse(await request.json())
    const ext = path.extname(input.filename).toLowerCase()
    if (mime[ext] !== input.contentType) return apiError(new Error("Ekstensi dan tipe gambar tidak cocok"), 400)
    const storagePath = `users/${user.id}/avatar-${crypto.randomUUID()}${ext}`
    const upload = await createSignedUploadUrl(BUCKETS.AVATARS, storagePath)
    return ok({ uploadUrl: upload.signedUrl, storagePath, token: upload.token })
  } catch (error) { return apiError(error, 400) }
}
