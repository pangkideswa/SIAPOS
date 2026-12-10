import "server-only"
import { NextRequest } from "next/server"
import { AppError, ok, apiError } from "@/lib/api-utils"
import { assertExamStaffAccess, requireApiUser } from "@/auth/api-authorization"
import { generateExamToken } from "@/lib/exam-token"
import { prisma } from "@/lib/prisma"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    if (isNaN(examId)) return apiError(new Error("ID ujian tidak valid"), 400)

    const exam = await prisma.exam.findUnique({
      where: { id: examId, tipe: "CBT" },
      select: { token: true, token_expires_at: true },
    })

    if (!exam) return apiError(new Error("Ujian tidak ditemukan"), 404)

    return ok(exam, "Token ujian berhasil diambil")
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const user = await requireApiUser("super_admin", "admin", "guru")
    await assertExamStaffAccess(user, Number(id))

    const examId = Number(id)
    if (isNaN(examId)) return apiError(new Error("ID ujian tidak valid"), 400)

    const body = await request.json()
    const { action, custom_token } = body

    let nextToken: string | null = null

    if (action === "remove") {
      nextToken = null
    } else if (action === "custom" && custom_token) {
      nextToken = String(custom_token).trim().toUpperCase()
    } else {
      // Default: generate random 6-character token
      nextToken = generateExamToken()
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "exams" WHERE id = ${examId} FOR UPDATE`
      if (await tx.asasSessionExam.findFirst({ where: { exam_id: examId } })) {
        throw new AppError("CBT ini memakai token sesi. Rilis token melalui Monitor ASAS.", 409)
      }
      return tx.exam.update({
        where: { id: examId, tipe: "CBT" },
        data: { token: nextToken, token_expires_at: nextToken ? new Date(Date.now() + 600_000) : null },
        select: { token: true, token_expires_at: true },
      })
    })

    return ok(
      updated,
      nextToken ? `Token ujian berhasil dirilis: ${nextToken}` : "Token ujian berhasil dinonaktifkan"
    )
  } catch (error) {
    return apiError(error)
  }
}

