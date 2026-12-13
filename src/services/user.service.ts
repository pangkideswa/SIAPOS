import "server-only"
import { hash } from "bcryptjs"
import { userRepository } from "@/repositories/user.repository"
import { toUser, toRole } from "@/lib/db-mappers"
import type { User, UserRole } from "@/types/auth"
import { prisma } from "@/lib/prisma"
import { AppError } from "@/lib/api-utils"
import { assertUniqueField } from "@/lib/duplicate-check"
import { canManageUserWithRole } from "@/auth/user-management-policy"

export interface UserFilters {
  role?: string
  search?: string
  page?: number
  per_page?: number
}

export interface CreateUserInput {
  name: string
  username?: string | null
  email: string
  password: string
  role: UserRole
  nip?: string | null
  nisn?: string | null
}

export interface UpdateUserInput {
  name?: string
  username?: string | null
  email?: string
  password?: string | null
  role?: UserRole
  nip?: string | null
  nisn?: string | null
}

export interface UserListResult {
  data: User[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export const userService = {
  async getAll(filters: UserFilters = {}): Promise<UserListResult> {
    const per_page = filters.per_page ?? 1000
    const page = filters.page ?? 1

    const where = {
      ...(filters.role ? { role: toRole(filters.role as UserRole) } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: "insensitive" as const } },
              { email: { contains: filters.search, mode: "insensitive" as const } },
              { username: { contains: filters.search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    }

    const [rows, total] = await Promise.all([
      userRepository.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (page - 1) * per_page,
        take: per_page,
      }),
      userRepository.count(where),
    ])

    return {
      data: rows.map(toUser),
      meta: {
        current_page: page,
        last_page: Math.max(1, Math.ceil(total / per_page)),
        per_page,
        total,
      },
    }
  },

  async getById(id: number): Promise<User | null> {
    const user = await userRepository.findById(id)
    return user ? toUser(user) : null
  },

  async create(data: CreateUserInput): Promise<User> {
    const hashed = await hash(data.password, 10)
    const roleEnum = toRole(data.role)
    const email = data.email.toLowerCase()
    
    const result = await prisma.$transaction(async (tx) => {
      await assertUniqueField((value) => tx.user.findUnique({ where: { username: value } }), data.username, "Username", undefined, "username")
      await assertUniqueField((value) => tx.user.findFirst({ where: { email: { equals: value, mode: "insensitive" } } }), email, "Email", undefined, "email")
      await assertUniqueField((value) => tx.user.findUnique({ where: { nip: value } }), data.nip, "NIP", undefined, "nip")
      await assertUniqueField((value) => tx.user.findUnique({ where: { nisn: value } }), data.nisn, "NISN", undefined, "nisn")

      const teacher = roleEnum === "GURU" && data.nip
        ? await tx.teacher.findUnique({ where: { nip: data.nip } })
        : null
      const student = roleEnum === "SISWA" && data.nisn
        ? await tx.student.findUnique({ where: { nisn: data.nisn } })
        : null

      if (teacher?.user_id != null) {
        const message = "NIP sudah tertaut ke akun guru"
        throw new AppError(message, 409, { nip: [message] })
      }
      if (student?.user_id != null) {
        const message = "NISN sudah tertaut ke akun siswa"
        throw new AppError(message, 409, { nisn: [message] })
      }
      if (roleEnum === "GURU") {
        await assertUniqueField(
          (value) => tx.teacher.findFirst({ where: { email: { equals: value, mode: "insensitive" }, id: { not: teacher?.id } } }),
          email,
          "Email pada data guru",
          undefined,
          "email"
        )
      }
      if (roleEnum === "SISWA" && !student) {
        await assertUniqueField((value) => tx.student.findUnique({ where: { nis: value } }), data.nisn, "Nomor ini sebagai NIS pada data siswa", undefined, "nisn")
      }

      const user = await tx.user.create({
        data: {
          name: data.name,
          username: data.username ?? null,
          email,
          password: hashed,
          role: roleEnum,
          nip: data.nip ?? null,
          nisn: data.nisn ?? null,
        }
      })

      if (teacher) {
        const { count } = await tx.teacher.updateMany({
          where: { id: teacher.id, nip: teacher.nip, user_id: null },
          data: { user_id: user.id },
        })
        if (!count) throw new AppError("Data guru berubah. Periksa NIP lalu coba lagi.", 409)
      } else if (student) {
        const { count } = await tx.student.updateMany({
          where: { id: student.id, nisn: student.nisn, user_id: null },
          data: { user_id: user.id },
        })
        if (!count) throw new AppError("Data siswa berubah. Periksa NISN lalu coba lagi.", 409)
      } else if (roleEnum === "GURU") {
        await tx.teacher.create({
          data: {
            user_id: user.id,
            nama_lengkap: user.name,
            email: user.email!,
            nip: user.nip || `TCH-${Date.now()}`,
          }
        })
      } else if (roleEnum === "SISWA") {
        await tx.student.create({
          data: {
            user_id: user.id,
            nama_lengkap: user.name,
            nis: user.nisn || `NIS-${Date.now()}`,
            nisn: user.nisn || `NISN-${Date.now()}`,
          }
        })
      }
      return user
    })
    
    return toUser(result)
  },

  async update(id: number, data: UpdateUserInput, actorRole: UserRole): Promise<User | null> {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id } })
      if (!existing) return null
      if (!canManageUserWithRole(actorRole, toUser(existing).role)) {
        throw new AppError("Anda tidak memiliki izin untuk mengelola pengguna ini", 403)
      }
      if (data.role && !canManageUserWithRole(actorRole, data.role)) {
        throw new AppError("Anda tidak memiliki izin untuk memberikan role ini", 403)
      }
      if (data.role && toRole(data.role) !== existing.role) {
        if (existing.role === "GURU" || existing.role === "SISWA" || toRole(data.role) === "GURU" || toRole(data.role) === "SISWA") {
          throw new AppError("Perubahan role yang melibatkan Guru atau Siswa tidak diizinkan. Silakan hapus akun dan buat ulang.", 400)
        }
      }

      const { count } = await tx.user.updateMany({
        where: {
          id,
          ...(actorRole === "super_admin" ? {} : { role: { not: "SUPER_ADMIN" } }),
        },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.username !== undefined ? { username: data.username } : {}),
          ...(data.email !== undefined ? { email: data.email.toLowerCase() } : {}),
          ...(data.role !== undefined ? { role: toRole(data.role) } : {}),
          ...(data.nip !== undefined ? { nip: data.nip } : {}),
          ...(data.nisn !== undefined ? { nisn: data.nisn } : {}),
          ...(data.password ? { password: await hash(data.password, 10) } : {}),
        },
      })
      if (!count) {
        throw new AppError("Anda tidak memiliki izin untuk mengelola pengguna ini", 403)
      }
      const user = await tx.user.findUnique({ where: { id } })
      if (!user) return null

      if (existing.role === "GURU") {
        await tx.teacher.updateMany({
          where: { user_id: id },
          data: {
            ...(data.name !== undefined ? { nama_lengkap: data.name } : {}),
            ...(data.email !== undefined ? { email: data.email.toLowerCase() } : {}),
            ...(data.nip !== undefined ? { nip: data.nip || undefined } : {}),
          }
        })
      } else if (existing.role === "SISWA") {
        await tx.student.updateMany({
          where: { user_id: id },
          data: {
            ...(data.name !== undefined ? { nama_lengkap: data.name } : {}),
            ...(data.nisn !== undefined ? { nisn: data.nisn || undefined, nis: data.nisn || undefined } : {}),
          }
        })
      }
      return user
    })

    return result ? toUser(result) : null
  },

  async remove(id: number, actorRole: UserRole): Promise<boolean> {
    const result = await prisma.user.deleteMany({
      where: {
        id,
        ...(actorRole === "super_admin" ? {} : { role: { not: "SUPER_ADMIN" } }),
      },
    })
    if (result.count > 0) return true

    const current = await userRepository.findById(id)
    if (!current) return false
    if (!canManageUserWithRole(actorRole, toUser(current).role)) {
      throw new AppError("Anda tidak memiliki izin untuk mengelola pengguna ini", 403)
    }
    return false
  },
}
