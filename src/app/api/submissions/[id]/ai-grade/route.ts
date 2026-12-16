import "server-only"
import { assertSubmissionAccess, requireApiUser } from "@/auth/api-authorization"
import { apiError, notFound, ok } from "@/lib/api-utils"
import { prisma } from "@/lib/prisma"
import { recommendSubmissionGrade } from "@/services/submission-ai-grading.service"

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const id = Number((await context.params).id)
    if (!Number.isSafeInteger(id) || id <= 0) return notFound("Pengumpulan tidak ditemukan")
    await assertSubmissionAccess(user, id)
    const submission = await prisma.submission.findUnique({
      where: { id },
      select: {
        student_id: true,
        file_jawaban: true,
        status: true,
        assignment: { select: { id: true, judul: true, deskripsi: true, nilai_maksimal: true } },
      },
    })
    if (!submission?.assignment || !submission.student_id || submission.status === "NOT_SUBMITTED") {
      return notFound("Jawaban siswa belum tersedia")
    }

    const result = await recommendSubmissionGrade({
      file: submission.file_jawaban,
      studentId: submission.student_id,
      assignment: submission.assignment,
    })
    return ok(result)
  } catch (error) {
    return apiError(error)
  }
}
