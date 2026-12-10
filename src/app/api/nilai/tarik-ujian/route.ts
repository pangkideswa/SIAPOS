import { z } from "zod"
import { AppError, apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { assertTeachingClassAccess, requireApiUser } from "@/auth/api-authorization"
import { prisma } from "@/lib/prisma"
import { getExamResults } from "@/services/exam-results.service"
import { computeNilaiAkhir } from "@/services/nilai.service"

const id = z.number().int().positive().max(2_147_483_647)
const schema = z.object({
  examId: id,
  classId: id,
  component: z.enum(["tugas", "praktik", "uts", "uas"]),
  preview: z.array(z.object({ studentId: id, score: z.number().int().min(0).max(100) })).max(1000).optional(),
})

const classKey = (value: string) => value.trim().toLowerCase().replace(/^kelas\s+/, "")
const subjectKey = (value: string) => value.trim().toLowerCase()

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const input = parseWithSchema(schema, await request.json())
    await assertTeachingClassAccess(user, input.classId)

    const result = await prisma.$transaction(async (tx) => {
      const [target, source, results] = await Promise.all([
        tx.teachingClass.findUnique({ where: { id: input.classId } }),
        tx.exam.findUnique({
          where: { id: input.examId, susulan_dari_id: null },
          select: { paket_soal: { select: { mata_pelajaran: true } }, teaching_class: { select: { tahun_ajaran: true, semester: true } } },
        }),
        getExamResults(user, input.examId, tx),
      ])
      if (!source || !target?.semester || !target.tahun_ajaran || !target.kelas || !target.mata_pelajaran) {
        throw new AppError("Pilih ujian asal dan kelas mengajar dengan tahun ajaran serta semester yang lengkap.", 422)
      }
      if (subjectKey(source.paket_soal.mata_pelajaran) !== subjectKey(target.mata_pelajaran)) {
        throw new AppError("Mata pelajaran ujian harus sama dengan kelas mengajar.", 422)
      }
      const period = source.teaching_class
      if ((period?.tahun_ajaran && period.tahun_ajaran !== target.tahun_ajaran) ||
        (period?.semester && period.semester !== target.semester)) {
        throw new AppError("Tahun ajaran dan semester ujian harus sesuai dengan kelas mengajar.", 422)
      }

      const matched = results.filter((row) => row.hasil_analitik && (target.classroom_id !== null
        ? row.siswa_classroom_id === target.classroom_id
        : classKey(row.siswa_kelas) === classKey(target.kelas!)))
      const existing = await tx.nilai.findMany({
        where: { teaching_class_id: target.id, semester: target.semester, student_id: { in: matched.map(({ siswa_id }) => siswa_id) } },
      })
      const byStudent = new Map(existing.map((row) => [row.student_id, row]))
      let pending = 0
      let occupied = 0
      const candidates = matched.flatMap((row) => {
        const score = row.hasil_analitik?.nilai
        if (score == null) {
          pending++
          return []
        }
        const previous = byStudent.get(row.siswa_id)
        if (previous && (previous[input.component] != null || (previous.tahun_ajaran && previous.tahun_ajaran !== target.tahun_ajaran))) {
          occupied++
          return []
        }
        return [{ studentId: row.siswa_id, name: row.siswa_nama, score: Math.round(score) }]
      })
      if (!input.preview) return { candidates, pending, occupied }
      const expected = new Map(input.preview.map(({ studentId, score }) => [studentId, score]))
      if (expected.size !== candidates.length || candidates.some(({ studentId, score }) => expected.get(studentId) !== score)) {
        throw new AppError("Data berubah sejak pratinjau. Muat ulang pratinjau sebelum menyimpan.", 409)
      }
      for (const { studentId, score } of candidates) {
        const previous = byStudent.get(studentId)
        const nilai_akhir = computeNilaiAkhir({ ...previous, [input.component]: score })
        const values = {
          [input.component]: score,
          nilai_akhir,
          status: nilai_akhir === null ? "BELUM_LENGKAP" as const : "LENGKAP" as const,
        }
        if (previous) await tx.nilai.update({ where: { id: previous.id }, data: values })
        else await tx.nilai.create({ data: {
          ...values, student_id: studentId, teaching_class_id: target.id, semester: target.semester,
          tahun_ajaran: target.tahun_ajaran, tahun_akademik_id: target.tahun_akademik_id,
        } })
      }
      return { saved: candidates.length }
    }, { isolationLevel: "Serializable", timeout: 20_000 })
    return ok(result)
  } catch (error) {
    return apiError(error)
  }
}
