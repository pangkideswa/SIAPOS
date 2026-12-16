"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { useRouter } from "next/navigation"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DataTable, type Column } from "@/components/ui/data-table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ArrowLeft,
  Clock,
  Users,
  Calendar,
  RefreshCw,
  Download,
  AlertTriangle,
  MoreVertical,
  RotateCcw,
  Unlock,
  StopCircle,
  Search,
  ShieldAlert,
  KeyRound,
  Copy,
  FileCheck,
  FileText,
  Check,
  X,
  Award,
  Sparkles,
  Loader2,
  SlidersHorizontal,
  Plus,
} from "lucide-react"
import { toast } from "sonner"
import { formatDateTimeWIB } from "@/lib/date-utils"
import { canAddFollowupParticipants } from "@/features/cbt/utils/can-add-followup-participants"
import { CBTAddFollowupParticipantsDialog } from "./cbt-add-followup-participants-dialog"

interface CBTDetailPageProps {
  id: string
}

interface ParticipantAnswer {
  id?: number
  is_correct: boolean | null
  selected_option_id: number | null
  nilai?: number | string | null
}

interface CBTParticipant {
  id: number | null
  exam_id?: number
  student_id: number
  student?: {
    id?: number
    nama_lengkap?: string
    nisn?: string | null
    nis?: string | null
    kelas?: string
    user?: { name?: string | null }
  }
  status: "BELUM_MULAI" | "MENGERJAKAN" | "SELESAI" | "CURANG"
  waktu_mulai: string | null
  waktu_selesai: string | null
  nilai_akhir: number | string | null
  violation_count: number
  answers?: ParticipantAnswer[]
  created_at?: string | null
  updated_at?: string | null
}

interface CBTDetailExam {
  id: number
  judul: string
  kelas?: string
  kkm?: number
  status: string
  susulan_dari_id?: number | null
  is_remedial?: boolean
  paket_soal_id?: number
  paket_soal?: {
    judul?: string
    mata_pelajaran?: string
    guru?: { nama_lengkap?: string }
    _count?: { items?: number }
  }
  teaching_class?: {
    guru_nama?: string
    teacher?: { nama_lengkap?: string }
  }
  token?: string | null
  token_expires_at?: string | null
  waktu_mulai?: string
  waktu_selesai?: string
  durasi_menit?: number
  acak_urutan_soal?: boolean
  acak_urutan_jawaban?: boolean
  tampilkan_nilai?: boolean
}

interface CBTDetailData {
  exam: CBTDetailExam
  participants: CBTParticipant[]
  total_soal?: number
}

interface GradingOption {
  id: number
  teks?: string
  is_correct?: boolean
}

interface GradingAnswer {
  id: number
  selected_option_id: number | null
  selected_option_teks: string | null
  jawaban_esai: string | null
  is_correct: boolean | null
  nilai: number | null
}

interface GradingQuestion {
  number: number
  bank_soal_id: number
  pertanyaan: string
  tipe_soal: "ESAI" | "PILIHAN_GANDA" | "ISIAN_SINGKAT"
  bobot: number
  pembahasan: string | null
  options: GradingOption[]
  correct_option: GradingOption | null
  answer: GradingAnswer | null
}

interface GradingData {
  participant?: {
    id: number
    nama_lengkap?: string
    nisn?: string | null
    kelas?: string
    status?: string
    violation_count?: number
    catatan_guru?: string | null
  }
  exam?: {
    kkm?: number
  }
  questions: GradingQuestion[]
}

interface AiGradingResult {
  answer_id?: number
  skor: number
  bobot: number
  alasan: string
}

type ParticipantActionPayload =
  | { action: "remove_participant"; participant_id: number }
  | { action: "force_submit_all" }
  | { action: "force_submit"; participant_id: number }
  | { action: "reset"; participant_id: number; type: "unlock" | "restart" }

