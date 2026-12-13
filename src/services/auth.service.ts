import "server-only"
import { compare, hash } from "bcryptjs"
import { userRepository } from "@/repositories/user.repository"
import { toUser } from "@/lib/db-mappers"
import { AppError, NotFoundError } from "@/lib/api-utils"
import type { User, UserRole } from "@/types/auth"
import { prisma } from "@/lib/prisma"

interface RegisterInput {
  name: string
  email: string
  password: string
  role: UserRole
  nip?: string | null
  nisn?: string | null
  username?: string | null
}

interface GoogleLoginInput {
  email: string
  name?: string | null
  image?: string | null
  providerId?: string | null
}

export const authService = {
  async validateCredentials(
    identifier: string,
    password: string
  ): Promise<User | null> {
    const user = await userRepository.findByIdentifier(identifier)
    if (!user) return null
    if (!user.password) return null
    const valid = await compare(password, user.password)
    if (!valid) return null
    return toUser(user)
  },

  async register(data: RegisterInput): Promise<User> {
    if (data.role !== "siswa") {
      throw new AppError("Pendaftaran publik hanya diizinkan untuk siswa.", 403)
    }

    const existing = await userRepository.findFirst({
      OR: [{ email: data.email.toLowerCase() }, { username: data.username ?? undefined }],
    })
    if (existing) {
      throw new AppError("Email atau username sudah terdaftar", 422)
    }
    const hashed = await hash(data.password, 10)
    
    const result = await prisma.$transaction(async (tx) => {
      const roleDefinition = await tx.roleDefinition.findUniqueOrThrow({ where: { key: "siswa" } })
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email.toLowerCase(),
          password: hashed,
          role: "SISWA",
          role_definition_id: roleDefinition.id,
          username: data.username ?? null,
          nip: data.nip ?? null,
          nisn: data.nisn ?? null,
        }
      })

      await tx.student.create({
        data: {
          user_id: user.id,
          nama_lengkap: user.name,
          nis: user.nisn || `NIS-${Date.now()}`,
          nisn: user.nisn || `NISN-${Date.now()}`,
        }
      })

      return user
    })

    return toUser(result)
  },

  async getUserById(id: number): Promise<User | null> {
    const user = await userRepository.findById(id)
    if (!user) throw new NotFoundError("Pengguna tidak ditemukan")
    return toUser(user)
  },

  async changePassword(
    id: number,
    oldPassword: string,
    newPassword: string
  ): Promise<void> {
    const user = await userRepository.findById(id)
    if (!user) throw new NotFoundError("Pengguna tidak ditemukan")
    if (!user.password) {
      throw new AppError("Password lama tidak sesuai", 400)
    }
    const valid = await compare(oldPassword, user.password)
    if (!valid) {
      throw new AppError("Password lama tidak sesuai", 400)
    }
    const hashed = await hash(newPassword, 10)
    await userRepository.update(id, { password: hashed })
  },

  async updateProfile(
    id: number,
    data: {
      name: string
      email: string
      nip?: string | null
      nisn?: string | null
      phone?: string | null
      address?: string | null
      birth_date?: string | null
      gender?: "Laki-laki" | "Perempuan" | null
      avatar_path?: string | null
    }
  ): Promise<User> {
    const user = await userRepository.findById(id)
    if (!user) throw new NotFoundError("Pengguna tidak ditemukan")
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUniqueOrThrow({ where: { id } })
      const avatar = data.avatar_path === undefined ? undefined : data.avatar_path
        ? (await import("@/lib/storage/supabase-server")).getPublicUrl((await import("@/lib/storage/supabase-server")).BUCKETS.AVATARS, data.avatar_path)
        : null
      const birthDate = data.birth_date ? new Date(`${data.birth_date}T00:00:00.000Z`) : data.birth_date === null ? null : undefined
      const common = { ...(data.phone !== undefined ? { phone: data.phone } : {}), ...(data.address !== undefined ? { address: data.address } : {}),
        ...(birthDate !== undefined ? { birth_date: birthDate } : {}), ...(data.gender !== undefined ? { gender: data.gender } : {}), ...(avatar !== undefined ? { avatar } : {}) }
      const saved = await tx.user.update({ where: { id }, data: { name: data.name, email: data.email.toLowerCase(),
        ...(data.nip !== undefined ? { nip: data.nip } : {}), ...(data.nisn !== undefined ? { nisn: data.nisn } : {}), ...common } })
      if (current.role === "GURU") await tx.teacher.updateMany({ where: { user_id: id }, data: { nama_lengkap: data.name, email: data.email.toLowerCase(),
        ...(data.nip !== undefined && data.nip ? { nip: data.nip } : {}), ...(data.phone !== undefined ? { no_hp: data.phone } : {}),
        ...(data.address !== undefined ? { alamat: data.address } : {}), ...(birthDate !== undefined ? { tanggal_lahir: birthDate } : {}),
        ...(data.gender !== undefined && data.gender ? { jenis_kelamin: data.gender } : {}), ...(avatar !== undefined ? { foto: avatar } : {}) } })
      if (current.role === "SISWA") await tx.student.updateMany({ where: { user_id: id }, data: { nama_lengkap: data.name,
        ...(data.nisn !== undefined && data.nisn ? { nisn: data.nisn, nis: data.nisn } : {}), ...(data.phone !== undefined ? { no_hp_ortu: data.phone } : {}),
        ...(data.address !== undefined ? { alamat: data.address } : {}), ...(birthDate !== undefined ? { tanggal_lahir: birthDate } : {}),
        ...(data.gender !== undefined && data.gender ? { jenis_kelamin: data.gender } : {}), ...(avatar !== undefined ? { foto: avatar } : {}) } })
      return saved
    })
    if (!updated) throw new NotFoundError("Pengguna tidak ditemukan")
    if (data.avatar_path && user.avatar) {
      const { deleteAvatarIfFromStorage } = await import("@/lib/storage/avatar-helper")
      const { BUCKETS } = await import("@/lib/storage/supabase-server")
      await deleteAvatarIfFromStorage(user.avatar, BUCKETS.AVATARS)
    }
    return toUser(updated)
  },

  async googleLogin(data: GoogleLoginInput): Promise<User> {
    const email = data.email.trim().toLowerCase()
    const user = await userRepository.findFirst({ email })
    if (!user) {
      throw new AppError("Akun belum terdaftar.", 404)
    }
    await userRepository.update(user.id, {
      provider: "google",
      providerId: data.providerId ?? null,
      image: data.image ?? user.image,
      emailVerified: user.emailVerified ?? new Date(),
    })
    return toUser(user)
  },
}
