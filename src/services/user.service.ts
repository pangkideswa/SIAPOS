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
  role_definition_id?: number
  nip?: string | null
  nisn?: string | null
}

export interface UpdateUserInput {
  name?: string
  username?: string | null
  email?: string
  password?: string | null
  role?: UserRole
  role_definition_id?: number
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

  async create(data: CreateUserInput, actorRole: UserRole): Promise<User> {
    const hashed = await hash(data.password, 10)
    const selectedRole = await prisma.roleDefinition.findFirst({ where: data.role_definition_id
      ? { id: data.role_definition_id }
      : { key: data.role } })
    if (!selectedRole) throw new AppError("Role pengguna tidak tersedia", 422)
    if (selectedRole.base_role === "SUPER_ADMIN" && actorRole !== "super_admin") throw new AppError("Anda tidak boleh menetapkan super admin", 403)
    if (!selectedRole.is_builtin && actorRole !== "super_admin") throw new AppError("Hanya superadmin yang boleh menetapkan role custom", 403)
    const roleEnum = selectedRole.base_role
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
          role_definition_id: selectedRole.id,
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
      const selectedRole = data.role_definition_id
        ? await tx.roleDefinition.findUnique({ where: { id: data.role_definition_id } })
        : data.role ? await tx.roleDefinition.findUnique({ where: { key: data.role } }) : null
      if (selectedRole && ((!selectedRole.is_builtin && actorRole !== "super_admin") || (selectedRole.base_role === "SUPER_ADMIN" && actorRole !== "super_admin"))) {
        throw new AppError("Anda tidak memiliki izin untuk memberikan role ini", 403)
      }
      const nextRole = selectedRole?.base_role ?? (data.role ? toRole(data.role) : existing.role)
      if (nextRole !== existing.role) {
        if (existing.role === "GURU" || existing.role === "SISWA" || nextRole === "GURU" || nextRole === "SISWA") {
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
          ...(selectedRole ? { role: selectedRole.base_role, role_definition_id: selectedRole.id } : {}),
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
