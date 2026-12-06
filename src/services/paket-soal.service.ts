import { prisma } from "@/lib/prisma"
import type { BankSoalStatus } from "@/generated/prisma/enums"
import { distributeProportionalWeights } from "@/lib/cbt-scoring"

export type PaketSoalCreateInput = {
  kode_paket: string
  judul: string
  deskripsi?: string
  mata_pelajaran: string
  tingkat?: string | null
  durasi_menit: number
  status?: BankSoalStatus
  guru_id?: number
  items?: {
    bank_soal_id: number
    bobot: number
    nomor_urut: number
  }[]
}

export type PaketSoalUpdateInput = Partial<PaketSoalCreateInput>

import type { Prisma } from "@/generated/prisma/client"
import { AppError } from "@/lib/api-utils"
import { isQuestionGrade, questionMatchesPackage } from "@/lib/question-grade"

async function validatePackageQuestions(
  tx: Prisma.TransactionClient,
  items: NonNullable<PaketSoalCreateInput["items"]>,
  grade: string | null | undefined,
  subject: string,
  retainedIds = new Set<number>(),
  existingGrade?: string | null,
) {
  if (grade != null && grade !== existingGrade && !isQuestionGrade(grade)) throw new AppError("Kelas paket tidak valid.", 400)
  const ids = items.map((item) => item.bank_soal_id)
  const questions = await tx.bankSoal.findMany({
    where: { id: { in: ids } },
    select: { id: true, mata_pelajaran: true, tingkat: true, tipe_soal: true },
  })
  if (questions.length !== ids.length || questions.some((question) => (
    !retainedIds.has(question.id) && !questionMatchesPackage(question, grade, subject)
  ))) {
    throw new AppError("Soal harus unik serta sesuai kelas dan mata pelajaran paket.", 400)
  }
  return questions
}

export const paketSoalService = {
  async getAll(guruId?: number) {
    return await prisma.paketSoal.findMany({
      where: guruId ? { guru_id: guruId } : undefined,
      include: {
        _count: {
          select: { items: true }
        },
        guru: {
          select: { nama_lengkap: true }
        }
      },
      orderBy: { created_at: "desc" },
    })
  },

  async getById(id: number) {
    return await prisma.paketSoal.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            bank_soal: {
              include: {
                options: true,
              },
            },
          },
          orderBy: { nomor_urut: "asc" }
        },
        guru: {
          select: { nama_lengkap: true }
        }
      },
    })
  },

  async create(data: PaketSoalCreateInput) {
    return prisma.$transaction(async (tx) => {
      let itemsToCreate = data.items
      const bankRecords = await validatePackageQuestions(tx, itemsToCreate ?? [], data.tingkat, data.mata_pelajaran)
      if (itemsToCreate && itemsToCreate.length > 0) {
        const allDefault = itemsToCreate.every(i => i.bobot === 1 || i.bobot === 0)
        if (allDefault && itemsToCreate.length !== 100) {
          const mapType = new Map(bankRecords.map(b => [b.id, b.tipe_soal]))
          const withTypes = itemsToCreate.map(i => ({
            bank_soal_id: i.bank_soal_id,
            tipe_soal: mapType.get(i.bank_soal_id) || "PILIHAN_GANDA",
            nomor_urut: i.nomor_urut
          }))
          itemsToCreate = distributeProportionalWeights(withTypes, 100)
        }
      }

      return await tx.paketSoal.create({
        data: {
          kode_paket: data.kode_paket,
          judul: data.judul,
          deskripsi: data.deskripsi,
          mata_pelajaran: data.mata_pelajaran,
          tingkat: data.tingkat ?? null,
          durasi_menit: data.durasi_menit,
          status: data.status ?? "DRAFT",
          guru_id: data.guru_id,
          items: itemsToCreate ? {
            create: itemsToCreate.map(({ bank_soal_id, bobot, nomor_urut }) => ({ bank_soal_id, bobot, nomor_urut })),
          } : undefined,
        },
        include: {
          items: true,
        }
      })
    })
  },

  async update(id: number, data: PaketSoalUpdateInput) {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.paketSoal.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      })
      const grade = data.tingkat === undefined ? existing.tingkat : data.tingkat
      const subject = data.mata_pelajaran ?? existing.mata_pelajaran
      const contextChanged = grade !== existing.tingkat || subject !== existing.mata_pelajaran
      if (data.items || contextChanged) {
        const retainedIds = new Set(contextChanged ? [] : existing.items.map((item) => item.bank_soal_id))
        await validatePackageQuestions(tx, data.items ?? existing.items, grade, subject, retainedIds, existing.tingkat)
      }
      if (data.items) {
        const nextItems = data.items
        const previous = new Map(existing.items.map((item) => [item.bank_soal_id, item]))
        const itemsChanged = nextItems.length !== previous.size || nextItems.some((item) => {
          const old = previous.get(item.bank_soal_id)
          return !old || old.bobot !== item.bobot || old.nomor_urut !== item.nomor_urut
        })
        if (itemsChanged && await tx.exam.count({
          where: { paket_soal_id: id, status: { in: ["PUBLISH", "SELESAI"] } },
        })) {
          throw new AppError("Paket dipakai ujian yang sudah dipublikasikan.", 409)
        }

        await tx.paketSoalItem.deleteMany({
          where: { paket_soal_id: id }
        });
      }

      return await tx.paketSoal.update({
        where: { id },
        data: {
          kode_paket: data.kode_paket,
          judul: data.judul,
          deskripsi: data.deskripsi,
          mata_pelajaran: data.mata_pelajaran,
          tingkat: data.tingkat !== undefined ? data.tingkat : undefined,
          durasi_menit: data.durasi_menit,
          status: data.status,
          guru_id: data.guru_id,
          items: data.items ? {
            create: data.items.map(({ bank_soal_id, bobot, nomor_urut }) => ({ bank_soal_id, bobot, nomor_urut })),
          } : undefined,
        },
        include: {
          items: true,
        }
      })
    })
  },

  async delete(id: number) {
    return await prisma.paketSoal.delete({
      where: { id },
    })
  },
}
