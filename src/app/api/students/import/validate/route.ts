import { NextRequest, NextResponse } from "next/server"
import { studentImportExportService } from "@/services/student.import-export.service"
import { ok, unauthorized, apiError } from "@/lib/api-utils"
import { getCurrentUser } from "@/auth/session"

const MAX_FILE_SIZE = 5 * 1024 * 1024
const XLSX_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
])

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || (user.role !== "super_admin" && user.role !== "admin")) {
      return unauthorized("Anda tidak memiliki akses ke fitur ini")
    }

    const formData = await request.formData()
    const file = formData.get("file")
    if (!(file instanceof File)) {
      return NextResponse.json({ message: "File tidak ditemukan" }, { status: 400 })
    }
    if (
      file.size <= 0 ||
      file.size > MAX_FILE_SIZE ||
      !file.name.toLowerCase().endsWith(".xlsx") ||
      (file.type !== "" && !XLSX_MIME_TYPES.has(file.type))
    ) {
      return NextResponse.json(
        { message: "File harus berupa XLSX dan berukuran maksimal 5 MB" },
        { status: 400 }
      )
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    if (buffer.subarray(0, 4).toString("binary") !== "PK\u0003\u0004") {
      return NextResponse.json({ message: "Isi file bukan arsip XLSX yang valid" }, { status: 400 })
    }
    
    const result = await studentImportExportService.validateImport(buffer)

    return ok(result, "Validasi selesai")
  } catch (error) {
    console.error("Import validate error:", error)
    return apiError(error)
  }
}
