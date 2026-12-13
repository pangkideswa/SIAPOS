import "server-only"
import { NextRequest } from "next/server"
import { notifikasiService } from "@/services/notifikasi.service"
import { userRepository } from "@/repositories/user.repository"
import {
  ok,
  created,
  apiError,
  parseWithSchema,
  unauthorized,
  forbidden,
} from "@/lib/api-utils"
import { notifikasiSchema } from "@/lib/validations/notifikasi.schemas"
import { getCurrentUser } from "@/auth/session"
import type { NotifikasiCreateManyInput } from "@/services/notifikasi.service"

export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user) return unauthorized()
    const notifications = await notifikasiService.getAllByUserId(user.id)
    return ok(notifications)
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) return unauthorized()
    if (!["admin", "super_admin", "guru"].includes(user.role)) {
      return forbidden()
    }
    const body = parseWithSchema(notifikasiSchema, await request.json())
    
    // Find all target user IDs based on the roles
    const userIds = await userRepository.findUserIdsByRoles(body.target_roles)
    
    const sentCount = await notifikasiService.createForUsers({
      tipe: body.tipe as NotifikasiCreateManyInput["tipe"],
      judul: body.judul,
      pesan: body.pesan,
      href: body.href,
      user_ids: userIds,
    })

    return created(
      { sent_count: sentCount },
      `Notifikasi berhasil dikirim ke ${sentCount} pengguna`
    )
  } catch (error) {
    return apiError(error, 422)
  }
}
