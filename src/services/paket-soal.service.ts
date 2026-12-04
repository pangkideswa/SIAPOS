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
    let itemsToCreate = data.items
    if (itemsToCreate && itemsToCreate.length > 0) {
      const allDefault = itemsToCreate.every(i => i.bobot === 1 || i.bobot === 0)
      if (allDefault && itemsToCreate.length !== 100) {
        const bankIds = itemsToCreate.map(i => i.bank_soal_id)
        const bankRecords = await prisma.bankSoal.findMany({
          where: { id: { in: bankIds } },
          select: { id: true, tipe_soal: true }
        })
        const mapType = new Map(bankRecords.map(b => [b.id, b.tipe_soal]))
        const withTypes = itemsToCreate.map(i => ({
          bank_soal_id: i.bank_soal_id,
          tipe_soal: mapType.get(i.bank_soal_id) || "PILIHAN_GANDA",
          nomor_urut: i.nomor_urut
        }))
        itemsToCreate = distributeProportionalWeights(withTypes, 100)
      }
    }

    return await prisma.paketSoal.create({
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
          create: itemsToCreate,
        } : undefined,
      },
      include: {
        items: true,
      }
    })
  },

  async update(id: number, data: PaketSoalUpdateInput) {
    return await prisma.$transaction(async (tx) => {
      if (data.items) {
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
            create: data.items,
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
