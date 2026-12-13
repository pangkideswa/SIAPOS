import "server-only"
import { NextRequest } from "next/server"
import mammoth from "mammoth"
import crypto from "crypto"
import { GoogleGenAI, Type } from "@google/genai"
import { bankSoalService } from "@/services/bank-soal.service"
import { AppError, created, apiError } from "@/lib/api-utils"
import { requireApiUser } from "@/auth/api-authorization"
import { prisma } from "@/lib/prisma"
import { BUCKETS, getPublicUrl, getSupabaseAdmin } from "@/lib/storage/supabase-server"
import { generatedQuestionsSchema } from "@/lib/ai-generated-question"

type ParsedQuestion = {
  pertanyaan: string
  tipe_soal: "PILIHAN_GANDA" | "ISIAN_SINGKAT" | "ESAI"
  kesulitan: "MUDAH" | "SEDANG" | "SULIT"
  pembahasan?: string
  lampiran?: { url: string; afterLines?: number } | null
  pilihan_ganda?: { teks: string; is_correct: boolean }[]
  jawaban_benar_esai?: string
}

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
  let wordQuestionNumber = 0
  let standaloneQuestionEnd: number | null = null
  const keyPrefix = /^(?:Jawaban|Kunci)(?:\s*:|\s+[A-E][.)])/i
  return html
    .replace(/<ol(?:\s[^>]*)?>([^]*?)<\/ol>(?=\s*<p>)/gi, (list, content: string, offset: number) => {
      const items = [...content.matchAll(/<li>([^]*?)<\/li>/gi)].map((match) => match[1])
      if (items.some((item) => /<\/?(?:ul|ol|li)\b/i.test(item))) return list
      const following = html.slice(offset + list.length, offset + list.length + 90).replace(/<[^>]+>/g, "").trim()
      const followedByKey = keyPrefix.test(following)
      const continuesQuestion = standaloneQuestionEnd !== null
        && !html.slice(standaloneQuestionEnd, offset).replace(/<[^>]+>/g, "").match(/(?:Jawaban|Kunci)\s*:/i)
      standaloneQuestionEnd = items.length === 1 ? offset + list.length : null
      if (continuesQuestion && followedByKey && items.length >= 2 && items.length <= 5) {
        return items.map((item, index) => `<p>${"ABCDE"[index]}. ${item}</p>`).join("")
      }
      if (items.length !== 1 && !(followedByKey && items.length >= 3 && items.length <= 6)) return list
      return items.map((item, index) => index === 0
        ? `<p>${++wordQuestionNumber}. ${item}</p>`
        : `<p>${"ABCDE"[index - 1]}. ${item}</p>`).join("")
    })
    .replace(/<img[^>]+src="([^"]+)"[^>]*>/gi, "\n[IMG:$1]\n")
    .replace(/<sup>([^<]+)<\/sup>/gi, "^($1)")
    .replace(/<sub>([^<]+)<\/sub>/gi, "_($1)")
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
  const supabase = getSupabaseAdmin()

  const { value: html, messages } = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const ext = MIME_EXT[image.contentType]
        if (!ext) return { src: "" }

        const imgBuffer = await image.read()
        if (imgBuffer.length > 2 * 1024 * 1024) return { src: "" }

        const storagePath = `bank-soal/${crypto.randomUUID()}.${ext}`
        const { error } = await supabase.storage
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

  if (messages.some(({ message }) => /officeDocument\/2006\/math.*oMath/i.test(message))) {
    throw new AppError("Dokumen berisi persamaan Word yang tidak dapat diimpor utuh. Gunakan versi PDF atau ubah rumus menjadi teks/gambar, lalu periksa pratinjau soal.", 422)
  }
  return htmlToTemplateText(html)
}

/**
 * Parses deterministic SIAPOS template text extracted from DOCX.
 * Returns empty array when the document does not follow the numbered template.
 */
