import "server-only"
import { z } from "zod"
import { AppError, apiError, created, ok, parseWithSchema } from "@/lib/api-utils"
import { assertExamStaffAccess, isAdmin, requireApiUser } from "@/auth/api-authorization"
import { generateExamToken } from "@/lib/exam-token"
import { prisma } from "@/lib/prisma"
import { gradeLevel } from "@/lib/question-grade"
import { doesExamMatchStudentClass } from "@/services/exam.service"

const idSchema = z.number().int().positive().max(2_147_483_647)
const formSchema = z.object({
  student_ids: z.array(idSchema).min(1).max(1000),
  paket_soal_id: idSchema,
  waktu_mulai: z.string().datetime({ offset: true }),
  waktu_selesai: z.string().datetime({ offset: true }),
})
type Params = { params: Promise<{ id: string }> }

async function loadSource(params: Params["params"]) {
  const user = await requireApiUser("super_admin", "admin", "guru")
  const examId = parseWithSchema(idSchema, Number((await params).id))
  await assertExamStaffAccess(user, examId)
  const source = await prisma.exam.findUnique({
    where: { id: examId, tipe: "CBT", susulan_dari_id: null },
    include: {
      teaching_class: { select: { kelas: true } },
      paket_soal: { select: { mata_pelajaran: true } },
    },
  })
  if (!source) throw new AppError("CBT asal untuk ujian susulan tidak ditemukan.", 404)
  return { source, user }
}

async function eligibleStudents(source: Awaited<ReturnType<typeof loadSource>>["source"], studentIds?: number[]) {
  const students = await prisma.student.findMany({
    where: { status: "Aktif", ...(studentIds ? { id: { in: studentIds } } : {}) },
    select: {
      id: true, nama_lengkap: true, kelas: true, classroom: { select: { name: true } },
      exam_participants: { where: { exam_id: source.id }, select: { status: true } },
    },
    orderBy: { nama_lengkap: "asc" },
  })
  return students.flatMap((student) => {
    const kelas = student.kelas || student.classroom?.name || ""
    return doesExamMatchStudentClass(source.kelas, source.teaching_class?.kelas, kelas)
      ? [{ id: student.id, nama: student.nama_lengkap, kelas, status: student.exam_participants[0]?.status ?? "BELUM_MULAI" }]
      : []
  })
}

function packageScope(source: Awaited<ReturnType<typeof loadSource>>["source"], user: Awaited<ReturnType<typeof requireApiUser>>) {
  return {
    mata_pelajaran: { equals: source.paket_soal.mata_pelajaran, mode: "insensitive" as const },
    items: { some: {} },
    ...(!isAdmin(user) ? { OR: [{ id: source.paket_soal_id }, { guru: { user_id: user.id } }] } : {}),
  }
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const { source, user } = await loadSource(params)
    const [students, packages] = await Promise.all([
      eligibleStudents(source),
      prisma.paketSoal.findMany({
        where: packageScope(source, user),
        select: { id: true, judul: true, tingkat: true },
        orderBy: { created_at: "desc" },
      }),
    ])
    return ok({ students, packages, sourcePackageId: source.paket_soal_id })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const { source, user } = await loadSource(params)
    const input = parseWithSchema(formSchema, await request.json())
    const start = new Date(input.waktu_mulai)
    const end = new Date(input.waktu_selesai)
    const duration = (+end - +start) / 60_000
    if (start <= new Date() || !Number.isInteger(duration) || duration < 1 || duration > 720) {
      throw new AppError("Pilih jadwal mulai di masa depan dengan durasi 1–720 menit.", 400)
    }
    const ids = [...new Set(input.student_ids)]
    const [students, selectedPackage] = await Promise.all([
      eligibleStudents(source, ids),
      prisma.paketSoal.findFirst({
        where: { id: input.paket_soal_id, ...packageScope(source, user) },
        select: { id: true, tingkat: true },
      }),
    ])
    if (students.length !== ids.length) throw new AppError("Sebagian siswa bukan peserta yang memenuhi cakupan CBT asal.", 400)
    if (!selectedPackage) throw new AppError("Paket soal tidak tersedia untuk mapel CBT ini.", 400)
    const packageGrade = gradeLevel(selectedPackage.tingkat)
    if (packageGrade && students.some((student) => gradeLevel(student.kelas) !== packageGrade)) {
      throw new AppError("Pilih paket soal yang tingkatnya sesuai dengan peserta susulan.", 400)
    }

    const exam = await prisma.exam.create({
      data: {
        judul: `${source.judul} (Susulan)`, tipe: "CBT", susulan_dari_id: source.id,
        kelas: source.kelas, teaching_class_id: source.teaching_class_id, paket_soal_id: selectedPackage.id,
        deskripsi: source.deskripsi, waktu_mulai: start, waktu_selesai: end, durasi_menit: duration,
        kkm: source.kkm, percobaan_maksimal: 1, acak_urutan_soal: source.acak_urutan_soal,
        acak_urutan_jawaban: source.acak_urutan_jawaban, tampilkan_nilai: source.tampilkan_nilai,
        status: "DRAFT", token: generateExamToken(), token_expires_at: new Date(+start + 600_000),
        participants: { createMany: { data: ids.map((student_id) => ({ student_id })) } },
      },
      select: { id: true, judul: true },
    })
    return created(exam, "CBT susulan dibuat sebagai Draft.")
  } catch (error) {
    return apiError(error)
  }
}
