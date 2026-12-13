import "server-only"
import { NextRequest } from "next/server"
import { examService } from "@/services/exam.service"
import { ok, apiError } from "@/lib/api-utils"
import { getExamStudentProfile, requireApiUser } from "@/auth/api-authorization"
import type { ExamType } from "@/generated/prisma/enums"

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("siswa")
    const { searchParams } = new URL(request.url)
    const tipe = searchParams.get("tipe") as ExamType | null

    const student = await getExamStudentProfile(user)

    if (!student) {
      return ok([]) // Return empty if student not found
    }

    const studentClass = student.kelas || student.classroom?.name || ""
    const items = await examService.getForStudent(studentClass, tipe ?? undefined, student.id)
    
    const mappedItems = items.map((item) => {
      const session = item.participants?.[0]
      const participant = session ? {
        ...session,
        nilai_akhir: item.tampilkan_nilai && session.status === "SELESAI" ? session.nilai_akhir : null,
      } : null
      const rest = Object.fromEntries(
        Object.entries(item).filter(([key]) => key !== "participants" && key !== "token")
      )
      return {
        ...rest,
        has_token: item.tipe === "CBT" && Boolean(item.token),
        participant,
      }
    })

    return ok(mappedItems)
  } catch (error) {
    return apiError(error)
  }
}
