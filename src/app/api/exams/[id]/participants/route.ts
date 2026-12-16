import "server-only"
import { NextRequest } from "next/server"
import { AppError, ok, apiError, parseWithSchema } from "@/lib/api-utils"
import { assertExamStaffAccess, requireApiUser } from "@/auth/api-authorization"
import { prisma } from "@/lib/prisma"
import { examService, finishExpiredCbts } from "@/services/exam.service"
import { ALL_EXAM_CLASSES } from "@/lib/exam-class"
import { z } from "zod"
import { eligibleFollowupStudents } from "@/services/exam-followup.service"
import { gradeLevel } from "@/lib/question-grade"
import { canAddFollowupParticipants } from "@/features/cbt/utils/can-add-followup-participants"
import type { Prisma } from "@/generated/prisma/client"

const addParticipantsSchema = z.object({
  action: z.literal("add_participants"),
  student_ids: z.array(z.number().int().positive().max(2_147_483_647)).min(1).max(1000),
})

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    if (isNaN(examId)) return apiError(new Error("ID ujian tidak valid"), 400)

    await finishExpiredCbts(examId)
    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        paket_soal: {
          include: {
            guru: { select: { nama_lengkap: true } },
            _count: { select: { items: true } }
          }
        },
        teaching_class: {
          include: {
            teacher: { select: { nama_lengkap: true } }
          }
        },
      },
    })

    if (!exam) return apiError(new Error("Exam tidak ditemukan"), 404)

    // 1. Get existing participants
    const existingParticipants = await prisma.examParticipant.findMany({
      where: { exam_id: examId },
      include: {
        student: {
          select: { id: true, nama_lengkap: true, nisn: true, nis: true, kelas: true },
        },
        answers: true,
      },
      orderBy: { student: { nama_lengkap: "asc" } },
    })

    // 2. If exam has a class target, fetch all active students in that class
    type RosterStudent = Prisma.StudentGetPayload<{
      select: { id: true; nama_lengkap: true; nisn: true; nis: true; kelas: true }
    }>
    let allClassStudents: RosterStudent[] = []
    const targetClass = exam.kelas || exam.teaching_class?.kelas

    if (targetClass && exam.susulan_dari_id === null) {
      allClassStudents = await prisma.student.findMany({
        where: {
          ...(targetClass === ALL_EXAM_CLASSES ? {} : { kelas: targetClass }),
          status: "Aktif",
        },
        select: { id: true, nama_lengkap: true, nisn: true, nis: true, kelas: true },
        orderBy: { nama_lengkap: "asc" },
      })
    }

    // 3. Merge roster: ensure all students in class appear, even if BELUM_MULAI
    const participantMap = new Map<number, (typeof existingParticipants)[number]>()
    existingParticipants.forEach((p) => {
      participantMap.set(p.student_id, p)
    })

    type VirtualParticipant = {
      id: null
      exam_id: number
      student_id: number
      student: RosterStudent
      status: "BELUM_MULAI"
      waktu_mulai: null
      waktu_selesai: null
      nilai_akhir: null
      violation_count: 0
      answers: never[]
      created_at: null
      updated_at: null
    }
    const mergedList: Array<(typeof existingParticipants)[number] | VirtualParticipant> = []

    // Add all students from class roster
    allClassStudents.forEach((st) => {
      const p = participantMap.get(st.id)
      if (p) {
        mergedList.push(p)
        participantMap.delete(st.id) // processed
      } else {
        // Virtual participant for student who has not started yet
        mergedList.push({
          id: null,
          exam_id: examId,
          student_id: st.id,
          student: st,
          status: "BELUM_MULAI",
          waktu_mulai: null,
          waktu_selesai: null,
          nilai_akhir: null,
          violation_count: 0,
          answers: [],
          created_at: null,
          updated_at: null,
        })
      }
    })

    // Any remaining participants (e.g. from different class or past enrollment)
    participantMap.forEach((p) => {
      mergedList.push(p)
    })

    return ok({
      exam,
      participants: mergedList,
      total_soal: exam.paket_soal?._count?.items || 0,
    }, "Data pengawasan ujian berhasil dimuat")
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    if (isNaN(examId)) return apiError(new Error("ID ujian tidak valid"), 400)

    const body = await request.json()
    const { action, participant_id, type } = body

    if (action === "remove_participant") {
      const { participant_id: participantId } = parseWithSchema(z.object({
        participant_id: z.number().int().positive().max(2_147_483_647),
      }), body)

      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "exams" WHERE id = ${examId} FOR UPDATE`
        const removed = await tx.examParticipant.deleteMany({
          where: {
            id: participantId,
            exam_id: examId,
            exam: { tipe: "CBT", susulan_dari_id: { not: null }, status: { in: ["DRAFT", "PUBLISH"] } },
            status: "BELUM_MULAI",
            waktu_mulai: null,
            waktu_selesai: null,
            nilai_akhir: null,
            answers: { none: {} },
          },
        })
        if (!removed.count) {
          throw new AppError("Peserta tidak dapat dihapus. Muat ulang daftar dan periksa status ujian serta peserta.", 409)
        }
      })
      return ok(null, "Peserta berhasil dihapus dari ujian.")
    }

    if (action === "add_participants") {
      const { student_ids } = parseWithSchema(addParticipantsSchema, body)
      const ids = [...new Set(student_ids)]
      await finishExpiredCbts(examId)

      const count = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "exams" WHERE id = ${examId} FOR UPDATE`
        await tx.$queryRaw`SELECT id FROM "exam_participants" WHERE exam_id = ${examId} ORDER BY id FOR UPDATE`
        const exam = await tx.exam.findUnique({
          where: { id: examId },
          select: {
            tipe: true, status: true, is_remedial: true, susulan_dari_id: true,
            paket_soal: { select: { tingkat: true } },
            participants: { select: { student_id: true, status: true } },
          },
        })
        if (!exam || exam.tipe !== "CBT" || exam.susulan_dari_id === null) {
          throw new AppError("Ujian CBT susulan atau remedial tidak ditemukan.", 404)
        }
        if (!canAddFollowupParticipants(exam.status, exam.participants.map(({ status }) => status))) {
          throw new AppError("Peserta hanya bisa ditambahkan sebelum ada siswa yang mulai mengerjakan.", 409)
        }

        const existingStudentIds = new Set(exam.participants.map(({ student_id }) => student_id))
        if (ids.some((studentId) => existingStudentIds.has(studentId))) {
          throw new AppError("Sebagian siswa sudah terdaftar sebagai peserta.", 409)
        }

        const source = await tx.exam.findUnique({
          where: { id: exam.susulan_dari_id },
          select: {
            id: true, kelas: true, kkm: true, susulan_dari_id: true,
            teaching_class: { select: { kelas: true } },
          },
        })
        if (!source || source.susulan_dari_id !== null) {
          throw new AppError("CBT asal untuk ujian susulan tidak ditemukan.", 404)
        }

        const students = await eligibleFollowupStudents(source, ids, exam.is_remedial, tx)
        if (students.length !== ids.length) {
          throw new AppError(exam.is_remedial
            ? "Sebagian siswa sudah dijadwalkan atau tidak memenuhi syarat remedial."
            : "Sebagian siswa tidak memenuhi cakupan CBT asal.", 400)
        }
        const packageGrade = gradeLevel(exam.paket_soal.tingkat)
        if (packageGrade && students.some((student) => gradeLevel(student.kelas) !== packageGrade)) {
          throw new AppError("Tingkat paket soal tidak sesuai dengan kelas peserta.", 400)
        }

        await tx.examParticipant.createMany({
          data: ids.map((student_id) => ({ exam_id: examId, student_id })),
        })
        return ids.length
      })

      return ok({ count }, `${count} siswa berhasil ditambahkan sebagai peserta.`)
    }

    // 1. Force Submit a specific student
    if (action === "force_submit") {
      if (!participant_id) {
        return apiError(new Error("ID peserta wajib disertakan"), 400)
      }
      const participant = await prisma.examParticipant.findFirst({ where: { id: participant_id, exam_id: examId } })
      if (!participant) return apiError(new Error("Peserta tidak ditemukan."), 404)
      const result = await examService.submitExam(participant_id)
      return ok(result, "Ujian siswa berhasil diselesaikan secara paksa")
    }

    // 2. Force Submit ALL students who are still MENGERJAKAN
    if (action === "force_submit_all") {
      const activeParticipants = await prisma.examParticipant.findMany({
        where: {
          exam_id: examId,
          status: "MENGERJAKAN",
        },
        select: { id: true },
      })

      let completed = 0
      for (const p of activeParticipants) {
        try {
          await examService.submitExam(p.id)
          completed++
        } catch (e) {
          console.error(`Gagal force submit peserta ${p.id}:`, e)
        }
      }

      return ok(
        { count: completed },
        `${completed} siswa berhasil diselesaikan secara serentak`
      )
    }

    // 3. Reset Sesi Siswa (Unblock / Restart)
    if (action === "reset") {
      if (!participant_id) {
        return apiError(new Error("ID peserta wajib disertakan"), 400)
      }

      const existing = await prisma.examParticipant.findFirst({
        where: { id: participant_id, exam_id: examId },
      })
      if (!existing) return apiError(new Error("Peserta tidak ditemukan"), 404)

      if (type === "restart") {
        // Complete restart: remove answers and set to BELUM_MULAI
        const updated = await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "exam_participants" WHERE id = ${existing.id} FOR UPDATE`
          await tx.examAnswer.deleteMany({
            where: { participant_id },
          })

          return tx.examParticipant.update({
            where: { id: participant_id },
            data: {
              status: "BELUM_MULAI",
              waktu_mulai: null,
              waktu_selesai: null,
              nilai_akhir: null,
              violation_count: 0,
              catatan_guru: "Ujian di-reset ulang total oleh guru/pengawas.",
            },
          })
        })
        return ok(updated, "Sesi ujian siswa berhasil di-reset ulang dari awal")
      } else {
        if (existing.status !== "CURANG") return apiError(new Error("Sesi tidak sedang dikunci."), 409)
        // Unlock only: clear violations and allow student to continue
        const updated = await prisma.examParticipant.update({
          where: { id: participant_id },
          data: {
            status: "MENGERJAKAN",
            violation_count: 0,
            catatan_guru: "Kunci ujian dibuka kembali oleh pengawas.",
          },
        })
        return ok(updated, "Kunci ujian siswa berhasil dibuka. Siswa dapat melanjutkan.")
      }
    }

    return apiError(new Error("Aksi tidak dikenali"), 400)
  } catch (error) {
    return apiError(error)
  }
}
