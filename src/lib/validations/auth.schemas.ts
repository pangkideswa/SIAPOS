import { z } from "zod"

export const loginSchema = z.object({
  identifier: z
    .string({ required_error: "Email/NIP/NISN wajib diisi" })
    .min(1, "Email/NIP/NISN wajib diisi"),
  password: z
    .string({ required_error: "Kata sandi wajib diisi" })
    .min(1, "Kata sandi wajib diisi"),
})
export type LoginInput = z.infer<typeof loginSchema>

export const registerSchema = z
  .object({
    name: z
      .string({ required_error: "Nama lengkap wajib diisi" })
      .min(2, "Nama lengkap minimal 2 karakter")
      .max(255, "Nama lengkap maksimal 255 karakter"),
    email: z
      .string({ required_error: "Email wajib diisi" })
      .email("Format email tidak valid")
      .max(255, "Email maksimal 255 karakter"),
    password: z
      .string({ required_error: "Kata sandi wajib diisi" })
      .min(6, "Kata sandi minimal 6 karakter")
      .max(100, "Kata sandi maksimal 100 karakter"),
    password_confirmation: z
      .string({ required_error: "Konfirmasi kata sandi wajib diisi" }),
    role: z.enum(["guru", "siswa", "wali"], {
      errorMap: () => ({ message: "Peran yang dipilih tidak valid" }),
    }),
    username: z
      .string()
      .min(3, "Username minimal 3 karakter")
      .max(50, "Username maksimal 50 karakter")
      .optional()
      .or(z.literal("")),
    nip: z
      .string()
      .min(3, "NIP minimal 3 karakter")
      .max(18, "NIP maksimal 18 karakter")
      .nullable()
      .optional(),
    nisn: z
      .string()
      .min(10, "NISN harus 10 digit angka")
      .max(10, "NISN harus 10 digit angka")
      .regex(/^\d{10}$/, "NISN harus 10 digit angka")
      .nullable()
      .optional(),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: "Konfirmasi kata sandi tidak sesuai",
    path: ["password_confirmation"],
  })
export type RegisterInput = z.infer<typeof registerSchema>

export const updateProfileSchema = z.object({
  name: z
    .string({ required_error: "Nama lengkap wajib diisi" })
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(255, "Nama lengkap maksimal 255 karakter"),
  email: z
    .string({ required_error: "Email wajib diisi" })
    .email("Format email tidak valid")
    .max(255, "Email maksimal 255 karakter"),
  nip: z
    .string()
    .min(3, "NIP minimal 3 karakter")
    .max(18, "NIP maksimal 18 karakter")
    .nullable()
    .optional(),
  nisn: z
    .string()
    .min(10, "NISN harus 10 digit angka")
    .max(10, "NISN harus 10 digit angka")
    .regex(/^\d{10}$/, "NISN harus 10 digit angka")
    .nullable()
    .optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
  birth_date: z.string().date().nullable().optional(),
  gender: z.enum(["Laki-laki", "Perempuan"]).nullable().optional(),
  avatar_path: z.string().trim().max(500).nullable().optional(),
}).strict()
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>

export const accountPreferencesSchema = z.object({ notification_enabled: z.boolean() }).strict()

export const changePasswordSchema = z
  .object({
    old_password: z
      .string({ required_error: "Password lama wajib diisi" })
      .min(1, "Password lama wajib diisi"),
    new_password: z
      .string({ required_error: "Password baru wajib diisi" })
      .min(6, "Password baru minimal 6 karakter")
      .max(100, "Password baru maksimal 100 karakter"),
    new_password_confirmation: z
      .string({ required_error: "Konfirmasi password baru wajib diisi" }),
  })
  .refine(
    (data) => data.new_password === data.new_password_confirmation,
    {
      message: "Konfirmasi password baru tidak sesuai",
      path: ["new_password_confirmation"],
    }
  )
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
