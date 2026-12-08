import "server-only"
import { randomInt } from "node:crypto"

const TOKEN_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export function generateExamToken() {
  return Array.from({ length: 6 }, () => TOKEN_CHARS[randomInt(TOKEN_CHARS.length)]).join("")
}

export function activeSessionToken(
  exams: { token: string | null; token_expires_at: Date | null }[],
  now: Date,
) {
  const first = exams[0]
  const expiresAt = first?.token_expires_at
  if (!first?.token || !expiresAt || expiresAt <= now) return null
  const code = first.token
  return exams.every((exam) => exam.token === code && exam.token_expires_at?.getTime() === expiresAt.getTime())
    ? { code, expiresAt }
    : null
}
