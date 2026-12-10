import "server-only"
import { NextRequest } from "next/server"
import { teachingClassService } from "@/services/teaching-class.service"
import { ok, apiError, parseWithSchema } from "@/lib/api-utils"
import { requireAdmin } from "@/auth/api-authorization"
import { teacherSubjectAssignmentSchema } from "@/lib/validations/teaching-class.schemas"
import { z } from "zod"

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin()
    const id = parseWithSchema(z.coerce.number().int().positive().max(2_147_483_647), (await context.params).id)
    const body = parseWithSchema(teacherSubjectAssignmentSchema, await request.json())
    return ok(await teachingClassService.saveAssignment(body, id), "Penugasan guru berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin()
    const { id } = await context.params
    await teachingClassService.remove(Number(id))
    return ok(true, "Penugasan guru berhasil dihapus")
  } catch (error) {
    return apiError(error)
  }
}
