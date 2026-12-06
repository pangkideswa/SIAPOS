import "server-only"
import { AppError, NotFoundError } from "@/lib/api-utils"
import { prisma } from "@/lib/prisma"
import type { TahunAkademik, Prisma } from "@/generated/prisma/client"

export type TahunAkademikCreateData = Prisma.TahunAkademikUncheckedCreateInput
export type TahunAkademikUpdateData = Prisma.TahunAkademikUncheckedUpdateInput
export type TahunAkademikWhere = Prisma.TahunAkademikWhereInput
export type TahunAkademikFindManyArgs = Prisma.TahunAkademikFindManyArgs

export const tahunAkademikRepository = {
  async findAll(): Promise<TahunAkademik[]> {
    return prisma.tahunAkademik.findMany({
      orderBy: { nama: "desc" },
    })
  },

  async findById(id: number): Promise<TahunAkademik | null> {
    return prisma.tahunAkademik.findUnique({ where: { id } })
  },

  async findActive(): Promise<TahunAkademik | null> {
    return prisma.tahunAkademik.findFirst({ where: { is_active: true } })
  },

  async findFirst(where: TahunAkademikWhere): Promise<TahunAkademik | null> {
    return prisma.tahunAkademik.findFirst({ where })
  },

  async findMany(args: TahunAkademikFindManyArgs): Promise<TahunAkademik[]> {
    return prisma.tahunAkademik.findMany(args)
  },

  async count(where: TahunAkademikWhere): Promise<number> {
    return prisma.tahunAkademik.count({ where })
  },

  async create(data: TahunAkademikCreateData): Promise<TahunAkademik> {
    return prisma.tahunAkademik.create({ data })
  },

  async update(
    id: number,
    data: TahunAkademikUpdateData
  ): Promise<TahunAkademik | null> {
    return prisma.tahunAkademik.update({ where: { id }, data })
  },

  async delete(id: number): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "tahun_akademik" WHERE id = ${id} FOR UPDATE`
      const year = await tx.tahunAkademik.findUnique({
        where: { id },
        select: {
          nama: true,
          is_active: true,
          _count: { select: { students: true, teaching_classes: true, schedules: true, nilais: true } },
        },
      })
      if (!year) throw new NotFoundError("Tahun akademik tidak ditemukan.")
      if (year.is_active) throw new AppError("Tahun akademik aktif tidak dapat dihapus.", 409)

      if (Object.values(year._count).some(Boolean)) {
        throw new AppError("Tahun akademik masih digunakan dalam data sekolah dan tidak dapat dihapus.", 409)
      }

      const where = { tahun_ajaran: year.nama }
      const select = { id: true }
      const historicalReferences = await Promise.all([
        tx.student.findFirst({ where, select }),
        tx.teachingClass.findFirst({ where, select }),
        tx.schedule.findFirst({ where, select }),
        tx.nilai.findFirst({ where, select }),
        tx.attendanceSession.findFirst({ where, select }),
        tx.kalenderEvent.findFirst({ where, select }),
      ])
      if (historicalReferences.some(Boolean)) {
        throw new AppError("Tahun akademik masih digunakan dalam data sekolah dan tidak dapat dihapus.", 409)
      }

      await tx.tahunAkademik.delete({ where: { id } })
    })
  },
}
