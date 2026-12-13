import { NextRequest } from "next/server"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, created, ok, parseWithSchema } from "@/lib/api-utils"
import { roleDefinitionSchema } from "@/lib/validations/role.schemas"
import { roleDefinitionService } from "@/services/role-definition.service"

export async function GET() { try { await requireSuperAdmin(); return ok(await roleDefinitionService.list()) } catch (e) { return apiError(e) } }
export async function POST(request: NextRequest) { try {
  await requireSuperAdmin()
  return created(await roleDefinitionService.create(parseWithSchema(roleDefinitionSchema, await request.json())), "Role berhasil dibuat")
} catch (e) { return apiError(e, 422) } }
