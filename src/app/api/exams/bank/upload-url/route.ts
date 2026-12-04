import "server-only"
import { NextRequest } from "next/server"
import { apiError, ok } from "@/lib/api-utils"
import { requireApiUser } from "@/auth/api-authorization"
import { createSignedUploadUrl, getPublicUrl, BUCKETS } from "@/lib/storage/supabase-server"
import path from "path"
import crypto from "crypto"

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"]
const MAX_FILE_SIZE = 2 * 1024 * 1024 // 2MB

export async function POST(request: NextRequest) {
  try {
    await requireApiUser("super_admin", "admin", "guru")
    const body = await request.json()
    const { filename, contentType, size } = body

    if (!filename || !contentType || !size) {
      return apiError(new Error("Parameter upload tidak lengkap"), 400)
    }

    if (!ALLOWED_MIME_TYPES.includes(contentType)) {
      return apiError(new Error("Format gambar harus JPG, PNG, WebP, atau SVG"), 400)
    }

    const ext = path.extname(filename).toLowerCase()
    if (![".jpg", ".jpeg", ".png", ".webp", ".svg"].includes(ext)) {
      return apiError(new Error("Ekstensi file gambar tidak valid"), 400)
    }

    if (size > MAX_FILE_SIZE) {
      return apiError(new Error("Ukuran gambar maksimal 2MB"), 400)
    }

    const storagePath = `bank-soal/${crypto.randomUUID()}${ext}`
    const uploadData = await createSignedUploadUrl(BUCKETS.SCHOOL, storagePath)
    const publicUrl = getPublicUrl(BUCKETS.SCHOOL, storagePath)

    return ok({
      uploadUrl: uploadData.signedUrl,
      storagePath,
      publicUrl,
      token: uploadData.token,
    })
  } catch (error) {
    return apiError(error)
  }
}