function parseTemplateText(rawText: string): ParsedQuestion[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const blocks: { number: number; lines: string[] }[] = []
  const passages: { first: number; last: number; lines: string[] }[] = []
  let collectingPassage: string[] | null = null
  let number = 0
  let current: string[] = []

  for (const line of lines) {
    const passage = line.match(/\buntuk menjawab\s+(?:soal|pertanyaan)\s+(?:nomor\s+)?(\d+)(?:\s*(?:[-–—]|sampai|dan)\s*(\d+))?/i)
    if (passage) {
      if (current.length > 0) blocks.push({ number, lines: current })
      current = []
      collectingPassage = [line]
      passages.push({ first: Number(passage[1]), last: Number(passage[2] ?? passage[1]), lines: collectingPassage })
      continue
    }
    const question = line.match(/^(\d+)[.)](?:\s+(\S.*))?$/)
    if (question) {
      if (current.length > 0) blocks.push({ number, lines: current })
      number = Number(question[1])
      current = question[2] ? [question[2]] : []
      collectingPassage = null
    } else if (collectingPassage) {
      collectingPassage.push(line)
    } else if (number > 0) {
      current.push(line)
    }
  }
  if (current.length > 0) blocks.push({ number, lines: current })

  const results: ParsedQuestion[] = []

  for (const { number, lines: block } of blocks) {
    const questionLines: string[] = []
    const options: { label: string; teks: string }[] = []
    let tipeExplicit: ParsedQuestion["tipe_soal"] | null = null
    let kesulitan: "MUDAH" | "SEDANG" | "SULIT" = "SEDANG"
    let kunci = ""
    let pembahasan = ""
    let gambarUrl = ""
    let imageAfterLines: number | undefined
    let inMeta = false

    for (const line of block) {
      const imgMarker = line.match(/^\[IMG:(https?:\/\/[^\]]+)\]$/)
      if (imgMarker) {
        if (!gambarUrl) {
          gambarUrl = imgMarker[1].trim()
          if (!inMeta) imageAfterLines = questionLines.length
        }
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
        const val = tipeMatch[1].trim().toUpperCase()
        const isShortAnswer = /^ISIAN[\s_-]+SINGKAT$/.test(val)
        tipeExplicit = isShortAnswer
          ? "ISIAN_SINGKAT"
          : val.includes("ESAI") || val.includes("ESSAY") ? "ESAI" : "PILIHAN_GANDA"
        continue
      }

      const diffMatch = line.match(/^Kesulitan\s*:\s*(.+)$/i)
      if (diffMatch) {
        inMeta = true
        kesulitan = normalizeDifficulty(diffMatch[1])
        continue
      }

      const keyMatch = line.match(/^(?:Kunci|Jawaban)(?:\s*:\s*|\s+(?=[A-E][.)]))(.+)$/i)
      if (keyMatch) {
        inMeta = true
        kunci = keyMatch[1].trim()
        continue
      }

      const expMatch = line.match(/^Pembahasan\s*:\s*(.+)$/i)
      if (expMatch) {
        inMeta = true
        pembahasan = expMatch[1].trim()
        continue
      }

      const optMatch = line.match(/^([A-Ea-e])[\.\)]\s+(.+)$/)
      if (optMatch) {
        inMeta = true
        options.push({ label: optMatch[1].toUpperCase(), teks: optMatch[2].trim() })
        continue
      }

      if (!inMeta) questionLines.push(line)
    }

    const context = passages.filter(({ first, last }) => number >= first && number <= last)
      .map(({ lines }) => lines.join("\n"))
    if (!questionLines.length) continue
    const pertanyaan = [...context, questionLines.join("\n")].join("\n\n").trim()
    if (!pertanyaan) continue

    const lampiran = gambarUrl ? {
      url: gambarUrl,
      ...(imageAfterLines === undefined ? {} : { afterLines: imageAfterLines + (context.length ? context.join("\n\n").split("\n").length + 1 : 0) }),
    } : null
    const writtenType = tipeExplicit === "ISIAN_SINGKAT" ? "ISIAN_SINGKAT" : "ESAI"
    const isWritten = tipeExplicit === "ESAI" || tipeExplicit === "ISIAN_SINGKAT"
      || (tipeExplicit === null && options.length < 2 && Boolean(kunci))

    if (!isWritten && options.length >= 2) {
      const answer = kunci.match(/^([A-E])(?:[.)\s]+(.*))?$/i)
      const keyLetter = answer?.[1].toUpperCase()
      const answerText = (answer?.[2] ?? kunci).split(/\s*\(?Pembahasan\s*:/i)[0].trim()
      const byText = answerText ? options.findIndex((opt) => opt.teks === answerText) : -1
      const correctIndex = byText >= 0 ? byText : options.findIndex((opt) => opt.label === keyLetter)
      if (correctIndex < 0) return []
      const mapped = options.map((opt, index) => ({ teks: opt.teks, is_correct: index === correctIndex }))

      results.push({
        pertanyaan,
        tipe_soal: "PILIHAN_GANDA",
        kesulitan,
        pembahasan: pembahasan || undefined,
        lampiran,
        pilihan_ganda: mapped,
      })
    } else if (isWritten && kunci) {
      results.push({
        pertanyaan,
        tipe_soal: writtenType,
        kesulitan,
        pembahasan: pembahasan || undefined,
        lampiran,
        jawaban_benar_esai: kunci,
      })
    }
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
- tipe_soal: "PILIHAN_GANDA" jika ada opsi pilihan, "ISIAN_SINGKAT" untuk jawaban pendek berkunci, atau "ESAI" untuk uraian.
- kesulitan: salah satu dari "MUDAH", "SEDANG", "SULIT".
- Salin teks bacaan, tabel, kutipan, rumus, dan petunjuk yang diperlukan ke field pertanyaan setiap soal yang merujuknya, termasuk ketika satu bacaan dipakai oleh beberapa nomor. Pisahkan bacaan dan pertanyaan dengan baris kosong. Jangan ringkas atau mengarang bagian yang tidak terbaca.
- Untuk PILIHAN_GANDA: isi pilihan_ganda (array { teks, is_correct }), tepat 1 is_correct = true. Jika kunci tidak tertulis, tentukan jawaban paling tepat.
- Untuk ESAI: isi jawaban_benar_esai dengan kunci jawaban singkat.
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
        tipe_soal: { type: Type.STRING, enum: ["PILIHAN_GANDA", "ISIAN_SINGKAT", "ESAI"] },
        kesulitan: { type: Type.STRING },
        pembahasan: { type: Type.STRING },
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

  const rawGenerated: unknown = JSON.parse(response?.text || "[]")
  const parsed = generatedQuestionsSchema.safeParse(rawGenerated)
  if (!parsed.success) {
    throw new AppError("Format soal dari layanan AI tidak valid.", 502)
  }

  return parsed.data.flatMap((question): ParsedQuestion[] => {
    if (typeof question.pertanyaan !== "string" || !question.pertanyaan.trim()) return []
    const isMultipleChoice =
      question.tipe_soal === "PILIHAN_GANDA" ||
      (question.pilihan_ganda?.length ?? 0) >= 2
    const writtenType = question.tipe_soal === "ISIAN_SINGKAT" ? "ISIAN_SINGKAT" : "ESAI"
    const options = isMultipleChoice && question.pilihan_ganda
      ? question.pilihan_ganda.map((option) => ({
          teks: String(option.teks || "Opsi"),
          is_correct: option.is_correct === true,
        }))
      : undefined
    if (options?.length && !options.some((option) => option.is_correct)) {
      options[0].is_correct = true
    }

    const imageUrl =
      typeof question.gambar_url === "string" && question.gambar_url.startsWith("http")
        ? question.gambar_url.trim()
        : null

    return [{
      pertanyaan: question.pertanyaan.trim(),
      tipe_soal: isMultipleChoice ? "PILIHAN_GANDA" : writtenType,
      kesulitan: normalizeDifficulty(
        typeof question.kesulitan === "string" ? question.kesulitan : undefined
      ),
      pembahasan:
        typeof question.pembahasan === "string" ? question.pembahasan.trim() : undefined,
      lampiran: imageUrl ? { url: imageUrl } : null,
      pilihan_ganda: options,
      jawaban_benar_esai:
        typeof question.jawaban_benar_esai === "string"
          ? question.jawaban_benar_esai.trim()
          : undefined,
    }]
  })
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const formData = await request.formData()

    const file = formData.get("file")
    const tingkat = String(formData.get("tingkat") || "").trim() || null
    const mataPelajaran = String(formData.get("mata_pelajaran") || "").trim()

    if (!mataPelajaran) {
      return apiError(new Error("Mata pelajaran wajib dipilih"), 400)
    }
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

    let guruId: number | undefined
    if (user.role === "guru") {
      const teacher = await prisma.teacher.findUnique({ where: { user_id: user.id } })
      guruId = teacher?.id
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    let questions: ParsedQuestion[] = []
    let source: "template" | "ai" = "ai"

    if (isDocx) {
      const text = await extractDocxTextWithImages(buffer)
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

    if (questions.length === 0) {
      return apiError(
        new Error("Tidak ada soal yang terbaca. Gunakan Template Word SIAPOS atau pastikan teks soal jelas."),
        422
      )
    }

    const createdIds: number[] = []
    const prefix = mataPelajaran.substring(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, "X") || "IMP"
    const stamp = Date.now().toString().slice(-4)

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]
      const options =
        q.tipe_soal === "PILIHAN_GANDA"
          ? q.pilihan_ganda
          : [{ teks: q.jawaban_benar_esai || "Kunci Jawaban", is_correct: true }]

      const item = await bankSoalService.create({
        kode_soal: `IMP-${prefix}-${stamp}-${i + 1}`,
        mata_pelajaran: mataPelajaran,
        tingkat,
        pertanyaan: q.pertanyaan,
        tipe_soal: q.tipe_soal,
        kesulitan: q.kesulitan,
        status: "PUBLISH",
        pembahasan: q.pembahasan,
        lampiran: q.lampiran ?? null,
        guru_id: guruId,
        options,
      })
      createdIds.push(item.id)
    }

    return created(
      { count: createdIds.length, ids: createdIds, source },
      `${createdIds.length} soal berhasil diimpor (${source === "template" ? "Template" : "AI"})`
    )
  } catch (error) {
    return apiError(error)
  }
}
