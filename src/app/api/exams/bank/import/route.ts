import "server-only"
import { NextRequest } from "next/server"
import { z } from "zod"
import mammoth from "mammoth"
import crypto from "crypto"
import { GoogleGenAI, Type } from "@google/genai"
import { bankSoalService } from "@/services/bank-soal.service"
import { AppError, created, ok, apiError, parseWithSchema } from "@/lib/api-utils"
import { requireApiUser } from "@/auth/api-authorization"
import { isChoiceQuestion, QUESTION_LABELS } from "@/lib/question-type"
import { QuestionType } from "@/generated/prisma/enums"
import { mergeExamGuide } from "@/lib/exam-guide"
import { prisma } from "@/lib/prisma"
import { BUCKETS, getPublicUrl, getSupabaseAdmin } from "@/lib/storage/supabase-server"

const importQuestionSchema = z.object({
  pertanyaan: z.string().trim().min(1),
  tipe_soal: z.nativeEnum(QuestionType),
  kesulitan: z.enum(["MUDAH", "SEDANG", "SULIT"]),
  pembahasan: z.string().optional(),
  rubrik: z.string().optional(),
  bobot_default: z.number().positive().finite().optional(),
  lampiran: z.object({ url: z.string().url().regex(/^https?:\/\//i) }).nullable().optional(),
  pilihan_ganda: z.array(z.object({ teks: z.string().trim().min(1), is_correct: z.boolean() })).max(5).optional(),
  jawaban_benar_esai: z.string().optional(),
})

type ParsedQuestion = z.infer<typeof importQuestionSchema>
const importQuestionsSchema = z.array(importQuestionSchema).min(1).max(500)

const MAX_FILE_SIZE = 10 * 1024 * 1024

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
}

function normalizeDifficulty(val?: string): "MUDAH" | "SEDANG" | "SULIT" {
  const upper = (val || "").trim().toUpperCase()
  if (upper === "MUDAH" || upper === "SEDANG" || upper === "SULIT") return upper
  return "SEDANG"
}

function htmlToTemplateText(html: string): string {
  return html
    .replace(/<img[^>]+src="([^"]+)"[^>]*>/gi, "\n[IMG:$1]\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

async function extractDocxTextWithImages(buffer: Buffer): Promise<string> {

  const { value: html } = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const ext = MIME_EXT[image.contentType]
        if (!ext) return { src: "" }

        const imgBuffer = await image.read()
        if (imgBuffer.length > 2 * 1024 * 1024) return { src: "" }

        const storagePath = `bank-soal/${crypto.randomUUID()}.${ext}`
        const { error } = await getSupabaseAdmin().storage
          .from(BUCKETS.SCHOOL)
          .upload(storagePath, imgBuffer, {
            cacheControl: "3600",
            upsert: true,
            contentType: image.contentType,
          })

        if (error) return { src: "" }
        return { src: getPublicUrl(BUCKETS.SCHOOL, storagePath) }
      }),
    }
  )

  return htmlToTemplateText(html)
}

/**
 * Parses deterministic SIAPOS template text extracted from DOCX.
 * Returns empty array when the document does not follow the numbered template.
 */
