import { NextRequest } from "next/server"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { updateRoleDefinitionSchema } from "@/lib/validations/role.schemas"
import { roleDefinitionService } from "@/services/role-definition.service"

const idOf = async (ctx: { params: Promise<{ id: string }> }) => Number((await ctx.params).id)
export async function PUT(request: NextRequest, ctx: { params: Promise<{ id: string }> }) { try {
  await requireSuperAdmin(); return ok(await roleDefinitionService.update(await idOf(ctx), parseWithSchema(updateRoleDefinitionSchema, await request.json())), "Role berhasil diperbarui")
} catch (e) { return apiError(e) } }
export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) { try {
  await requireSuperAdmin(); await roleDefinitionService.remove(await idOf(ctx)); return ok(true, "Role berhasil dihapus")
} catch (e) { return apiError(e) } }
