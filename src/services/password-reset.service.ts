import "server-only"
import { createHash, randomBytes } from "node:crypto"
import { hash, truncates } from "bcryptjs"
import { AppError } from "@/lib/api-utils"
import { prisma } from "@/lib/prisma"

const lifetime = 30 * 60_000
const resendCooldown = 2 * 60_000
// Existing SIAPOS accounts can sign in before their legacy status is changed.
const eligibleStatuses = ["AKTIF", "BELUM_AKTIF"] as const
const isEligible = (status: string) => eligibleStatuses.some((value) => value === status)
const identifierFor = (id: number) => `password-reset:${id}`

function digest(secret: string, email: string, passwordHash: string) {
  return createHash("sha256").update(JSON.stringify([secret, email, passwordHash])).digest("hex")
}

export async function requestPasswordReset(email: string, apiKey: string) {
  const link = new URL("/reset-kata-sandi", process.env.PASSWORD_RESET_ORIGIN || "https://siapos.my.id")

  const candidates = await prisma.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
    take: 2,
  })
  if (candidates.length !== 1) return
  const { id } = candidates[0]
  const identifier = identifierFor(id)
  const secret = randomBytes(32).toString("hex")

  const issued = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${id} FOR UPDATE`
    const user = await tx.user.findUnique({
      where: { id },
      select: { email: true, password: true, status: true },
    })
    if (!user?.email || user.email.toLowerCase() !== email || !user.password || !isEligible(user.status)) return

    const now = Date.now()
    const recent = await tx.verificationToken.findFirst({
      where: { identifier, expires: { gt: new Date(now + lifetime - resendCooldown) } },
    })
    if (recent) return
    const token = digest(secret, user.email, user.password)
    await tx.verificationToken.deleteMany({ where: { identifier } })
    await tx.verificationToken.create({ data: { identifier, token, expires: new Date(now + lifetime) } })
    return { email: user.email, token }
  })
  if (!issued) return

  link.hash = `token=${id}.${secret}`
  const logo = new URL("/icon-192.png", link.origin)
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || "SIAPOS <noreply@siapos.my.id>",
        to: [issued.email],
        subject: "Atur ulang kata sandi SIAPOS",
        text: `Buka tautan ini untuk membuat kata sandi baru SIAPOS. Tautan berlaku 30 menit dan hanya bisa digunakan sekali.\n\n${link}\n\nJika kamu tidak meminta reset, abaikan email ini.`,
        html: `<html lang="id">
<body style="margin:0;padding:24px;background:#f1f5f9;color:#0f172a;font:16px Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:auto;background:#ffffff;border-radius:16px">
    <tr><td style="padding:28px">
      <img src="${logo}" width="48" height="48" alt="Logo SIAPOS" style="display:block;border:0">
      <h1 style="font-size:24px;margin:20px 0 12px">Atur ulang kata sandi SIAPOS</h1>
      <p style="line-height:1.5">Gunakan tombol berikut untuk membuat kata sandi baru. Tautan berlaku 30 menit dan hanya bisa digunakan sekali.</p>
      <p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:12px 20px;background:#1d4ed8;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Atur Ulang Kata Sandi</a></p>
      <p style="font-size:14px;line-height:1.5">Jika kamu tidak meminta reset, abaikan email ini.</p>
    </td></tr>
  </table>
</body>
</html>`,
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) console.error("Resend rejected SIAPOS password reset email", response.status)
  } catch {
    console.error("SIAPOS password reset email delivery could not be confirmed")
  }
}

export async function resetPassword(ticket: string, password: string) {
  const [idText, secret] = ticket.split(".")
  const id = Number(idText)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647 || truncates(password)) {
    throw new AppError("Tautan atau kata sandi tidak valid.", 400)
  }
  const identifier = identifierFor(id)
  const invalid = () => new AppError("Tautan sudah digunakan atau kedaluwarsa. Minta tautan baru.", 400)
  const user = await prisma.user.findUnique({
    where: { id },
    select: { email: true, password: true, status: true },
  })
  if (!user?.email || !user.password || !isEligible(user.status)) throw invalid()
  const token = digest(secret, user.email, user.password)
  const valid = await prisma.verificationToken.findFirst({
    where: { identifier, token, expires: { gt: new Date() } },
  })
  if (!valid) throw invalid()
  const passwordHash = await hash(password, 10)
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${id} FOR UPDATE`
    const claimed = await tx.verificationToken.deleteMany({
      where: { identifier, token, expires: { gt: new Date() } },
    })
    if (!claimed.count) throw invalid()
    const updated = await tx.user.updateMany({
      where: { id, email: user.email, password: user.password, status: { in: [...eligibleStatuses] } },
      data: { password: passwordHash },
    })
    if (!updated.count) throw invalid()
  })
}
