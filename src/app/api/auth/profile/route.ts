import "server-only"
import { NextRequest } from "next/server"
import { authService } from "@/services/auth.service"
import {
  ok,
  apiError,
  unauthorized,
  parseWithSchema,
} from "@/lib/api-utils"
import { getCurrentUser } from "@/auth/session"
import { updateProfileSchema } from "@/lib/validations/auth.schemas"
import { prisma } from "@/lib/prisma"
import { assertValidUserAvatarPath } from "@/lib/storage/path-validator"

export async function GET() {
  try {
    const current = await getCurrentUser()
    if (!current) return unauthorized()
    const user = await prisma.user.findUnique({ where: { id: current.id }, select: { name: true, email: true, nip: true, nisn: true, avatar: true, phone: true, address: true, birth_date: true, gender: true, notification_enabled: true,
      teacher: { select: { id: true } } } })
    if (!user) return unauthorized()
    return ok({
      id: current.id,
      role: current.role,
      name: user.name, email: user.email, nip_nisn: current.role === "guru" ? user.nip : user.nisn,
      avatar: user.avatar, phone: user.phone, address: user.address, birth_date: user.birth_date?.toISOString().slice(0, 10) ?? null,
      gender: user.gender, notification_enabled: user.notification_enabled, teacher_id: user.teacher?.id ?? null,
    })
  } catch (error) {
    return apiError(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const current = await getCurrentUser()
    if (!current) return unauthorized()
    const body = parseWithSchema(updateProfileSchema, await request.json())
    if (body.avatar_path && !assertValidUserAvatarPath(body.avatar_path, current.id)) return apiError(new Error("Path avatar tidak valid"), 400)
    const user = await authService.updateProfile(current.id, body)
    return ok(user, "Profil berhasil diperbarui")
  } catch (error) {
    return apiError(error, 422)
  }
}
