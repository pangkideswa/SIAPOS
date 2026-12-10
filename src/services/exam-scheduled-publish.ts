import type { ExamStatus, ExamType } from "@/generated/prisma/enums"

export type ScheduledFollowupExam = {
  tipe: ExamType
  status: ExamStatus
  susulan_dari_id: number | null
  waktu_mulai: Date | null
  waktu_selesai: Date | null
}

export function isDueFollowupCbt(exam: ScheduledFollowupExam, now: Date): boolean {
  return exam.tipe === "CBT"
    && exam.status === "DRAFT"
    && exam.susulan_dari_id !== null
    && exam.waktu_mulai !== null
    && exam.waktu_selesai !== null
    && exam.waktu_mulai.getTime() <= now.getTime()
    && exam.waktu_selesai.getTime() > now.getTime()
}
