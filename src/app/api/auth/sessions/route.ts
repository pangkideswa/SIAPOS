import { NextRequest } from "next/server"
import { getCurrentUser } from "@/auth/session"
import { apiError, ok, unauthorized } from "@/lib/api-utils"
import { prisma } from "@/lib/prisma"

export async function GET(request: NextRequest) { try {
  const user = await getCurrentUser(); if (!user) return unauthorized()
  return ok([{ current: true, userAgent: request.headers.get("user-agent") ?? "Perangkat saat ini", lastActive: new Date().toISOString() }])
} catch (e) { return apiError(e) } }

export async function DELETE() { try {
  const user = await getCurrentUser(); if (!user) return unauthorized()
  await prisma.user.update({ where: { id: user.id }, data: { session_version: { increment: 1 } } })
  await prisma.session.deleteMany({ where: { userId: user.id } })
  return ok(true, "Semua sesi berhasil dicabut")
} catch (e) { return apiError(e) } }
