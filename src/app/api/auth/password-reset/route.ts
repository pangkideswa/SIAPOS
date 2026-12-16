import { after } from "next/server"
import { z } from "zod"
import { apiError, AppError, ok, parseWithSchema } from "@/lib/api-utils"
import { requestPasswordReset, resetPassword } from "@/services/password-reset.service"

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), email: z.string().trim().max(255).email().toLowerCase() }),
  z.object({
    action: z.literal("reset"),
    token: z.string().regex(/^[1-9]\d{0,9}\.[a-f0-9]{64}$/),
    password: z.string().min(8).max(72),
  }),
])

export async function POST(request: Request) {
  try {
    const body = parseWithSchema(bodySchema, await request.json().catch(() => null))
    if (body.action === "request") {
      const apiKey = process.env.RESEND_API_KEY
      if (!apiKey) throw new AppError("Layanan reset sedang tidak tersedia. Hubungi admin SIAPOS.", 503)
      after(async () => {
        try {
          await requestPasswordReset(body.email, apiKey)
        } catch {
          console.error("SIAPOS could not process a password reset request")
        }
      })
      return ok(null, "Jika email terhubung ke akun yang bisa direset, cek kotak masuk atau folder spam untuk tautan reset.")
    }
    await resetPassword(body.token, body.password)
    return ok(null, "Kata sandi berhasil diubah. Silakan masuk kembali.")
  } catch (error) {
    return apiError(error)
  }
}
