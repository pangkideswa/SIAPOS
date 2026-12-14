"use client"

import { useEffect, useRef, useState } from "react"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from "@/components/ui/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  FileText,
  Download,
  Clock,
  Loader2,
  Save,
  Undo2,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"
import { STATUS_PENGUMPULAN_COLORS } from "@/features/pengumpulan/constants/pengumpulan.constants"
import { useGradeSubmission } from "@/hooks/use-submissions"
import type { PengumpulanTugas } from "@/features/pengumpulan/types/pengumpulan"

import { formatDateTimeWIB } from "@/lib/date-utils"

interface JawabanDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  submission: PengumpulanTugas | null
  nilaiMaksimal: number
  onGraded?: (submission: PengumpulanTugas) => void
  onReturned?: (submission: PengumpulanTugas) => void
}

function formatDateTime(dateStr: string) {
  return formatDateTimeWIB(dateStr, { monthFormat: "long" })
}

export function JawabanDetailDialog(props: JawabanDetailDialogProps) {
  if (!props.submission) return null

  return <JawabanDetailForm key={props.submission.id} {...props} submission={props.submission} />
}

function JawabanDetailForm({
  open,
  onOpenChange,
  submission,
  nilaiMaksimal,
  onGraded,
  onReturned,
}: JawabanDetailDialogProps & { submission: PengumpulanTugas }) {
  const savedScore = submission.nilai === null ? "" : String(submission.nilai)
  const savedFeedback = submission.feedback ?? ""
  const [nilai, setNilai] = useState(savedScore)
  const [feedback, setFeedback] = useState(savedFeedback)
  const [isSaving, setIsSaving] = useState(false)
  const [isAIGrading, setIsAIGrading] = useState(false)
  const [manualReview, setManualReview] = useState<string | null>(null)
  const aiRequest = useRef<AbortController | null>(null)
  const lastRecommendation = useRef<{ score: string; feedback: string } | null>(null)
  const gradeMutation = useGradeSubmission()

  useEffect(() => {
    return () => aiRequest.current?.abort()
  }, [])

  function handleOpen(isOpen: boolean) {
    if (!isOpen) {
      aiRequest.current?.abort()
      lastRecommendation.current = null
      setIsAIGrading(false)
      setManualReview(null)
      setNilai(savedScore)
      setFeedback(savedFeedback)
    }
    onOpenChange(isOpen)
  }

  async function handleSaveNilai() {
    if (isAIGrading) return
    const parsed = Number(nilai)
    if (!nilai.trim() || !Number.isInteger(parsed) || parsed < 0 || parsed > nilaiMaksimal) {
      toast.error("Nilai tidak valid", {
        description: `Nilai harus antara 0 dan ${nilaiMaksimal}.`,
      })
      return
    }

    setIsSaving(true)
    try {
      const graded = await gradeMutation.mutateAsync({
        id: submission.id,
        nilai: parsed,
        feedback: feedback.trim() || null,
      })
      onGraded?.(graded)
      onOpenChange(false)
      toast.success(`Nilai ${submission.siswa_nama} berhasil disimpan: ${parsed}`)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleAIGrading() {
    aiRequest.current?.abort()
    const controller = new AbortController()
    aiRequest.current = controller
    setIsAIGrading(true)
    try {
      const response = await fetch(`/api/submissions/${submission.id}/ai-grade`, {
        method: "POST",
        signal: controller.signal,
      })
      const json = await response.json()
      if (controller.signal.aborted) return
      if (!response.ok) throw new Error(json.message || "Gagal menghubungi AI")

      if (json.data.status === "manual") {
        const previous = lastRecommendation.current
        lastRecommendation.current = null
        if (previous) {
          setNilai((value) => value === previous.score ? savedScore : value)
          setFeedback((value) => value === previous.feedback ? savedFeedback : value)
        }
        setManualReview(json.data.message)
        return
      }

      const recommendation = { score: String(json.data.score), feedback: json.data.feedback as string }
      lastRecommendation.current = recommendation
      setManualReview(null)
      setNilai(recommendation.score)
      setFeedback(recommendation.feedback)
      toast.success("Rekomendasi AI siap ditinjau sebelum nilai disimpan.")
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(error instanceof Error ? error.message : "Gagal memanggil AI.")
      }
    } finally {
      if (aiRequest.current === controller) {
        aiRequest.current = null
        setIsAIGrading(false)
      }
    }
  }

  async function handleReturn() {
    if (isAIGrading) return
    setIsSaving(true)
    try {
      const returned = await gradeMutation.mutateAsync({
        id: submission.id,
        nilai: null,
        feedback: feedback.trim() || null,
      })
      onReturned?.(returned)
      onOpenChange(false)
      toast.success(
        `Tugas ${submission.siswa_nama} dikembalikan tanpa nilai`
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={(v) => handleOpen(v)}>
      <ResponsiveDialogContent showCloseButton>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Jawaban Siswa</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>

        <ResponsiveDialogBody>
          <div className="space-y-5">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0">
                {submission.siswa_nama
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2)}
              </div>
              <div>
                <p className="font-medium">{submission.siswa_nama}</p>
                <p className="text-xs text-muted-foreground">
                  {submission.siswa_kelas}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Status</span>
              <Badge
                className={
                  STATUS_PENGUMPULAN_COLORS[submission.status] ?? ""
                }
              >
                {submission.status}
              </Badge>
            </div>

            {submission.file_jawaban && (
              <div className="space-y-2">
                <Label>File Jawaban</Label>
                <div className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {submission.file_jawaban.nama}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {submission.file_jawaban.ukuran}
                      </p>
                    </div>
                  </div>
                  <a href={`/api/submissions/${submission.id}/download?path=${encodeURIComponent(submission.file_jawaban.storage_path || "")}`} target="_blank" rel="noopener noreferrer">
                    <Button variant="ghost" size="icon-sm">
                      <Download className="h-4 w-4" />
                    </Button>
                  </a>
                </div>
              </div>
            )}

            {!submission.file_jawaban && (
              <div className="text-center py-4 text-sm text-muted-foreground border border-dashed rounded-lg">
                Tidak ada file jawaban
              </div>
            )}

            <div className="space-y-2">
              <Label>Catatan Siswa</Label>
              <Textarea
                value={submission.catatan || "Tidak ada catatan."}
                readOnly
                rows={3}
                className="bg-muted/30"
              />
            </div>

            <div className="space-y-2">
              <Label>Ulasan Guru (Koreksi)</Label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Berikan umpan balik atau klik 'Koreksi AI'..."
                rows={3}
                disabled={isSaving || isAIGrading}
              />
            </div>

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              {submission.waktu_pengumpulan ? (
                <span>
                  Diunggah:{" "}
                  {formatDateTime(submission.waktu_pengumpulan)}
                </span>
              ) : (
                <span>Belum mengumpulkan</span>
              )}
            </div>
          </div>
          {manualReview && (
            <p role="status" className="text-sm text-muted-foreground">{manualReview}</p>
          )}
        </ResponsiveDialogBody>

        <ResponsiveDialogFooter>
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReturn}
              disabled={
                isSaving || isAIGrading || submission.status === "Belum Mengumpulkan"
              }
            >
              {isSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Undo2 className="mr-2 h-4 w-4" />
              )}
              Kembalikan
            </Button>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={nilaiMaksimal}
                value={nilai}
                onChange={(e) => setNilai(e.target.value)}
                placeholder={`0-${nilaiMaksimal}`}
                className="w-24 h-9"
                disabled={isSaving || isAIGrading || submission.status === "Belum Mengumpulkan"}
              />
              <span className="text-xs text-muted-foreground">/ {nilaiMaksimal}</span>
              
              <Button
                size="sm"
                variant="outline"
                onClick={handleAIGrading}
                disabled={isSaving || isAIGrading || submission.status === "Belum Mengumpulkan"}
                className="bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100 mx-1"
                title="Koreksi dengan AI"
              >
                {isAIGrading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span className="hidden sm:inline-block ml-2">Koreksi AI</span>
              </Button>

              <Button
                size="sm"
                onClick={handleSaveNilai}
                disabled={isSaving || isAIGrading || submission.status === "Belum Mengumpulkan"}
                className="bg-primary hover:bg-primary/90"
              >
                {isSaving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Simpan
              </Button>
            </div>
          </div>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
