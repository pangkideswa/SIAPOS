import { prisma } from "@/lib/prisma"
import { AppError } from "@/lib/api-utils"
import { isChoiceQuestion, normalizeShortAnswer } from "@/lib/question-type"
import { calculateFinalExamScore } from "@/lib/cbt-scoring"
import { gradeLevel } from "@/lib/question-grade"
import type { Prisma } from "@/generated/prisma/client"
import type { ExamType, ExamStatus } from "@/generated/prisma/enums"

export type ExamCreateInput = {
  judul: string
  tipe?: ExamType
  paket_soal_id: number
  teaching_class_id?: number
  kelas?: string
  deskripsi?: string
  waktu_mulai?: Date
  waktu_selesai?: Date
  durasi_menit?: number
  kkm?: number
  percobaan_maksimal?: number
  acak_urutan_soal?: boolean
  acak_urutan_jawaban?: boolean
  tampilkan_nilai?: boolean
  bulatkan_nilai?: boolean
  token?: string | null
  status?: ExamStatus
}

export type ExamUpdateInput = Partial<ExamCreateInput>

function generateExamToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  let token = ""
  for (let i = 0; i < 6; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return token
}

function extractGradeLevel(kelasText: string): "X" | "XI" | "XII" | null {
  const normalized = kelasText.trim().toLowerCase()
  if (/\b(xii|12)\b/.test(normalized)) return "XII"
  if (/\b(xi|11)\b/.test(normalized)) return "XI"
  if (/\b(x|10)\b/.test(normalized)) return "X"
  return null
}

export function doesExamMatchStudentClass(
  examKelas: string | null | undefined,
  teachingClassKelas: string | null | undefined,
  studentKelas: string
): boolean {
  const rawTarget = (examKelas || teachingClassKelas || "").trim()
  if (!rawTarget) return true

  const target = rawTarget.toLowerCase().replace(/\s+/g, " ")
  if (["semua kelas", "semua", "all", "umum"].includes(target)) {
    return true
  }

  const student = (studentKelas || "").trim().toLowerCase().replace(/\s+/g, " ")
  if (!student) return false

  if (target === student) return true

  // Allow general grade-level targets (e.g. "Kelas XII", "XII", "12") to match any stream in that grade
  if (/^(kelas\s+)?(xii|12|xi|11|x|10)$/.test(target)) {
    const targetGrade = extractGradeLevel(target)
    const studentGrade = extractGradeLevel(student)
    return !!targetGrade && targetGrade === studentGrade
  }

  return false
}

export function examDeadline(exam: { durasi_menit: number | null; waktu_selesai: Date | null }, started: Date) {
  return Math.min(started.getTime() + (exam.durasi_menit || 60) * 60_000,
    exam.waktu_selesai?.getTime() ?? Infinity)
}

type AnswerInput = { bank_soal_id: number; selected_option_id?: number | string | null; selected_option_ids?: number[]; jawaban_esai?: string | null }

