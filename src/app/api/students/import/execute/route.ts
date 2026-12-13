import { NextRequest, NextResponse } from "next/server"
import { studentImportExportService } from "@/services/student.import-export.service"
import { ok, unauthorized, apiError } from "@/lib/api-utils"
import { getCurrentUser } from "@/auth/session"
import {
  importRowSchema,
  MAX_STUDENT_IMPORT_ROWS,
} from "@/services/student.import-export.service"

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || (user.role !== "super_admin" && user.role !== "admin")) {
      return unauthorized("Anda tidak memiliki akses ke fitur ini")
    }

    const body = await request.json()
    if (!Array.isArray(body)) {
      return NextResponse.json({ message: "Format data tidak valid, harus berupa array" }, { status: 400 })
    }

    const parsed = importRowSchema.array()
      .min(1, "Data kosong")
      .max(MAX_STUDENT_IMPORT_ROWS, `Maksimal ${MAX_STUDENT_IMPORT_ROWS} data siswa`)
      .safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ message: "Format atau jumlah data siswa tidak valid" }, { status: 400 })
    }

    const count = await studentImportExportService.executeImport(parsed.data)

    return ok({ count }, `${count} data siswa berhasil diimpor`)
  } catch (error) {
    console.error("Import execute error:", error)
    return apiError(error)
  }
}
