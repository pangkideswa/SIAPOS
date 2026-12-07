export const QUESTION_LABELS = {
  PILIHAN_GANDA: "Pilihan Ganda",
  PILIHAN_GANDA_KOMPLEKS: "Pilihan Ganda Kompleks",
  ISIAN_SINGKAT: "Isian Singkat",
  ESAI: "Esai",
} as const

export function isChoiceQuestion(type: string | undefined) {
  return type === "PILIHAN_GANDA" || type === "PILIHAN_GANDA_KOMPLEKS"
}

export function normalizeShortAnswer(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()
}

export function answerPayload(id: number, type: string | undefined, value: string) {
  return {
    bank_soal_id: id,
    selected_option_id: type === "PILIHAN_GANDA" && value ? Number(value) : null,
    selected_option_ids: type === "PILIHAN_GANDA_KOMPLEKS" && value ? value.split(",").map(Number) : [],
    jawaban_esai: isChoiceQuestion(type) ? null : value,
  }
}

export function answerText(answer: {
  selected_option_ids?: number[]
  selected_option_id?: number | null
  jawaban_esai?: string | null
}) {
  return answer.selected_option_ids?.length ? answer.selected_option_ids.join(",")
    : answer.selected_option_id ? String(answer.selected_option_id) : answer.jawaban_esai ?? ""
}

export function selectedChoice(value: string, id: number) {
  return value.split(",").includes(String(id))
}

export function toggleChoice(value: string, id: number) {
  const selected = value ? value.split(",") : []
  const option = String(id)
  return (selected.includes(option) ? selected.filter((entry) => entry !== option) : [...selected, option]).join(",")
}