async function lockParticipant(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM "exam_participants" WHERE id = ${id} FOR UPDATE`
}

async function validateCbtPlan(data: ExamUpdateInput) {
  if (data.tipe !== "CBT") return
  if ((data.waktu_mulai && Number.isNaN(data.waktu_mulai.getTime()))
    || (data.waktu_selesai && Number.isNaN(data.waktu_selesai.getTime()))
    || (data.durasi_menit != null && (!Number.isSafeInteger(data.durasi_menit) || data.durasi_menit <= 0))) {
    throw new AppError("Waktu atau durasi ujian tidak valid.", 400)
  }
  if (data.waktu_mulai && data.waktu_selesai && data.waktu_mulai >= data.waktu_selesai) {
    throw new AppError("Waktu selesai harus setelah waktu mulai.", 400)
  }
  if (data.status !== "PUBLISH") return
  if (!data.waktu_mulai || !data.waktu_selesai || !data.durasi_menit) {
    throw new AppError("Isi jadwal dan durasi sebelum mempublikasikan CBT.", 400)
  }
  if (!data.teaching_class_id && !data.kelas?.trim()) {
    throw new AppError("Tentukan kelas peserta sebelum mempublikasikan CBT.", 400)
  }

  const paket = await prisma.paketSoal.findUnique({
    where: { id: data.paket_soal_id },
    select: { tingkat: true, mata_pelajaran: true, _count: { select: { items: true } } },
  })
  if (!paket?._count.items) throw new AppError("Paket ujian belum berisi soal.", 400)
  const teachingClass = data.teaching_class_id ? await prisma.teachingClass.findUnique({
    where: { id: data.teaching_class_id },
    select: { kelas: true, mata_pelajaran: true },
  }) : null
  const targetClass = data.kelas || teachingClass?.kelas
  if (!targetClass?.trim()) throw new AppError("Kelas peserta belum ditentukan.", 400)
  const targetGrade = extractGradeLevel(targetClass)
  const packageGrade = gradeLevel(paket.tingkat)
  if (packageGrade && targetGrade && packageGrade !== targetGrade) {
    throw new AppError("Kelas paket soal berbeda dari kelas ujian.", 400)
  }
  if (teachingClass?.mata_pelajaran && paket.mata_pelajaran.trim().toLowerCase()
    !== teachingClass.mata_pelajaran.trim().toLowerCase()) {
    throw new AppError("Mata pelajaran paket soal berbeda dari kelas mengajar.", 400)
  }
}

export const examService = {
  async getAll(teachingClassId?: number) {
    return await prisma.exam.findMany({
      where: teachingClassId ? { teaching_class_id: teachingClassId } : undefined,
      include: {
        paket_soal: {
          select: {
            judul: true,
            mata_pelajaran: true,
            guru: {
              select: { nama_lengkap: true }
            }
          }
        },
        teaching_class: {
          select: {
            kelas: true,
            mata_pelajaran: true,
            guru_nama: true,
            teacher: {
              select: { nama_lengkap: true }
            }
          }
        },
        _count: {
          select: { participants: true }
        }
      },
      orderBy: { created_at: "desc" },
    })
  },

  async getForStudent(kelas: string, tipe?: ExamType, studentId?: number) {
    const exams = await prisma.exam.findMany({
      where: {
        AND: [
          {
            OR: [
              { status: "PUBLISH" as const },
              { status: "SELESAI" as const },
            ],
          },
          ...(tipe ? [{ tipe }] : []),
        ],
      },
      include: {
        paket_soal: {
          select: {
            judul: true,
            mata_pelajaran: true,
            guru: {
              select: { nama_lengkap: true }
            },
            _count: { select: { items: true } }
          }
        },
        teaching_class: {
          select: {
            kelas: true,
            guru_nama: true,
            mata_pelajaran: true,
            teacher: {
              select: { nama_lengkap: true }
            }
          }
        },
        ...(studentId ? {
          participants: {
            where: { student_id: studentId },
            select: {
              id: true,
              status: true,
              nilai_akhir: true,
              waktu_mulai: true,
              waktu_selesai: true,
              violation_count: true
            }
          }
        } : {})
      },
      orderBy: { created_at: "desc" },
    })

    return exams.filter((exam) =>
      doesExamMatchStudentClass(exam.kelas, exam.teaching_class?.kelas, kelas)
    )
  },

  async getById(id: number) {
    return await prisma.exam.findUnique({
      where: { id },
      include: {
        paket_soal: {
          include: {
            guru: {
              select: { id: true, nama_lengkap: true }
            },
            items: {
              include: { bank_soal: { include: { options: true } } },
              orderBy: { nomor_urut: "asc" }
            }
          }
        },
        teaching_class: {
          select: {
            kelas: true,
            guru_nama: true,
            mata_pelajaran: true,
            teacher: {
              select: { nama_lengkap: true }
            }
          }
        }
      },
    })
  },

  async create(data: ExamCreateInput) {
    await validateCbtPlan(data)
    const isCbt = (data.tipe ?? "QUIZ") === "CBT"
    const token = data.token || (isCbt ? generateExamToken() : null)

    return await prisma.exam.create({
      data: {
        judul: data.judul,
        tipe: data.tipe ?? "QUIZ",
        paket_soal_id: data.paket_soal_id,
        teaching_class_id: data.teaching_class_id,
        kelas: data.kelas,
        deskripsi: data.deskripsi,
        waktu_mulai: data.waktu_mulai,
        waktu_selesai: data.waktu_selesai,
        durasi_menit: data.durasi_menit,
        kkm: data.kkm ?? 75,
        percobaan_maksimal: data.percobaan_maksimal ?? 1,
        acak_urutan_soal: data.acak_urutan_soal ?? false,
        acak_urutan_jawaban: data.acak_urutan_jawaban ?? false,
        tampilkan_nilai: data.tampilkan_nilai ?? false,
        bulatkan_nilai: data.bulatkan_nilai ?? false,
        token: token,
        status: data.status ?? "DRAFT",
      },
    })
  },

  async update(id: number, data: ExamUpdateInput) {
    const existing = await prisma.exam.findUniqueOrThrow({ where: { id } })
    if (data.paket_soal_id !== undefined && data.paket_soal_id !== existing.paket_soal_id
      && await prisma.examParticipant.count({ where: { exam_id: id, waktu_mulai: { not: null } } })) {
      throw new AppError("Paket ujian tidak dapat diganti setelah peserta mulai.", 409)
    }
    if (data.bulatkan_nilai !== undefined && data.bulatkan_nilai !== existing.bulatkan_nilai
      && await prisma.examParticipant.count({ where: { exam_id: id, waktu_mulai: { not: null } } })) {
      throw new AppError("Pembulatan nilai tidak dapat diubah setelah peserta mulai.", 409)
    }
    await validateCbtPlan({
      tipe: data.tipe ?? existing.tipe,
      paket_soal_id: data.paket_soal_id ?? existing.paket_soal_id,
      teaching_class_id: data.teaching_class_id ?? existing.teaching_class_id ?? undefined,
      kelas: data.kelas ?? existing.kelas ?? undefined,
      durasi_menit: data.durasi_menit ?? existing.durasi_menit ?? undefined,
      waktu_mulai: data.waktu_mulai ?? existing.waktu_mulai ?? undefined,
      waktu_selesai: data.waktu_selesai ?? existing.waktu_selesai ?? undefined,
      status: data.status ?? existing.status,
    })
    return await prisma.exam.update({
      where: { id },
      data: {
        judul: data.judul,
        tipe: data.tipe,
        paket_soal_id: data.paket_soal_id,
        teaching_class_id: data.teaching_class_id,
        kelas: data.kelas,
        deskripsi: data.deskripsi,
        waktu_mulai: data.waktu_mulai,
        waktu_selesai: data.waktu_selesai,
        durasi_menit: data.durasi_menit,
        kkm: data.kkm,
        percobaan_maksimal: data.percobaan_maksimal,
        acak_urutan_soal: data.acak_urutan_soal,
        acak_urutan_jawaban: data.acak_urutan_jawaban,
        tampilkan_nilai: data.tampilkan_nilai,
        bulatkan_nilai: data.bulatkan_nilai,
        token: data.token,
        status: data.status,
      },
    })
  },

  async delete(id: number) {
    if (await prisma.examParticipant.count({ where: { exam_id: id } })) {
      throw new AppError("Ujian yang sudah memiliki peserta tidak dapat dihapus.", 409)
    }
    return await prisma.exam.delete({
      where: { id },
    })
  },

  // Participant endpoints
  async enrollStudent(examId: number, studentId: number) {
    return prisma.examParticipant.createMany({
      data: { exam_id: examId, student_id: studentId },
      skipDuplicates: true,
    })
  },

  async getParticipant(examId: number, studentId: number) {
    return await prisma.examParticipant.findUnique({
      where: {
        exam_id_student_id: {
          exam_id: examId,
          student_id: studentId
        }
      },
      include: {
        answers: true
      }
    })
  },

  async startExam(participantId: number) {
    return prisma.examParticipant.updateMany({
      where: { id: participantId, status: "BELUM_MULAI" },
      data: { status: "MENGERJAKAN", waktu_mulai: new Date() },
    })
  },

  async submitExam(participantId: number) {
    return prisma.$transaction(async (tx) => {
      await lockParticipant(tx, participantId)
      const participant = await tx.examParticipant.findUniqueOrThrow({ where: { id: participantId } })
      if (participant.status === "SELESAI") return participant
      if (participant.status !== "MENGERJAKAN") throw new AppError("Sesi ujian tidak aktif.", 409)
      return gradeExam(tx, participantId)
    })
  },

  async recordStudentAnswers(
    participantId: number,
    studentId: number,
    action: "save" | "submit" | "violation",
    answers: AnswerInput[],
    instant: boolean,
  ) {
    const receivedAt = Date.now()
    return prisma.$transaction(async (tx) => {
      await lockParticipant(tx, participantId)
      const participant = await tx.examParticipant.findUnique({
        where: { id: participantId },
        include: { exam: { include: { paket_soal: { include: {
          items: { include: { bank_soal: { include: { options: true } } } },
        } } } } },
      })
      if (!participant || participant.student_id !== studentId) {
        throw new AppError("Sesi ujian tidak ditemukan.", 404)
      }
      if (participant.status === "SELESAI" && action === "submit") return studentResult(participant, participant.exam.tampilkan_nilai)
      if (participant.status !== "MENGERJAKAN" || !participant.waktu_mulai) {
        throw new AppError("Sesi ujian tidak aktif.", 409)
      }

      const expired = participant.exam.status !== "PUBLISH"
        || receivedAt >= examDeadline(participant.exam, participant.waktu_mulai)
      if (expired) {
        if (action === "submit") {
          return {
            ...studentResult(await gradeExam(tx, participantId), participant.exam.tampilkan_nilai),
            late: true,
          }
        }
        throw new AppError("Waktu ujian berakhir.", 409)
      }

      if (action === "violation") {
        const updated = await tx.examParticipant.update({
          where: { id: participantId }, data: { violation_count: { increment: 1 } },
        })
        if (!instant && updated.violation_count < 3) return studentResult(updated, false)
        await gradeExam(tx, participantId)
        const locked = await tx.examParticipant.update({
          where: { id: participantId },
          data: { status: "CURANG", catatan_guru: "Sesi dihentikan oleh pengawasan ujian." },
        })
        return studentResult(locked, false)
      }

      const questions = new Map(participant.exam.paket_soal.items.map(({ bank_soal }) => [bank_soal.id, bank_soal]))
      for (const answer of answers) {
        const question = questions.get(answer?.bank_soal_id)
        if (!question) throw new AppError("Soal tidak termasuk dalam paket ujian.", 400)
        const selected = answer.selected_option_id == null ? null : Number(answer.selected_option_id)
        const multiple = answer.selected_option_ids ?? []
        const text = answer.jawaban_esai ?? null
        const allowedOptions = new Set(question.options.map((option) => option.id))
        const validMultiple = Array.isArray(multiple) && new Set(multiple).size === multiple.length
          && multiple.every((option) => Number.isSafeInteger(option) && allowedOptions.has(option))
        if (!validMultiple || (isChoiceQuestion(question.tipe_soal) ? text !== null : text !== null && typeof text !== "string")
          || (question.tipe_soal !== "PILIHAN_GANDA_KOMPLEKS" && multiple.length > 0)
          || (selected !== null && (question.tipe_soal !== "PILIHAN_GANDA" || !allowedOptions.has(selected)))) {
          throw new AppError("Jawaban tidak sesuai jenis atau pilihan soal.", 400)
        }
        const identity = { participant_id: participantId, bank_soal_id: question.id }
        const data = { selected_option_id: selected, selected_option_ids: multiple, jawaban_esai: text }
        await tx.examAnswer.upsert({
          where: { participant_id_bank_soal_id: identity },
          update: data,
          create: { ...identity, ...data },
        })
      }
      return action === "submit"
        ? studentResult(await gradeExam(tx, participantId), participant.exam.tampilkan_nilai)
        : null
    }, { maxWait: 10_000, timeout: 15_000 })
  },
}

function studentResult(
  participant: { id: number; status: string; violation_count: number; nilai_akhir: number | null },
  showScore: boolean,
) {
  const { id, status, violation_count, nilai_akhir } = participant
  return { id, status, violation_count, nilai_akhir: showScore ? nilai_akhir : null }
}

async function gradeExam(tx: Prisma.TransactionClient, participantId: number) {
  const participant = await tx.examParticipant.findUnique({
    where: { id: participantId },
    include: {
      answers: true,
      exam: {
        include: {
          paket_soal: {
            include: {
              items: {
                include: {
                  bank_soal: {
                    include: {
                      options: true
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  })

  if (!participant) throw new Error("Participant not found")

  let totalScore = 0
  let maxPossibleScore = 0
  let pendingEssay = false

  const paketItems = participant.exam?.paket_soal?.items || []

  for (const item of paketItems) {
    maxPossibleScore += item.bobot

    const answer = participant.answers.find(a => a.bank_soal_id === item.bank_soal_id)
    if (answer) {
      let isCorrect: boolean | null = false
      let itemScore: number | null = 0

      const type = item.bank_soal.tipe_soal
      const keys = item.bank_soal.options.filter((option) => option.is_correct)
      const text = normalizeShortAnswer(answer.jawaban_esai ?? "")
      if (type === "PILIHAN_GANDA") {
        isCorrect = keys.length === 1 && keys[0].id === answer.selected_option_id
      } else if (type === "PILIHAN_GANDA_KOMPLEKS") {
        const selected = new Set(answer.selected_option_ids)
        isCorrect = keys.length > 0 && selected.size === keys.length && keys.every((key) => selected.has(key.id))
      } else if (type === "ISIAN_SINGKAT") {
        isCorrect = text.length > 0 && keys.some((key) => normalizeShortAnswer(key.teks) === text)
      } else if (text) {
        isCorrect = null
        pendingEssay = true
      }
      itemScore = isCorrect === null ? null : isCorrect ? item.bobot : 0

      // Update answer in DB
      await tx.examAnswer.update({
        where: { id: answer.id },
        data: {
          is_correct: isCorrect,
          nilai: itemScore
        }
      });

      if (itemScore && itemScore > 0) {
        totalScore += itemScore;
      }
    }
  }

  return await tx.examParticipant.update({
    where: { id: participantId },
    data: {
      status: "SELESAI",
      waktu_selesai: new Date(),
      nilai_akhir: pendingEssay ? null : calculateFinalExamScore(totalScore, maxPossibleScore, participant.exam.bulatkan_nilai)
    }
  });
}
