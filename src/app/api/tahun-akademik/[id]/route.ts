import "server-only"
import { NextRequest } from "next/server"
import { tahunAkademikService } from "@/services/tahun-akademik.service"
import { ok, apiError, AppError, notFound, parseWithSchema } from "@/lib/api-utils"
import { academicSemestersSchema, tahunAkademikSchema } from "@/lib/validations/tahun-akademik.schemas"
import { requireRole } from "@/auth/guards"
import type { TahunAkademikCreateInput } from "@/services/tahun-akademik.service"

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole("super_admin", "admin")
    const { id } = await context.params
    const tahunAkademik = await tahunAkademikService.getById(Number(id))
    if (!tahunAkademik) return notFound("Tahun akademik tidak ditemukan")
    return ok(tahunAkademik)
  } catch (error) {
    return apiError(error)
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole("super_admin")
    const { id } = await context.params
    const body = parseWithSchema(tahunAkademikSchema, await request.json())
    const tahunAkademik = await tahunAkademikService.update(
      Number(id),
      body as unknown as TahunAkademikCreateInput
    )
    if (!tahunAkademik) return notFound("Tahun akademik tidak ditemukan")
    return ok(tahunAkademik, "Tahun akademik berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole("super_admin")
    const { id } = await context.params
    const yearId = Number(id)
    if (!Number.isSafeInteger(yearId) || yearId <= 0) throw new AppError("ID tahun akademik tidak valid.", 400)
    const { semesters } = await request.json()
    await tahunAkademikService.updateSemesters(yearId, parseWithSchema(academicSemestersSchema, semesters))
    return ok(true, "Semester berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole("super_admin")
    const { id } = await context.params
    const yearId = Number(id)
    if (!Number.isSafeInteger(yearId) || yearId <= 0) throw new AppError("ID tahun akademik tidak valid.", 400)
    await tahunAkademikService.remove(yearId)
    return ok(true, "Tahun akademik berhasil dihapus")
  } catch (error) {
    return apiError(error)
  }
}
