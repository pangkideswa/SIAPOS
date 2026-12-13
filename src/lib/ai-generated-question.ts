import { z } from "zod"

const generatedOptionSchema = z.object({
  teks: z.unknown().optional(),
  is_correct: z.unknown().optional(),
}).passthrough()

const generatedQuestionSchema = z.object({
  pertanyaan: z.unknown().optional(),
  tipe_soal: z.unknown().optional(),
  kesulitan: z.unknown().optional(),
  pembahasan: z.unknown().optional(),
  pilihan_ganda: z.array(generatedOptionSchema).optional(),
  jawaban_benar_esai: z.unknown().optional(),
  kunci_jawaban: z.unknown().optional(),
  gambar_url: z.unknown().optional(),
}).passthrough()

export const generatedQuestionsSchema = z.array(generatedQuestionSchema)
export type GeneratedQuestions = z.infer<typeof generatedQuestionsSchema>
