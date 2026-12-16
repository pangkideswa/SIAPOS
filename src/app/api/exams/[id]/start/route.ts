import "server-only"
import { NextRequest } from "next/server"
import { doesExamMatchStudentClass, examService } from "@/services/exam.service"
import { examDeadline } from "@/lib/exam-datetime"
import { activeSessionToken } from "@/lib/exam-token"
import { prisma } from "@/lib/prisma"
import { ok, apiError } from "@/lib/api-utils"
import { requireApiUser, getExamStudentProfile } from "@/auth/api-authorization"

interface QuestionOption {
  id: number
  teks: string
}

interface QuestionItem {
  id: number
  nomor_urut: number
  bobot: number
  pertanyaan: string
  tipe_soal: string
  lampiran: unknown
  options: QuestionOption[]
}

// Deterministic Pseudo-Random Number Generator (LCG)
function seededRandom(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function shuffleWithSeed<T>(array: T[], seed: number): T[] {
  const rng = seededRandom(seed)
  const copy = [...array]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const student = await getExamStudentProfile(await requireApiUser("siswa"))
    if (!student) return apiError(new Error("Profil siswa tidak ditemukan"), 404)
    const examId = Number((await params).id)
    if (!Number.isSafeInteger(examId) || examId <= 0) {
      return apiError(new Error("ID ujian tidak valid"), 400)
    }
    const participant = await prisma.examParticipant.findUnique({
      where: { exam_id_student_id: { exam_id: examId, student_id: student.id } },
      select: {
        status: true, waktu_mulai: true,
        exam: { select: { tipe: true, status: true, durasi_menit: true, waktu_mulai: true, waktu_selesai: true } },
      },
    })
    if (participant?.status !== "MENGERJAKAN" || !participant.waktu_mulai || participant.exam.tipe !== "CBT") {
      return ok({ remaining_ms: null })
    }
    return ok({
      remaining_ms: participant.exam.status === "PUBLISH"
        ? Math.max(0, examDeadline(participant.exam, participant.waktu_mulai) - Date.now())
        : 0,
    })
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
    const user = await requireApiUser("siswa")
    const student = await getExamStudentProfile(user)
    if (!student) return apiError(new Error("Profil siswa tidak ditemukan"), 404)

    const examId = Number(id)
    if (isNaN(examId)) return apiError(new Error("ID ujian tidak valid"), 400)

    // 1. Fetch Exam
    const exam = await examService.getById(examId)
    if (!exam) return apiError(new Error("Ujian tidak ditemukan"), 404)

    if (!doesExamMatchStudentClass(exam.kelas, exam.teaching_class?.kelas, student.kelas || student.classroom?.name || "")) {
      return apiError(new Error("Ujian tidak tersedia untuk kelas Anda."), 403)
    }
    if (exam.status !== "PUBLISH" && exam.status !== "SELESAI") {
      return apiError(new Error("Ujian belum dipublikasikan."), 403)
    }

    const now = Date.now()
    const body = await request.json().catch(() => ({}))
    const asasLinks = exam.tipe === "CBT" ? await prisma.asasSessionExam.findMany({
      where: { exam_id: examId },
      select: { session: { select: { id: true, waktu_mulai: true, waktu_selesai: true } } },
      take: 2,
    }) : []
    let participant = await examService.getParticipant(examId, student.id)
    if (exam.susulan_dari_id !== null && !participant) {
      return apiError(new Error("Anda tidak terdaftar sebagai peserta CBT susulan ini."), 403)
    }
    if (!participant || participant.status === "BELUM_MULAI") {
      if (exam.status !== "PUBLISH"
        || (exam.waktu_mulai && now < exam.waktu_mulai.getTime())
        || now >= examDeadline(exam, new Date(now))) {
        return apiError(new Error("Ujian berada di luar jadwal pelaksanaan."), 403)
      }
      if (body.start === true) {
        let expectedToken = exam.tipe === "CBT" ? exam.token : null
        if (asasLinks.length) {
          const session = asasLinks[0].session
          if (asasLinks.length !== 1 || now < session.waktu_mulai.getTime() || now >= session.waktu_selesai.getTime()) {
            return apiError(new Error("CBT berada di luar sesi ASAS yang berlaku."), 403)
          }
          const exams = await prisma.exam.findMany({
            where: { tipe: "CBT", asasSessions: { some: { session_id: session.id } } },
            select: { token: true, token_expires_at: true },
          })
          const sharedToken = activeSessionToken(exams, new Date(now))
          if (!sharedToken) return apiError(new Error("Minta pengawas merilis token sesi ASAS yang aktif."), 403)
          expectedToken = sharedToken.code
        } else if (exam.tipe === "CBT" && exam.token && (!exam.token_expires_at || now >= exam.token_expires_at.getTime())) {
          return apiError(new Error("Token ujian kedaluwarsa. Minta token baru kepada pengawas."), 403)
        }
        const token = typeof body.token === "string" ? body.token.trim().toUpperCase() : ""
        if (expectedToken && token !== expectedToken.trim().toUpperCase()) {
          return apiError(new Error("Token ujian tidak sesuai."), 400)
        }
        if (!exam.paket_soal?.items.length) return apiError(new Error("Paket ujian belum berisi soal."), 409)
        if (!participant) {
          if (exam.susulan_dari_id !== null) {
            return apiError(new Error("Anda tidak terdaftar sebagai peserta CBT susulan ini."), 403)
          }
          await examService.enrollStudent(examId, student.id)
        }
        participant = await examService.getParticipant(examId, student.id)
        if (!participant) return apiError(new Error("Gagal mendaftarkan peserta."), 500)
        await examService.startExam(participant.id)
        participant = await examService.getParticipant(examId, student.id)
        if (!participant && exam.susulan_dari_id !== null) {
          return apiError(new Error("Anda tidak terdaftar sebagai peserta CBT susulan ini."), 403)
        }
      }
    }

    let remainingSeconds = (exam.durasi_menit || 60) * 60
    if (participant?.status === "MENGERJAKAN" && participant.waktu_mulai) {
      remainingSeconds = Math.max(0, Math.ceil((examDeadline(exam, participant.waktu_mulai) - Date.now()) / 1000))
      if (exam.status === "SELESAI" || remainingSeconds <= 0) {
        await examService.submitExam(participant.id)
        participant = await examService.getParticipant(examId, student.id)
      }
    }
    // 5. Sanitize questions & options (NEVER leak is_correct or pembahasan)
    let rawItems: QuestionItem[] =
      participant?.status !== "MENGERJAKAN"
        ? []
        : (exam.paket_soal?.items || []).map((item) => ({
            id: item.bank_soal.id,
            nomor_urut: item.nomor_urut,
            bobot: item.bobot,
            pertanyaan: item.bank_soal.pertanyaan,
            tipe_soal: item.bank_soal.tipe_soal,
            lampiran: item.bank_soal.lampiran,
            options: (item.bank_soal.options || []).map((opt) => ({
              id: opt.id,
              teks: opt.teks,
              // CRITICAL: is_correct is strictly omitted!
            })),
          }))

    // 6. Deterministic Shuffle per participant
    if (exam.acak_urutan_soal) {
      rawItems = shuffleWithSeed(rawItems, (participant?.id ?? 0) * 10007 + exam.id)
    }

    if (exam.acak_urutan_jawaban) {
      rawItems = rawItems.map((q) => ({
        ...q,
        options: q.options ? shuffleWithSeed(q.options, (participant?.id ?? 0) * 997 + q.id) : [],
      }))
    }

    const sanitizedExam = {
      id: exam.id,
      judul: exam.judul,
      tipe: exam.tipe,
      deskripsi: exam.deskripsi,
      durasi_menit: exam.durasi_menit,
      kkm: exam.kkm,
      tampilkan_nilai: exam.tampilkan_nilai,
      acak_urutan_soal: exam.acak_urutan_soal,
      acak_urutan_jawaban: exam.acak_urutan_jawaban,
      waktu_mulai: exam.waktu_mulai,
      waktu_selesai: exam.waktu_selesai,
      has_token: exam.tipe === "CBT" && (asasLinks.length > 0 || !!exam.token?.trim()),
      soal_items: rawItems,
      paket_soal: {
        id: exam.paket_soal?.id,
        judul: exam.paket_soal?.judul,
        mata_pelajaran: exam.paket_soal?.mata_pelajaran,
        items: rawItems.map((r) => ({
          bank_soal_id: r.id,
          nomor_urut: r.nomor_urut,
          bobot: r.bobot,
          bank_soal: {
            id: r.id,
            pertanyaan: r.pertanyaan,
            tipe_soal: r.tipe_soal,
            lampiran: r.lampiran,
            options: r.options,
          },
        })),
      },
    }

    return ok({
      participant: participant && {
        id: participant.id,
        status: participant.status,
        waktu_mulai: participant.waktu_mulai,
        violation_count: participant.violation_count,
        nilai_akhir: exam.tampilkan_nilai && participant.status === "SELESAI" ? participant.nilai_akhir : null,
        answers: participant.status === "MENGERJAKAN" ? participant.answers.map((answer) => ({
          bank_soal_id: answer.bank_soal_id,
          selected_option_id: answer.selected_option_id,
          jawaban_esai: answer.jawaban_esai,
        })) : [],
      },
      exam: sanitizedExam,
      remaining_seconds: remainingSeconds,
      total_soal: exam.paket_soal?.items.length ?? 0,
    }, "Ujian berhasil dimuat")
  } catch (error) {
    return apiError(error)
  }
}
