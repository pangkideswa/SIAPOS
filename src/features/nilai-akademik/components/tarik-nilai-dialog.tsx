"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { apiFetch } from "@/lib/client-api"
import { useTeachingClasses } from "@/hooks/use-teaching-classes"

type Exam = { id: number; judul: string; kelas: string | null; susulan_dari_id: number | null }
type Preview = { candidates: { studentId: number; name: string; score: number }[]; pending: number; occupied: number }

export function TarikNilaiButton() {
  const [open, setOpen] = useState(false)
  return <>
    <Button onClick={() => setOpen(true)}>Tarik Nilai dari Ujian</Button>
    {open && <TarikNilaiDialog onClose={() => setOpen(false)} />}
  </>
}

function TarikNilaiDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const exams = useQuery({ queryKey: ["ujian-untuk-nilai"], queryFn: () => apiFetch<Exam[]>("/api/exams") })
  const classes = useTeachingClasses()
  const [examId, setExamId] = useState("")
  const [classId, setClassId] = useState("")
  const [component, setComponent] = useState("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const fieldClass = "h-10 w-full min-w-0 rounded-md border bg-background px-2"

  async function submit(apply: boolean) {
    if (saving || !examId || !classId || !component || (apply && !preview?.candidates.length)) return
    setSaving(true)
    setError("")
    const body = { examId: Number(examId), classId: Number(classId), component }
    try {
      if (apply && preview) {
        const result = await apiFetch<{ saved: number }>("/api/nilai/tarik-ujian", {
          method: "POST", body: JSON.stringify({ ...body, preview: preview.candidates }),
        })
        await client.invalidateQueries({ queryKey: ["nilai"] })
        toast.success(`${result.saved} nilai disimpan.`)
        onClose()
      } else {
        setPreview(await apiFetch<Preview>("/api/nilai/tarik-ujian", { method: "POST", body: JSON.stringify(body) }))
      }
    } catch (err) {
      setError((err as { message?: string })?.message || "Gagal menarik nilai.")
      setPreview(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(value) => { if (!value && !saving) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Tarik Nilai dari Ujian</DialogTitle>
          <DialogDescription>Nilai final dibulatkan ke bilangan bulat dan mengisi komponen yang masih kosong.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="grid gap-1 text-sm">Ujian asal
            <select value={examId} disabled={saving} className={fieldClass} onChange={(e) => { setExamId(e.target.value); setPreview(null) }}>
              <option value="">Pilih Quiz atau CBT</option>
              {exams.data?.filter((exam) => !exam.susulan_dari_id).map((exam) => (
                <option key={exam.id} value={exam.id}>{exam.judul}{exam.kelas ? ` - ${exam.kelas}` : ""}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Kelas mengajar
            <select value={classId} disabled={saving} className={fieldClass} onChange={(e) => { setClassId(e.target.value); setPreview(null) }}>
              <option value="">Pilih kelas tujuan</option>
              {classes.data?.map((item) => (
                <option key={item.id} value={item.id}>{[item.mata_pelajaran, item.kelas, item.guru_nama, item.semester, item.tahun_ajaran].filter(Boolean).join(" - ")}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Komponen nilai
            <select value={component} disabled={saving} className={fieldClass} onChange={(e) => { setComponent(e.target.value); setPreview(null) }}>
              <option value="">Pilih komponen</option>
              <option value="tugas">Tugas</option><option value="praktik">Praktik</option>
              <option value="uts">UTS</option><option value="uas">UAS</option>
            </select>
          </label>
          {(error || exams.isError || classes.isError) && <p role="alert" className="text-sm text-destructive">{error || "Gagal memuat pilihan ujian atau kelas."}</p>}
          {preview && (
            <section aria-label="Pratinjau nilai" className="space-y-2 text-sm">
              <p className="font-medium">{preview.candidates.length} nilai siap ditarik</p>
              {preview.pending > 0 && <p className="text-muted-foreground">{preview.pending} peserta belum memiliki nilai final.</p>}
              {preview.occupied > 0 && <p className="text-muted-foreground">{preview.occupied} catatan dilewati karena nilai sudah terisi atau tahun ajaran berbeda.</p>}
              {!!preview.candidates.length && <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
                {preview.candidates.map((row) => <li key={row.studentId} className="flex justify-between gap-3 px-3 py-2">
                  <span>{row.name}</span><strong>{row.score}</strong>
                </li>)}
              </ul>}
            </section>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Batal</Button>
          {!preview
            ? <Button disabled={saving || !examId || !classId || !component} onClick={() => void submit(false)}>Lihat Pratinjau</Button>
            : <Button disabled={saving || !preview.candidates.length} onClick={() => void submit(true)}>Simpan Nilai</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
