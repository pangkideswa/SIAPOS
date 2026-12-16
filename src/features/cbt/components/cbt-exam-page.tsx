"use client"

import { QuestionImageLayout } from "@/components/question-image-layout"
import Image from "next/image"
import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Flag,
  Grid2X2,
  CheckCircle2,
  Bookmark,
  BookmarkCheck,
  AlertTriangle,
  Menu,
  Maximize,
  ShieldAlert,
  Monitor,
  X,
  Check,
  CloudOff,
  KeyRound,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import type { CBTAnswer } from "../types/cbt"
import { detectSplitScreen, isFullscreenSupported } from "@/lib/anti-cheat"

interface CBTExamPageProps {
  id: string
}

type SaveStatus = "idle" | "saved" | "saving" | "offline"
type FontSize = "sm" | "base" | "lg"

interface ExamOption {
  id: number
  teks: string
}

interface ExamQuestion {
  id: number
  nomor_urut: number
  bobot: number
  pertanyaan: string
  tipe_soal: "PILIHAN_GANDA" | "ISIAN_SINGKAT" | "ESAI"
  lampiran: unknown
  options: ExamOption[]
}

interface ExamRecord {
  id: number
  judul: string
  kkm?: number
  durasi_menit?: number
  tampilkan_nilai?: boolean
  has_token?: boolean
  soal_items?: ExamQuestion[]
}

interface ParticipantAnswerRecord {
  bank_soal_id: number
  selected_option_id: number | null
  jawaban_esai: string | null
}

interface ExamParticipantRecord {
  id: number
  status: "BELUM_MULAI" | "MENGERJAKAN" | "SELESAI" | "CURANG"
  violation_count?: number
  catatan_guru?: string | null
  nilai_akhir?: number | null
  late?: boolean
  answers?: ParticipantAnswerRecord[]
}

