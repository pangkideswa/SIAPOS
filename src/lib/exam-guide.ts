import { AppError } from "@/lib/api-utils"

const numberedLine = /^(?:Soal\s+)?(\d+)(?:[.)]\s*|\s*$)/i
const guideField = /^(?:Tipe|Kunci|Jawaban|Bobot|Skor|Rubrik(?:\s+\d+)?)\s*:/i

function getMetadata(lines: string[], label: RegExp) {
  const index = lines.findIndex((line) => label.test(line))
  if (index < 0) return ""
  return (lines[index].split(":").slice(1).join(":") || lines[index + 1] || "").replace(/^\s*:\s*/, "").trim()
}

function subjectKey(value: string) {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ")
  return ["pai", "paibp", "pai bp", "pendidikan agama islam dan budi pekerti"].includes(normalized)
    ? "pendidikan agama islam dan budi pekerti" : normalized
}

function documentGrade(value: string) {
  const grade = value.toUpperCase().match(/^(XII|XI|X|10|11|12)\b/)?.[1]
  return grade === "10" ? "X" : grade === "11" ? "XI" : grade === "12" ? "XII" : grade
}

function readTableGuide(lines: string[]) {
  const headings = [
    /^[A-Z]\.\s*Kunci Jawaban Pilihan Ganda\s*\(/i,
    /^[A-Z]\.\s*Kunci Jawaban Pilihan Ganda Kompleks\b/i,
    /^[A-Z]\.\s*Kunci Jawaban Isian Singkat\b/i,
    /^[A-Z]\.\s*Kunci Jawaban dan Rubrik Uraian\b/i,
    /^[A-Z]\.\s*Pengolahan Nilai\b/i,
  ].map((pattern) => lines.findIndex((line) => pattern.test(line)))
  if (headings.every((index) => index < 0)) return null
  if (headings[0] < 0 || headings.some((index, order) => order > 0 && index <= headings[order - 1])) {
    throw new AppError("Bagian kunci dan rubrik pada tabel pedoman belum lengkap.", 422)
  }

  const output: string[] = []
  let maximum = 0
  const objectiveTypes = ["PILIHAN_GANDA", "PILIHAN_GANDA_KOMPLEKS", "ISIAN_SINGKAT"]
  for (const [index, type] of objectiveTypes.entries()) {
    const [first, next] = [headings[index], headings[index + 1]]
    const width = index === 0 ? 2 : 3
    const table = lines.slice(first + 1, next)
    if (!/^No\.?$/i.test(table[0] ?? "") || !/^Kunci Jawaban$/i.test(table[1] ?? "")
      || (width === 3 && !/^Skor$/i.test(table[2] ?? "")) || (table.length - width) % width !== 0) {
      throw new AppError(`Kolom tabel kunci ${type} tidak terbaca.`, 422)
    }
    for (let offset = width; offset < table.length; offset += width) {
      const number = table[offset]
      const answer = table[offset + 1]
      const weight = Number(width === 3 ? table[offset + 2] : lines[first].match(/skor\s+(\d+(?:[.,]\d+)?)\b/i)?.[1]?.replace(",", "."))
      if (!/^\d+$/.test(number) || !answer || !Number.isFinite(weight) || weight <= 0) {
        throw new AppError(`Nomor atau skor pada tabel kunci ${type} tidak valid.`, 422)
      }
      let key = answer
      if (index === 0) key = answer.match(/^([A-E])\s*\./i)?.[1] ?? ""
      if (index === 1) key = [...answer.matchAll(/(?:^|;)\s*([A-E])\s*\./gi)].map((match) => match[1]).join(", ")
      if (index === 2) {
        const alternatives = answer.match(/^(.+?)\s*\(([^()]+)\)$/)
        if (alternatives) key = [answer, alternatives[1], alternatives[2]].join(" | ")
      }
      if (!key) throw new AppError(`Kunci soal nomor ${number} tidak valid.`, 422)
      maximum += weight
      output.push(`Soal ${number}`, `Tipe: ${type}`, `Kunci: ${key}`, `Bobot: ${weight}`)
    }
  }

  const essay = lines.slice(headings[3] + 1, headings[4])
  const starts = essay.flatMap((line, index) => /^Soal\s+\d+$/i.test(line) ? [index] : [])
  if (!starts.length || starts[0] !== 0) throw new AppError("Nomor uraian pada pedoman tidak terbaca.", 422)
  for (const [index, start] of starts.entries()) {
    const block = essay.slice(start, starts[index + 1])
    const table = block.findIndex((line) => /^Skor$/i.test(line))
    const key = block.slice(1, table).join(" ")
    const levels = block.slice(table + 2)
    if (table < 2 || !/^Kunci\s*:/i.test(key) || !/^Kriteria$/i.test(block[table + 1] ?? "")
      || levels.length < 4 || levels.length % 2 !== 0) throw new AppError(`Rubrik ${block[0]} belum lengkap.`, 422)
    const rubric = new Map<number, string>()
    for (let offset = 0; offset < levels.length; offset += 2) {
      if (!/^\d+$/.test(levels[offset]) || !levels[offset + 1] || rubric.has(Number(levels[offset]))) {
        throw new AppError(`Skor rubrik ${block[0]} tidak valid.`, 422)
      }
      rubric.set(Number(levels[offset]), levels[offset + 1])
    }
    const weight = Math.max(...rubric.keys())
    if (rubric.size !== weight + 1) throw new AppError(`Rubrik ${block[0]} harus memuat setiap skor dari 0.`, 422)
    maximum += weight
    output.push(block[0], "Tipe: ESAI", key, `Bobot: ${weight}`)
    for (const [score, criterion] of rubric) output.push(`Rubrik ${score}: ${criterion}`)
  }

  const denominator = lines.slice(headings[4]).join(" ").match(/[÷/]\s*(\d+(?:[.,]\d+)?)\s*\)\s*[×x]\s*100/i)
  if (denominator && Math.abs(Number(denominator[1].replace(",", ".")) - maximum) > 1e-8) {
    throw new AppError("Total bobot butir berbeda dari skor maksimum yang tertulis pada pedoman.", 422)
  }
  return output
}

