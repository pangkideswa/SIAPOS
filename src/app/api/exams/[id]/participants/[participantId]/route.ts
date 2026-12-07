import "server-only"
import { calculateFinalExamScore, getRubricScores } from "@/lib/cbt-scoring"
import { NextRequest } from "next/server"
import { ok, apiError } from "@/lib/api-utils"
import { assertExamStaffAccess, requireApiUser } from "@/auth/api-authorization"
import { prisma } from "@/lib/prisma"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; participantId: string }> }
) {
  try {
    const { id, participantId } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    const pId = Number(participantId)

    if (isNaN(examId) || isNaN(pId)) {
      return apiError(new Error("ID tidak valid"), 400)
    }

    const participant = await prisma.examParticipant.findUnique({
      where: { id: pId },
      include: {
        student: {
          include: { user: true },
        },
        answers: {
          include: {
            bank_soal: {
              include: { options: true },
            },
          },
        },
        exam: {
          include: {
            paket_soal: {
              include: {
                items: {
                  include: {
                    bank_soal: {
                      include: { options: true },
                    },
                  },
                  orderBy: { nomor_urut: "asc" },
                },
              },
            },
          },
        },
      },
    })

    if (!participant || participant.exam_id !== examId) {
      return apiError(new Error("Lembar ujian peserta tidak ditemukan"), 404)
    }

    // Map each item in the exam's paket_soal with the student's answer
    const items = participant.exam?.paket_soal?.items || []
    const mappedQuestions = items.map((item, idx) => {
      const studentAns = participant.answers.find((a) => a.bank_soal_id === item.bank_soal_id)
      const selectedOpt = item.bank_soal.options.find((o) => o.id === studentAns?.selected_option_id)
      const correctOpt = item.bank_soal.options.find((o) => o.is_correct)

      return {
        number: idx + 1,
        bank_soal_id: item.bank_soal.id,
        pertanyaan: item.bank_soal.pertanyaan,
        tipe_soal: item.bank_soal.tipe_soal,
        bobot: item.bobot,
        pembahasan: item.bank_soal.pembahasan,
        rubrik: item.bank_soal.rubrik,
        options: item.bank_soal.options,
        correct_option: correctOpt,
        answer: studentAns
          ? {
              id: studentAns.id,
              selected_option_id: studentAns.selected_option_id,
              selected_option_ids: studentAns.selected_option_ids,
              selected_option_teks: selectedOpt?.teks || null,
              jawaban_esai: studentAns.jawaban_esai,
              is_correct: studentAns.is_correct,
              nilai: studentAns.nilai,
            }
          : null,
      }
    })

    return ok({
      participant: {
        id: participant.id,
        student_id: participant.student_id,
        nama_lengkap: participant.student?.nama_lengkap || participant.student?.user?.name,
        nisn: participant.student?.nisn || participant.student?.nis,
        kelas: participant.student?.kelas,
        status: participant.status,
        waktu_mulai: participant.waktu_mulai,
        waktu_selesai: participant.waktu_selesai,
        nilai_akhir: participant.nilai_akhir,
        violation_count: participant.violation_count,
        catatan_guru: participant.catatan_guru,
      },
      exam: {
        id: participant.exam.id,
        judul: participant.exam.judul,
        kkm: participant.exam.kkm,
        durasi_menit: participant.exam.durasi_menit,
      },
      questions: mappedQuestions,
    }, "Lembar jawaban peserta berhasil dimuat")
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; participantId: string }> }
) {
  try {
    const { id, participantId } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    const pId = Number(participantId)

    if (isNaN(examId) || isNaN(pId)) {
      return apiError(new Error("ID tidak valid"), 400)
    }

    const body = await request.json()
    const { grades, catatan_guru } = body

    if (!grades || !Array.isArray(grades)) {
      return apiError(new Error("Format penilaian tidak valid"), 400)
    }

    const participant = await prisma.examParticipant.findUnique({
      where: { id: pId },
      include: {
        exam: {
          include: {
            paket_soal: {
              include: { items: { include: { bank_soal: { select: { tipe_soal: true, rubrik: true } } } } },
            },
          },
        },
        answers: true,
      },
    })

    if (!participant || participant.exam_id !== examId) {
      return apiError(new Error("Peserta tidak ditemukan"), 404)
    }

    if (participant.status !== "SELESAI" && participant.status !== "CURANG") {
      return apiError(new Error("Peserta belum menyelesaikan ujian."), 409)
    }
    const paketItems = participant.exam.paket_soal.items
    const itemsByQuestion = new Map(paketItems.map((item) => [item.bank_soal_id, item]))
    const eligibleAnswers = new Map(participant.answers.flatMap((answer) => {
      const item = itemsByQuestion.get(answer.bank_soal_id)
      return item?.bank_soal.tipe_soal === "ESAI" && answer.jawaban_esai?.trim()
        ? [[answer.id, item] as const] : []
    }))
    const updates = new Map<number, number>()
    for (const grade of grades) {
      const item = eligibleAnswers.get(grade?.answer_id)
      const scores = item ? getRubricScores(item.bank_soal.rubrik, item.bobot) : []
      if (!item || !Number.isFinite(grade.nilai) || grade.nilai < 0 || grade.nilai > item.bobot
        || (scores.length > 0 && !scores.includes(grade.nilai))
        || updates.has(grade.answer_id)) {
        return apiError(new Error("Nilai esai tidak valid untuk peserta ini."), 400)
      }
      updates.set(grade.answer_id, grade.nilai)
    }

    const updatedParticipant = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "exam_participants" WHERE id = ${pId} FOR UPDATE`
      for (const [answerId, score] of updates) {
        await tx.examAnswer.update({
          where: { id: answerId, participant_id: pId },
          data: { nilai: score, is_correct: score > 0 },
        })
      }

      const freshAnswers = await tx.examAnswer.findMany({ where: { participant_id: pId } })
      const pending = freshAnswers.some((answer) => eligibleAnswers.has(answer.id) && answer.nilai === null)
      const maxPossible = paketItems.reduce((total, item) => total + item.bobot, 0)
      const totalScore = freshAnswers.reduce((total, answer) =>
        total + (itemsByQuestion.has(answer.bank_soal_id) ? answer.nilai ?? 0 : 0), 0)
      const finalScore = pending ? null : calculateFinalExamScore(totalScore, maxPossible, participant.exam.bulatkan_nilai)
      return tx.examParticipant.update({
        where: { id: pId },
        data: { nilai_akhir: finalScore, catatan_guru },
      })
    })

    return ok({
      participant: updatedParticipant,
      nilai_akhir: updatedParticipant.nilai_akhir,
    }, "Penilaian berhasil disimpan dan nilai akhir berhasil diperbarui")
  } catch (error) {
    return apiError(error)
  }
}

