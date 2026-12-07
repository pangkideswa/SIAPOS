import "server-only"
import { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { examService } from "@/services/exam.service"
import { ok, apiError } from "@/lib/api-utils"
import { assertExamStaffAccess, assertTeachingClassAccess, getTeacherId, requireApiUser } from "@/auth/api-authorization"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))
    const item = await examService.getById(Number(id))
    return ok(item)
  } catch (error) {
    return apiError(error)
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))
    const body = await request.json()
    if (user.role === "guru") {
      if (body.teaching_class_id) await assertTeachingClassAccess(user, Number(body.teaching_class_id))
      if (body.paket_soal_id) {
        const teacherId = await getTeacherId(user)
        if (!teacherId || !await prisma.paketSoal.findFirst({
          where: { id: Number(body.paket_soal_id), guru_id: teacherId },
          select: { id: true },
        })) return apiError(new Error("Paket soal tidak tersedia untuk guru ini."), 403)
      }
    }
    
    let kelas = body.kelas
    if (!kelas && body.teaching_class_id) {
      const tc = await import("@/lib/prisma").then(m => m.prisma.teachingClass.findUnique({
        where: { id: body.teaching_class_id },
        select: { kelas: true }
      }))
      if (tc?.kelas) kelas = tc.kelas
    }
    
    const item = await examService.update(Number(id), {
      judul: body.judul,
      tipe: body.tipe,
      paket_soal_id: body.paket_soal_id,
      teaching_class_id: body.teaching_class_id,
      kelas: kelas,
      deskripsi: body.deskripsi,
      waktu_mulai: body.waktu_mulai ? new Date(body.waktu_mulai) : undefined,
      waktu_selesai: body.waktu_selesai ? new Date(body.waktu_selesai) : undefined,
      durasi_menit: body.durasi_menit,
      kkm: body.kkm,
      percobaan_maksimal: body.percobaan_maksimal,
      acak_urutan_soal: body.acak_urutan_soal,
      acak_urutan_jawaban: body.acak_urutan_jawaban,
      bulatkan_nilai: body.bulatkan_nilai,
      tampilkan_nilai: body.tampilkan_nilai,
      status: body.status
    })
    return ok(item, "Exam berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))
    await examService.delete(Number(id))
    return ok(null, "Exam berhasil dihapus")
  } catch (error) {
    return apiError(error)
  }
}
