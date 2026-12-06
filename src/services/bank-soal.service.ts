import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import type { BankSoalStatus, QuestionDifficulty, QuestionType } from "@/generated/prisma/enums"

import { AppError } from "@/lib/api-utils"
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
  lampiran?: { url: string } | null
  guru_id?: number
  options?: {
    teks: string
    is_correct: boolean
  }[]
}

export type BankSoalUpdateInput = Partial<BankSoalCreateInput>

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

  async create(data: BankSoalCreateInput) {
    if (data.tingkat != null && !isQuestionGrade(data.tingkat)) {
      throw new AppError("Kelas soal harus X, XI, atau XII.", 400)
    }
    return await prisma.bankSoal.create({
      data: {
        kode_soal: data.kode_soal,
        mata_pelajaran: data.mata_pelajaran,
        tingkat: data.tingkat,
        pertanyaan: data.pertanyaan,
        tipe_soal: data.tipe_soal ?? "PILIHAN_GANDA",
        kesulitan: data.kesulitan ?? "SEDANG",
        status: data.status ?? "DRAFT",
        pembahasan: data.pembahasan,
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
