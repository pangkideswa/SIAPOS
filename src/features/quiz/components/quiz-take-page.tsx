"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  Monitor,
  Maximize,
  ShieldAlert,
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Flag,
  Menu,
  X,
  Sparkles,
  BookOpenCheck,
  RefreshCw,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import type {
  QuizAnswer,
  QuizExamData,
  QuizExamParticipant,
  QuizQuestion,
  QuizStartPayload,
} from "../types/quiz"
import { detectSplitScreen, isFullscreenSupported } from "@/lib/anti-cheat"

interface QuizTakePageProps {
  id: string
}

export function QuizTakePage({ id }: QuizTakePageProps) {
  const router = useRouter()
  
  const [quiz, setQuiz] = useState<QuizExamData | null>(null)
  const [participant, setParticipant] = useState<QuizExamParticipant | null>(null)
  const [totalSoal, setTotalSoal] = useState(0)
  const [soalList, setSoalList] = useState<QuizQuestion[]>([])
  
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<QuizAnswer[]>([])
  const [timeLeft, setTimeLeft] = useState(0)
  const lastViolationRef = useRef<number>(0)
  const [isStarted, setIsStarted] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [isCurang, setIsCurang] = useState(false)
  const [showFinishDialog, setShowFinishDialog] = useState(false)
  const [violationCount, setViolationCount] = useState(0)
  const [showViolationDialog, setShowViolationDialog] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSplitScreen, setIsSplitScreen] = useState(false)
  const [isFullscreenActive, setIsFullscreenActive] = useState(true)
  const [isCheckingUnlock, setIsCheckingUnlock] = useState(false)

  async function checkUnlockStatus() {
    setIsCheckingUnlock(true)
    try {
      const res = await fetch(`/api/exams/${id}/start`, { method: "POST" })
      const json = await res.json()
      if (json.data || json.success) {
        const payload = json.data || json
        if (payload.participant?.status === "MENGERJAKAN") {
          setIsCurang(false)
          setIsFinished(false)
          setParticipant(payload.participant)
          setViolationCount(payload.participant.violation_count || 0)
          toast.success("Kuis telah dibuka kembali oleh guru! Memasuki kuis...")
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {})
          }
          return
        }
      }
      toast.info("Status kuis masih dibekukan. Silakan hubungi guru pengajar.")
    } catch {
      toast.error("Gagal memeriksa status kunci kuis")
    } finally {
      setIsCheckingUnlock(false)
    }
  }

  // Monitor Split Screen state before start
  useEffect(() => {
    if (isStarted || isFinished || isCurang) return

    const checkSplit = () => {
      const res = detectSplitScreen()
      setIsSplitScreen(res.isSplit)
    }

    checkSplit()
    window.addEventListener("resize", checkSplit)
    window.addEventListener("orientationchange", checkSplit)
    window.addEventListener("focus", checkSplit)
    window.addEventListener("blur", checkSplit)

    const interval = setInterval(checkSplit, 1000)

    return () => {
      window.removeEventListener("resize", checkSplit)
      window.removeEventListener("orientationchange", checkSplit)
      window.removeEventListener("focus", checkSplit)
      window.removeEventListener("blur", checkSplit)
      clearInterval(interval)
    }
  }, [isStarted, isFinished, isCurang])

  // Track fullscreen state for student (bypassed gracefully on browsers without Fullscreen API such as iOS Safari)
  useEffect(() => {
    if (!isStarted || isFinished || isCurang) return
    const checkFs = () => {
      if (!isFullscreenSupported()) {
        setIsFullscreenActive(true)
        return
      }
      setIsFullscreenActive(!!document.fullscreenElement)
    }
    checkFs()
    document.addEventListener("fullscreenchange", checkFs)
    window.addEventListener("focus", checkFs)
    return () => {
      document.removeEventListener("fullscreenchange", checkFs)
      window.removeEventListener("focus", checkFs)
    }
  }, [isStarted, isFinished, isCurang])

  const handleReEnterFullscreen = () => {
    if (!isFullscreenSupported()) {
      setIsFullscreenActive(true)
      setShowViolationDialog(false)
      return
    }
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen()
        .then(() => {
          setIsFullscreenActive(true)
          setShowViolationDialog(false)
        })
        .catch(() => {})
    }
  }

  useEffect(() => {
    async function loadQuiz() {
      try {
        const res = await fetch(`/api/exams/${id}/start`, { method: 'POST' })
        const json = (await res.json()) as {
          success?: boolean
          data?: QuizStartPayload
          error?: string
        }
        if (json.data || json.success) {
          const payload = json.data
          if (!payload) {
            toast.error("Data kuis tidak tersedia")
            return
          }
          const loadedExam = payload.exam
          setQuiz(loadedExam)
          setParticipant(payload.participant)
          setViolationCount(payload.participant?.violation_count || 0)
          
          if (payload.participant?.status === "CURANG") {
            setIsCurang(true)
            setIsStarted(true)
            setIsFinished(false)
            setIsLoading(false)
            return
          }

          let items: QuizQuestion[] = []
          if (Array.isArray(loadedExam?.soal_items) && loadedExam.soal_items.length > 0) {
            items = loadedExam.soal_items
          } else if (loadedExam?.paket_soal?.items) {
            items = loadedExam.paket_soal.items.map((item) => item.bank_soal || item)
          }

          if (loadedExam?.acak_urutan_soal && !loadedExam?.soal_items) {
             items = [...items].sort(() => Math.random() - 0.5)
          }
          setSoalList(items)
          setTotalSoal(payload.total_soal ?? items.length)
          setTimeLeft(payload.remaining_seconds ?? ((loadedExam?.durasi_menit || 60) * 60))
          
          // Load previous answers
          if (payload.participant?.answers) {
             const prevAnswers = payload.participant.answers.map((answer) => ({
                soal_id: answer.bank_soal_id,
                jawaban: answer.selected_option_id ? String(answer.selected_option_id) : (answer.jawaban_esai || ""),
                ditandai: false
             }))
             setAnswers(prevAnswers)
          }

          if (payload.participant?.status === "SELESAI") {
             setIsFinished(true)
             setIsStarted(true)
          }
        } else {
          toast.error(json.error || "Gagal memuat quiz")
        }
      } catch {
        toast.error("Terjadi kesalahan jaringan")
      } finally {
        setIsLoading(false)
      }
    }
    loadQuiz()
  }, [id])

  // Anti-Cheat: Fullscreen, Blur, Split-Screen, and Tab Switch Detection
  useEffect(() => {
    if (!isStarted || isFinished || isCurang || !participant) return

    const triggerViolation = async (reason: string, instant = false) => {
      const now = Date.now()
      if (!instant && now - lastViolationRef.current < 1500) {
        return
      }
      lastViolationRef.current = now

      try {
        const res = await fetch("/api/exams/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participant_id: participant.id,
            action: "violation",
            instant,
            reason,
          }),
        })
        const json = await res.json()
        if (json.success && json.data) {
          const vCount = json.data.violation_count || violationCount + 1
          setViolationCount(vCount)
          if (json.data.status === "CURANG" || instant) {
            setIsCurang(true)
            setIsFinished(true)
            setShowViolationDialog(false)
            toast.error(instant ? `Kuis dihentikan! ${reason}` : "Kuis Anda telah dihentikan karena terindikasi kecurangan.")
            return
          }
        }
      } catch (e) {
        console.error("Gagal mencatat pelanggaran", e)
      }
      if (!instant) {
        setShowViolationDialog(true)
      }
    }

    const checkSplitInExam = () => {
      const splitCheck = detectSplitScreen()
      if (splitCheck.isSplit) {
        triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat kuis berlangsung", true)
      }
    }

    const handleBlur = () => {
      const splitCheck = detectSplitScreen()
      if (splitCheck.isSplit) {
        triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat kuis berlangsung", true)
      } else {
        triggerViolation("Berpindah tab atau membuka aplikasi lain")
      }
    }

    const handleFullscreenChange = () => {
      const isFs = !!document.fullscreenElement
      setIsFullscreenActive(isFs)
      if (!isFs) {
        const splitCheck = detectSplitScreen()
        if (splitCheck.isSplit) {
          triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat kuis berlangsung", true)
        } else {
          triggerViolation("Keluar dari mode layar penuh (fullscreen)")
        }
      }
    }

    const handleResize = () => {
      checkSplitInExam()
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerViolation("Berpindah tab atau meminimalkan browser")
      }
    }

    // Prevent copy, cut, context menu, and devtools shortcuts
    const handleContextMenu = (e: MouseEvent) => e.preventDefault()
    const handleCopy = (e: ClipboardEvent) => e.preventDefault()
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        (e.ctrlKey && (e.key === "c" || e.key === "C" || e.key === "u" || e.key === "U" || e.key === "i" || e.key === "I"))
      ) {
        e.preventDefault()
      }
    }

    window.addEventListener("blur", handleBlur)
    window.addEventListener("resize", handleResize)
    window.addEventListener("orientationchange", handleResize)
    document.addEventListener("fullscreenchange", handleFullscreenChange)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    window.addEventListener("contextmenu", handleContextMenu)
    window.addEventListener("copy", handleCopy)
    window.addEventListener("keydown", handleKeyDown)

    const splitInterval = setInterval(checkSplitInExam, 1500)

    return () => {
      window.removeEventListener("blur", handleBlur)
      window.removeEventListener("resize", handleResize)
      window.removeEventListener("orientationchange", handleResize)
      document.removeEventListener("fullscreenchange", handleFullscreenChange)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      window.removeEventListener("contextmenu", handleContextMenu)
      window.removeEventListener("copy", handleCopy)
      window.removeEventListener("keydown", handleKeyDown)
      clearInterval(splitInterval)
    }
  }, [isStarted, isFinished, isCurang, participant, violationCount])

  const handleFinish = useCallback(async () => {
    if (!participant) return
    setShowFinishDialog(false)
    setIsLoading(true)
    try {
      const payload = {
        participant_id: participant.id,
        action: "submit",
      }
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      const json = (await res.json()) as {
        data?: QuizExamParticipant
        error?: string
      }
      if (res.ok && json.data?.status === "SELESAI") {
        setParticipant(json.data)
        setIsFinished(true)
        if (document.fullscreenElement) document.exitFullscreen().catch(console.error)
      } else {
        toast.error(json.error || "Pengumpulan belum terkonfirmasi. Coba lagi.")
      }
    } catch {
      toast.error("Gagal mengirim jawaban akhir")
    } finally {
      setIsLoading(false)
    }
  }, [participant])

  useEffect(() => {
    if (!isStarted || isFinished) return
    if (timeLeft <= 0) {
      handleFinish()
      return
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          handleFinish()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [timeLeft, isStarted, isFinished, handleFinish])

  const startExam = async () => {
    const splitCheck = detectSplitScreen()
    if (splitCheck.isSplit) {
      setIsSplitScreen(true)
      toast.error("Tidak dapat memulai kuis: Mode Layar Terbelah (Split Screen) terdeteksi. Silakan gunakan satu layar penuh.")
      return
    }

    try {
      const response = await fetch(`/api/exams/${id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start: true }),
      })
      const result = (await response.json()) as {
        data?: QuizStartPayload
        error?: string
      }
      if (!response.ok || !result.data?.participant) {
        toast.error(result.error || "Kuis gagal dimulai")
        return
      }
      setParticipant(result.data.participant)
      setSoalList(result.data.exam.soal_items ?? [])
      setTimeLeft(result.data.remaining_seconds)
    } catch {
      toast.error("Koneksi terputus saat memulai kuis")
      return
    }
    setIsStarted(true)
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(console.error)
    }
  }

  const currentSoal = soalList[currentIndex]
  const attachment = currentSoal?.lampiran
  const attachmentUrl =
    typeof attachment === "object" &&
    attachment !== null &&
    "url" in attachment &&
    typeof attachment.url === "string"
      ? attachment.url
      : null
  const progress = soalList.length > 0 ? ((currentIndex + 1) / soalList.length) * 100 : 0

  const answeredCount = answers.filter(a => a.jawaban !== "").length
  const bookmarkedIds = answers.filter((answer) => answer.ditandai).map((answer) => answer.soal_id)

  const handleAnswer = useCallback(async (jawaban: string) => {
    if (!currentSoal || !participant) return
    
    // Optimistic update
    setAnswers((prev) => {
      const existing = prev.find((a) => a.soal_id === currentSoal.id)
      if (existing) {
        return prev.map((a) => a.soal_id === currentSoal.id ? { ...a, jawaban } : a)
      }
      return [...prev, { soal_id: currentSoal.id, jawaban, ditandai: false }]
    })

    // Auto save to backend
    try {
      const payload = {
         participant_id: participant.id,
         action: "save",
         answers: [{
            bank_soal_id: currentSoal.id,
            selected_option_id: currentSoal.tipe_soal === "PILIHAN_GANDA" ? Number(jawaban) : null,
            jawaban_esai: currentSoal.tipe_soal !== "PILIHAN_GANDA" ? jawaban : null
         }]
      }
      await fetch("/api/exams/submit", {
         method: "POST",
         body: JSON.stringify(payload)
      })
    } catch (e) {
      console.error("Gagal auto-save", e)
    }
  }, [currentSoal, participant])

  function handleBookmark() {
    if (!currentSoal) return
    setAnswers((prev) => {
      const existing = prev.find((a) => a.soal_id === currentSoal.id)
      if (existing) {
        return prev.map((answer) => answer.soal_id === currentSoal.id ? { ...answer, ditandai: !answer.ditandai } : answer)
      }
      return [...prev, { soal_id: currentSoal.id, jawaban: "", ditandai: true }]
    })
  }

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  function getSoalStatus(soalId: number) {
    const answer = answers.find((item) => item.soal_id === soalId)
    if (!answer) return "belum"
    if (answer.ditandai) return "ditandai"
    if (answer.jawaban && answer.jawaban !== "") return "dijawab"
    return "belum"
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="relative flex items-center justify-center w-16 h-16">
          <div className="absolute inset-0 rounded-full border-2 border-purple-500/20" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-purple-600 border-r-purple-600 animate-spin" />
          <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-card border border-purple-500/20 p-1 shadow-sm">
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
        </div>
        <p className="text-xs font-bold text-muted-foreground tracking-wide">Menyiapkan Soal Kuis Harian...</p>
      </div>
    )
  }

  if (isCurang) {
    return (
      <div className="max-w-xl mx-auto space-y-6 py-12 px-4 text-center">
        <div className="flex items-center justify-center w-20 h-20 rounded-full bg-destructive/10 mx-auto">
          <ShieldAlert className="h-10 w-10 text-destructive" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-destructive">Akses Kuis Ditangguhkan</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {participant?.catatan_guru || "Sistem mendeteksi indikasi kecurangan (penggunaan Split Screen / multi-window / berpindah tab atau keluar mode layar penuh). Lembar kuis Anda telah otomatis dibekukan demi menjaga integritas penilaian."}
          </p>
        </div>
        <div className="p-4 rounded-xl border bg-muted/30 text-xs text-muted-foreground">
          Silakan melapor langsung kepada guru pengajar untuk membuka kunci kuis Anda.
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button
            onClick={checkUnlockStatus}
            disabled={isCheckingUnlock}
            className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isCheckingUnlock ? "animate-spin" : ""}`} />
            {isCheckingUnlock ? "Memeriksa Status..." : "Cek Status Buka Kunci"}
          </Button>
          <Button onClick={() => router.push("/siswa/quiz")} variant="outline" className="w-full sm:w-auto">
            Kembali ke Daftar Quiz
          </Button>
        </div>
      </div>
    )
  }

  if (!quiz || (!isFinished && totalSoal === 0)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <p className="text-muted-foreground">Kuis tidak ditemukan atau butir soal masih kosong.</p>
        <Button variant="outline" onClick={() => router.push("/siswa/quiz")}>Kembali</Button>
      </div>
    )
  }

  if (!isStarted) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 py-8 px-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex items-center justify-center w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 shadow-md shadow-purple-500/10">
            <Sparkles className="h-10 w-10 text-purple-600" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-xs font-bold mb-2">
              Ujian Harian & Tes Kemampuan
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{quiz.judul}</h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-md mx-auto">
              Asesmen formatif untuk menguji pemahaman materi harian dan mengasah kompetensi mandiri siswa.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border/80 bg-card p-4 text-center shadow-xs">
            <p className="text-xs text-muted-foreground font-semibold">Total Soal</p>
            <p className="text-2xl font-bold text-foreground mt-0.5">{totalSoal}</p>
          </div>
          <div className="rounded-2xl border border-border/80 bg-card p-4 text-center shadow-xs">
            <p className="text-xs text-muted-foreground font-semibold">Durasi Kuis</p>
            <p className="text-2xl font-bold text-foreground mt-0.5">{quiz.durasi_menit || 60} Menit</p>
          </div>
        </div>

        <div className="bg-purple-500/5 border border-purple-500/20 text-foreground rounded-2xl p-5 text-sm space-y-2.5">
          <p className="font-bold flex items-center gap-2 text-purple-700 dark:text-purple-400">
            <BookOpenCheck className="h-4 w-4" />
            Petunjuk & Tata Tertib Kuis Harian
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-muted-foreground leading-relaxed">
            <li>Kuis difungsikan untuk evaluasi harian dan mengukur daya serap materi pembelajaran.</li>
            <li>Kerjakan secara mandiri dan cermat tanpa membuka catatan atau bantuan luar.</li>
            <li>Kuis berjalan dalam mode <strong>Layar Penuh (Fullscreen)</strong>.</li>
            <li>Dilarang berpindah tab, meminimalkan browser, atau membuka aplikasi lain.</li>
            <li>
              Dilarang keras menggunakan fitur <strong>Split Screen (layar terbelah / multi-window)</strong> atau floating window. Tindakan ini akan <strong>langsung menyebabkan status CURANG</strong> dan kuis dihentikan seketika.
            </li>
            <li>Waktu akan langsung berjalan otomatis begitu Anda menekan tombol di bawah.</li>
          </ul>
        </div>

        {isSplitScreen && (
          <div className="rounded-2xl border-2 border-destructive bg-destructive/10 p-4 text-center space-y-2 animate-in fade-in">
            <div className="flex items-center justify-center gap-2 text-destructive font-bold text-sm sm:text-base">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>Mode Split Screen / Layar Terbelah Terdeteksi!</span>
            </div>
            <p className="text-xs sm:text-sm text-destructive/90 leading-relaxed">
              Sistem mendeteksi layar perangkat Anda sedang terbagi atau tidak dalam ukuran penuh. Untuk mencegah indikasi kecurangan, 
              Anda <strong>wajib menutup aplikasi lain</strong> dan memperluas browser ke <strong>satu layar penuh</strong> sebelum dapat memulai kuis.
            </p>
          </div>
        )}

        <div className="flex flex-wrap sm:flex-nowrap gap-3 justify-center pt-2">
          <Button variant="outline" className="w-full sm:w-auto h-11 px-5 rounded-2xl" onClick={() => router.push("/siswa/quiz")}>
            Kembali
          </Button>
          <Button
            onClick={startExam}
            disabled={isSplitScreen}
            className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white font-bold h-11 px-6 rounded-2xl shadow-md shadow-purple-600/25"
          >
            <Sparkles className="mr-2 h-4 w-4" />
            {isSplitScreen ? "Tutup Split Screen Untuk Memulai" : "Mulai Kuis Sekarang"}
          </Button>
        </div>
      </div>
    )
  }

  if (isFinished) {
    const nilai = participant?.nilai_akhir ?? 0
    const lulus = nilai >= (quiz.kkm ?? 75)

    return (
      <div className="max-w-2xl mx-auto space-y-6 py-8">
        <div className="flex flex-col items-center gap-4">
          {lulus ? (
            <div className="flex items-center justify-center w-20 h-20 rounded-full bg-green-100">
              <CheckCircle2 className="h-10 w-10 text-green-600" />
            </div>
          ) : (
            <div className="flex items-center justify-center w-20 h-20 rounded-full bg-red-100">
              <Clock className="h-10 w-10 text-red-600" />
            </div>
          )}
          <div className="text-center">
            <h2 className="text-2xl font-bold">{lulus ? "Selamat! Anda Lulus" : "Belum Lulus (Di bawah KKM)"}</h2>
            <p className="text-muted-foreground mt-1">{quiz.judul}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 max-w-sm mx-auto">
          <div className="rounded-lg border p-4 text-center">
            <p className="text-sm text-muted-foreground">Nilai Akhir</p>
            <p className="text-4xl font-bold text-primary">{Math.round(nilai)}</p>
            <p className="text-xs text-muted-foreground mt-2">KKM: {quiz.kkm ?? 75}</p>
          </div>
        </div>

        <div className="flex gap-3 justify-center pt-4">
          <Button variant="outline" onClick={() => router.push("/siswa/quiz")}>Kembali ke Daftar Quiz</Button>
          {quiz.tampilkan_nilai && (
            <Button onClick={() => router.push(`/siswa/quiz/${quiz.id}/hasil`)}>Lihat Analitik Hasil</Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="flex h-[calc(100vh-4rem)]">
        {/* Sidebar - Soal Navigation (Desktop) & Overlay (Mobile) */}
        <div className={`fixed inset-0 z-50 bg-background/80 backdrop-blur-sm transition-opacity lg:hidden ${isMobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} onClick={() => setIsMobileMenuOpen(false)} />
        <div className={`fixed inset-y-0 left-0 z-50 w-72 bg-card border-r shadow-lg transform transition-transform duration-300 lg:static lg:transform-none lg:flex lg:flex-col lg:bg-muted/30 ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
          <div className="p-4 border-b flex items-center justify-between">
            <div className="space-y-1">
              <h3 className="font-semibold text-sm">Navigasi Soal</h3>
              <div className="flex gap-2 text-xs">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-green-500" /> Dijawab
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-yellow-500" /> Ditandai
                </span>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setIsMobileMenuOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-5 gap-2">
              {soalList.map((soal, idx) => {
                const status = getSoalStatus(soal.id)
                const isCurrent = idx === currentIndex
                return (
                  <button
                    key={soal.id}
                    onClick={() => { setCurrentIndex(idx); setIsMobileMenuOpen(false); }}
                    className={`w-full aspect-square rounded-lg text-xs font-bold transition-colors flex items-center justify-center ${
                      isCurrent
                        ? "bg-primary text-white ring-2 ring-primary/30"
                        : status === "dijawab"
                          ? "bg-green-500 text-white"
                          : status === "ditandai"
                            ? "bg-yellow-500 text-white"
                            : "bg-card border text-muted-foreground hover:border-primary"
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="p-4 border-t space-y-2">
            <div className="text-xs text-muted-foreground">
              <p>{answeredCount}/{soalList.length} soal dijawab</p>
            </div>
            <Button variant="outline" className="w-full" size="sm" onClick={() => router.push("/siswa/quiz")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Keluar
            </Button>
          </div>
        </div>

        {/* Main Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Bar - Timer & Progress */}
          <div className="border-b bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setIsMobileMenuOpen(true)}>
                  <Menu className="h-4 w-4" />
                </Button>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shrink-0">
                    <Sparkles className="h-3 w-3" />
                    Kuis Harian
                  </span>
                  <h2 className="font-bold text-sm line-clamp-1">{quiz.judul}</h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className={`font-mono text-lg font-bold ${timeLeft < 60 ? "text-destructive" : ""}`}>
                  {formatTime(timeLeft)}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Soal {currentIndex + 1} dari {soalList.length}</span>
              <span>{answeredCount}/{soalList.length} dijawab</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>

          {/* Question Area */}
          <div className="flex-1 overflow-auto p-4 lg:p-6">
            {currentSoal && (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="flex items-start justify-between">
                  <Badge className="bg-primary/10 text-primary">
                    {currentSoal.tipe_soal === "PILIHAN_GANDA"
                      ? "Pilihan Ganda"
                      : currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "Isian Singkat" : "Esai"}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleBookmark}
                    className={bookmarkedIds.includes(currentSoal.id) ? "text-yellow-600" : "text-muted-foreground"}
                  >
                    {bookmarkedIds.includes(currentSoal.id) ? (
                      <BookmarkCheck className="h-4 w-4 mr-1" />
                    ) : (
                      <Bookmark className="h-4 w-4 mr-1" />
                    )}
                    Tandai Soal
                  </Button>
                </div>

                {attachmentUrl && (
                  <div className="rounded-lg overflow-hidden border bg-muted/20 p-2 flex justify-center">
                    <Image
                      src={attachmentUrl}
                      alt="Gambar Soal"
                      width={1000}
                      height={700}
                      unoptimized
                      className="max-h-72 object-contain rounded"
                    />
                  </div>
                )}

                <div className="text-base leading-relaxed whitespace-pre-wrap">{currentSoal.pertanyaan}</div>

                {currentSoal.tipe_soal === "PILIHAN_GANDA" && currentSoal.options && (
                  <div className="space-y-3">
                    {currentSoal.options.map((opt, i) => {
                      const letter = String.fromCharCode(65 + i)
                      const isSelected = answers.find((a) => a.soal_id === currentSoal.id)?.jawaban === String(opt.id)
                      return (
                        <button
                          key={opt.id}
                          onClick={() => handleAnswer(String(opt.id))}
                          className={`w-full flex items-start gap-3 p-4 rounded-lg border-2 text-left transition-colors ${
                            isSelected
                              ? "border-primary bg-primary/5"
                              : "border-border hover:border-primary/30 hover:bg-muted/30"
                          }`}
                        >
                          <span className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm shrink-0 ${
                            isSelected ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                          }`}>
                            {letter}
                          </span>
                          <span className="text-sm flex-1 pt-1">{opt.teks}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {currentSoal.tipe_soal !== "PILIHAN_GANDA" && (
                  <div>
                    <textarea
                      value={answers.find((a) => a.soal_id === currentSoal.id)?.jawaban ?? ""}
                      onChange={(e) => handleAnswer(e.target.value)}
                      placeholder={currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "Ketik jawaban singkat..." : "Ketik jawaban Anda..."}
                      className={`w-full px-4 py-3 rounded-lg border-2 border-border focus:border-primary outline-none transition-colors text-sm ${currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "min-h-[80px]" : "min-h-[150px]"}`}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Navigation */}
          <div className="border-t bg-card p-4">
            <div className="max-w-3xl mx-auto flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Sebelumnya
              </Button>
              <div className="flex gap-2">
                {currentIndex < soalList.length - 1 ? (
                  <Button onClick={() => setCurrentIndex((prev) => Math.min(soalList.length - 1, prev + 1))}>
                    Selanjutnya
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button onClick={() => setShowFinishDialog(true)} className="bg-green-600 hover:bg-green-700">
                    <Flag className="mr-2 h-4 w-4" />
                    Selesai Quiz
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Finish Confirmation Dialog */}
      <Dialog open={showFinishDialog} onOpenChange={setShowFinishDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-100">
                <Flag className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <DialogTitle>Selesai Quiz?</DialogTitle>
                <DialogDescription>
                  Pastikan semua soal sudah dijawab. Anda tidak dapat mengubah jawaban setelah mengirim.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="rounded-lg border p-4 bg-muted/50 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Soal Dijawab</span>
              <span className="font-medium">{answeredCount}/{soalList.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Soal Ditandai</span>
              <span className="font-medium">{bookmarkedIds.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Sisa Waktu</span>
              <span className="font-medium">{formatTime(timeLeft)}</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowFinishDialog(false)}>Batal</Button>
            <Button onClick={handleFinish} className="bg-green-600 hover:bg-green-700">
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Ya, Selesai
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Violation Alert Dialog */}
      <Dialog open={showViolationDialog} onOpenChange={setShowViolationDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-destructive/10">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="text-destructive">Peringatan Anti-Curang!</DialogTitle>
                <DialogDescription>
                  Sistem mendeteksi Anda berpindah tab atau keluar dari mode layar penuh.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="rounded-lg border p-4 bg-muted/50 space-y-2">
            <p className="text-sm">Tindakan ini tercatat sebagai pelanggaran kuis.</p>
            <div className="flex justify-between items-center bg-destructive/10 p-3 rounded-md">
              <span className="text-sm font-medium text-destructive">Total Pelanggaran Anda:</span>
              <span className="text-xl font-bold text-destructive">{violationCount} / 3</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Maksimal 3 kali toleransi pelanggaran sebelum lembar kuis otomatis dibekukan sebagai tindakan curang.
            </p>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setShowViolationDialog(false)
                handleReEnterFullscreen()
              }}
              className="bg-destructive hover:bg-destructive/90 text-white w-full font-bold"
            >
              Saya Mengerti & Kembali ke Layar Penuh
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Persistent Fullscreen Barrier Overlay */}
      {isStarted && !isFinished && !isCurang && !isFullscreenActive && (
        <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none animate-in fade-in">
          <div className="max-w-md w-full bg-card border-2 border-purple-500/40 p-8 rounded-2xl shadow-2xl space-y-6">
            <div className="w-16 h-16 rounded-full bg-purple-500/10 text-purple-600 flex items-center justify-center mx-auto">
              <Monitor className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-foreground">Mode Layar Penuh Diperlukan</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Sesi kuis harian Anda sedang berlangsung. Untuk menjaga ketertiban dan integritas kuis, Anda wajib berada dalam mode layar penuh (fullscreen).
              </p>
            </div>
            <Button
              size="lg"
              onClick={handleReEnterFullscreen}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-base py-6 rounded-xl shadow-lg shadow-purple-600/25"
            >
              <Maximize className="mr-2 h-5 w-5" />
              Kembali ke Layar Penuh
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
