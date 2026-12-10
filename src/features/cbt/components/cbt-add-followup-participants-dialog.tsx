"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type Student = { id: number; nama: string; kelas: string; status: string; nilai: number | null }

export function CBTAddFollowupParticipantsDialog({
  examId,
  sourceExamId,
  remedial,
  existingStudentIds,
  onClose,
  onAdded,
}: {
  examId: number
  sourceExamId: number
  remedial: boolean
  existingStudentIds: number[]
  onClose: () => void
  onAdded: () => void
}) {
  const [students, setStudents] = useState<Student[]>([])
  const [studentIds, setStudentIds] = useState<number[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const jenis = remedial ? "remedial" : "susulan"
  const availableStudents = students.filter((student) => !existingStudentIds.includes(student.id))

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/exams/${sourceExamId}/susulan${remedial ? "?jenis=remedial" : ""}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || "Gagal memuat calon peserta.")
      setStudents(json.data?.students || [])
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message)
    }).finally(() => {
      if (!controller.signal.aborted) setIsLoading(false)
    })
    return () => controller.abort()
  }, [sourceExamId, remedial])

  async function addParticipants() {
    if (saving || !studentIds.length || studentIds.length > 1000) return
    setSaving(true)
    setError("")
    try {
      const response = await fetch(`/api/exams/${examId}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_participants", student_ids: studentIds }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || "Gagal menambahkan peserta.")
      toast.success(json.message || "Peserta berhasil ditambahkan.")
      onAdded()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambahkan peserta.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tambah Peserta CBT {remedial ? "Remedial" : "Susulan"}</DialogTitle>
          <DialogDescription>Pilih siswa yang belum terdaftar pada ujian ini.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {isLoading ? (
          <p role="status" className="text-sm">Memuat calon peserta…</p>
        ) : availableStudents.length ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Calon peserta ({studentIds.length} dipilih)</legend>
            <Checkbox
              label="Pilih semua calon peserta"
              disabled={saving || availableStudents.length > 1000}
              checked={availableStudents.length > 0 && studentIds.length === availableStudents.length}
              onCheckedChange={(checked) => setStudentIds(checked ? availableStudents.map(({ id }) => id) : [])}
            />
            <div className="mt-2 max-h-60 space-y-2 overflow-auto rounded-lg border p-3">
              {availableStudents.map((student) => (
                <Checkbox
                  key={student.id}
                  label={`${student.nama} · ${student.kelas}${remedial ? ` · Nilai ${student.nilai}` : ""}`}
                  disabled={saving || (studentIds.length >= 1000 && !studentIds.includes(student.id))}
                  checked={studentIds.includes(student.id)}
                  onCheckedChange={(checked) => setStudentIds((ids) =>
                    checked ? [...ids, student.id] : ids.filter((id) => id !== student.id),
                  )}
                />
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="text-sm text-muted-foreground">
            Tidak ada siswa tambahan yang memenuhi syarat {jenis}.
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Batal</Button>
          <Button type="button" disabled={saving || isLoading || !studentIds.length || studentIds.length > 1000} onClick={addParticipants}>
            {saving ? "Menyimpan…" : "Tambah Peserta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
