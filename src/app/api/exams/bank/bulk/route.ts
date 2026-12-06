import "server-only"
import { NextRequest } from "next/server"
import { bankSoalService } from "@/services/bank-soal.service"
import { ok, apiError } from "@/lib/api-utils"
import { getTeacherId, requireApiUser } from "@/auth/api-authorization"

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const body = await request.json()
    const { ids } = body

    if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => !Number.isSafeInteger(id))) {
      return apiError(new Error("ID soal tidak valid atau kosong"), 400)
    }

    const teacherId = user.role === "guru" ? await getTeacherId(user) : null
    if (user.role === "guru" && !teacherId) return apiError(new Error("Profil guru tidak ditemukan."), 403)
    const result = await bankSoalService.bulkDelete(ids, teacherId ?? undefined)
    const skipped = new Set(ids).size - result.count
    const skippedMessage = `${skipped} soal dilewati karena masih dipakai dalam paket atau jawaban ujian, atau tidak dapat diakses.`
    const message = skipped
      ? `${result.count ? `${result.count} soal dihapus. ` : ""}${skippedMessage}`
      : `${result.count} soal berhasil dihapus`
    return ok({ count: result.count, skipped }, message)
  } catch (error) {
    return apiError(error)
  }
}
