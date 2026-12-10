import "server-only"
import { compare, hash } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { AppError } from "@/lib/api-utils"

const schoolSelect = {
  id: true, name: true, package: true, starts_on: true, ends_on: true,
  first_admin: { select: { name: true, email: true } },
} as const

export const schoolService = {
  async list() {
    const schools = await prisma.school.findMany({ select: schoolSelect, orderBy: { name: "asc" } })
    return schools.map(({ starts_on, ends_on, ...school }) => ({
      ...school,
      start: starts_on?.toISOString().slice(0, 10) ?? "",
      end: ends_on?.toISOString().slice(0, 10) ?? "",
    }))
  },

  async save(input: { id?: string; name: string; package: "POS" | "CBT" | "ALL_IN_ONE" | null; start: string; end: string }) {
    const data = {
      name: input.name,
      name_key: input.name.normalize("NFKC").toLowerCase(),
      package: input.package,
      starts_on: input.start ? new Date(input.start + "T00:00:00Z") : null,
      ends_on: input.end ? new Date(input.end + "T00:00:00Z") : null,
    }
    return input.id
      ? prisma.school.update({ where: { id: input.id }, data, select: { id: true } })
      : prisma.school.create({ data, select: { id: true } })
  },

  async createFirstAdmin(input: { schoolId: string; name: string; email: string; password: string }) {
    if (Buffer.byteLength(input.password, "utf8") > 72) throw new AppError("Kata sandi maksimal 72 byte.", 422)
    const password_hash = await hash(input.password, 12)
    return prisma.schoolAdmin.create({
      data: { school_id: input.schoolId, name: input.name, email: input.email, password_hash },
      select: { id: true },
    })
  },

  async authenticate(email: string, password: string) {
    const admin = await prisma.schoolAdmin.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, name: true, email: true, password_hash: true },
    })
    if (!admin || Buffer.byteLength(password, "utf8") > 72 || !(await compare(password, admin.password_hash))) return null
    return { id: admin.id, name: admin.name, email: admin.email, role: "school_admin" }
  },

  async getForAdmin(adminId: string) {
    const admin = await prisma.schoolAdmin.findUnique({
      where: { id: adminId },
      select: { school: { select: schoolSelect } },
    })
    return admin?.school ?? null
  },

  getForPlatform(schoolId: string) {
    return prisma.school.findUnique({ where: { id: schoolId }, select: schoolSelect })
  },
}