export function mergeExamGuide(questionText: string, guideText: string, subject: string, grade: string | null) {
  const guideLines = guideText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const guideSubject = getMetadata(guideLines, /^Mata Pelajaran\s*(?::|$)/i)
  const guideGrade = documentGrade(getMetadata(guideLines, /^Kelas(?:\s*\/\s*Semester)?\s*(?::|$)/i))
  if (!guideSubject || subjectKey(guideSubject) !== subjectKey(subject) || !grade || guideGrade !== grade) {
    throw new AppError("Mata Pelajaran dan Kelas pada pedoman harus sesuai pilihan impor.", 422)
  }

  let questionLines = questionText.split(/\r?\n/)
  const structuredGuide = readTableGuide(guideLines)
  if (structuredGuide) {
    const normalized = questionLines.map((line) => line.trim()).filter(Boolean)
    const questionSubject = getMetadata(normalized, /^Mata Pelajaran\s*(?::|$)/i)
    const questionGrade = documentGrade(getMetadata(normalized, /^Kelas(?:\s*\/\s*Semester)?\s*(?::|$)/i))
    if ((questionSubject && subjectKey(questionSubject) !== subjectKey(subject)) || (questionGrade && questionGrade !== grade)) {
      throw new AppError("Mata Pelajaran dan Kelas pada naskah harus sesuai pedoman dan pilihan impor.", 422)
    }
    const sectionStart = questionLines.findIndex((line) => /^A\.\s*Berilah tanda silang/i.test(line.trim()))
    if (sectionStart >= 0) questionLines = questionLines.slice(sectionStart + 1)
    questionLines = questionLines.filter((line) => !/^(?:[A-Z]\.\s*(?:Berilah tanda|Isilah titik|Jawablah pertanyaan)|Jawab\s*:\s*$)/i.test(line.trim()))
  }

  const guide = new Map<number, string[]>()
  let number: number | undefined
  for (const line of structuredGuide ?? guideLines) {
    const match = line.match(numberedLine)
    if (match) {
      number = Number(match[1])
      if (guide.has(number)) throw new AppError(`Nomor ${number} duplikat pada pedoman.`, 422)
      guide.set(number, [])
    }
    const field = match ? line.slice(match[0].length).trim() : line
    if (number !== undefined && guideField.test(field)) guide.get(number)?.push(field)
  }

  const used = new Set<number>()
  const output: string[] = []
  let fields: string[] = []
  for (const line of questionLines) {
    const match = line.trim().match(/^(\d+)[.)]\s+\S/)
    if (match) {
      output.push(...fields)
      const index = Number(match[1])
      if (used.has(index)) throw new AppError(`Nomor ${index} duplikat pada dokumen soal.`, 422)
      fields = guide.get(index) ?? []
      if (!fields.some((field) => /^(?:Kunci|Jawaban)\s*:/i.test(field))) {
        throw new AppError(`Pedoman belum memiliki kunci untuk soal nomor ${index}.`, 422)
      }
      used.add(index)
    }
    output.push(line)
  }
  output.push(...fields)

  if (used.size === 0 || used.size !== guide.size) {
    throw new AppError("Daftar nomor soal dan pedoman harus sama.", 422)
  }
  return output.join("\n")
}
