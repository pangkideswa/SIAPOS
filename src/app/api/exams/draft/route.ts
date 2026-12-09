import "server-only"
import { z } from "zod"
import { AppError, apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { examWhereForTeacher, isAdmin, requireApiUser } from "@/auth/api-authorization"
import { Prisma } from "@/generated/prisma/client"
import { examDeadline } from "@/lib/exam-datetime"
import { prisma } from "@/lib/prisma"

const schema = z.object({
  resource: z.enum(["package", "cbt"]),
  ids: z.array(z.number().int().positive().max(2_147_483_647)).min(1).max(500),
})

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const input = parseWithSchema(schema, await request.json())
    const ids = [...new Set(input.ids)]
    const examScope = input.resource === "cbt" ? await examWhereForTeacher(user) : {}
    const teacher = input.resource === "package" && !isAdmin(user)
      ? await prisma.teacher.findUnique({ where: { user_id: user.id }, select: { id: true } })
      : null
    if (input.resource === "package" && !isAdmin(user) && !teacher) {
      throw new AppError("Profil guru tidak ditemukan.", 403)
    }

    const count = await prisma.$transaction(async (tx) => {
      const now = new Date()
      if (input.resource === "package") {
        const where = { id: { in: ids }, ...(teacher ? { guru_id: teacher.id } : {}) }
        const packages = await tx.paketSoal.findMany({
          where,
          select: {
            id: true,
            exams: { where: { status: "PUBLISH" }, select: {
              tipe: true, durasi_menit: true, waktu_mulai: true, waktu_selesai: true,
            } },
          },
        })
        if (packages.length !== ids.length) throw new AppError("Sebagian paket tidak ditemukan atau tidak dapat diubah.", 403)
        if (packages.some((item) => item.exams.some((exam) =>
          exam.tipe === "CBT" && exam.waktu_mulai
            ? examDeadline(exam, exam.waktu_mulai) > +now
            : !exam.waktu_selesai || exam.waktu_selesai > now
        ))) {
          throw new AppError("Pilihan memuat paket yang masih dipakai ujian terbit dan belum berakhir.", 409)
        }
        return (await tx.paketSoal.updateMany({
          where: { ...where, status: { not: "DRAFT" } }, data: { status: "DRAFT" },
        })).count
      }

      const where = { id: { in: ids }, tipe: "CBT" as const, ...examScope }
      const exams = await tx.exam.findMany({
        where,
        select: { status: true, tipe: true, durasi_menit: true, waktu_mulai: true, waktu_selesai: true },
      })
      if (exams.length !== ids.length) throw new AppError("Sebagian CBT tidak ditemukan atau tidak dapat diubah.", 403)
      if (exams.some((exam) => exam.status === "PUBLISH" && (!exam.waktu_mulai
        || (exam.waktu_mulai <= now && examDeadline(exam, exam.waktu_mulai) > +now)))) {
        throw new AppError("Pilihan memuat CBT yang sedang berlangsung.", 409)
      }
      return (await tx.exam.updateMany({
        where: { ...where, status: { not: "DRAFT" } }, data: { status: "DRAFT" },
      })).count
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    return ok({ count }, `${count} item diubah ke Draft.`)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return apiError(new AppError("Data berubah saat diproses. Muat ulang lalu coba lagi.", 409))
    }
    return apiError(error)
  }
}
