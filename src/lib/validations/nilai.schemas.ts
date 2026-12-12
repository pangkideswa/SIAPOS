import { z } from "zod"

export const nilaiScoreSchema = z.object({
  tugas: z
    .number()
    .min(0, "Nilai minimal 0")
    .max(100, "Nilai maksimal 100")
    .nullable()
    .optional(),
  praktik: z
    .number()
    .min(0, "Nilai minimal 0")
    .max(100, "Nilai maksimal 100")
    .nullable()
    .optional(),
  uts: z
    .number()
    .min(0, "Nilai minimal 0")
    .max(100, "Nilai maksimal 100")
    .nullable()
    .optional(),
  uas: z
    .number()
    .min(0, "Nilai minimal 0")
    .max(100, "Nilai maksimal 100")
    .nullable()
    .optional(),
})

export const nilaiUpdateSchema = nilaiScoreSchema.extend({
  semester: z.string({ required_error: "Semester wajib diisi" }),
  tahun_ajaran: z.string().nullable().optional(),
  keterangan: z.string().nullable().optional(),
})

export const nilaiCreateSchema = nilaiUpdateSchema.extend({
  student_id: z
    .number({ required_error: "ID siswa wajib diisi" })
    .int("ID siswa tidak valid")
    .positive("ID siswa tidak valid"),
  teaching_class_id: z
    .number({ required_error: "ID kelas mengajar wajib diisi" })
    .int("ID kelas mengajar tidak valid")
    .positive("ID kelas mengajar tidak valid"),
})

const nilaiManualBatchRowSchema = z.object({
  student_id: z.number().int().positive(),
  tugas: z.number().int().min(0).max(100).nullable(),
  praktik: z.number().int().min(0).max(100).nullable(),
  uts: z.number().int().min(0).max(100).nullable(),
  uas: z.number().int().min(0).max(100).nullable(),
})

export const nilaiManualBatchSchema = z.object({
  teaching_class_id: z.number().int().positive(),
  rows: z.array(nilaiManualBatchRowSchema).min(1).max(1000).superRefine((rows, ctx) => {
    const studentIds = new Set<number>()
    rows.forEach((row, index) => {
      if (studentIds.has(row.student_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, "student_id"],
          message: "Siswa tidak boleh dimasukkan lebih dari sekali",
        })
      }
      studentIds.add(row.student_id)
    })
  }),
})
