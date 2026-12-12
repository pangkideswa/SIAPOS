import "server-only"
import { AppError, apiError, NotFoundError, ok, parseWithSchema } from "@/lib/api-utils"
import { assertTeachingClassAccess, requireApiUser } from "@/auth/api-authorization"
import { prisma } from "@/lib/prisma"
import { nilaiManualBatchSchema } from "@/lib/validations/nilai.schemas"
import { computeNilaiAkhir } from "@/services/nilai.service"

function classKey(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase().replace(/^kelas\s+/, "")
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const input = parseWithSchema(nilaiManualBatchSchema, await request.json())
    await assertTeachingClassAccess(user, input.teaching_class_id)

    const result = await prisma.$transaction(async (tx) => {
      const teachingClass = await tx.teachingClass.findUnique({
        where: { id: input.teaching_class_id },
      })
      if (!teachingClass) throw new NotFoundError("Kelas mengajar tidak ditemukan")
      if (
        !teachingClass.semester ||
        !teachingClass.tahun_ajaran ||
        (!teachingClass.classroom_id && !teachingClass.kelas)
      ) {
        throw new AppError(
          "Lengkapi kelas, semester, dan tahun ajaran sebelum menginput nilai.",
          422
        )
      }

      const studentIds = input.rows.map((row) => row.student_id)
      const students = await tx.student.findMany({
        where: { id: { in: studentIds } },
        select: { id: true, nama_lengkap: true, kelas: true, classroom_id: true, status: true },
      })
      const studentsById = new Map(students.map((student) => [student.id, student]))
      for (const row of input.rows) {
        const student = studentsById.get(row.student_id)
        const belongsToClass = teachingClass.classroom_id != null
          ? student?.classroom_id === teachingClass.classroom_id
          : classKey(student?.kelas) === classKey(teachingClass.kelas)
        if (!student || student.status !== "Aktif" || !belongsToClass) {
          throw new AppError(
            "Daftar siswa berubah atau memuat siswa yang tidak aktif/tidak terdaftar di kelas ini. Muat ulang halaman.",
            422
          )
        }
      }

      const existing = await tx.nilai.findMany({
        where: {
          teaching_class_id: teachingClass.id,
          semester: teachingClass.semester,
          student_id: { in: studentIds },
        },
      })
      const existingByStudent = new Map(
        existing.flatMap((item) => item.student_id == null ? [] : [[item.student_id, item] as const])
      )
      if (input.rows.some((row) => {
        const previous = existingByStudent.get(row.student_id)
        return previous?.tahun_ajaran && previous.tahun_ajaran !== teachingClass.tahun_ajaran
      })) {
        throw new AppError(
          "Ada catatan nilai dengan tahun ajaran berbeda pada kelas ini. Periksa data kelas sebelum mengubahnya.",
          409
        )
      }

      let saved = 0
      for (const row of input.rows) {
        const scores = {
          tugas: row.tugas,
          praktik: row.praktik,
          uts: row.uts,
          uas: row.uas,
        }
        const previous = existingByStudent.get(row.student_id)
        if (!previous && Object.values(scores).every((score) => score === null)) continue

        const nilai_akhir = computeNilaiAkhir(scores)
        const values = {
          ...scores,
          nilai_akhir,
          status: nilai_akhir == null ? "BELUM_LENGKAP" as const : "LENGKAP" as const,
          tahun_ajaran: teachingClass.tahun_ajaran,
          tahun_akademik_id: teachingClass.tahun_akademik_id,
        }
        if (previous) {
          await tx.nilai.update({ where: { id: previous.id }, data: values })
        } else {
          await tx.nilai.create({
            data: {
              ...values,
              student_id: row.student_id,
              teaching_class_id: teachingClass.id,
              semester: teachingClass.semester,
            },
          })
        }
        saved++
      }

      return { saved }
    }, { isolationLevel: "Serializable", timeout: 20_000 })

    return ok(result, "Nilai manual berhasil disimpan")
  } catch (error) {
    return apiError(error)
  }
}
