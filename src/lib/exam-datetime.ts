const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

export function examTimeInput(value: string) {
  return value ? new Date(Date.parse(value) + WIB_OFFSET_MS).toISOString().slice(0, 16) : ""
}

export function examTimeIso(value: string) {
  return value ? new Date(`${value}+07:00`).toISOString() : undefined
}
import type { ExamType } from "@/generated/prisma/enums"


export function examDeadline(exam: {
  tipe: ExamType
  waktu_mulai: Date | null
  durasi_menit: number | null
  waktu_selesai: Date | null
}, started: Date) {
  const timerStart = exam.tipe === "CBT" ? exam.waktu_mulai ?? started : started
  return Math.min(
    timerStart.getTime() + (exam.durasi_menit || 60) * 60_000,
    exam.waktu_selesai?.getTime() ?? Infinity,
  )
}
