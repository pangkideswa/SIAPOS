import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import type { BankSoalStatus, QuestionDifficulty, QuestionType } from "@/generated/prisma/enums"

import { AppError } from "@/lib/api-utils"
import { isChoiceQuestion } from "@/lib/question-type"
import { isQuestionGrade } from "@/lib/question-grade"

export type BankSoalCreateInput = {
  kode_soal: string
  mata_pelajaran: string
  tingkat?: string | null
  pertanyaan: string
  tipe_soal?: QuestionType
  kesulitan?: QuestionDifficulty
  status?: BankSoalStatus
  pembahasan?: string
  rubrik?: string | null
  bobot_default?: number | null
  lampiran?: { url: string } | null
  guru_id?: number
  options?: {
    teks: string
    is_correct: boolean
  }[]
}

export type BankSoalUpdateInput = Partial<BankSoalCreateInput>

function validateScoring(data: BankSoalUpdateInput) {
  if (data.bobot_default != null && (!Number.isFinite(data.bobot_default) || data.bobot_default <= 0)) {
    throw new AppError("Bobot soal harus lebih besar dari nol.", 400)
  }
  if (!data.tipe_soal || !data.options) return
  const correct = data.options.filter((option) => option.is_correct && option.teks.trim()).length
  if ((data.tipe_soal === "PILIHAN_GANDA" && correct !== 1)
    || (data.tipe_soal === "PILIHAN_GANDA_KOMPLEKS" && correct < 2)
    || (isChoiceQuestion(data.tipe_soal) && data.options.length < 2)
    || (data.tipe_soal === "ISIAN_SINGKAT" && correct < 1)) {
    throw new AppError("Pilihan atau kunci jawaban tidak sesuai dengan tipe soal.", 400)
  }
}

export const bankSoalService = {
  async getAll(guruId?: number) {
    return await prisma.bankSoal.findMany({
      where: guruId ? { guru_id: guruId } : undefined,
      include: {
        options: { orderBy: { id: "asc" } },
        guru: {
          select: { nama_lengkap: true }
        }
      },
      orderBy: { created_at: "desc" },
    })
  },

  async getById(id: number) {
    return await prisma.bankSoal.findUnique({
      where: { id },
      include: {
        options: { orderBy: { id: "asc" } },
        guru: {
          select: { nama_lengkap: true }
        }
      },
    })
  },

  async create(data: BankSoalCreateInput, db: Prisma.TransactionClient = prisma) {
    if (data.tingkat != null && !isQuestionGrade(data.tingkat)) {
      throw new AppError("Kelas soal harus X, XI, atau XII.", 400)
    }
    validateScoring({ ...data, tipe_soal: data.tipe_soal ?? "PILIHAN_GANDA", options: data.options ?? [] })
    return await db.bankSoal.create({
      data: {
        kode_soal: data.kode_soal,
        mata_pelajaran: data.mata_pelajaran,
        tingkat: data.tingkat,
        pertanyaan: data.pertanyaan,
        tipe_soal: data.tipe_soal ?? "PILIHAN_GANDA",
        kesulitan: data.kesulitan ?? "SEDANG",
        status: data.status ?? "DRAFT",
        pembahasan: data.pembahasan,
        rubrik: data.rubrik,
        bobot_default: data.bobot_default,
        lampiran: data.lampiran ? data.lampiran : data.lampiran === null ? Prisma.DbNull : undefined,
        guru_id: data.guru_id,
        options: data.options ? {
          create: data.options,
        } : undefined,
      },
      include: {
        options: { orderBy: { id: "asc" } },
      }
    })
  },

  async update(id: number, data: BankSoalUpdateInput) {
    if (data.tingkat != null && !isQuestionGrade(data.tingkat)) {
      throw new AppError("Kelas soal harus X, XI, atau XII.", 400)
    }
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.bankSoal.findUniqueOrThrow({
        where: { id },
        include: { options: { orderBy: { id: "asc" } } },
      })
      if (data.options || data.tipe_soal || data.bobot_default !== undefined) {
        validateScoring({ ...data, tipe_soal: data.tipe_soal ?? existing.tipe_soal, options: data.options ?? existing.options })
      }
      const optionsChanged = data.options?.length !== undefined && (
        data.options.length !== existing.options.length || data.options.some((option, index) => (
          option.teks !== existing.options[index]?.teks || option.is_correct !== existing.options[index]?.is_correct
        ))
      )
      const contentChanged = optionsChanged || (data.pertanyaan !== undefined && data.pertanyaan !== existing.pertanyaan)
        || (data.tipe_soal !== undefined && data.tipe_soal !== existing.tipe_soal)
        || (data.lampiran !== undefined && (data.lampiran?.url ?? null)
          !== ((existing.lampiran as { url?: string } | null)?.url ?? null))
      if (contentChanged && await tx.paketSoalItem.count({
        where: { bank_soal_id: id, paket_soal: { exams: { some: { status: { in: ["PUBLISH", "SELESAI"] } } } } },
      })) {
        throw new AppError("Soal dipakai ujian yang sudah dipublikasikan. Buat salinan untuk mengubah isi.", 409)
      }
      if (optionsChanged) {
        await tx.questionOption.deleteMany({ where: { bank_soal_id: id } })
      }

      return await tx.bankSoal.update({
        where: { id },
        data: {
          kode_soal: data.kode_soal,
          mata_pelajaran: data.mata_pelajaran,
          tingkat: data.tingkat,
          pertanyaan: data.pertanyaan,
          tipe_soal: data.tipe_soal,
          kesulitan: data.kesulitan,
          status: data.status,
          pembahasan: data.pembahasan,
          rubrik: data.rubrik,
          bobot_default: data.bobot_default,
          lampiran: data.lampiran !== undefined ? (data.lampiran ? data.lampiran : Prisma.DbNull) : undefined,
          guru_id: data.guru_id,
          options: optionsChanged ? {
            create: data.options,
          } : undefined,
        },
        include: {
          options: { orderBy: { id: "asc" } },
        }
      })
    })
  },

  async delete(id: number) {
    return await prisma.bankSoal.delete({
      where: { id, paket_items: { none: {} }, answers: { none: {} } },
    })
  },

  async bulkDelete(ids: number[], teacherId?: number) {
    return await prisma.bankSoal.deleteMany({
      where: {
        id: { in: ids },
        guru_id: teacherId,
        paket_items: { none: {} },
        answers: { none: {} }
      }
    })
  },
}