function parseTemplateText(rawText: string): ParsedQuestion[] {
  const lines = rawText
    .replace(/\t+(?=\s*[☐□]?[ \t]*[A-E][.)]\s)/gi, "\n")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const blocks: string[][] = []
  let current: string[] = []

  for (const line of lines) {
    if (/^\d+[\.\)]\s+\S/.test(line)) {
      if (current.length > 0) blocks.push(current)
      current = [line.replace(/^\d+[\.\)]\s+/, "").trim()]
    } else if (current.length > 0) {
      current.push(line)
    }
  }
  if (current.length > 0) blocks.push(current)

  const results: ParsedQuestion[] = []

  for (const [index, block] of blocks.entries()) {
    const questionLines: string[] = []
    const options: { label: string; teks: string }[] = []
    let tipeExplicit: QuestionType | null = null
    let kesulitan: "MUDAH" | "SEDANG" | "SULIT" = "SEDANG"
    let kunci = ""
    let pembahasan = ""
    let rubric = ""
    let weight: number | undefined
    let gambarUrl = ""
    let inMeta = false

    for (const line of block) {
      const imgMarker = line.match(/^\[IMG:(https?:\/\/[^\]]+)\]$/)
      if (imgMarker) {
        if (!gambarUrl) gambarUrl = imgMarker[1].trim()
        continue
      }

      const imgLine = line.match(/^Gambar\s*:\s*(https?:\/\/\S+)$/i)
      if (imgLine) {
        inMeta = true
        if (!gambarUrl) gambarUrl = imgLine[1].trim()
        continue
      }

      const tipeMatch = line.match(/^Tipe\s*:\s*(.+)$/i)
      if (tipeMatch) {
        inMeta = true
        const val = tipeMatch[1].trim().toUpperCase().replace(/[\s-]+/g, "_")
        const type = val === "ESSAY" || val === "URAIAN" ? "ESAI" : val
        if (!Object.hasOwn(QUESTION_LABELS, type)) throw new AppError(`Tipe soal pada butir ${index + 1} tidak dikenali.`, 422)
        tipeExplicit = type as QuestionType
        continue
      }

      const diffMatch = line.match(/^Kesulitan\s*:\s*(.+)$/i)
      if (diffMatch) {
        inMeta = true
        kesulitan = normalizeDifficulty(diffMatch[1])
        continue
      }

      const keyMatch = line.match(/^(?:Kunci|Jawaban)\s*:\s*(.+)$/i)
      if (keyMatch) {
        inMeta = true
        kunci = keyMatch[1].trim()
        continue
      }

      const weightMatch = line.match(/^(?:Bobot|Skor)\s*:\s*(.+)$/i)
      if (weightMatch) {
        inMeta = true
        weight = Number(weightMatch[1].trim().replace(",", "."))
        if (!Number.isFinite(weight) || weight <= 0) throw new AppError(`Bobot butir ${index + 1} tidak valid.`, 422)
        continue
      }

      const rubricMatch = line.match(/^Rubrik(?:\s+([0-9]+))?\s*:\s*(.+)$/i)
      if (rubricMatch) {
        inMeta = true
        const criterion = rubricMatch[1] ? `${rubricMatch[1]} poin: ${rubricMatch[2]}` : rubricMatch[2]
        rubric = rubric ? `${rubric}\n${criterion}` : criterion
        continue
      }

      const expMatch = line.match(/^Pembahasan\s*:\s*(.+)$/i)
      if (expMatch) {
        inMeta = true
        pembahasan = expMatch[1].trim()
        continue
      }

      const optMatch = line.match(/^(?:[☐□]\s*)?([A-Ea-e])[.)]\s+(.+)$/)
      if (optMatch) {
        inMeta = true
        options.push({ label: optMatch[1].toUpperCase(), teks: optMatch[2].trim() })
        continue
      }

      if (!inMeta) questionLines.push(line)
    }

    const pertanyaan = questionLines.join(" ").trim()
    if (!pertanyaan) continue

    const lampiran = gambarUrl ? { url: gambarUrl } : null
    const type = tipeExplicit ?? (options.length >= 2 ? "PILIHAN_GANDA" : "ESAI")
    if (!tipeExplicit && !kunci && options.length < 2) continue
    let choices: ParsedQuestion["pilihan_ganda"]
    if (isChoiceQuestion(type)) {
      const keys = kunci.toUpperCase().split(/[,;\s]+/).filter(Boolean)
      const labels = new Set(options.map((option) => option.label))
      if (options.length < 2 || labels.size !== options.length || new Set(keys).size !== keys.length
        || keys.some((key) => !labels.has(key))
        || (type === "PILIHAN_GANDA" ? keys.length !== 1 : keys.length < 2)) {
        throw new AppError(`Kunci pilihan pada butir ${index + 1} tidak sesuai tipe soal.`, 422)
      }
      choices = options.map((option) => ({ teks: option.teks, is_correct: keys.includes(option.label) }))
    }
    if (type === "ISIAN_SINGKAT" && !kunci.split("|").some((entry) => entry.trim())) {
      throw new AppError(`Kunci isian singkat wajib diisi pada butir ${index + 1}.`, 422)
    }

    results.push({
      pertanyaan,
      tipe_soal: type,
      kesulitan,
      pembahasan: pembahasan || undefined,
      rubrik: rubric || undefined,
      bobot_default: weight,
      lampiran,
      pilihan_ganda: choices,
      jawaban_benar_esai: isChoiceQuestion(type) ? undefined : kunci,
    })
  }

  return results
}

