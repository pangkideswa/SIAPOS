"use client"

import { QUESTION_LABELS } from "@/lib/question-type"
import { QUESTION_GRADES } from "@/lib/question-grade"
import { useState, useRef, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Loader2, FileText, UploadCloud, X, CheckCircle2, Download } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ImportAIDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function ImportAIDialog({ open, onOpenChange, onSuccess }: ImportAIDialogProps) {
  const [isProcessing, setIsProcessing] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [guideFile, setGuideFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<{
    pertanyaan: string; tipe_soal: keyof typeof QUESTION_LABELS; bobot_default?: number
    pilihan_ganda?: { teks: string; is_correct: boolean }[]; jawaban_benar_esai?: string; rubrik?: string
  }[] | null>(null)
  const [grade, setGrade] = useState("")
  const [mataPelajaran, setMataPelajaran] = useState("")
  const [subjects, setSubjects] = useState<{ id: number; name: string }[]>([])
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || subjects.length > 0) return
    fetch("/api/subjects")
      .then((r) => r.json())
      .then((res) => {
        const items = res?.data?.data ?? res?.data
        if (Array.isArray(items)) setSubjects(items)
      })
      .catch(() => {})
  }, [open, subjects.length])

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files?.[0]) {
      validateAndSetFile(e.dataTransfer.files[0])
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault()
    if (e.target.files?.[0]) {
      validateAndSetFile(e.target.files[0])
    }
  }

  const validateAndSetFile = (file: File) => {
    const validTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]
    const lower = file.name.toLowerCase()
    if (!validTypes.includes(file.type) && !lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      toast.error("Format file tidak didukung. Gunakan PDF atau Word (.docx).")
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file maksimal 10MB.")
      return
    }
    setPreview(null)
    setGuideFile(null)
    setSelectedFile(file)
  }

  const handleSubmit = async () => {
    if (!mataPelajaran) {
      toast.error("Pilih mata pelajaran terlebih dahulu.")
      return
    }
    if (!selectedFile) return

    setIsProcessing(true)
    try {
      const formData = new FormData()
      if (preview) formData.append("questions", JSON.stringify(preview))
      else {
        formData.append("file", selectedFile)
        if (guideFile) formData.append("guide", guideFile)
        formData.append("preview", "true")
      }
      formData.append("mata_pelajaran", mataPelajaran)
      formData.append("tingkat", grade)

      const response = await fetch("/api/exams/bank/import", {
        method: "POST",
        body: formData,
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result?.message || "Gagal mengimpor dokumen soal.")
      }

      if (!preview) { setPreview(result.data.questions); return }
      setPreview(null)
      toast.success(result?.message || "Soal berhasil diimpor ke Bank Soal.")
      setSelectedFile(null)
      setGuideFile(null)
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Terjadi kesalahan saat memproses dokumen.")
    } finally {
      setIsProcessing(false)
    }
  }

  const resetState = () => {
    if (!isProcessing) {
      setPreview(null)
      setSelectedFile(null)
      setGuideFile(null)
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={resetState}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Import Dokumen Soal
          </DialogTitle>
          <DialogDescription>
            Unggah Word (.docx) sesuai template untuk impor instan, atau PDF / dokumen bebas untuk diekstrak AI.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4">
          {/* Template Download Box */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/40">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">Template Word SIAPOS (.docx)</p>
              <p className="text-[11px] text-muted-foreground">
                Format bernomor (`1.`, `A-D`, `Kunci: A`) agar terbaca instan & akurat.
              </p>
            </div>
            <a href="/api/exams/bank/template" download="Template-Bank-Soal-SIAPOS.docx" className="shrink-0">
              <Button type="button" variant="outline" size="sm" className="gap-1.5 text-xs">
                <Download className="h-3.5 w-3.5" />
                Unduh Template
              </Button>
            </a>
          </div>

          {/* Mata Pelajaran */}
          <div className="space-y-1.5">
            <Label>Mata Pelajaran *</Label>
            <Select
              value={mataPelajaran}
              onValueChange={(val) => setMataPelajaran(val || "")}
              disabled={isProcessing}
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih mata pelajaran soal" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((sub) => (
                  <SelectItem key={sub.id} value={sub.name}>
                    {sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label htmlFor="import-grade">Kelas</Label>
            <Select value={grade} onValueChange={(value) => setGrade(value ?? "")}>
              <SelectTrigger id="import-grade"><SelectValue placeholder="Pilih kelas" /></SelectTrigger>
              <SelectContent>
                {QUESTION_GRADES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Upload / Processing Area */}
          {!selectedFile && !isProcessing ? (
            <div
              className={cn(
                "relative flex flex-col items-center justify-center p-7 border-2 border-dashed rounded-xl transition-colors",
                dragActive ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:bg-muted/50"
              )}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                type="file"
                className="hidden"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleChange}
              />
              <UploadCloud className="w-8 h-8 text-primary mb-3" />
              <h3 className="text-sm font-semibold mb-1">Klik atau seret file ke sini</h3>
              <p className="text-xs text-muted-foreground text-center max-w-[260px]">
                Mendukung Word (.docx) dan PDF (Maks. 10MB)
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => inputRef.current?.click()}
              >
                Pilih File
              </Button>
            </div>
          ) : isProcessing ? (
            <div className="flex flex-col items-center justify-center py-8 space-y-3 border rounded-xl bg-muted/20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <div className="text-center">
                <h3 className="text-sm font-semibold text-foreground">Memproses Dokumen Soal...</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Membaca soal, opsi jawaban, dan menyimpan ke Bank Soal
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center p-4 border rounded-xl bg-card">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 shrink-0">
                <FileText className="w-5 h-5 text-primary" />
              </div>
              <div className="ml-3 flex-1 overflow-hidden">
                <p className="text-sm font-medium truncate">{selectedFile?.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(selectedFile?.size || 0) / 1024 / 1024 < 1
                    ? Math.round((selectedFile?.size || 0) / 1024) + " KB"
                    : ((selectedFile?.size || 0) / 1024 / 1024).toFixed(2) + " MB"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive shrink-0"
                onClick={() => { setPreview(null); setSelectedFile(null); setGuideFile(null) }}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        {!preview && selectedFile?.name.toLowerCase().endsWith(".docx") && (
          <div className="space-y-2">
            <Label htmlFor="import-guide">Pedoman Terpisah (.docx, opsional)</Label>
            <input id="import-guide" type="file" accept=".docx" className="block w-full text-sm"
              disabled={isProcessing} onChange={(event) => setGuideFile(event.target.files?.[0] ?? null)} />
            <p className="text-xs text-muted-foreground">
              Gunakan pedoman tabel ASAS atau pedoman berlabel Mata Pelajaran, Kelas, nomor soal, Kunci, Bobot, dan Rubrik.
            </p>
          </div>
        )}
        {preview && (
          <div className="max-h-64 space-y-3 overflow-auto rounded-lg border p-3 text-sm">
            <p className="font-semibold">Pratinjau {preview.length} soal · {mataPelajaran} · Kelas {grade}</p>
            {preview.every((question) => question.bobot_default !== undefined) && (
              <p>Poin maksimum: {preview.reduce((total, question) => total + (question.bobot_default ?? 0), 0)}</p>
            )}
            {preview.map((question, index) => (
              <div key={index} className="space-y-1 border-t pt-2">
                <p>{index + 1}. {question.pertanyaan}</p>
                <p>{QUESTION_LABELS[question.tipe_soal]}{question.bobot_default ? ` · ${question.bobot_default} poin` : ""}</p>
                {question.pilihan_ganda?.map((option, optionIndex) => (
                  <p key={optionIndex}>{String.fromCharCode(65 + optionIndex)}. {option.teks}{option.is_correct ? " (kunci)" : ""}</p>
                ))}
                {question.jawaban_benar_esai && <p>Kunci: {question.jawaban_benar_esai}</p>}
                {question.rubrik && <p className="whitespace-pre-wrap">Rubrik: {question.rubrik}</p>}
              </div>
            ))}
          </div>
        )}
        <DialogFooter className="pt-2">
          {!isProcessing && (
            <>
              <Button type="button" variant="outline" onClick={resetState}>
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={!selectedFile || !mataPelajaran || !grade}
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {preview ? "Simpan ke Bank Soal" : "Pratinjau Soal"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
