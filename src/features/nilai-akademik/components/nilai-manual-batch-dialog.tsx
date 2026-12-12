"use client"

import { useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { apiFetch } from "@/lib/client-api"
import { useNilai } from "@/hooks/use-nilai"
import { useStudents } from "@/hooks/use-students"
import { useTeachingClasses } from "@/hooks/use-teaching-classes"
import type { NilaiAkademik } from "../types/nilai-akademik"
import type { Siswa } from "@/features/siswa/types/siswa"
import type { KelasMengajar } from "@/features/kelas-mengajar/types/kelas-mengajar"

type ScoreField = "tugas" | "praktik" | "uts" | "uas"
type ScoreDraft = Record<ScoreField, string>
type BatchRow = { student_id: number } & Record<ScoreField, number | null>

const SCORE_FIELDS: { key: ScoreField; label: string }[] = [
  { key: "tugas", label: "Tugas" },
  { key: "praktik", label: "Praktik" },
  { key: "uts", label: "UTS" },
  { key: "uas", label: "UAS" },
]

function classKey(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase().replace(/^kelas\s+/, "")
}

function scoreDraft(item?: NilaiAkademik): ScoreDraft {
  return {
    tugas: item?.tugas == null ? "" : String(item.tugas),
    praktik: item?.praktik == null ? "" : String(item.praktik),
    uts: item?.uts == null ? "" : String(item.uts),
    uas: item?.uas == null ? "" : String(item.uas),
  }
}

function studentsInClass(students: Siswa[], teachingClass: KelasMengajar) {
  return students.filter((student) => {
    if (student.status !== "Aktif") return false
    return teachingClass.classroom_id != null
      ? student.classroom_id === teachingClass.classroom_id
      : classKey(student.kelas) === classKey(teachingClass.kelas)
  })
}

export function NilaiManualBatchButton() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Tambah Nilai Manual
      </Button>
      {open && <NilaiManualBatchDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function NilaiManualBatchDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const classesQuery = useTeachingClasses()
  const studentsQuery = useStudents()
  const nilaiQuery = useNilai()
  const classes = classesQuery.data ?? []
  const [classId, setClassId] = useState("")
  const [drafts, setDrafts] = useState<Record<number, ScoreDraft>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const teachingClass = classes.find((item) => String(item.id) === classId)

  const roster = useMemo(
    () => teachingClass ? studentsInClass(studentsQuery.data ?? [], teachingClass) : [],
    [studentsQuery.data, teachingClass]
  )
  const gradesByStudent = useMemo(() => {
    const result = new Map<number, NilaiAkademik>()
    if (teachingClass) {
      for (const item of nilaiQuery.data ?? []) {
        if (
          item.kelas_mengajar_id === teachingClass.id &&
          item.semester === teachingClass.semester
        ) {
          if (item.siswa_id != null) result.set(item.siswa_id, item)
        }
      }
    }
    return result
  }, [nilaiQuery.data, teachingClass])

  const rows = roster.map((student) => {
    const initial = scoreDraft(gradesByStudent.get(student.id))
    const current = drafts[student.id] ?? initial
    const changed = SCORE_FIELDS.some(({ key }) => current[key] !== initial[key])
    return { student, initial, current, changed }
  })
  const hasChanges = rows.some((row) => row.changed)
  const canUseClass = Boolean(
    teachingClass?.semester &&
    teachingClass.tahun_ajaran &&
    (teachingClass.classroom_id != null || teachingClass.kelas)
  )
  const hasDifferentYearGrades = teachingClass && (nilaiQuery.data ?? []).some((item) =>
    item.kelas_mengajar_id === teachingClass.id &&
    item.semester === teachingClass.semester &&
    item.tahun_ajaran &&
    item.tahun_ajaran !== teachingClass.tahun_ajaran
  )

  function close() {
    if (saving) return
    if (hasChanges && !window.confirm("Perubahan nilai yang belum disimpan akan hilang. Lanjutkan?")) {
      return
    }
    onClose()
  }

  function changeClass(nextClassId: string) {
    if (nextClassId === classId) return
    if (hasChanges && !window.confirm("Mengganti kelas akan menghapus perubahan yang belum disimpan. Lanjutkan?")) {
      return
    }
    setClassId(nextClassId)
    setDrafts({})
    setError("")
  }

  function updateScore(studentId: number, field: ScoreField, value: string) {
    const student = roster.find((item) => item.id === studentId)
    if (!student) return
    setDrafts((current) => ({
      ...current,
      [studentId]: {
        ...(current[studentId] ?? scoreDraft(gradesByStudent.get(studentId))),
        [field]: value,
      },
    }))
    setError("")
  }

  async function save() {
    if (!teachingClass || !hasChanges || saving) return
    const changedRows: BatchRow[] = []
    for (const row of rows.filter((item) => item.changed)) {
      const scores: Record<ScoreField, number | null> = {
        tugas: null,
        praktik: null,
        uts: null,
        uas: null,
      }
      for (const { key, label } of SCORE_FIELDS) {
        const value = row.current[key]
        if (value === "") {
          scores[key] = null
          continue
        }
        const score = Number(value)
        if (!Number.isInteger(score) || score < 0 || score > 100) {
          setError(`Nilai ${label} untuk ${row.student.nama_lengkap} harus berupa bilangan bulat 0–100.`)
          return
        }
        scores[key] = score
      }
      changedRows.push({ student_id: row.student.id, ...scores })
    }

    setSaving(true)
    setError("")
    try {
      const result = await apiFetch<{ saved: number }>("/api/nilai/manual-batch", {
        method: "POST",
        body: JSON.stringify({ teaching_class_id: teachingClass.id, rows: changedRows }),
      })
      await queryClient.invalidateQueries({ queryKey: ["nilai"] })
      toast.success(`${result.saved} catatan nilai disimpan.`)
      onClose()
    } catch (err) {
      setError((err as { message?: string })?.message || "Gagal menyimpan nilai.")
    } finally {
      setSaving(false)
    }
  }

  const isLoading = classesQuery.isLoading || studentsQuery.isLoading || nilaiQuery.isLoading
  const loadError = classesQuery.isError || studentsQuery.isError || nilaiQuery.isError

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Tambah Nilai Manual</DialogTitle>
          <DialogDescription>
            Pilih kelas, lalu isi nilai siswa. Nilai yang sudah ada ditampilkan; hanya perubahan yang disimpan.
          </DialogDescription>
        </DialogHeader>

        <label className="grid gap-1 text-sm">
          Kelas mengajar
          <select
            value={classId}
            disabled={saving || isLoading || loadError}
            className="h-10 w-full rounded-md border bg-background px-3"
            onChange={(event) => changeClass(event.target.value)}
          >
            <option value="">Pilih mata pelajaran dan kelas</option>
            {classes.map((item) => {
              const isComplete = Boolean(item.semester && item.tahun_ajaran && (item.classroom_id != null || item.kelas))
              return (
                <option key={item.id} value={item.id} disabled={!isComplete}>
                  {[item.mata_pelajaran, item.kelas, item.semester, item.tahun_ajaran].filter(Boolean).join(" - ")}
                  {!isComplete ? " (data kelas belum lengkap)" : ""}
                </option>
              )
            })}
          </select>
        </label>

        {(error || loadError) && (
          <p role="alert" className="text-sm text-destructive">
            {error || "Gagal memuat daftar kelas, siswa, atau nilai."}
          </p>
        )}

        {isLoading && <p className="text-sm text-muted-foreground">Memuat data...</p>}
        {!isLoading && hasDifferentYearGrades && (
          <p role="status" className="text-sm text-amber-700">
            Ada catatan pada tahun ajaran berbeda. Nilai tersebut tidak dapat ditimpa dari kelas ini.
          </p>
        )}
        {!isLoading && !loadError && classId && canUseClass && (
          roster.length ? (
            <div className="max-h-[55dvh] overflow-auto rounded-md border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left">Nama Siswa</th>
                    {SCORE_FIELDS.map(({ key, label }) => (
                      <th key={key} scope="col" className="w-24 px-2 py-2 text-center">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ student, current }) => (
                    <tr key={student.id} className="border-t">
                      <th scope="row" className="px-3 py-2 text-left font-medium">{student.nama_lengkap}</th>
                      {SCORE_FIELDS.map(({ key, label }) => (
                        <td key={key} className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            inputMode="numeric"
                            aria-label={`${label} - ${student.nama_lengkap}`}
                            value={current[key]}
                            disabled={saving}
                            onChange={(event) => updateScore(student.id, key, event.target.value)}
                            className="h-9 text-center"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-md border p-4 text-sm text-muted-foreground">
              Tidak ada siswa aktif pada kelas ini.
            </p>
          )
        )}

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={close}>Batal</Button>
          <Button
            disabled={saving || !hasChanges || !canUseClass || isLoading || loadError}
            onClick={() => void save()}
          >
            {saving ? "Menyimpan..." : "Simpan Nilai"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
