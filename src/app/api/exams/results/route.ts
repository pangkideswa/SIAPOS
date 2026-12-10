import "server-only"
import { NextRequest } from "next/server"
import { ok, apiError } from "@/lib/api-utils"
import { cbtResultsWhereForTeacher, requireApiUser, getExamStudentProfile } from "@/auth/api-authorization"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { remedialFinalScore } from "@/lib/cbt-remedial"

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru", "siswa")
    
    let whereClause: Prisma.ExamParticipantWhereInput = {}

    if (user.role === "siswa") {
      const student = await getExamStudentProfile(user)
      if (!student) return apiError(new Error("Profil siswa tidak ditemukan"), 404)
      whereClause = { student_id: student.id, status: { in: ["SELESAI", "CURANG"] } }
    } else if (user.role === "guru") {
      whereClause.exam = await cbtResultsWhereForTeacher(user)
    }

    const participants = await prisma.examParticipant.findMany({
      where: whereClause,
      include: {
        student: {
          select: {
            id: true,
            nama_lengkap: true,
            nis: true,
            kelas: true
          }
        },
        exam: {
          select: {
            id: true,
            kelas: true,
            judul: true,
            tipe: true,
            kkm: true,
            susulan_dari_id: true,
            susulan_dari: { select: { judul: true, waktu_mulai: true } },
            is_remedial: true,
            tampilkan_nilai: true,
            status: true,
            waktu_mulai: true,
            waktu_selesai: true,
            durasi_menit: true,
            paket_soal: {
              select: {
                mata_pelajaran: true,
                guru: { select: { nama_lengkap: true } }
              }
            },
            teaching_class: {
              select: {
                guru_nama: true,
                teacher: { select: { nama_lengkap: true } }
              }
            }
          }
        },
        answers: {
          select: {
            is_correct: true,
            nilai: true,
            bank_soal: { select: { tipe_soal: true } },
            jawaban_esai: true,
            selected_option_id: true
          }
        }
      },
      orderBy: { created_at: "desc" }
    })

    type Attempt = (typeof participants)[number]
    const originalAttempts = new Set(participants.filter((p) => !p.exam.susulan_dari_id)
      .map((p) => p.exam_id + ":" + p.student_id))
    const followups = new Map<string, { susulan?: Attempt; remedial?: Attempt }>()
    const isFinal = (p: Attempt | undefined): p is Attempt & { nilai_akhir: number } =>
      p?.status === "SELESAI" && p.nilai_akhir !== null &&
      !p.answers.some((a) => a.bank_soal.tipe_soal === "ESAI" && a.jawaban_esai !== null && a.nilai === null)

    for (const p of participants) {
      if (!p.exam.susulan_dari_id || user.role === "siswa") continue
      const key = p.exam.susulan_dari_id + ":" + p.student_id
      const entry = followups.get(key) ?? {}
      const kind = p.exam.is_remedial ? "remedial" : "susulan"
      const previous = entry[kind]
      if (!previous || previous.id < p.id) entry[kind] = p
      followups.set(key, entry)
    }

    const mapped = participants.map((p) => {
      let statusHasil = "Menunggu Penilaian"
      let jumlah_benar = 0
      let jumlah_salah = 0
      let jumlah_kosong = 0
      const jumlah_soal = p.answers.length
      
      const showScore = user.role !== "siswa" || p.exam.tampilkan_nilai
      const showKey = user.role !== "siswa" || (showScore && (p.exam.status === "SELESAI"
        || Boolean(p.exam.waktu_selesai && p.exam.waktu_selesai.getTime() <= Date.now())))
      if (showKey) p.answers.forEach(a => {
        if (a.is_correct === true) jumlah_benar++
        else if (a.is_correct === false) jumlah_salah++
        else if (!a.selected_option_id && !a.jawaban_esai) jumlah_kosong++ // simplistic check
      })

      const originalKey = (p.exam.susulan_dari_id ?? p.exam_id) + ":" + p.student_id
      const family = followups.get(originalKey)
      const entry = !p.exam.susulan_dari_id || (!originalAttempts.has(originalKey) && family?.susulan?.id === p.id)
        ? family
        : undefined
      const baseline = entry?.susulan ?? p
      const revised = entry && isFinal(baseline)
        ? isFinal(entry.remedial)
          ? remedialFinalScore(baseline.nilai_akhir, entry.remedial.nilai_akhir, p.exam.kkm)
          : baseline.nilai_akhir
        : null
      const officialResult = !p.exam.susulan_dari_id || (!originalAttempts.has(originalKey) && family?.susulan?.id === p.id)
      const finalScore = officialResult ? (entry ? revised : isFinal(p) ? p.nilai_akhir : null) : null
      const resultDate = p.exam.susulan_dari?.waktu_mulai ?? p.exam.waktu_mulai ?? p.waktu_mulai ?? p.created_at

      if (entry) {
        if (revised !== null) statusHasil = revised >= p.exam.kkm ? "Lulus" : "Tidak Lulus"
      } else if (showScore && p.status === "SELESAI" && p.nilai_akhir !== null) {
        statusHasil = p.nilai_akhir >= p.exam.kkm ? "Lulus" : "Tidak Lulus"
      } else if (p.status === "MENGERJAKAN") {
        statusHasil = "Menunggu Penilaian" // Technically still working
      }

      return {
        id: p.id,
        siswa_id: p.student.id,
        siswa_nama: p.student.nama_lengkap,
        siswa_nis: p.student.nis,
        siswa_kelas: p.student.kelas || "-",
        mata_pelajaran: p.exam.paket_soal.mata_pelajaran,
        guru_nama: p.exam.teaching_class?.teacher?.nama_lengkap
          || p.exam.teaching_class?.guru_nama || p.exam.paket_soal.guru?.nama_lengkap || "Sistem",
        ujian_id: p.exam_id,
        cbt_asal_id: p.exam.susulan_dari_id ?? p.exam_id,
        cbt_asal_judul: p.exam.susulan_dari?.judul ?? p.exam.judul,
        kelas_ujian: p.exam.kelas || p.student.kelas || "-",
        nama_ujian: p.exam.judul,
        jenis_ujian: p.exam.tipe === "QUIZ" ? "Quiz" : p.exam.tipe,
        durasi: p.exam.durasi_menit || 0,
        waktu_mulai: p.waktu_mulai?.toISOString() || "",
        waktu_selesai: p.waktu_selesai?.toISOString() || "",
        tanggal: p.created_at.toISOString(),
        nilai: showScore ? (entry ? revised : p.nilai_akhir) : null,
        kkm: p.exam.kkm,
        hasil_analitik: officialResult && user.role !== "siswa" && (baseline.waktu_mulai || baseline.status === "SELESAI") ? {
          nilai: finalScore,
          tanggal: resultDate.toISOString(),
        } : null,
        rincian_nilai: entry ? {
          awal: !p.exam.susulan_dari_id && isFinal(p) ? p.nilai_akhir : null,
          susulan: isFinal(entry.susulan) ? entry.susulan.nilai_akhir : null,
          remedial: isFinal(entry.remedial) ? entry.remedial.nilai_akhir : null,
        } : null,
        jumlah_soal,
        jumlah_benar,
        jumlah_salah,
        jumlah_kosong,
        status: statusHasil,
        catatan_evaluasi: p.catatan_guru || "",
      }
    })

    return ok(mapped)
  } catch (error) {
    return apiError(error)
  }
}
