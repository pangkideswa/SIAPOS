"use client"

import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DateTimePickerWIB } from "@/components/ui/date-time-picker-wib"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { examTimeIso } from "@/lib/exam-datetime"
import type { CBTExam } from "../types/cbt"

type Options = {
  sourcePackageId: number
  packages: { id: number; judul: string; tingkat: string | null }[]
  students: { id: number; nama: string; kelas: string; status: string }[]
}

const statusLabels: Record<string, string> = {
  BELUM_MULAI: "Belum mulai", MENGERJAKAN: "Mengerjakan", SELESAI: "Selesai", CURANG: "Terkunci",
}

export function CBTSusulanDialog({ exam, onClose, onCreated }: {
  exam: CBTExam; onClose: () => void; onCreated: () => void
}) {
  const [options, setOptions] = useState<Options | null>(null)
  const [studentIds, setStudentIds] = useState<number[]>([])
  const [packageId, setPackageId] = useState("")
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const url = `/api/exams/${exam.id}/susulan`

  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { cache: "no-store", signal: controller.signal }).then(async (response) => {
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || "Gagal memuat calon peserta.")
      const result: Options = json.data
      setOptions(result)
      setPackageId(result.packages.some(({ id }) => id === result.sourcePackageId) ? String(result.sourcePackageId) : "")
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message)
    })
    return () => controller.abort()
  }, [url])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !packageId || !studentIds.length || !start || !end) return
    setSaving(true)
    setError("")
    try {
      const response = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_ids: studentIds, paket_soal_id: Number(packageId),
          waktu_mulai: examTimeIso(start), waktu_selesai: examTimeIso(end),
        }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || "Gagal membuat CBT susulan.")
      toast.success("Draf CBT susulan dibuat. Periksa lalu ubah status ke Publish.")
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat CBT susulan.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Buat CBT Susulan</DialogTitle>
          <DialogDescription>{exam.nama_ujian} · {exam.kelas}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!options && !error && <p role="status" className="text-sm">Memuat calon peserta…</p>}
        {options && (
          <form className="space-y-4" onSubmit={save}>
            <label className="grid gap-1 text-sm font-medium">Paket soal
              <select required disabled={saving} value={packageId} onChange={(event) => setPackageId(event.target.value)}
                className="h-9 rounded-lg border bg-background px-2">
                <option value="">Pilih paket soal</option>
                {options.packages.map((item) => <option key={item.id} value={item.id}>
                  {item.judul}{item.tingkat ? ` · ${item.tingkat}` : ""}
                </option>)}
              </select>
            </label>
            <div className="space-y-3">
              <fieldset>
                <legend className="mb-1 text-sm font-medium">Mulai (WIB)</legend>
                <DateTimePickerWIB disabled={saving} value={start} onChange={setStart} />
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-medium">Selesai (WIB)</legend>
                <DateTimePickerWIB disabled={saving} value={end} onChange={setEnd} />
              </fieldset>
              <p className="text-xs text-muted-foreground">Durasi mengikuti selisih jam mulai dan selesai.</p>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Peserta susulan ({studentIds.length})</legend>
              <p className="mb-2 text-xs text-muted-foreground">Peserta yang sudah mengumpulkan juga bisa dipilih.</p>
              <Checkbox label="Pilih semua siswa dari CBT asal" disabled={saving || !options.students.length || options.students.length > 1000}
                checked={options.students.length > 0 && studentIds.length === options.students.length}
                onCheckedChange={(checked) => setStudentIds(checked ? options.students.map(({ id }) => id) : [])} />
              <div className="mt-2 max-h-52 space-y-2 overflow-auto rounded-lg border p-3">
                {options.students.map((student) => (
                  <Checkbox key={student.id} label={`${student.nama} · ${student.kelas} · ${statusLabels[student.status] ?? student.status}`}
                    disabled={saving} checked={studentIds.includes(student.id)} onCheckedChange={(checked) =>
                      setStudentIds((ids) => checked ? [...ids, student.id] : ids.filter((id) => id !== student.id))} />
                ))}
                {!options.students.length && <p className="text-sm text-muted-foreground">Tidak ada siswa aktif di cakupan CBT asal.</p>}
              </div>
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Batal</Button>
              <Button type="submit" disabled={saving || !studentIds.length || studentIds.length > 1000 || !packageId || !start || !end}>
                {saving ? "Menyimpan…" : "Buat Draf Susulan"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