export function CBTDetailPage({ id }: CBTDetailPageProps) {
  const router = useRouter()
  const [data, setData] = useState<CBTDetailData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("semua")

  // Token Management
  const [examToken, setExamToken] = useState<string | null>(null)
  const [tokenExpiresAt, setTokenExpiresAt] = useState<string | null>(null)
  const isTokenExpired = !!examToken && (!tokenExpiresAt || Date.parse(tokenExpiresAt) <= Date.now())
  const [isTokenLoading, setIsTokenLoading] = useState(false)

  // Action Dialog States
  const [selectedParticipant, setSelectedParticipant] = useState<CBTParticipant | null>(null)
  const [actionType, setActionType] = useState<"unlock" | "restart" | "force_submit" | "force_submit_all" | "remove" | null>(null)
  const [isActionLoading, setIsActionLoading] = useState(false)
  const [isAddParticipantsOpen, setIsAddParticipantsOpen] = useState(false)

  // Essay Grading & Review Dialog States
  const [isGradingOpen, setIsGradingOpen] = useState(false)
  const [isGradingLoading, setIsGradingLoading] = useState(false)
  const [isAiGrading, setIsAiGrading] = useState(false)
  const [aiFeedbacks, setAiFeedbacks] = useState<Record<number, string>>({})
  const [gradingData, setGradingData] = useState<GradingData | null>(null)
  const [essayGrades, setEssayGrades] = useState<Record<number, number>>({})
  const [catatanGuru, setCatatanGuru] = useState("")
  const [isSavingGrade, setIsSavingGrade] = useState(false)

  // Real-time dynamic grading statistics & score recalculation
  const gradingSummary = useMemo(() => {
    if (!gradingData?.questions) return null
    let totalScore = 0
    let maxPossible = 0
    let correctCount = 0
    let wrongCount = 0
    let essayCount = 0
    let pgCount = 0
    let gradedEssayCount = 0

    gradingData.questions.forEach((q) => {
      maxPossible += q.bobot || 0
      if (q.tipe_soal === "ESAI") {
        essayCount++
        const score = q.answer?.id ? essayGrades[q.answer.id] ?? q.answer.nilai ?? 0 : 0
        totalScore += score
        if (q.answer?.id && essayGrades[q.answer.id] !== undefined) {
          gradedEssayCount++
        }
      } else {
        pgCount++
        if (q.answer?.is_correct) {
          correctCount++
          totalScore += q.bobot || 0
        } else {
          wrongCount++
        }
      }
    })

    const finalPct = maxPossible > 0 ? Math.round((totalScore / maxPossible) * 100) : 0
    const kkm = gradingData.exam?.kkm ?? 75
    const isLulus = finalPct >= kkm

    return {
      totalScore,
      maxPossible,
      finalPct,
      kkm,
      isLulus,
      correctCount,
      wrongCount,
      essayCount,
      pgCount,
      gradedEssayCount,
      totalQuestions: gradingData.questions.length,
    }
  }, [gradingData, essayGrades])

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setIsRefreshing(true)
    try {
      const res = await fetch(`/api/exams/${id}/participants`)
      const json = await res.json()
      const payload = json.data || json
      if ((json.success || json.data) && (payload.exam || payload.participants)) {
        setData(payload)
        setExamToken(payload.exam?.token || null)
        setTokenExpiresAt(payload.exam?.token_expires_at ?? null)
      } else {
        toast.error(json.error || json.message || "Gagal memuat data peserta")
      }
    } catch {
      toast.error("Terjadi kesalahan jaringan")
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Auto-refresh interval (every 10 seconds for live proctoring)
  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(() => {
      loadData(true)
    }, 10000)
    return () => clearInterval(interval)
  }, [autoRefresh, loadData])

  // Handle Token Generation & Removal
  async function handleGenerateToken(action: "generate" | "remove") {
    setIsTokenLoading(true)
    try {
      const res = await fetch(`/api/exams/${id}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const json = await res.json()
      if (json.success || json.data) {
        const token = json.data?.token !== undefined ? json.data.token : (json.token ?? null)
        setExamToken(token)
        setTokenExpiresAt(json.data?.token_expires_at ?? null)
        toast.success(json.message || "Token berhasil diperbarui")
      } else {
        toast.error(json.error || json.message || "Gagal memperbarui token")
      }
    } catch {
      toast.error("Terjadi kesalahan jaringan")
    } finally {
      setIsTokenLoading(false)
    }
  }

  function handleCopyToken() {
    if (!examToken) return
    if (!tokenExpiresAt || Date.parse(tokenExpiresAt) <= Date.now()) {
      toast.error("Token kedaluwarsa. Tekan Ganti Token untuk menerbitkan kode baru.")
      return
    }
    navigator.clipboard.writeText(examToken)
    toast.success(`Token ${examToken} berhasil disalin ke clipboard`)
  }

  // Open Essay Grading / Answer Sheet
  async function openGrading(participantId: number) {
    setIsGradingOpen(true)
    setIsGradingLoading(true)
    setGradingData(null)
    setAiFeedbacks({})

    try {
      const res = await fetch(`/api/exams/${id}/participants/${participantId}`)
      const json = await res.json()
      const payload = json.data || json
      if ((json.success || json.data) && (payload.participant || payload.questions)) {
        setGradingData(payload)
        setCatatanGuru(payload.participant?.catatan_guru || "")

        // Initialize essay grades
        const initialGrades: Record<number, number> = {}
        payload.questions?.forEach((q: GradingQuestion) => {
          if (q.answer && q.answer.id) {
            initialGrades[q.answer.id] = q.answer.nilai !== null ? Number(q.answer.nilai) : 0
          }
        })
        setEssayGrades(initialGrades)
      } else {
        toast.error(json.error || json.message || "Gagal memuat lembar jawaban")
        setIsGradingOpen(false)
      }
    } catch {
      toast.error("Gagal memuat lembar jawaban")
      setIsGradingOpen(false)
    } finally {
      setIsGradingLoading(false)
    }
  }

  // AI-Assisted Essay Grading
  async function handleAiGrade() {
    if (!gradingData?.participant?.id) return
    setIsAiGrading(true)
    try {
      const res = await fetch(`/api/exams/${id}/participants/${gradingData.participant.id}/ai-grade`, {
        method: "POST",
      })
      const json = await res.json()
      if (json.success && json.data) {
        const results = json.data.results || []
        if (results.length === 0) {
          toast.info(json.data.message || "Tidak ada soal esai untuk dikoreksi")
          return
        }

        const newGrades = { ...essayGrades }
        const newFeedbacks: Record<number, string> = {}
        let feedbackSummary = ""

        ;(results as AiGradingResult[]).forEach((r) => {
          if (r.answer_id) {
            newGrades[r.answer_id] = r.skor
            newFeedbacks[r.answer_id] = r.alasan
            feedbackSummary += `• Soal (Bobot ${r.bobot}): Skor ${r.skor}/${r.bobot} — ${r.alasan}\n`
          }
        })

        setEssayGrades(newGrades)
        setAiFeedbacks(newFeedbacks)
        if (feedbackSummary && !catatanGuru) {
          setCatatanGuru(`[Evaluasi Koreksi AI]:\n${feedbackSummary}`)
        }
        toast.success(json.data.summary || "Rekomendasi skor AI berhasil dimuat!")
      } else {
        toast.error(json.error || "Gagal melakukan penilaian AI")
      }
    } catch {
      toast.error("Terjadi gangguan koneksi ke layanan AI")
    } finally {
      setIsAiGrading(false)
    }
  }

  // Save Essay Grades
  async function handleSaveGrades() {
    if (!gradingData?.participant?.id) return
    setIsSavingGrade(true)

    try {
      const gradesPayload = Object.entries(essayGrades).map(([answerId, nilai]) => ({
        answer_id: Number(answerId),
        nilai: Number(nilai),
      }))

      const res = await fetch(`/api/exams/${id}/participants/${gradingData.participant.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grades: gradesPayload,
          catatan_guru: catatanGuru,
        }),
      })
      const json = await res.json()

      if (json.success) {
        toast.success("Penilaian berhasil disimpan & nilai akhir diperbarui!")
        setIsGradingOpen(false)
        await loadData(true)
      } else {
        toast.error(json.error || "Gagal menyimpan penilaian")
      }
    } catch {
      toast.error("Terjadi gangguan koneksi")
    } finally {
      setIsSavingGrade(false)
    }
  }

  // Execute Proctor Actions
  async function handleExecuteAction() {
    if (!actionType) return
    const participantId = selectedParticipant?.id
    if (actionType !== "force_submit_all" && participantId == null) {
      toast.error("Pilih peserta ujian terlebih dahulu.")
      return
    }
    setIsActionLoading(true)

    try {
      let payload: ParticipantActionPayload = { action: "force_submit_all" }

      if (actionType === "force_submit_all") {
        payload = { action: "force_submit_all" }
      } else if (participantId != null) {
        if (actionType === "remove") {
          payload = { action: "remove_participant", participant_id: participantId }
        } else if (actionType === "force_submit") {
          payload = { action: "force_submit", participant_id: participantId }
        } else if (actionType === "unlock") {
          payload = { action: "reset", participant_id: participantId, type: "unlock" }
        } else {
          payload = { action: "reset", participant_id: participantId, type: "restart" }
        }
      }

      const res = await fetch(`/api/exams/${id}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()

      if (json.success) {
        if (json.data?.failed) toast.warning(json.message)
        else toast.success(json.message || "Aksi berhasil dieksekusi")
        setActionType(null)
        setSelectedParticipant(null)
        await loadData(true)
      } else {
        toast.error(json.error || json.message || "Gagal mengeksekusi aksi")
      }
    } catch {
      toast.error("Gagal menghubungi server")
    } finally {
      setIsActionLoading(false)
    }
  }

  async function handleExportExcel() {
    if (!data || filteredParticipants.length === 0) {
      toast.error("Tidak ada data untuk diekspor")
      return
    }

    const exam = data.exam
    const totalSoal = data.total_soal || exam.paket_soal?._count?.items || 0
    const kkm = exam.kkm ?? 75
    const rows = filteredParticipants.map((participant, index) => ({
      No: index + 1,
      "Nama Siswa": participant.student?.nama_lengkap || participant.student?.user?.name || "-",
      NISN: String(participant.student?.nisn || participant.student?.nis || "-"),
      Kelas: participant.student?.kelas || exam.kelas || "-",
      "Status Ujian": participant.status,
      "Soal Terjawab": `${participant.answers?.length ?? 0}/${totalSoal}`,
      Benar: participant.answers?.filter((answer: { is_correct: boolean | null }) => answer.is_correct).length ?? 0,
      Salah: participant.answers?.filter((answer: { is_correct: boolean | null; selected_option_id: number | null }) =>
        answer.is_correct === false && answer.selected_option_id).length ?? 0,
      "Nilai Akhir": participant.nilai_akhir == null ? null : Number(participant.nilai_akhir),
      KKM: kkm,
      Keterangan: participant.nilai_akhir == null ? "-" : Number(participant.nilai_akhir) >= kkm ? "LULUS" : "REMEDIAL",
      "Jumlah Pelanggaran": participant.violation_count ?? 0,
    }))

    try {
      const { exportToExcel } = await import("@/lib/excel-export")
      const title = exam.judul.replace(/[^a-zA-Z0-9]/g, "_")
      exportToExcel(rows, `Rekap_Nilai_${title}_${new Date().toISOString().slice(0, 10)}`, "Rekap CBT")
      toast.success("Rekap nilai berhasil diunduh")
    } catch {
      toast.error("Gagal mengunduh rekap nilai")
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col justify-center items-center h-[60vh] gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm font-medium text-muted-foreground">Memuat Lembar Pengawasan CBT...</p>
      </div>
    )
  }

  if (!data || !data.exam) {
    return (
      <div className="space-y-6">
        <PageHeader title="Detail CBT" description="Ujian CBT tidak ditemukan" />
        <Button variant="outline" onClick={() => router.push("/guru/cbt")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali ke CBT
        </Button>
      </div>
    )
  }

  const { exam, participants, total_soal } = data

  const totalSiswa = participants.length
  const existingStudentIds = participants.map((participant) => participant.student_id)
  const canAddParticipants = Boolean(exam.susulan_dari_id)
    && canAddFollowupParticipants(exam.status, participants.map((participant) => participant.status))
  const belumMulaiCount = participants.filter((r) => r.status === "BELUM_MULAI").length
  const mengerjakanCount = participants.filter((r) => r.status === "MENGERJAKAN").length
  const selesaiCount = participants.filter((r) => r.status === "SELESAI").length
  const curangCount = participants.filter((r) => r.status === "CURANG").length

  const selesaiWithNilai = participants.filter((r) => r.nilai_akhir !== null)
  const rataNilai =
    selesaiWithNilai.length > 0
      ? selesaiWithNilai.reduce((acc: number, r) => acc + Number(r.nilai_akhir ?? 0), 0) / selesaiWithNilai.length
      : 0
  const lulusCount = selesaiWithNilai.filter((r) => Number(r.nilai_akhir) >= (exam.kkm || 75)).length
  const lulusPersen = selesaiWithNilai.length > 0 ? Math.round((lulusCount / selesaiWithNilai.length) * 100) : 0

  // Filter participants
  const filteredParticipants = participants.filter((p) => {
    const studentName = (p.student?.nama_lengkap || p.student?.user?.name || "").toLowerCase()
    const nisn = (p.student?.nisn || p.student?.nis || "").toLowerCase()
    const matchesSearch = !search || studentName.includes(search.toLowerCase()) || nisn.includes(search.toLowerCase())
    const matchesStatus = statusFilter === "semua" || p.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const participantColumns: Column<CBTParticipant>[] = [
    {
      key: "siswa_nama",
      header: "Nama Siswa",
      render: (item) => {
        const studentName = item.student?.nama_lengkap || item.student?.user?.name || "Unknown"
        const nisn = item.student?.nisn || item.student?.nis || "—"
        const initials = String(studentName)
          .split(" ")
          .map((n: string) => n[0])
          .join("")
          .toUpperCase()
          .slice(0, 2)
        return (
          <div
            className={`flex items-center gap-3 ${item.id ? "cursor-pointer group" : ""}`}
            onClick={() => item.id && openGrading(item.id)}
          >
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 text-primary font-bold text-xs shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
              {initials}
            </div>
            <div>
              <p className="font-semibold text-sm group-hover:text-primary transition-colors flex items-center gap-1.5">
                {studentName}
                {item.id && <FileCheck className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100" />}
              </p>
              <p className="text-xs text-muted-foreground">NISN: {nisn}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: "status",
      header: "Status",
      render: (item) => {
        const statusMap: Record<string, { label: string; color: string }> = {
          BELUM_MULAI: { label: "Belum Mulai", color: "bg-muted text-muted-foreground" },
          MENGERJAKAN: { label: "Mengerjakan", color: "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300" },
          SELESAI: { label: "Selesai", color: "bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300" },
          CURANG: { label: "Pelanggaran", color: "bg-destructive/15 text-destructive font-bold" },
        }
        const s = statusMap[item.status] || statusMap["BELUM_MULAI"]
        return <Badge className={`${s.color} text-xs font-medium`}>{s.label}</Badge>
      },
    },
    {
      key: "progres",
      header: "Progres Soal",
      render: (item) => {
        const answered = item.answers?.length || 0
        const total = total_soal || exam.paket_soal?._count?.items || 0
        const percent = total > 0 ? Math.round((answered / total) * 100) : 0
        return (
          <div className="space-y-1">
            <span className="text-xs font-semibold">
              {answered} / {total}
            </span>
            <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: `${percent}%` }} />
            </div>
          </div>
        )
      },
    },
    {
      key: "benar_salah",
      header: "Benar / Salah",
      render: (item) => {
        if (item.status !== "SELESAI" && item.status !== "CURANG") {
          return <span className="text-xs text-muted-foreground">—</span>
        }
        const benar = item.answers?.filter((a) => a.is_correct).length || 0
        const salah = item.answers?.filter((a) => !a.is_correct && a.selected_option_id).length || 0
        return (
          <span className="text-xs font-medium">
            <span className="text-green-600 font-bold">{benar}</span> /{" "}
            <span className="text-red-500 font-bold">{salah}</span>
          </span>
        )
      },
    },
    {
      key: "nilai",
      header: "Nilai",
      render: (item) => {
        if (item.nilai_akhir === null) return <span className="text-muted-foreground text-xs">—</span>
        const nilai = Math.round(Number(item.nilai_akhir))
        const lulus = nilai >= (exam.kkm || 75)
        return (
          <div className="flex items-center gap-1.5">
            <span className={`text-base font-bold ${lulus ? "text-green-600" : "text-destructive"}`}>
              {nilai}
            </span>
          </div>
        )
      },
    },
    {
      key: "pelanggaran",
      header: "Pelanggaran",
      render: (item) => {
        const count = item.violation_count || 0
        if (count === 0) return <span className="text-xs text-muted-foreground">0</span>
        return (
          <Badge className={`${count >= 3 ? "bg-red-500 text-white" : "bg-destructive/15 text-destructive"} font-bold text-xs`}>
            <ShieldAlert className="mr-1 h-3 w-3" />
            {count}/3
          </Badge>
        )
      },
    },
    {
      key: "waktu",
      header: "Waktu",
      render: (item) => {
        if (!item.waktu_mulai) return <span className="text-muted-foreground text-xs">—</span>
        const start = new Date(item.waktu_mulai).getTime()
        const end = item.waktu_selesai ? new Date(item.waktu_selesai).getTime() : Date.now()
        const mins = Math.max(1, Math.round((end - start) / 60000))
        return <span className="text-xs text-muted-foreground">{mins} mnt</span>
      },
    },
    {
      key: "aksi",
      header: "Aksi Pengawas",
      render: (item) => {
        if (!item.id) {
          return <span className="text-xs text-muted-foreground italic">Belum login</span>
        }
        return (
          <div className="flex items-center gap-1.5">
            {item.status === "CURANG" && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-semibold px-2 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                onClick={() => {
                  setSelectedParticipant(item)
                  setActionType("unlock")
                }}
                title="Buka kunci ujian siswa"
              >
                <Unlock className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                Buka Kunci
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8" />}>
                <MoreVertical className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {exam.susulan_dari_id != null &&
                  (exam.status === "DRAFT" || exam.status === "PUBLISH") &&
                  item.status === "BELUM_MULAI" && !item.waktu_mulai && (
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => {
                        setSelectedParticipant(item)
                        setActionType("remove")
                      }}
                    >
                      Hapus peserta
                    </DropdownMenuItem>
                  )}
                {/* Koreksi & Detail Lembar Jawaban */}
                <DropdownMenuItem
                  disabled={item.id === null}
                  onClick={() => item.id !== null && openGrading(item.id)}
                >
                  <FileCheck className="mr-2 h-4 w-4 text-primary" />
                  Koreksi & Lembar Jawaban
                </DropdownMenuItem>

                {/* Unlock / Continue */}
                {(item.status === "CURANG" || item.status === "MENGERJAKAN") && (
                  <DropdownMenuItem
                    onClick={() => {
                      setSelectedParticipant(item)
                      setActionType("unlock")
                    }}
                  >
                    <Unlock className="mr-2 h-4 w-4 text-emerald-600" />
                    Buka Kunci / Lanjutkan
                  </DropdownMenuItem>
                )}

                {/* Force Submit */}
                {item.status === "MENGERJAKAN" && (
                  <DropdownMenuItem
                    onClick={() => {
                      setSelectedParticipant(item)
                      setActionType("force_submit")
                    }}
                  >
                    <StopCircle className="mr-2 h-4 w-4 text-amber-600" />
                    Paksa Selesai (Submit)
                  </DropdownMenuItem>
                )}

                {/* Complete Restart */}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => {
                    setSelectedParticipant(item)
                    setActionType("restart")
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4 text-destructive" />
                  Reset Ulang Ujian
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.judul}
        description={`Pengawasan & Evaluasi Ujian — Kelas ${exam.kelas || "Semua Kelas"}${
          exam.teaching_class?.guru_nama || exam.teaching_class?.teacher?.nama_lengkap || exam.paket_soal?.guru?.nama_lengkap
            ? ` • Guru: ${exam.teaching_class?.guru_nama || exam.teaching_class?.teacher?.nama_lengkap || exam.paket_soal?.guru?.nama_lengkap}`
            : ""
        }${exam.paket_soal?.mata_pelajaran ? ` • Mapel: ${exam.paket_soal.mata_pelajaran}` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push("/guru/cbt")}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Kembali
            </Button>
            {/\bASAS\b/i.test(exam.judul) && (
              <Dialog>
                <DialogTrigger render={<Button size="sm" className="bg-amber-300 font-semibold text-slate-950 hover:bg-amber-400" />}>
                  Panduan Pengawas ASAS
                </DialogTrigger>
                <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Panduan Pengawas ASAS</DialogTitle>
                    <DialogDescription>{exam.judul}</DialogDescription>
                  </DialogHeader>
                  <dl className="grid gap-2 rounded-lg border p-3">
                    <div>
                      <dt className="text-muted-foreground">Jadwal (WIB)</dt>
                      <dd className="font-medium">
                        {exam.waktu_mulai ? formatDateTimeWIB(exam.waktu_mulai) : "—"} s/d{" "}
                        {exam.waktu_selesai ? formatDateTimeWIB(exam.waktu_selesai) : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Kelas dan durasi</dt>
                      <dd className="font-medium">{exam.kelas || "Semua Kelas"} · {exam.durasi_menit || 60} menit</dd>
                    </div>
                  </dl>
                  <ol className="list-decimal space-y-2 pl-5">
                    <li>Minta siswa masuk ke SIAPOS dan pilih ujian yang sesuai di menu CBT.</li>
                    <li>Bagikan token hanya kepada peserta di ruang ujian. Jika token kedaluwarsa, tekan <strong>Ganti Token</strong> untuk menerbitkan kode baru yang berlaku 10 menit. Peserta yang sudah mulai bisa tetap mengerjakan.</li>
                    <li>Jika layar siswa terkunci, cari nama siswa di monitor CBT lalu tekan <strong>Buka Kunci</strong>. Minta siswa menekan <strong>Cek Status Buka Kunci</strong> jika layar masih terkunci.</li>
                    <li>Untuk soal esai, nilai akhir yang tampil sebelum koreksi masih sementara. Tekan ikon titik tiga pada baris siswa, pilih <strong>Koreksi &amp; Lembar Jawaban</strong>, lalu koreksi manual atau gunakan koreksi AI. Periksa hasil koreksi AI sebelum menyimpan nilai.</li>
                    <li>Gunakan <strong>Reset Ulang Ujian</strong> melalui menu titik tiga jika kendala mengharuskan siswa mengulang dari awal. Reset menghapus jawaban dan progres percobaan siswa tersebut. Siswa harus mulai lagi sebelum batas waktu bersama habis.</li>
                    <li>Waktu pengerjaan mengikuti jadwal mulai dan durasi ujian di server. Siswa yang terlambat hanya mendapat sisa waktu sampai batas ujian.</li>
                    <li>Pantau status, progres soal, dan pelanggaran di Daftar Pengawasan Peserta. Gunakan Refresh jika data belum terlihat terbaru.</li>
                    <li>Setelah ujian, periksa status peserta dan gunakan Ekspor Rekap Excel untuk mengunduh rekap.</li>
                  </ol>
                </DialogContent>
              </Dialog>
            )}
            {exam.paket_soal_id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/guru/paket-soal/${exam.paket_soal_id}`)}
                className="gap-1.5 border-primary/40 text-primary hover:bg-primary/10 font-medium"
                title="Buka halaman paket soal untuk melihat dan mengubah bobot butir soal"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Atur Bobot Soal Paket</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={autoRefresh ? "border-green-500 text-green-600 bg-green-500/10" : ""}
            >
              <span
                className={`w-2 h-2 rounded-full mr-2 ${autoRefresh ? "bg-green-500 animate-pulse" : "bg-muted"}`}
              />
              {autoRefresh ? "Live Monitor Aktif" : "Aktifkan Live Monitor"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => loadData()} disabled={isRefreshing}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {mengerjakanCount > 0 && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setActionType("force_submit_all")}
              >
                <StopCircle className="mr-1.5 h-4 w-4" />
                Selesaikan Semua ({mengerjakanCount})
              </Button>
            )}
            <Button size="sm" onClick={handleExportExcel} className="bg-primary text-white">
              <Download className="mr-1.5 h-4 w-4" />
              Ekspor Rekap Excel
            </Button>
          </div>
        }
      />

      {/* Prominent Quick Token Bar */}
      <Card
        className={`border-2 transition-colors ${
          examToken
            ? "border-primary/40 bg-primary/5 shadow-xs"
            : "border-amber-500/40 bg-amber-500/5 shadow-xs"
        }`}
      >
        <CardContent className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                examToken ? "bg-primary text-white shadow-sm" : "bg-amber-500 text-white shadow-sm"
              }`}
            >
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Token Ujian CBT:
                </span>
                {examToken ? (
                  <Badge className="bg-primary text-white font-mono text-base tracking-wider font-bold px-3 py-0.5">
                    {examToken}
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-amber-700 dark:text-amber-300 border-amber-500/50 bg-amber-500/10 font-bold text-xs"
                  >
                    Belum Dirilis (Siswa Masuk Bebas)
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {examToken ? (
                  isTokenExpired || !tokenExpiresAt
                    ? "Token kedaluwarsa. Tekan Ganti Token Baru sebelum membagikan kode ke peserta."
                    : `Berlaku sampai ${formatDateTimeWIB(tokenExpiresAt)}. Bagikan hanya kepada peserta di ruang ujian.`
                ) : "Token belum aktif. Siswa dapat langsung memulai ujian tanpa verifikasi token guru."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {examToken ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-semibold gap-1.5"
                  onClick={handleCopyToken}
                  disabled={isTokenExpired || isTokenLoading}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin Token
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-semibold gap-1.5"
                  onClick={() => handleGenerateToken("generate")}
                  disabled={isTokenLoading}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isTokenLoading ? "animate-spin" : ""}`} />
                  Ganti Token Baru
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => handleGenerateToken("remove")}
                  disabled={isTokenLoading}
                >
                  Nonaktifkan
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                className="h-8 text-xs font-bold gap-1.5 bg-primary text-white shadow-sm"
                onClick={() => handleGenerateToken("generate")}
                disabled={isTokenLoading}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {isTokenLoading ? "Merilis Token..." : "Rilis Token Ujian Sekarang"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Live Proctoring Summary Cards */}
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Total Siswa</p>
          <p className="text-2xl font-bold mt-1">{totalSiswa}</p>
        </Card>
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Belum Mulai</p>
          <p className="text-2xl font-bold mt-1 text-muted-foreground">{belumMulaiCount}</p>
        </Card>
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Sedang Ujian</p>
          <p className="text-2xl font-bold mt-1 text-blue-600">{mengerjakanCount}</p>
        </Card>
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Selesai</p>
          <p className="text-2xl font-bold mt-1 text-green-600">{selesaiCount}</p>
        </Card>
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Pelanggaran</p>
          <p className="text-2xl font-bold mt-1 text-destructive">{curangCount}</p>
        </Card>
        <Card className="p-4 bg-card">
          <p className="text-xs text-muted-foreground font-medium">Rata-rata Nilai</p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-bold text-primary">{rataNilai.toFixed(1)}</span>
            <span className="text-xs text-muted-foreground">({lulusPersen}% Lulus)</span>
          </div>
        </Card>
      </div>

      {/* Main Content Layout */}
      <div className="grid gap-6 md:grid-cols-4">
        {/* Table & Monitoring Area */}
        <div className="md:col-span-3 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  Daftar Pengawasan Peserta ({filteredParticipants.length})
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {canAddParticipants && (
                    <Button variant="outline" size="sm" onClick={() => setIsAddParticipantsOpen(true)}>
                      <Plus className="h-4 w-4" /> Tambah Peserta
                    </Button>
                  )}
                  <div className="relative flex-1 sm:w-60">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Cari siswa atau NISN..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-8 px-2.5 text-xs rounded-lg border bg-background text-foreground outline-none"
                  >
                    <option value="semua">Semua Status</option>
                    <option value="BELUM_MULAI">Belum Mulai</option>
                    <option value="MENGERJAKAN">Sedang Mengerjakan</option>
                    <option value="SELESAI">Selesai</option>
                    <option value="CURANG">Pelanggaran</option>
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <DataTable
                data={filteredParticipants}
                columns={participantColumns}
                emptyMessage="Tidak ada data peserta yang cocok dengan filter pencarian"
              />
            </CardContent>
          </Card>
        </div>

        {/* Informasi dan aturan ujian */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">Informasi Ujian</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <p className="text-muted-foreground">Paket Soal</p>
                <p className="font-semibold text-sm mt-0.5">{exam.paket_soal?.judul ?? "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Target Kelas</p>
                <p className="font-semibold text-sm mt-0.5">{exam.kelas || "Semua Kelas"}</p>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-muted-foreground">Durasi Pengerjaan</p>
                  <p className="font-semibold">{exam.durasi_menit || 60} Menit</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-muted-foreground">Jadwal Pelaksanaan</p>
                  <p className="font-semibold text-xs sm:text-sm">
                    {exam.waktu_mulai ? formatDateTimeWIB(exam.waktu_mulai) : "—"} s/d{" "}
                    {exam.waktu_selesai ? formatDateTimeWIB(exam.waktu_selesai) : "—"}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Nilai KKM:</span>
                  <span className="font-bold">{exam.kkm || 75}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge className={exam.status === "PUBLISH" ? "bg-green-100 text-green-800" : "bg-muted"}>
                    {exam.status}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">Aturan CBT</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Acak Soal</span>
                <Badge variant={exam.acak_urutan_soal ? "default" : "outline"}>
                  {exam.acak_urutan_soal ? "Aktif" : "Tidak"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Acak Pilihan Jawaban</span>
                <Badge variant={exam.acak_urutan_jawaban ? "default" : "outline"}>
                  {exam.acak_urutan_jawaban ? "Aktif" : "Tidak"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tampilkan Nilai Langsung</span>
                <Badge variant={exam.tampilkan_nilai ? "default" : "outline"}>
                  {exam.tampilkan_nilai ? "Ya" : "Rahasia"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {isAddParticipantsOpen && canAddParticipants && exam.susulan_dari_id != null && (
        <CBTAddFollowupParticipantsDialog
          examId={exam.id}
          sourceExamId={exam.susulan_dari_id}
          remedial={exam.is_remedial ?? false}
          existingStudentIds={existingStudentIds}
          onClose={() => setIsAddParticipantsOpen(false)}
          onAdded={() => {
            setIsAddParticipantsOpen(false)
            void loadData(true)
          }}
        />
      )}

      {/* Confirmation Dialogs for Proctor Actions */}
      <ConfirmDialog
        open={actionType === "remove"}
        onOpenChange={(open) => {
          if (!open && !isActionLoading) setActionType(null)
        }}
        title="Hapus peserta?"
        description={`${selectedParticipant?.student?.nama_lengkap ?? "Siswa ini"} akan dikeluarkan dari daftar peserta ujian ini.`}
        onConfirm={handleExecuteAction}
        isLoading={isActionLoading}
      />
      <Dialog open={actionType !== null && actionType !== "remove"} onOpenChange={(open) => !open && setActionType(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 shrink-0">
                <AlertTriangle className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle>
                  {actionType === "force_submit_all"
                    ? "Selesaikan Ujian Semua Siswa?"
                    : actionType === "force_submit"
                    ? "Paksa Selesai Ujian Siswa?"
                    : actionType === "unlock"
                    ? "Buka Kunci Ujian Siswa?"
                    : "Reset Ulang Ujian Siswa?"}
                </DialogTitle>
                <DialogDescription>
                  {actionType === "force_submit_all"
                    ? `Seluruh ${mengerjakanCount} siswa yang masih berstatus mengerjakan akan otomatis dikumpulkan dan dinilai sekarang.`
                    : actionType === "force_submit"
                    ? `Jawaban ${selectedParticipant?.student?.nama_lengkap || "siswa"} akan otomatis dikumpulkan dan dinilai saat ini.`
                    : actionType === "unlock"
                    ? `Pelanggaran akan dinolkan dan ${selectedParticipant?.student?.nama_lengkap || "siswa"} dapat langsung melanjutkan ujian.`
                    : `PERINGATAN: Seluruh jawaban yang telah diisi oleh ${selectedParticipant?.student?.nama_lengkap || "siswa"} akan dihapus total dan siswa memulai dari nomor 1.`}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setActionType(null)} disabled={isActionLoading}>
              Batal
            </Button>
            <Button
              onClick={handleExecuteAction}
              disabled={isActionLoading}
              className={actionType === "restart" ? "bg-destructive hover:bg-destructive/90 text-white" : "bg-primary text-white"}
            >
              {isActionLoading ? "Memproses..." : "Ya, Lanjutkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Koreksi Manual Esai & Review Lembar Jawaban Siswa */}
      <Dialog open={isGradingOpen} onOpenChange={setIsGradingOpen}>
        <DialogContent className="w-[96vw] max-w-5xl sm:max-w-5xl lg:max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden shadow-2xl rounded-2xl border bg-background">
          <DialogHeader className="p-5 sm:p-6 pb-4 border-b bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <FileCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg sm:text-xl font-bold tracking-tight">
                      Lembar Jawaban: {gradingData?.participant?.nama_lengkap || "Siswa"}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                      <span>NISN: <strong>{gradingData?.participant?.nisn || "—"}</strong></span>
                      <span>•</span>
                      <span>Kelas: <strong>{gradingData?.participant?.kelas || "—"}</strong></span>
                      <span>•</span>
                      <span>Status: <Badge variant="outline" className="text-[10px] uppercase font-bold py-0">{gradingData?.participant?.status || "—"}</Badge></span>
                      <span>•</span>
                      <span>
                        Pelanggaran:{" "}
                        <Badge
                          className={`text-[10px] font-bold py-0 ${
                            (gradingData?.participant?.violation_count || 0) >= 3
                              ? "bg-rose-500 text-white"
                              : "bg-destructive/15 text-destructive"
                          }`}
                        >
                          {gradingData?.participant?.violation_count || 0}/3
                        </Badge>
                      </span>
                    </DialogDescription>
                  </div>
                </div>
              </div>

              {/* Top Right: Score Overview & AI Button */}
              <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                {gradingData?.questions?.some((q) => q.tipe_soal === "ESAI") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAiGrade}
                    disabled={isAiGrading || isGradingLoading}
                    className="h-9 text-xs gap-1.5 border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:border-purple-800 dark:text-purple-300 font-semibold shadow-xs"
                  >
                    {isAiGrading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-600" />
                        <span>Menganalisis Jawaban...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                        <span>Bantu Koreksi Esai AI</span>
                      </>
                    )}
                  </Button>
                )}

                {gradingSummary && (
                  <div className="flex items-center gap-3 bg-card border rounded-xl p-2.5 px-4 shadow-xs">
                    <div className="text-right">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Nilai Akhir</span>
                      <div className="flex items-baseline gap-1 justify-end">
                        <span className="text-2xl sm:text-3xl font-bold text-primary leading-none">
                          {gradingSummary.finalPct}
                        </span>
                        <span className="text-xs text-muted-foreground font-semibold">/ 100</span>
                      </div>
                    </div>
                    <Badge
                      className={`text-xs px-2 py-0.5 font-bold ${
                        gradingSummary.isLulus
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300"
                      }`}
                    >
                      {gradingSummary.isLulus ? "LULUS" : `REMEDIAL (KKM ${gradingSummary.kkm})`}
                    </Badge>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Summary Pill Bar */}
            {gradingSummary && (
              <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                <span className="text-muted-foreground font-medium">Ringkasan:</span>
                <span className="bg-muted px-2.5 py-0.5 rounded-full text-foreground font-semibold">
                  {gradingSummary.totalQuestions} Butir Soal
                </span>
                <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 px-2.5 py-0.5 rounded-full font-semibold">
                  ✓ {gradingSummary.correctCount} PG Benar
                </span>
                <span className="bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 px-2.5 py-0.5 rounded-full font-semibold">
                  ✗ {gradingSummary.wrongCount} PG Salah
                </span>
                {gradingSummary.essayCount > 0 && (
                  <span className="bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 px-2.5 py-0.5 rounded-full font-semibold">
                    ✎ {gradingSummary.essayCount} Soal Esai
                  </span>
                )}
              </div>
            )}
          </DialogHeader>

          {/* Question & Answer List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-muted/10">
            {isGradingLoading ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm font-medium">Memuat lembar jawaban siswa...</p>
              </div>
            ) : gradingData?.questions?.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground text-sm border rounded-xl bg-card">
                Belum ada lembar jawaban yang diisi untuk peserta ini.
              </div>
            ) : (
              gradingData?.questions?.map((q) => {
                const isEssay = q.tipe_soal === "ESAI"
                const ans = q.answer
                const isCorrect = ans?.is_correct

                return (
                  <div
                    key={q.bank_soal_id}
                    className={`rounded-xl border bg-card p-5 space-y-4 shadow-xs transition-colors ${
                      isEssay
                        ? "border-primary/20"
                        : isCorrect
                        ? "border-emerald-200 dark:border-emerald-900/50"
                        : "border-rose-200 dark:border-rose-900/50"
                    }`}
                  >
                    {/* Header bar of question card */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          #{q.number}
                        </span>
                        <Badge variant="outline" className="text-xs font-semibold">
                          {isEssay ? "Esai / Uraian" : "Pilihan Ganda"}
                        </Badge>
                        <Badge variant="secondary" className="text-xs font-mono">
                          Bobot: {q.bobot} Poin
                        </Badge>
                      </div>

                      {/* Right: Score status or grading controls */}
                      {isEssay ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-primary">Skor Esai:</span>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              max={q.bobot}
                              value={ans?.id ? essayGrades[ans.id] ?? 0 : 0}
                              onChange={(e) => {
                                if (ans?.id) {
                                  const val = Math.min(q.bobot, Math.max(0, Number(e.target.value)))
                                  setEssayGrades((prev) => ({ ...prev, [ans.id]: val }))
                                }
                              }}
                              className="w-16 h-8 text-center font-bold text-sm bg-background"
                            />
                            <span className="text-xs text-muted-foreground font-semibold">/ {q.bobot}</span>
                          </div>

                          {/* Quick Score Buttons */}
                          {ans?.id && (
                            <div className="flex gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs px-2"
                                onClick={() => setEssayGrades((prev) => ({ ...prev, [ans.id]: 0 }))}
                              >
                                0
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs px-2"
                                onClick={() =>
                                  setEssayGrades((prev) => ({ ...prev, [ans.id]: Math.round(q.bobot / 2) }))
                                }
                              >
                                50%
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs px-2 font-semibold text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                                onClick={() => setEssayGrades((prev) => ({ ...prev, [ans.id]: q.bobot }))}
                              >
                                Penuh ({q.bobot})
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          {isCorrect ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 font-bold text-xs gap-1">
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              Benar (+{q.bobot} Poin)
                            </Badge>
                          ) : ans?.selected_option_id ? (
                            <Badge className="bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 font-bold text-xs gap-1">
                              <X className="h-3.5 w-3.5 text-rose-600" />
                              Salah (0 Poin)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground text-xs">
                              — Tidak Dijawab (0 Poin)
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Question text */}
                    <div className="text-sm font-medium leading-relaxed whitespace-pre-wrap text-foreground">
                      {q.pertanyaan}
                    </div>

                    {/* Multiple Choice Options List with Visual Precision */}
                    {!isEssay && (
                      <div className="space-y-2 pt-1">
                        {q.options && q.options.length > 0 ? (
                          <div className="grid gap-2">
                            {q.options.map((opt, optIdx) => {
                              const optionLetter = String.fromCharCode(65 + optIdx)
                              const isSelected = ans?.selected_option_id === opt.id
                              const isCorrectKey = opt.is_correct || opt.id === q.correct_option?.id

                              let itemStyle = "border-border/60 bg-muted/20 text-muted-foreground"
                              let badgeContent = null

                              if (isSelected && isCorrectKey) {
                                itemStyle =
                                  "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100 ring-1 ring-emerald-500/40"
                                badgeContent = (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                                    <Check className="h-3 w-3" /> Pilihan Siswa (Benar)
                                  </span>
                                )
                              } else if (isSelected && !isCorrectKey) {
                                itemStyle =
                                  "border-rose-400 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-100 ring-1 ring-rose-400/40"
                                badgeContent = (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-900/60 px-2 py-0.5 rounded-full">
                                    <X className="h-3 w-3" /> Pilihan Siswa (Salah)
                                  </span>
                                )
                              } else if (!isSelected && isCorrectKey) {
                                itemStyle =
                                  "border-emerald-400/80 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200 border-dashed"
                                badgeContent = (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-900/40 px-2 py-0.5 rounded-full">
                                    <Check className="h-3 w-3" /> Kunci Jawaban
                                  </span>
                                )
                              }

                              return (
                                <div
                                  key={opt.id}
                                  className={`flex items-start justify-between gap-3 p-3 rounded-lg border text-sm transition-colors ${itemStyle}`}
                                >
                                  <div className="flex items-start gap-3">
                                    <span
                                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                                        isSelected && isCorrectKey
                                          ? "bg-emerald-600 text-white"
                                          : isSelected && !isCorrectKey
                                          ? "bg-rose-600 text-white"
                                          : isCorrectKey
                                          ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-800 dark:text-emerald-100"
                                          : "bg-muted text-muted-foreground"
                                      }`}
                                    >
                                      {optionLetter}
                                    </span>
                                    <span className="leading-relaxed">{opt.teks}</span>
                                  </div>
                                  {badgeContent && <div className="shrink-0">{badgeContent}</div>}
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          /* Fallback side-by-side if options array is not loaded */
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="p-3.5 rounded-lg border bg-muted/30 space-y-1">
                              <span className="text-[10px] text-muted-foreground block font-bold uppercase tracking-wider">
                                Jawaban Siswa:
                              </span>
                              <span
                                className={`text-sm font-semibold flex items-center gap-1.5 ${
                                  isCorrect ? "text-emerald-600" : "text-destructive"
                                }`}
                              >
                                {isCorrect ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                                {ans?.selected_option_teks || <span className="italic font-normal">Tidak dijawab</span>}
                              </span>
                            </div>

                            <div className="p-3.5 rounded-lg border bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200 space-y-1">
                              <span className="text-[10px] text-emerald-800 dark:text-emerald-400 block font-bold uppercase tracking-wider">
                                Kunci Jawaban:
                              </span>
                              <span className="text-sm font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                                <Check className="h-4 w-4" />
                                {q.correct_option?.teks || "—"}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Essay Answer Details */}
                    {isEssay && (
                      <div className="space-y-3 pt-1">
                        <div className="p-4 rounded-xl border bg-muted/20 border-border/80 space-y-1.5">
                          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-primary" />
                            Jawaban Siswa:
                          </span>
                          <p className="text-sm font-normal text-foreground leading-relaxed whitespace-pre-wrap pl-5 border-l-2 border-primary/40">
                            {ans?.jawaban_esai || <span className="text-muted-foreground italic">Siswa tidak mengisi jawaban pada butir ini.</span>}
                          </p>
                        </div>

                        {q.pembahasan && (
                          <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300 block uppercase tracking-wider text-[11px]">
                              Rubrik / Kunci Jawaban Guru:
                            </span>
                            <p className="leading-relaxed whitespace-pre-wrap">{q.pembahasan}</p>
                          </div>
                        )}

                        {/* AI Feedback Analysis Badge */}
                        {ans?.id && aiFeedbacks[ans.id] && (
                          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-purple-50 border border-purple-200 dark:bg-purple-950/30 dark:border-purple-800/50 text-xs text-purple-900 dark:text-purple-200 shadow-xs">
                            <Sparkles className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
                            <div className="space-y-1">
                              <span className="font-bold text-[11px] text-purple-800 dark:text-purple-300 block">
                                Rekomendasi & Analisis Koreksi AI:
                              </span>
                              <p className="leading-relaxed whitespace-pre-wrap">{aiFeedbacks[ans.id]}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Pembahasan Soal jika ada */}
                    {!isEssay && q.pembahasan && (
                      <div className="p-3 rounded-lg bg-muted/40 border text-xs text-muted-foreground space-y-1">
                        <span className="font-bold text-foreground text-[11px] block">Pembahasan Soal:</span>
                        <p className="leading-relaxed whitespace-pre-wrap">{q.pembahasan}</p>
                      </div>
                    )}
                  </div>
                )
              })
            )}

            {/* Teacher Notes Area */}
            {gradingData && (
              <div className="space-y-2 pt-3 border-t bg-card p-4 rounded-xl border">
                <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-primary" />
                  Catatan / Evaluasi Guru untuk Siswa:
                </label>
                <textarea
                  value={catatanGuru}
                  onChange={(e) => setCatatanGuru(e.target.value)}
                  placeholder="Berikan masukan, motivasi, atau catatan evaluasi untuk siswa ini (opsional)..."
                  className="w-full p-3 rounded-lg border text-xs min-h-[75px] outline-none focus:border-primary bg-background"
                />
              </div>
            )}
          </div>

          <DialogFooter className="p-4 sm:px-6 border-t bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              <span>Perubahan nilai akan otomatis memperbarui nilai akhir rapor siswa.</span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button variant="outline" onClick={() => setIsGradingOpen(false)} disabled={isSavingGrade}>
                Tutup
              </Button>
              <Button
                onClick={handleSaveGrades}
                disabled={isSavingGrade || isGradingLoading}
                className="bg-primary text-white font-semibold gap-1.5"
              >
                <Award className="h-4 w-4" />
                {isSavingGrade ? "Menyimpan..." : "Simpan Penilaian & Nilai Akhir"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
