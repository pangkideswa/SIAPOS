import { prisma } from "@/lib/prisma"
import { ungradedEssay } from "@/lib/cbt-remedial"
import { doesExamMatchStudentClass } from "@/services/exam.service"
import type { Prisma } from "@/generated/prisma/client"

type FollowupSource = {
  id: number
  kelas: string | null
  kkm: number
  teaching_class: { kelas: string | null } | null
}

export async function eligibleFollowupStudents(
  source: FollowupSource,
  studentIds?: number[],
  remedial = false,
  db: Prisma.TransactionClient = prisma,
) {
  const students = await db.student.findMany({
    where: { status: "Aktif", ...(studentIds ? { id: { in: studentIds } } : {}) },
    select: {
      id: true, nama_lengkap: true, kelas: true, classroom: { select: { name: true } },
      exam_participants: {
        where: remedial ? { OR: [{ exam_id: source.id }, { exam: { susulan_dari_id: source.id } }] } : { exam_id: source.id },
        orderBy: { id: "desc" },
        select: {
          exam_id: true, status: true, nilai_akhir: true,
          exam: { select: { is_remedial: true } },
          answers: { where: ungradedEssay, select: { id: true }, take: 1 },
        },
      },
    },
    orderBy: { nama_lengkap: "asc" },
  })

  return students.flatMap<{ id: number; nama: string; kelas: string; status: string; nilai: number | null }>((student) => {
    const kelas = student.kelas || student.classroom?.name || ""
    if (!doesExamMatchStudentClass(source.kelas, source.teaching_class?.kelas, kelas)) return []
    const attempts = student.exam_participants
    const original = attempts.find((attempt) => attempt.exam_id === source.id)
    if (!remedial) return [{ id: student.id, nama: student.nama_lengkap, kelas, status: original?.status ?? "BELUM_MULAI", nilai: null }]

    if (attempts.some((attempt) => attempt.exam.is_remedial)) return []
    const baseline = attempts.find((attempt) => attempt.exam_id !== source.id) ?? original
    if (baseline?.status !== "SELESAI" || baseline.nilai_akhir === null ||
      baseline.answers.length || baseline.nilai_akhir >= source.kkm) return []
    return [{ id: student.id, nama: student.nama_lengkap, kelas, status: baseline.status, nilai: baseline.nilai_akhir }]
  })
}