async function extractWithAI(
  input: { kind: "text"; text: string } | { kind: "pdf"; base64: string }
): Promise<ParsedQuestion[]> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi. Gunakan format Template Word SIAPOS atau isi GEMINI_API_KEY di server.")
  }

  const ai = new GoogleGenAI({ apiKey })
  const instruction = `Ekstrak semua butir soal ujian dari dokumen ini menjadi array JSON.
Aturan:
- tipe_soal: "PILIHAN_GANDA", "PILIHAN_GANDA_KOMPLEKS", "ISIAN_SINGKAT", atau "ESAI" sesuai dokumen. Isi bobot_default dan rubrik hanya bila tercantum.
- kesulitan: salah satu dari "MUDAH", "SEDANG", "SULIT".
- Untuk PILIHAN_GANDA: isi pilihan_ganda (array { teks, is_correct }), tepat 1 is_correct = true. Jika kunci tidak tertulis, tentukan jawaban paling tepat.
- Untuk PILIHAN_GANDA_KOMPLEKS: ikuti semua kunci yang tertulis. Untuk ISIAN_SINGKAT dan ESAI: isi jawaban_benar_esai; pisahkan alternatif isian dengan |.
- Jika ada marker [IMG:https://...] di dekat soal, isi gambar_url dengan URL tersebut.
- Sertakan pembahasan singkat jika ada atau buat ringkasannya.`

  const contents =
    input.kind === "text"
      ? `${instruction}\n\nIsi Dokumen:\n${input.text.slice(0, 40000)}`
      : [
          { text: instruction },
          { inlineData: { mimeType: "application/pdf", data: input.base64 } },
        ]

  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        pertanyaan: { type: Type.STRING },
        tipe_soal: { type: Type.STRING },
        kesulitan: { type: Type.STRING },
        pembahasan: { type: Type.STRING },
        rubrik: { type: Type.STRING },
        bobot_default: { type: Type.NUMBER },
        gambar_url: { type: Type.STRING },
        pilihan_ganda: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              teks: { type: Type.STRING },
              is_correct: { type: Type.BOOLEAN },
            },
          },
        },
        jawaban_benar_esai: { type: Type.STRING },
      },
    },
  }

  const response = await ai.models.generateContent({
    model: "gemini-flash-lite-latest",
    contents,
    config: {
      responseMimeType: "application/json",
      responseSchema,
    },
  })

  const parsed = JSON.parse(response?.text || "[]")
  if (!Array.isArray(parsed)) return []

  return parsed
    .filter((q: any) => q?.pertanyaan)
    .map((q: any): ParsedQuestion => {
      const isPg =
        isChoiceQuestion(q.tipe_soal) ||
        (Array.isArray(q.pilihan_ganda) && q.pilihan_ganda.length >= 2)
      const options = isPg && Array.isArray(q.pilihan_ganda)
        ? q.pilihan_ganda.map((o: any) => ({
            teks: String(o?.teks || "Opsi"),
            is_correct: o?.is_correct === true,
          }))
        : undefined
      if (options && options.length > 0 && !options.some((o: { is_correct: boolean }) => o.is_correct)) {
        options[0].is_correct = true
      }

      const imgUrl = typeof q.gambar_url === "string" && q.gambar_url.startsWith("http")
        ? q.gambar_url.trim()
        : null

      return {
        pertanyaan: String(q.pertanyaan).trim(),
        tipe_soal: Object.hasOwn(QUESTION_LABELS, q.tipe_soal) ? q.tipe_soal : isPg ? "PILIHAN_GANDA" : "ESAI",
        rubrik: typeof q.rubrik === "string" ? q.rubrik : undefined,
        bobot_default: typeof q.bobot_default === "number" ? q.bobot_default : undefined,
        kesulitan: normalizeDifficulty(q.kesulitan),
        pembahasan: q.pembahasan ? String(q.pembahasan).trim() : undefined,
        lampiran: imgUrl ? { url: imgUrl } : null,
        pilihan_ganda: options,
        jawaban_benar_esai: !isPg ? String(q.jawaban_benar_esai || "Kunci Jawaban").trim() : undefined,
      }
    })
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const formData = await request.formData()

    const reviewed = formData.get("questions")
    const file = formData.get("file")
    const guide = formData.get("guide")
    const tingkat = String(formData.get("tingkat") || "").trim() || null
    const mataPelajaran = String(formData.get("mata_pelajaran") || "").trim()

    if (!mataPelajaran) {
      return apiError(new Error("Mata pelajaran wajib dipilih"), 400)
    }
    let guruId: number | undefined
    if (user.role === "guru") {
      const teacher = await prisma.teacher.findUnique({ where: { user_id: user.id } })
      guruId = teacher?.id
    }

    let questions: ParsedQuestion[]
    let source: "template" | "ai" | "reviewed" = "reviewed"
    if (typeof reviewed === "string") {
      let parsed: unknown
      try { parsed = JSON.parse(reviewed) } catch { throw new AppError("Pratinjau soal tidak valid.", 422) }
      questions = parseWithSchema(importQuestionsSchema, parsed)
    } else {
      if (!(file instanceof File)) {
        return apiError(new Error("File dokumen wajib diunggah"), 400)
      }
      if (file.size > MAX_FILE_SIZE) {
        return apiError(new Error("Ukuran file maksimal 10MB"), 400)
      }

      const fileName = file.name.toLowerCase()
      const isPdf = file.type === "application/pdf" || fileName.endsWith(".pdf")
      const isDocx =
        file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        fileName.endsWith(".docx")

      if (!isPdf && !isDocx) {
        return apiError(new Error("Format file harus PDF atau Word (.docx)"), 400)
      }

      if (guide instanceof File && (!isDocx || !guide.name.toLowerCase().endsWith(".docx") || guide.size > MAX_FILE_SIZE)) {
        throw new AppError("Untuk impor dengan pedoman, gunakan dua berkas Word (.docx) dengan ukuran maksimal 10MB per berkas.", 422)
      }
      const buffer = Buffer.from(await file.arrayBuffer())
      source = "ai"
      if (isDocx) {
        let text = await extractDocxTextWithImages(buffer)
        if (guide instanceof File) {
          const extracted = await mammoth.extractRawText({ buffer: Buffer.from(await guide.arrayBuffer()) })
          text = mergeExamGuide(text, extracted.value, mataPelajaran, tingkat)
        }
        const templateParsed = parseTemplateText(text)
        if (templateParsed.length > 0) {
          questions = templateParsed
          source = "template"
        } else {
          questions = await extractWithAI({ kind: "text", text })
        }
      } else {
        questions = await extractWithAI({ kind: "pdf", base64: buffer.toString("base64") })
      }

    }

    if (questions.length === 0) {
      return apiError(
        new Error("Tidak ada soal yang terbaca. Gunakan Template Word SIAPOS atau pastikan teks soal jelas."),
        422
      )
    }

    questions = parseWithSchema(importQuestionsSchema, questions)
    if (formData.get("preview") === "true") return ok({ questions, source })

    const createdIds: number[] = []
    const prefix = mataPelajaran.substring(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, "X") || "IMP"
    const stamp = crypto.randomUUID().slice(0, 8).toUpperCase()

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i]
        const options =
          isChoiceQuestion(q.tipe_soal)
            ? q.pilihan_ganda
            : q.tipe_soal === "ISIAN_SINGKAT"
              ? (q.jawaban_benar_esai ?? "").split("|").map((key) => key.trim()).filter(Boolean)
                  .map((teks) => ({ teks, is_correct: true }))
              : q.jawaban_benar_esai ? [{ teks: q.jawaban_benar_esai, is_correct: true }] : []

        const item = await bankSoalService.create({
          kode_soal: `IMP-${prefix}-${stamp}-${i + 1}`,
          mata_pelajaran: mataPelajaran,
          tingkat,
          pertanyaan: q.pertanyaan,
          tipe_soal: q.tipe_soal,
          kesulitan: q.kesulitan,
          status: "PUBLISH",
          pembahasan: q.pembahasan,
          rubrik: q.rubrik,
          bobot_default: q.bobot_default,
          lampiran: q.lampiran ?? null,
          guru_id: guruId,
          options,
        }, tx)
        createdIds.push(item.id)
      }
    }, { timeout: 30_000 })

    return created(
      { count: createdIds.length, ids: createdIds, source },
      `${createdIds.length} soal berhasil diimpor`
    )
  } catch (error) {
    return apiError(error)
  }
}
