import "server-only"
import { NextRequest } from "next/server"
import { userService } from "@/services/user.service"
import { AppError, ok, apiError, forbidden, notFound, parseWithSchema } from "@/lib/api-utils"
import { updateUserSchema } from "@/lib/validations/user.schemas"
import { isAdmin, requireApiUser } from "@/auth/api-authorization"
import { canManageUserWithRole } from "@/auth/user-management-policy"

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await requireApiUser()
    const { id } = await context.params
    if (!isAdmin(currentUser) && currentUser.id !== Number(id)) {
      throw new AppError("Anda tidak memiliki akses ke pengguna ini", 403)
    }
    const user = await userService.getById(Number(id))
    if (!user) return notFound("Pengguna tidak ditemukan")
    return ok(user)
  } catch (error) {
    return apiError(error)
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiUser("super_admin", "admin")
    const { id } = await context.params
    const target = await userService.getById(Number(id))
    if (!target) return notFound("Pengguna tidak ditemukan")
    if (!canManageUserWithRole(actor.role, target.role)) return forbidden()
    const body = parseWithSchema(updateUserSchema, await request.json())
    if (body.role && !canManageUserWithRole(actor.role, body.role)) return forbidden()
    const user = await userService.update(Number(id), body, actor.role)
    if (!user) return notFound("Pengguna tidak ditemukan")
    return ok(user, "Pengguna berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiUser("super_admin", "admin")
    const { id } = await context.params
    const target = await userService.getById(Number(id))
    if (!target) return notFound("Pengguna tidak ditemukan")
    if (!canManageUserWithRole(actor.role, target.role)) return forbidden()
    const removed = await userService.remove(Number(id), actor.role)
    if (!removed) return notFound("Pengguna tidak ditemukan")
    return ok(true, "Pengguna berhasil dihapus")
  } catch (error) {
    return apiError(error)
  }
}
