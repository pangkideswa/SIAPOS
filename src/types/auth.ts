import type { DefaultSession } from "next-auth"
export type UserRole = "super_admin" | "admin" | "guru" | "siswa" | "wali"
export type AccountStatus = "BELUM_AKTIF" | "AKTIF" | "DIBLOKIR"

declare module "next-auth" {
  interface User {
    role?: string
    id?: string
    sessionVersion?: number
  }
  interface Session {
    user: {
      role?: string
      id?: string
      sessionVersion?: number
    } & DefaultSession["user"]
  }
}

export interface User {
  id: number
  name: string
  email: string | null
  role: UserRole
  role_definition_id: number
  role_name: string
  modules: string[]
  status: AccountStatus
  provider?: string
  providerId?: string | null
  image?: string | null
  emailVerified?: string | null
  username?: string
  nip?: string | null
  nisn?: string | null
  avatar?: string | null
  phone?: string | null
  address?: string | null
  birth_date?: string | null
  gender?: string | null
  notification_enabled: boolean
  session_version: number
  login_count: number
  last_login: string | null
  created_at: string
  updated_at: string
}

export interface LoginRequest {
  identifier: string
  password: string
}

export interface RegisterRequest {
  name: string
  email: string
  password: string
  password_confirmation: string
  role: UserRole
  nip?: string | null
  nisn?: string | null
}

export interface AuthResponse {
  user: User
  token: string
}

export interface ApiResponse<T> {
  data: T
  message?: string
}

export interface ApiError {
  message: string
  errors?: Record<string, string[]>
  status: number
}
