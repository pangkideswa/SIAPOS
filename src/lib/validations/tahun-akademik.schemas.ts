import { z } from "zod"

const tanggalAkademik = z.string().date("Tanggal harus valid.")
  .or(z.string().datetime({ offset: true }))
  .nullable().optional()

export const SEMESTER_OPTIONS = ["Ganjil", "Genap"] as const
export const academicSemestersSchema = z.array(z.enum(SEMESTER_OPTIONS))
  .max(2)
  .refine((values) => new Set(values).size === values.length, "Semester tidak boleh duplikat.")

export const tahunAkademikSchema = z.object({
  nama: z
    .string({ required_error: "Nama tahun akademik wajib diisi" })
    .trim()
    .min(1, "Nama tahun akademik wajib diisi")
    .max(50, "Nama tahun akademik maksimal 50 karakter"),
  tanggal_mulai: tanggalAkademik,
  tanggal_selesai: tanggalAkademik,
  is_active: z.boolean().optional(),
  semesters: academicSemestersSchema.optional(),
  keterangan: z
    .string()
    .max(500, "Keterangan maksimal 500 karakter")
    .nullable()
    .optional(),
}).refine(({ tanggal_mulai, tanggal_selesai }) => (
  !tanggal_mulai || !tanggal_selesai || Date.parse(tanggal_mulai) <= Date.parse(tanggal_selesai)
), { path: ["tanggal_selesai"], message: "Tanggal selesai harus sama atau setelah tanggal mulai." })
export type TahunAkademikInput = z.infer<typeof tahunAkademikSchema>
