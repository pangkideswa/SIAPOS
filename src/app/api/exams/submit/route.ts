import "server-only"
import { NextRequest } from "next/server"
import { examService } from "@/services/exam.service"
import { ok, apiError } from "@/lib/api-utils"
import { requireApiUser, getExamStudentProfile } from "@/auth/api-authorization"

export async function POST(request: NextRequest) {
  try {
    const student = await getExamStudentProfile(await requireApiUser("siswa"))
    if (!student) return apiError(new Error("Profil siswa tidak ditemukan"), 404)

    const { participant_id, action, answers = [], instant, automatic } = await request.json()
    if (!Number.isSafeInteger(participant_id) || !Array.isArray(answers)
      || (action !== "save" && action !== "submit" && action !== "violation")) {
      return apiError(new Error("Permintaan jawaban tidak valid."), 400)
    }

    const result = await examService.recordStudentAnswers(participant_id, student.id, action, answers, instant === true, automatic === true)
    return ok(result)
  } catch (error) {
    return apiError(error)
  }
}