export function CBTExamPage({ id }: CBTExamPageProps) {
  const router = useRouter()

  const [exam, setExam] = useState<ExamRecord | null>(null)
  const [participant, setParticipant] = useState<ExamParticipantRecord | null>(null)
  const [totalSoal, setTotalSoal] = useState(0)
  const [soalList, setSoalList] = useState<ExamQuestion[]>([])

  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<CBTAnswer[]>([])
  const [timeLeft, setTimeLeft] = useState(0)
  const pendingSave = useRef(Promise.resolve())
  const latestAnswers = useRef(new Map<number, string>())
  const unsentAnswers = useRef(new Map<number, string>())
  const submitting = useRef(false)
  const finishRef = useRef<(automatic?: boolean) => Promise<void>>(async () => {})
  const targetEndTimeRef = useRef<number | null>(null)
  const lastViolationRef = useRef<number>(0)
  const questionBodyRef = useRef<HTMLDivElement>(null)

  const [isStarted, setIsStarted] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [isCurang, setIsCurang] = useState(false)
  const [showFinishDialog, setShowFinishDialog] = useState(false)

  const [violationCount, setViolationCount] = useState(0)
  const [showViolationDialog, setShowViolationDialog] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle")
  const [fontSize, setFontSize] = useState<FontSize>("base")

  const [inputToken, setInputToken] = useState("")
  const [isStarting, setIsStarting] = useState(false)
  const [isFullscreenActive, setIsFullscreenActive] = useState(true)
  const [isCheckingUnlock, setIsCheckingUnlock] = useState(false)
  const [isSplitScreen, setIsSplitScreen] = useState(false)

  useEffect(() => {
    if (window.matchMedia("(width < 768px)").matches) {
      questionBodyRef.current?.scrollTo({ top: 0 })
    }
  }, [currentIndex])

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

  useEffect(() => {
    if (!isStarted || isFinished || isCurang) return
    const controller = new AbortController()
    let checking = false

    async function syncExamTime() {
      if (checking || submitting.current) return
      checking = true
      const sentAt = performance.now()
      try {
        const response = await fetch(`/api/exams/${id}/start`, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        })
        if (!response.ok) return
        const { data } = await response.json()
        const remaining = data?.remaining_ms
        if (controller.signal.aborted || submitting.current || typeof remaining !== "number" || !Number.isFinite(remaining)) return
        const localNow = performance.now()
        const serverEstimate = sentAt + (localNow - sentAt) / 2
        const deadline = serverEstimate + remaining
        const currentDeadline = targetEndTimeRef.current
        if (remaining === 0 && currentDeadline !== null && currentDeadline <= localNow) return
        if (currentDeadline === null || Math.abs(deadline - currentDeadline) > 1000) {
          targetEndTimeRef.current = deadline
          setTimeLeft(Math.max(0, Math.ceil((deadline - localNow) / 1000)))
        }
      } catch {
        // Keep the last known deadline while the connection is unavailable.
      } finally {
        checking = false
      }
    }

    const interval = window.setInterval(() => void syncExamTime(), 10_000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [id, isStarted, isFinished, isCurang])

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
          setSoalList(payload.exam.soal_items)
          const remaining = payload.remaining_seconds ?? 0
          setTimeLeft(remaining)
          targetEndTimeRef.current = performance.now() + remaining * 1000
          setViolationCount(payload.participant.violation_count || 0)
          toast.success("Ujian telah dibuka kembali oleh pengawas! Memasuki ujian...")
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {})
          }
          return
        }
      }
      toast.info("Status ujian masih dibekukan. Silakan hubungi pengawas di ruangan.")
    } catch {
      toast.error("Gagal memeriksa status kunci ujian")
    } finally {
      setIsCheckingUnlock(false)
    }
  }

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

  // Load Exam
  useEffect(() => {
    async function loadExam() {
      try {
        const res = await fetch(`/api/exams/${id}/start`, { method: "POST" })
        const json = await res.json()

        if (json.data || json.success) {
          const payload = json.data || json
          const loadedExam = payload.exam
          const loadedParticipant = payload.participant
          const items = loadedExam.soal_items || []

          setExam(loadedExam)
          setParticipant(loadedParticipant)
          setSoalList(items)
          setTotalSoal(payload.total_soal ?? items.length)
          setViolationCount(loadedParticipant?.violation_count || 0)

          if (loadedParticipant?.status === "CURANG") {
            setIsCurang(true)
            setIsStarted(true)
            setIsFinished(false)
            setIsLoading(false)
            return
          }

          if (loadedParticipant?.status === "SELESAI") {
            setIsFinished(true)
            setIsStarted(true)
            setIsLoading(false)
            return
          }

          if (loadedParticipant?.status === "MENGERJAKAN") {
            setIsStarted(true)
          }

          // Initialized remaining time from server
          const remainingSecs = payload.remaining_seconds ?? (loadedExam.durasi_menit || 60) * 60
          setTimeLeft(remainingSecs)
          targetEndTimeRef.current = performance.now() + remainingSecs * 1000

          // Prepare answers from server & localStorage fallback
          const initialAnswersMap: Record<number, CBTAnswer> = {}

          // 1. Answers from DB
          if (loadedParticipant?.answers) {
            loadedParticipant.answers.forEach((a: ParticipantAnswerRecord) => {
              initialAnswersMap[a.bank_soal_id] = {
                soal_id: a.bank_soal_id,
                jawaban: a.selected_option_id ? String(a.selected_option_id) : a.jawaban_esai || "",
                ditandai: false,
              }
            })
          }

          // 2. Answers & Bookmarks from LocalStorage
          try {
            const cachedAnswers = localStorage.getItem(`cbt_answers_${loadedParticipant.id}`)
            if (cachedAnswers) {
              const parsed = JSON.parse(cachedAnswers)
              Object.keys(parsed).forEach((k) => {
                const sId = Number(k)
                if (typeof parsed[sId] === "string") {
                  unsentAnswers.current.set(sId, parsed[sId])
                  latestAnswers.current.set(sId, parsed[sId])
                  initialAnswersMap[sId] = {
                    ...(initialAnswersMap[sId] || { soal_id: sId, ditandai: false }),
                    jawaban: parsed[sId],
                  }
                }
              })
            }

            const cachedBookmarks = localStorage.getItem(`cbt_bookmarks_${loadedParticipant.id}`)
            if (cachedBookmarks) {
              const bookmarkedIds: number[] = JSON.parse(cachedBookmarks)
              bookmarkedIds.forEach((bId) => {
                if (initialAnswersMap[bId]) {
                  initialAnswersMap[bId].ditandai = true
                } else {
                  initialAnswersMap[bId] = { soal_id: bId, jawaban: "", ditandai: true }
                }
              })
            }
          } catch (error) {
            console.error("Gagal membaca cache lokal:", error)
          }

          setAnswers(Object.values(initialAnswersMap))
          if (unsentAnswers.current.size) setSaveStatus("offline")
          else if (loadedParticipant.answers?.length) setSaveStatus("saved")


        } else {
          toast.error(json.error || json.message || "Gagal memuat ujian")
        }
      } catch {
        toast.error("Terjadi gangguan koneksi internet")
      } finally {
        setIsLoading(false)
      }
    }
    loadExam()
  }, [id])

  // Count down from the remaining time supplied by the server.
  useEffect(() => {
    if (!isStarted || isFinished || isCurang || !targetEndTimeRef.current) return

    let checkedDeadline: number | null = null
    const timer = setInterval(() => {
      const now = performance.now()
      const deadline = targetEndTimeRef.current!
      const diff = Math.max(0, Math.ceil((deadline - now) / 1000))
      setTimeLeft(diff)

      if (diff <= 0 && checkedDeadline !== deadline && !submitting.current) {
        checkedDeadline = deadline
        void finishRef.current(true)
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [isStarted, isFinished, isCurang])

  // Anti-Cheat: Fullscreen, Blur, Split-Screen, and Tab Switch Detection
  useEffect(() => {
    if (!isStarted || isFinished || isCurang || !participant) return

    const triggerViolation = async (reason: string, instant = false) => {
      if (submitting.current) return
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
            toast.error(instant ? `Ujian dihentikan! ${reason}` : "Ujian Anda telah dihentikan karena terindikasi kecurangan.")
            return
          }
        }
      } catch (error) {
        console.error("Gagal mencatat pelanggaran", error)
      }
      if (!instant) {
        setShowViolationDialog(true)
      }
    }

    const checkSplitInExam = () => {
      const splitCheck = detectSplitScreen()
      if (splitCheck.isSplit) {
        triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat ujian berlangsung", true)
      }
    }

    const handleBlur = () => {
      const splitCheck = detectSplitScreen()
      if (splitCheck.isSplit) {
        triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat ujian berlangsung", true)
      } else {
        triggerViolation("Berpindah tab atau membuka aplikasi lain")
      }
    }

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        const splitCheck = detectSplitScreen()
        if (splitCheck.isSplit) {
          triggerViolation("Terdeteksi menggunakan fitur Split Screen (layar terbelah / multi-window) saat ujian berlangsung", true)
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

    // Periodic split-screen verification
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

  const startExam = async () => {
    if (!exam) return
    const splitCheck = detectSplitScreen()
    if (splitCheck.isSplit) {
      setIsSplitScreen(true)
      toast.error("Tidak dapat memulai ujian: Mode Layar Terbelah (Split Screen) terdeteksi. Silakan gunakan satu layar penuh.")
      return
    }

    if (exam.has_token && (!inputToken || inputToken.trim().length === 0)) {
      toast.error("Silakan masukkan Token Ujian dari pengawas ruangan.")
      return
    }

    setIsStarting(true)
    try {
      const res = await fetch(`/api/exams/${id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: inputToken.trim(), start: true }),
      })
      const json = await res.json()
      if (json.data || json.success) {
        const payload = json.data || json
        setParticipant(payload.participant)
        setExam(payload.exam)
        setSoalList(payload.exam.soal_items)
        if (payload.participant?.status === "SELESAI") {
          setIsFinished(true)
          return
        }
        const remainingSecs = payload.remaining_seconds ?? 0
        setTimeLeft(remainingSecs)
        targetEndTimeRef.current = performance.now() + remainingSecs * 1000

        setIsStarted(true)
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {})
        }
      } else {
        toast.error(json.error || json.message || "Gagal memulai ujian")
      }
    } catch {
      toast.error("Terjadi gangguan koneksi internet")
    } finally {
      setIsStarting(false)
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

  const answeredCount = answers.filter((a) => a.jawaban !== "").length
  const bookmarkedIds = answers.filter((a) => a.ditandai).map((a) => a.soal_id)
  const unansweredCount = soalList.length - answeredCount

  const syncAnswers = useCallback((force = false) => {
    if (!participant?.id || !isStarted || isFinished || isCurang) return pendingSave.current
    pendingSave.current = pendingSave.current.then(async () => {
      if ((!force && submitting.current) || !unsentAnswers.current.size || performance.now() >= (targetEndTimeRef.current ?? 0)) return

      const sent = [...unsentAnswers.current].flatMap(([id, answer]) => {
        const soal = soalList.find((item) => item.id === id)
        if (!soal) return []
        const multipleChoice = soal.tipe_soal === "PILIHAN_GANDA"
        return [{
          id, answer, payload: {
            bank_soal_id: id,
            selected_option_id: multipleChoice && answer ? Number(answer) : null,
            jawaban_esai: multipleChoice ? null : answer,
          },
        }]
      })
      if (!sent.length) return
      setSaveStatus("saving")
      try {
        const response = await fetch("/api/exams/submit", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participant_id: participant.id, action: "save", answers: sent.map(({ payload }) => payload) }),
          signal: AbortSignal.timeout(8_000),
        })
        if (!response.ok) throw new Error("Jawaban belum diterima server")
        for (const { id, answer } of sent) {
          if (unsentAnswers.current.get(id) === answer) unsentAnswers.current.delete(id)
        }
        try {
          const key = "cbt_answers_" + participant.id
          const cached = JSON.parse(localStorage.getItem(key) || "{}")
          for (const { id, answer } of sent) {
            if (!unsentAnswers.current.has(id) && cached[id] === answer) delete cached[id]
          }
          localStorage.setItem(key, JSON.stringify(cached))
        } catch {
          // Server has already acknowledged these answers.
        }
        setSaveStatus(unsentAnswers.current.size ? "saving" : "saved")
      } catch {
        setSaveStatus("offline")
      }
    })
    return pendingSave.current
  }, [participant?.id, isStarted, isFinished, isCurang, soalList])

  useEffect(() => {
    if (!isStarted || isFinished || isCurang) return
    void syncAnswers()
    const onOnline = () => { void syncAnswers() }
    window.addEventListener("online", onOnline)
    const retry = window.setInterval(() => { void syncAnswers() }, 10_000)
    return () => {
      window.removeEventListener("online", onOnline)
      window.clearInterval(retry)
    }
  }, [isStarted, isFinished, isCurang, syncAnswers])

  // Handle Answer with Instant LocalStorage & Auto-Save
  const handleAnswer = useCallback(
    async (jawaban: string) => {
      if (!currentSoal || !participant || submitting.current || performance.now() >= (targetEndTimeRef.current ?? 0)) return

      setSaveStatus("saving")
      latestAnswers.current.set(currentSoal.id, jawaban)
      unsentAnswers.current.set(currentSoal.id, jawaban)

      // 1. Update State
      setAnswers((prev) => {
        const existing = prev.find((a) => a.soal_id === currentSoal.id)
        if (existing) {
          return prev.map((a) => (a.soal_id === currentSoal.id ? { ...a, jawaban } : a))
        }
        return [...prev, { soal_id: currentSoal.id, jawaban, ditandai: false }]
      })

      // 2. Cache locally
      try {
        const key = `cbt_answers_${participant.id}`
        const cached = JSON.parse(localStorage.getItem(key) || "{}")
        cached[currentSoal.id] = jawaban
        localStorage.setItem(key, JSON.stringify(cached))
      } catch (e) {
        console.error(e)
      }

      syncAnswers()
    },
    [currentSoal, participant, syncAnswers]
  )

  // Toggle Bookmark (Ragu-ragu)
  function handleBookmark() {
    if (!currentSoal || !participant) return
    setAnswers((prev) => {
      const existing = prev.find((a) => a.soal_id === currentSoal.id)
      const nextDitandai = existing ? !existing.ditandai : true
      const updated = existing
        ? prev.map((a) => (a.soal_id === currentSoal.id ? { ...a, ditandai: nextDitandai } : a))
        : [...prev, { soal_id: currentSoal.id, jawaban: "", ditandai: true }]

      // Update LocalStorage
      try {
        const bookmarks = updated.filter((a) => a.ditandai).map((a) => a.soal_id)
        localStorage.setItem(`cbt_bookmarks_${participant.id}`, JSON.stringify(bookmarks))
      } catch (e) {
        console.error(e)
      }
      return updated
    })
  }

  // Handle Final Submission
  async function handleFinish(automatic = false) {
    if (!participant?.id || submitting.current) return
    submitting.current = true
    setIsLoading(true)

    try {
      await syncAnswers(true)
      if (!automatic && unsentAnswers.current.size) {
        toast.error("Ada jawaban yang belum tersimpan di server. Tunggu koneksi stabil lalu coba lagi.")
        return
      }
      setShowFinishDialog(false)

      const formattedAnswers = answers
        .filter((a) => a.jawaban.trim() || latestAnswers.current.has(a.soal_id))
        .map((a) => {
          const soal = soalList.find((s) => s.id === a.soal_id)
          const isPilihanGanda = soal?.tipe_soal === "PILIHAN_GANDA"
          return {
            bank_soal_id: a.soal_id,
            selected_option_id: isPilihanGanda && a.jawaban.trim() ? Number(a.jawaban) : null,
            jawaban_esai: !isPilihanGanda ? a.jawaban : undefined,
          }
        })

      const payload = {
        participant_id: participant?.id,
        action: "submit",
        automatic,
        answers: formattedAnswers,
      }
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      })
      const json = await res.json()
      if (res.ok && automatic && json.data?.status === "MENGERJAKAN" && Number.isFinite(json.data.remaining_seconds)) {
        targetEndTimeRef.current = performance.now() + json.data.remaining_seconds * 1000
        setTimeLeft(json.data.remaining_seconds)
        return
      }
      if (res.ok && json.data?.status === "SELESAI") {
        setParticipant(json.data)
        setIsFinished(true)
        if (document.fullscreenElement) document.exitFullscreen().catch(console.error)
        // Clean local cache after successful submission
        if (participant?.id) {
          localStorage.removeItem(`cbt_answers_${participant.id}`)
          localStorage.removeItem(`cbt_bookmarks_${participant.id}`)
        }
        if (json.data.late) toast.warning("Waktu ujian habis. Jawaban yang sudah diterima server telah dikumpulkan.")
        else toast.success("Ujian berhasil dikumpulkan!")
      } else {
        toast.error(json.error || json.message || "Gagal mengumpulkan ujian")
      }
    } catch {
      toast.error("Pengumpulan belum terkonfirmasi. Coba kumpulkan lagi atau hubungi pengawas.")
    } finally {
      submitting.current = false
      setIsLoading(false)
    }
  }

  useEffect(() => {
    finishRef.current = handleFinish
  })

  function formatTime(seconds: number) {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    if (h > 0) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  function getSoalStatus(soalId: number) {
    const answer = answers.find((a) => a.soal_id === soalId)
    if (!answer) return "belum"
    if (answer.ditandai) return "ditandai"
    if (answer.jawaban && answer.jawaban !== "") return "dijawab"
    return "belum"
  }

  // Text size classes
  const textSizeClass =
    fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-lg leading-relaxed" : "text-base"

  if (isLoading) {
    return (
      <div className="flex flex-col h-[60vh] items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm font-medium text-muted-foreground">Menyiapkan Lembar Ujian CBT...</p>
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
          <h2 className="text-2xl font-bold text-destructive">Akses Ujian Ditangguhkan</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {participant?.catatan_guru || "Sistem mendeteksi indikasi kecurangan (penggunaan Split Screen / multi-window / berpindah tab atau keluar mode layar penuh). Lembar ujian Anda telah otomatis dibekukan demi menjaga integritas ujian."}
          </p>
        </div>
        <div className="p-4 rounded-lg border bg-muted/30 text-xs text-muted-foreground">
          Silakan melapor langsung kepada pengawas atau guru di ruangan ujian untuk membuka kunci ujian Anda.
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button
            onClick={checkUnlockStatus}
            disabled={isCheckingUnlock}
            className="w-full sm:w-auto bg-primary text-white gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isCheckingUnlock ? "animate-spin" : ""}`} />
            {isCheckingUnlock ? "Memeriksa Status..." : "Cek Status Buka Kunci"}
          </Button>
          <Button onClick={() => router.push("/siswa/cbt")} variant="outline" className="w-full sm:w-auto">
            Kembali ke Daftar Ujian
          </Button>
        </div>
      </div>
    )
  }

  if (!exam || (!isFinished && totalSoal === 0)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <p className="text-muted-foreground">Ujian CBT tidak ditemukan atau paket soal belum terisi.</p>
        <Button variant="outline" onClick={() => router.push("/siswa/cbt")}>
          Kembali
        </Button>
      </div>
    )
  }

  // Confirmation Lobby Before Starting Exam
  if (!isStarted) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 py-8 px-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex items-center justify-center w-20 h-20 rounded-full bg-primary/10">
            <Monitor className="h-10 w-10 text-primary" />
          </div>
          <div>
            <h2 className="text-2xl font-bold">Konfirmasi Kesiapan Ujian</h2>
            <p className="text-muted-foreground mt-1">{exam.judul}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg border p-4 text-center bg-card">
            <p className="text-sm text-muted-foreground">Total Soal</p>
            <p className="text-2xl font-bold">{totalSoal} Butir</p>
          </div>
          <div className="rounded-lg border p-4 text-center bg-card">
            <p className="text-sm text-muted-foreground">Durasi Ujian</p>
            <p className="text-2xl font-bold">{exam.durasi_menit || 60} Menit</p>
          </div>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-lg p-5 text-sm space-y-3">
          <p className="font-semibold flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            Tata Tertib & Keamanan CBT
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
            <li>Pastikan koneksi internet perangkat Anda stabil.</li>
            <li>Ujian akan berjalan dalam mode <strong>Layar Penuh (Fullscreen)</strong>.</li>
            <li>
              Dilarang berpindah tab, meminimalkan jendela browser, atau membuka aplikasi lain. Tindakan ini dicatat sebagai <strong>Pelanggaran Anti-Curang</strong>.
            </li>
            <li>
              Dilarang keras menggunakan fitur <strong>Split Screen (layar terbelah / multi-window)</strong> atau floating window. Tindakan ini akan <strong>langsung menyebabkan status CURANG</strong> dan ujian dihentikan seketika.
            </li>
            <li>Maksimal toleransi pelanggaran umum adalah <strong>3 kali</strong>. Melebihi itu, lembar ujian otomatis terkunci.</li>
            <li>Waktu ujian akan terus berjalan secara otomatis dan tidak dapat dihentikan sementara.</li>
          </ul>
        </div>

        {isSplitScreen && (
          <div className="rounded-xl border-2 border-destructive bg-destructive/10 p-4 text-center space-y-2 animate-in fade-in">
            <div className="flex items-center justify-center gap-2 text-destructive font-bold text-sm sm:text-base">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>Mode Split Screen / Layar Terbelah Terdeteksi!</span>
            </div>
            <p className="text-xs sm:text-sm text-destructive/90 leading-relaxed">
              Sistem mendeteksi layar perangkat Anda sedang terbagi atau tidak dalam ukuran penuh. Untuk mencegah indikasi kecurangan, 
              Anda <strong>wajib menutup aplikasi lain</strong> dan memperluas browser ke <strong>satu layar penuh</strong> sebelum dapat memulai ujian.
            </p>
          </div>
        )}

        {exam.has_token && (
          <div className="rounded-xl border p-4 bg-primary/5 space-y-2 text-center">
            <div className="flex items-center justify-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <label className="text-xs font-bold uppercase tracking-wider text-primary">
                Token Ujian Diperlukan
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              Masukkan 6 digit kode token yang dirilis oleh pengawas di ruangan ujian:
            </p>
            <input
              type="text"
              maxLength={6}
              value={inputToken}
              onChange={(e) => setInputToken(e.target.value.toUpperCase())}
              placeholder="CONTOH: B7K9LP"
              className="w-full max-w-xs mx-auto text-center font-mono text-2xl font-bold tracking-wider px-4 py-2.5 rounded-lg border-2 border-primary/40 focus:border-primary bg-background uppercase outline-none shadow-xs"
            />
          </div>
        )}

        <div className="flex gap-3 justify-center pt-2">
          <Button variant="outline" onClick={() => router.push("/siswa/cbt")}>
            Kembali
          </Button>
          <Button
            onClick={startExam}
            disabled={isStarting || isSplitScreen}
            className="bg-primary hover:bg-primary/90 text-white font-semibold px-6"
          >
            <Maximize className="mr-2 h-4 w-4" />
            {isSplitScreen ? "Tutup Split Screen Untuk Memulai" : isStarting ? "Memverifikasi..." : "Mulai Ujian Sekarang"}
          </Button>
        </div>
      </div>
    )
  }

  // Finished Screen
  if (isFinished) {
    const nilai = participant?.nilai_akhir ?? 0
    const lulus = nilai >= (exam.kkm ?? 75)

    return (
      <div className="max-w-2xl mx-auto space-y-6 py-10 px-4 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center justify-center w-20 h-20 rounded-full bg-green-100 dark:bg-green-950/40">
            <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold">Ujian Telah Selesai</h2>
            <p className="text-muted-foreground mt-1">{exam.judul}</p>
          </div>
        </div>

        {exam.tampilkan_nilai ? (
          <div className="rounded-lg border p-6 max-w-sm mx-auto bg-card space-y-2">
            <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Nilai Akhir Anda</p>
            <p className="text-5xl font-bold text-primary">{Math.round(nilai)}</p>
            <div className="pt-2">
              <Badge className={lulus ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                {lulus ? "Lulus (Di atas KKM)" : `Belum Lulus (KKM: ${exam.kkm ?? 75})`}
              </Badge>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border p-6 max-w-md mx-auto bg-muted/40 text-sm text-muted-foreground space-y-2">
            <p className="font-medium text-foreground">
              {participant?.late ? "Jawaban yang tersimpan di server telah dikumpulkan." : "Jawaban Anda berhasil dikumpulkan."}
            </p>
            <p>
              Hasil evaluasi dan nilai ujian akhir akan diumumkan oleh guru atau pihak sekolah setelah seluruh periode ujian berakhir.
            </p>
          </div>
        )}

        <div className="flex gap-3 justify-center pt-4">
          <Button variant="outline" onClick={() => router.push("/siswa/cbt")}>
            Kembali ke Daftar Ujian
          </Button>
          {exam.tampilkan_nilai && (
            <Button onClick={() => router.push(`/siswa/cbt/${exam.id}/hasil`)}>
              Lihat Analitik Hasil
            </Button>
          )}
        </div>
      </div>
    )
  }

  // Active Exam Room
  return (
    <>
      <div className="fixed inset-0 z-40 flex bg-background select-none md:static md:z-auto md:h-[calc(100vh-4rem)] md:bg-transparent">
        {/* Sidebar - Soal Navigation (Desktop) & Overlay (Mobile) */}
        <div
          className={`fixed inset-0 z-50 bg-background/80 backdrop-blur-sm transition-opacity lg:hidden ${
            isMobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
          onClick={() => setIsMobileMenuOpen(false)}
        />
        <div
          id="cbt-question-navigation"
          aria-label="Navigasi nomor soal"
          className={`fixed inset-x-0 bottom-0 z-50 flex max-h-[80dvh] flex-col rounded-t-2xl border bg-card shadow-lg transition-transform duration-300 md:inset-y-0 md:left-0 md:right-auto md:max-h-none md:w-72 md:rounded-none lg:static lg:visible lg:translate-x-0 lg:translate-y-0 lg:bg-muted/20 ${
            isMobileMenuOpen ? "visible translate-y-0 md:translate-x-0" : "invisible translate-y-full md:-translate-x-full md:translate-y-0"
          }`}
        >
          <div className="p-4 border-b flex items-center justify-between">
            <div className="space-y-1">
              <h3 className="font-semibold text-sm">Navigasi Nomor Soal</h3>
              <div className="flex items-center gap-3 text-xs pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-green-500" /> Dijawab
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Ragu-ragu
                </span>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="min-h-11 min-w-11 lg:hidden" aria-label="Tutup navigasi soal" onClick={() => setIsMobileMenuOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-4">
              <div className="mx-auto grid max-w-sm grid-cols-5 gap-2">
              {soalList.map((soal, idx) => {
                const status = getSoalStatus(soal.id)
                const isCurrent = idx === currentIndex
                return (
                  <button
                    key={soal.id}
                    aria-label={`Soal ${idx + 1}`}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => {
                      setCurrentIndex(idx)
                      setIsMobileMenuOpen(false)
                    }}
                    className={`w-full aspect-square rounded-lg text-xs font-bold transition-colors flex items-center justify-center relative ${
                      isCurrent
                        ? "bg-primary text-white ring-2 ring-primary ring-offset-2"
                        : status === "dijawab"
                        ? "bg-green-500 text-white hover:bg-green-600"
                        : status === "ditandai"
                        ? "bg-amber-500 text-white hover:bg-amber-600"
                        : "bg-card border text-muted-foreground hover:border-primary/50"
                    }`}
                  >
                    {idx + 1}
                    {status === "ditandai" && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-background" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="border-t bg-muted/10 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3 md:pb-4">
            <div className="text-xs text-muted-foreground space-y-1">
              <div className="flex justify-between">
                <span>Soal Dijawab:</span>
                <span className="font-semibold text-foreground">
                  {answeredCount}/{soalList.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ragu-ragu:</span>
                <span className="font-semibold text-amber-600">{bookmarkedIds.length}</span>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs font-medium"
              onClick={() => setShowFinishDialog(true)}
            >
              <Flag className="mr-1.5 h-3.5 w-3.5" />
              Selesai & Kumpulkan
            </Button>
          </div>
        </div>

        {/* Main Area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top Bar - Header, Timer, Auto-Save Status, Font Resizer */}
          <div className="border-b bg-card p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" aria-label="Buka navigasi soal" className="hidden md:inline-flex lg:hidden" onClick={() => setIsMobileMenuOpen(true)}>
                  <Menu className="h-4 w-4" />
                </Button>
                <div>
                  <h2 className="font-bold text-sm sm:text-base line-clamp-1">{exam.judul}</h2>
                  <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                    {saveStatus === "saving" ? (
                      <span className="flex items-center gap-1 text-muted-foreground animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Menyimpan jawaban...
                      </span>
                    ) : saveStatus === "offline" ? (
                      <span className="flex items-center gap-1 text-amber-600">
                        <CloudOff className="h-3 w-3" /> Belum tersinkron ke server
                      </span>
                    ) : saveStatus === "saved" ? (
                      <span className="flex items-center gap-1 text-green-600">
                        <Check className="h-3 w-3" /> Jawaban tersimpan di server
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Font Size Adjuster */}
                <div className="hidden sm:flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs font-semibold">
                  <button
                    onClick={() => setFontSize("sm")}
                    className={`px-2 py-1 rounded ${fontSize === "sm" ? "bg-background shadow-xs text-primary" : "text-muted-foreground"}`}
                    title="Font Kecil"
                  >
                    A-
                  </button>
                  <button
                    onClick={() => setFontSize("base")}
                    className={`px-2 py-1 rounded ${fontSize === "base" ? "bg-background shadow-xs text-primary" : "text-muted-foreground"}`}
                    title="Font Normal"
                  >
                    A
                  </button>
                  <button
                    onClick={() => setFontSize("lg")}
                    className={`px-2 py-1 rounded ${fontSize === "lg" ? "bg-background shadow-xs text-primary" : "text-muted-foreground"}`}
                    title="Font Besar"
                  >
                    A+
                  </button>
                </div>

                {/* Countdown Timer */}
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-sm sm:text-base font-bold ${
                    timeLeft < 300
                      ? "bg-destructive/10 text-destructive border-destructive/30 animate-pulse"
                      : "bg-muted/40 text-foreground"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span><span className="block text-[10px] font-sans leading-none">Sisa waktu</span>{formatTime(timeLeft)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Nomor {currentIndex + 1} dari {soalList.length}
              </span>
              <span>
                {answeredCount} dari {soalList.length} soal terjawab ({Math.round((answeredCount / soalList.length) * 100)}%)
              </span>
            </div>
            <Progress value={progress} className="h-1.5" />
          </div>

          {/* Question Body */}
          <div ref={questionBodyRef} className="flex-1 overflow-auto overscroll-contain p-4 sm:p-6 lg:p-8">
            {currentSoal && (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="flex items-center justify-between pb-2 border-b">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-primary">Soal No. {currentIndex + 1}</span>
                    <Badge variant="outline" className="text-xs">
                      {currentSoal.tipe_soal === "PILIHAN_GANDA"
                        ? "Pilihan Ganda"
                        : currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "Isian Singkat" : "Esai"}
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleBookmark}
                    className={`hidden text-xs md:inline-flex ${
                      bookmarkedIds.includes(currentSoal.id)
                        ? "text-amber-600 bg-amber-500/10 hover:bg-amber-500/20"
                        : "text-muted-foreground"
                    }`}
                  >
                    {bookmarkedIds.includes(currentSoal.id) ? (
                      <BookmarkCheck className="h-4 w-4 mr-1 text-amber-600" />
                    ) : (
                      <Bookmark className="h-4 w-4 mr-1" />
                    )}
                    {bookmarkedIds.includes(currentSoal.id) ? "Ragu-ragu" : "Tandai Ragu-ragu"}
                  </Button>
                </div>

                <QuestionImageLayout
                  text={currentSoal.pertanyaan}
                  attachment={currentSoal.lampiran}
                  renderText={(text) => (
                    <div className={`${textSizeClass} leading-relaxed whitespace-pre-wrap select-none font-medium`}>{text}</div>
                  )}
                >
                  {attachmentUrl && (
                    <div className="rounded-lg border p-2 bg-muted/20 max-w-md">
                      <Image
                        src={attachmentUrl}
                        alt="Lampiran Soal"
                        width={288}
                        height={288}
                        className="max-h-72 rounded object-contain mx-auto"
                        unoptimized
                      />
                    </div>
                  )}
                </QuestionImageLayout>

                {/* Multiple Choice Options */}
                {currentSoal.tipe_soal === "PILIHAN_GANDA" && currentSoal.options && (
                  <div className="space-y-3 pt-2">
                    {currentSoal.options.map((opt, i) => {
                      const letter = String.fromCharCode(65 + i)
                      const isSelected = answers.find((a) => a.soal_id === currentSoal.id)?.jawaban === String(opt.id)
                      return (
                        <button
                          key={opt.id}
                          onClick={() => handleAnswer(String(opt.id))}
                          className={`w-full flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl border-2 text-left transition-colors ${
                            isSelected
                              ? "border-primary bg-primary/5 text-foreground shadow-xs"
                              : "border-border hover:border-primary/40 hover:bg-muted/30 text-muted-foreground"
                          }`}
                        >
                          <span
                            className={`flex items-center justify-center w-8 h-8 rounded-lg font-bold text-sm shrink-0 transition-colors ${
                              isSelected ? "bg-primary text-white" : "bg-muted text-foreground"
                            }`}
                          >
                            {letter}
                          </span>
                          <span className={`${textSizeClass} flex-1 pt-1 text-foreground`}>{opt.teks}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Essay Area */}
                {currentSoal.tipe_soal !== "PILIHAN_GANDA" && (
                  <div className="space-y-2 pt-2">
                    <label className="text-xs font-semibold text-muted-foreground uppercase">Tuliskan Jawaban Anda:</label>
                    <textarea
                      value={answers.find((a) => a.soal_id === currentSoal.id)?.jawaban ?? ""}
                      onChange={(e) => handleAnswer(e.target.value)}
                      placeholder={currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "Ketik jawaban singkat..." : "Ketik uraian jawaban secara lengkap di sini..."}
                      className={`w-full p-4 rounded-xl border-2 border-border focus:border-primary outline-none transition-colors ${currentSoal.tipe_soal === "ISIAN_SINGKAT" ? "min-h-[80px]" : "min-h-[160px]"} ${textSizeClass}`}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Bar Navigation */}
          <nav aria-label="Kontrol ujian" className="shrink-0 border-t bg-card px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden">
            <div className="mx-auto grid max-w-md grid-cols-4 gap-1 [&>button]:min-h-12 [&>button]:flex-col [&>button]:gap-1 [&>button]:px-1 [&>button]:text-[11px]">
              <Button type="button" variant="ghost" onClick={() => setCurrentIndex(currentIndex - 1)} disabled={currentIndex === 0}>
                <ArrowLeft aria-hidden="true" className="size-5" />
                Sebelumnya
              </Button>
              <Button type="button" variant="ghost" aria-label="Daftar soal" aria-expanded={isMobileMenuOpen}
                aria-controls="cbt-question-navigation" onClick={() => setIsMobileMenuOpen(true)}>
                <Grid2X2 aria-hidden="true" className="size-5" />
                Soal {currentIndex + 1}/{soalList.length}
              </Button>
              <Button type="button" variant="ghost" aria-pressed={currentSoal ? bookmarkedIds.includes(currentSoal.id) : false}
                disabled={!currentSoal} onClick={handleBookmark} className="aria-pressed:bg-amber-500/10 aria-pressed:text-amber-700 dark:aria-pressed:text-amber-400">
                <Bookmark aria-hidden="true" className="size-5" />
                Ragu-ragu
              </Button>
              {currentIndex < soalList.length - 1 ? (
                <Button type="button" onClick={() => setCurrentIndex(currentIndex + 1)}>
                  <ArrowRight aria-hidden="true" className="size-5" />
                  Selanjutnya
                </Button>
              ) : (
                <Button type="button" onClick={() => setShowFinishDialog(true)} disabled={!currentSoal}>
                  <Flag aria-hidden="true" className="size-5" />
                  Selesai
                </Button>
              )}
            </div>
          </nav>
          <div className="hidden border-t bg-card p-3 sm:p-4 md:block">
            <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Sebelumnya
              </Button>

              <div className="flex gap-2">
                {currentIndex < soalList.length - 1 ? (
                  <Button size="sm" onClick={() => setCurrentIndex((prev) => Math.min(soalList.length - 1, prev + 1))}>
                    Selanjutnya
                    <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => setShowFinishDialog(true)}
                    className="bg-green-600 hover:bg-green-700 text-white font-semibold"
                  >
                    <Flag className="mr-1.5 h-4 w-4" />
                    Selesai Ujian
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Selesai Ujian dengan Rekapitulasi Lengkap */}
      <Dialog open={showFinishDialog} onOpenChange={setShowFinishDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-100 dark:bg-green-950/40 shrink-0">
                <Flag className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <DialogTitle>Kumpulkan Jawaban Ujian?</DialogTitle>
                <DialogDescription>
                  Periksa kembali rekapitulasi lembar ujian Anda sebelum mengumpulkan.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-lg border bg-card">
                <p className="text-xs text-muted-foreground">Dijawab</p>
                <p className="text-xl font-bold text-green-600">{answeredCount}</p>
              </div>
              <div className="p-3 rounded-lg border bg-card">
                <p className="text-xs text-muted-foreground">Belum Dijawab</p>
                <p className="text-xl font-bold text-destructive">{unansweredCount}</p>
              </div>
              <div className="p-3 rounded-lg border bg-card">
                <p className="text-xs text-muted-foreground">Ragu-ragu</p>
                <p className="text-xl font-bold text-amber-600">{bookmarkedIds.length}</p>
              </div>
            </div>

            {(unansweredCount > 0 || bookmarkedIds.length > 0) && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  Masih terdapat <strong>{unansweredCount} soal belum dijawab</strong> atau{" "}
                  <strong>{bookmarkedIds.length} soal bertanda ragu-ragu</strong>. Pastikan Anda telah memeriksa semua nomor.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowFinishDialog(false)}>
              Periksa Kembali
            </Button>
            <Button onClick={() => void handleFinish()} className="bg-green-600 hover:bg-green-700 text-white font-semibold">
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Ya, Kumpulkan Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Peringatan Anti-Curang */}
      <Dialog open={showViolationDialog} onOpenChange={setShowViolationDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-destructive/10 shrink-0">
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

          <div className="rounded-lg border p-4 bg-muted/40 space-y-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Setiap kali Anda meninggalkan halaman ujian, sistem mencatatnya sebagai pelanggaran. Ujian akan otomatis dihentikan dan dibekukan jika mencapai 3 kali pelanggaran.
            </p>
            <div className="flex justify-between items-center bg-destructive/10 border border-destructive/20 p-3 rounded-lg">
              <span className="text-xs font-semibold text-destructive">Total Pelanggaran Anda:</span>
              <span className="text-lg font-bold text-destructive">{violationCount} / 3</span>
            </div>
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
          <div className="max-w-md w-full bg-card border-2 border-primary/40 p-8 rounded-2xl shadow-2xl space-y-6">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Maximize className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-foreground">Mode Layar Penuh Diperlukan</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Sesi ujian CBT Anda sedang berlangsung. Untuk menjaga ketertiban dan integritas ujian, Anda wajib berada dalam mode layar penuh (fullscreen).
              </p>
            </div>
            <Button
              size="lg"
              onClick={handleReEnterFullscreen}
              className="w-full bg-primary hover:bg-primary/90 text-white font-bold text-base py-6 rounded-xl shadow-lg shadow-primary/25"
            >
              <Maximize className="mr-2 h-5 w-5" />
              Masuk Layar Penuh & Lanjutkan Ujian
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
