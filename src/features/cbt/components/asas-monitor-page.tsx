"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatDateTimeWIB } from "@/lib/date-utils"
import { examTimeInput, examTimeIso } from "@/lib/exam-datetime"

type Proctor = { user_id: number; kelas: string[] }
type Session = {
  id: number; nama: string; waktu_mulai: string; waktu_selesai: string
  exams?: { exam_id: number }[]; proctors?: Proctor[]
}
type Directory = {
  admin: boolean; sessions: Session[]; classes: string[]
  exams: { id: number; judul: string; kelas: string | null }[]
  teachers: { id: number; name: string; username: string | null; status: "AKTIF" | "BELUM_AKTIF" }[]
}
type Row = {
  studentId: number; nama: string; kelas: string; participantId: number | null
  status: string; violations: number; answered: number
}
type Exam = {
  id: number; judul: string; mapel: string; status: string; active: boolean
  canManageExam: boolean
  token: string | null; tokenExpiresAt: string | null; questionCount: number; rows: Row[]
}
type Monitor = { monitor: Exam[]; serverTime: string }
type Draft = {
  id?: number; nama: string; waktu_mulai: string; waktu_selesai: string
  exam_ids: number[]; proctors: { user_id: number; kelas: string[] | null }[]
}

const blank: Draft = { nama: "", waktu_mulai: "", waktu_selesai: "", exam_ids: [], proctors: [] }
const jadwalAsas = [
  { id: "09-pagi", hari: "Rabu, 9 Desember", date: "2026-12-09", start: "08:00", end: "09:30", mapel: "PAI, Bahasa Inggris, Bahasa Sunda" },
  { id: "09-siang", hari: "Rabu, 9 Desember", date: "2026-12-09", start: "10:00", end: "11:30", mapel: "Bahasa Indonesia, Matematika, PJOK" },
  { id: "10-pagi", hari: "Kamis, 10 Desember", date: "2026-12-10", start: "08:00", end: "09:30", mapel: "PPKn, Sejarah, Informatika" },
  { id: "10-siang", hari: "Kamis, 10 Desember", date: "2026-12-10", start: "10:00", end: "11:30", mapel: "IPAS, Seni Budaya, KIK" },
  { id: "11-pagi", hari: "Jumat, 11 Desember", date: "2026-12-11", start: "08:00", end: "09:30", mapel: "Dasar Teknik Otomotif, Produktif" },
]
const statusLabels = {
  BELUM_MULAI: "Belum mulai", MENGERJAKAN: "Mengerjakan", SELESAI: "Selesai", CURANG: "Terkunci",
}
const selectClass = "h-9 max-w-full rounded-lg border bg-background px-2 text-sm"

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options })
  const json = await response.json()
  if (!response.ok) throw new Error(json.error || json.message || "Permintaan gagal.")
  return json.data as T
}

export function AsasMonitorPage() {
  const [directory, setDirectory] = useState<Directory | null>(null)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [detail, setDetail] = useState<{ id: number; data: Monitor } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [mapel, setMapel] = useState("")
  const [kelas, setKelas] = useState("")
  const [search, setSearch] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [unlocking, setUnlocking] = useState<number | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    request<Directory>("/api/asas-monitor", { signal: controller.signal }).then((data) => {
      setDirectory(data)
      const now = Date.now()
      const active = data.sessions.find((item) => Date.parse(item.waktu_mulai) <= now && now < Date.parse(item.waktu_selesai))
      const upcoming = data.sessions.find((item) => now < Date.parse(item.waktu_mulai))
      setSessionId((current) => current ?? active?.id ?? upcoming?.id ?? data.sessions.at(-1)?.id ?? null)
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!sessionId) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const load = async () => {
      try {
        const data = await request<Monitor>(`/api/asas-monitor?session=${sessionId}`, { signal: controller.signal })
        if (!controller.signal.aborted) {
          setDetail({ id: sessionId, data })
          setError("")
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setDetail(null)
          setError(err instanceof Error ? err.message : "Gagal memuat monitor.")
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 10_000)
    }
    void load()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [sessionId, revision])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    try {
      const session = await request<Session>("/api/asas-monitor", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft, waktu_mulai: examTimeIso(draft.waktu_mulai), waktu_selesai: examTimeIso(draft.waktu_selesai),
        }),
      })
      setSessionId(session.id)
      setMapel("")
      setKelas("")
      setDraft(null)
      setRevision((value) => value + 1)
      setDirectory(await request<Directory>("/api/asas-monitor"))
      toast.success("Sesi ASAS tersimpan.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan sesi.")
    } finally {
      setSaving(false)
    }
  }

  async function unlock(participantId: number) {
    setUnlocking(participantId)
    try {
      await request("/api/asas-monitor", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, participant_id: participantId }),
      })
      toast.success("Kunci ujian dibuka.")
      setRevision((value) => value + 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuka kunci.")
    } finally {
      setUnlocking(null)
    }
  }

  const session = directory?.sessions.find(({ id }) => id === sessionId)
  const current = detail?.id === sessionId ? detail?.data : undefined
  const exams = current?.monitor ?? []
  const subjects = [...new Set(exams.map((exam) => exam.mapel))].sort()
  const visibleExams = exams.filter((exam) => !mapel || exam.mapel === mapel)
  const rows = visibleExams.flatMap((exam) => exam.rows.map((row) => ({ ...row, exam })))
  const classes = [...new Set(rows.map((row) => row.kelas))].sort()
  const visibleRows = rows.filter((row) =>
    (!kelas || row.kelas === kelas) && row.nama.toLowerCase().includes(search.trim().toLowerCase())
  )

  return (
    <div className="space-y-5">
      <PageHeader title="Monitor ASAS" description="Pantau peserta lintas kelas dalam satu sesi."
        action={directory?.admin && <Button onClick={() => setDraft(blank)}>Tambah Sesi</Button>} />
      {directory && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Sesi ASAS" className={selectClass} value={sessionId ?? ""}
            onChange={(event) => { setSessionId(Number(event.target.value)); setMapel(""); setKelas(""); setError("") }}>
            {!directory.sessions.length && <option value="">Belum ada sesi ASAS</option>}
            {directory.sessions.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
          </select>
          {session && <span className="text-sm text-muted-foreground">{formatDateTimeWIB(session.waktu_mulai)} – {formatDateTimeWIB(session.waktu_selesai)}</span>}
          {directory.admin && session && <Button variant="outline" size="sm" onClick={() => setDraft({
            id: session.id, nama: session.nama, waktu_mulai: examTimeInput(session.waktu_mulai),
            waktu_selesai: examTimeInput(session.waktu_selesai),
            exam_ids: session.exams?.map(({ exam_id }) => exam_id) ?? [], proctors: session.proctors ?? [],
          })}>Atur Sesi dan Pengawas</Button>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {directory && !directory.sessions.length && !draft && (
        <p className="text-sm text-muted-foreground">
          {directory.admin ? "Tambahkan sesi, pilih CBT yang dijadwalkan, lalu tetapkan akun pengawas."
            : "Sesi akan muncul setelah admin menjadwalkan CBT Anda atau menugaskan akun Anda sebagai pengawas."}
        </p>
      )}
      {draft && directory?.admin && (
        <form onSubmit={save} className="space-y-4 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">{draft.id ? "Atur sesi dan pengawas" : "Tambah sesi ASAS"}</h2>
          {!draft.id && (
            <label className="flex flex-col items-start gap-1 text-sm">
              Pilih dari jadwal ASAS Desember 2026
              <select className={selectClass}
                value={jadwalAsas.find((slot) => draft.waktu_mulai === `${slot.date}T${slot.start}`
                  && draft.waktu_selesai === `${slot.date}T${slot.end}`)?.id ?? ""}
                onChange={(event) => {
                  const slot = jadwalAsas.find(({ id }) => id === event.target.value)
                  if (slot) setDraft({
                    ...draft, nama: `ASAS · ${slot.hari} · ${slot.start}–${slot.end}`,
                    waktu_mulai: `${slot.date}T${slot.start}`, waktu_selesai: `${slot.date}T${slot.end}`,
                  })
                }}>
                <option value="" disabled>Pilih slot jadwal</option>
                {jadwalAsas.map((slot) => (
                  <option key={slot.id} value={slot.id}>{slot.hari}, {slot.start}–{slot.end} WIB · {slot.mapel}</option>
                ))}
              </select>
            </label>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="space-y-1 text-sm">Nama sesi<Input required maxLength={120} value={draft.nama}
              onChange={(event) => setDraft({ ...draft, nama: event.target.value })} /></label>
            <label className="space-y-1 text-sm">Mulai sesi (WIB)<Input required type="datetime-local" value={draft.waktu_mulai}
              onChange={(event) => setDraft({ ...draft, waktu_mulai: event.target.value })} /></label>
            <label className="space-y-1 text-sm">Akhir sesi (WIB)<Input required type="datetime-local" value={draft.waktu_selesai}
              onChange={(event) => setDraft({ ...draft, waktu_selesai: event.target.value })} /></label>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">CBT dalam sesi</legend>
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border p-3">
              {directory.exams.map((exam) => <label key={exam.id} className="flex gap-2 text-sm">
                <input type="checkbox" checked={draft.exam_ids.includes(exam.id)} onChange={(event) => setDraft({
                  ...draft, exam_ids: event.target.checked ? [...draft.exam_ids, exam.id] : draft.exam_ids.filter((id) => id !== exam.id),
                })} />{exam.judul} · {exam.kelas || "Semua kelas"}
              </label>)}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Pengawas dan kelas yang ditugaskan</legend>
            {draft.proctors.map((item, index) => (
              <div key={item.user_id} className="space-y-2 rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{directory.teachers.find(({ id }) => id === item.user_id)?.name ?? `Akun #${item.user_id}`}</strong>
                  <Button size="sm" variant="outline" type="button"
                    onClick={() => setDraft({ ...draft, proctors: draft.proctors.filter((_, i) => i !== index) })}>Hapus Penugasan</Button>
                </div>
                <div className="flex flex-wrap gap-3">
                  {directory.classes.map((name) => <label key={name} className="flex gap-1.5">
                    <input type="checkbox" checked={item.kelas?.includes(name) ?? false} onChange={(event) => setDraft({
                      ...draft, proctors: draft.proctors.map((proctor, i) => i !== index ? proctor : {
                        ...proctor, kelas: event.target.checked ? [...(proctor.kelas ?? []), name]
                          : (proctor.kelas?.length ?? 0) > 1
                            ? proctor.kelas!.filter((value) => value !== name) : null,
                      }),
                    })} />{name}
                  </label>)}
                </div>
                <label className="flex gap-1.5">
                  <input type="checkbox" checked={item.kelas?.length === 0}
                    onChange={(event) => setDraft({
                      ...draft, proctors: draft.proctors.map((proctor, i) => i === index
                        ? { ...proctor, kelas: event.target.checked ? [] : null } : proctor),
                    })} />Semua kelas dalam sesi
                </label>
              </div>
            ))}
            <select aria-label="Tambah akun pengawas" className={selectClass} value=""
              onChange={(event) => {
                const user_id = Number(event.target.value)
                if (user_id) setDraft({ ...draft, proctors: [...draft.proctors, { user_id, kelas: null }] })
              }}>
              <option value="">Pilih akun guru untuk ditugaskan</option>
              {directory.teachers.filter((teacher) => !draft.proctors.some(({ user_id }) => user_id === teacher.id))
                .map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}{teacher.username ? ` (@${teacher.username})` : ""}{teacher.status === "BELUM_AKTIF" ? " · Belum aktif" : ""}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">Akun belum aktif bisa dijadwalkan. Menyimpan penugasan tidak mengaktifkan akun.</p>
          </fieldset>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving || !draft.exam_ids.length || draft.proctors.some((item) => item.kelas === null)}>{saving ? "Menyimpan…" : "Simpan Sesi"}</Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setDraft(null)}>Batal</Button>
          </div>
        </form>
      )}
      {sessionId && !current && !error && <p role="status" className="text-sm">Memuat monitor…</p>}
      {current && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Mata pelajaran" className={selectClass} value={subjects.includes(mapel) ? mapel : ""}
              onChange={(event) => { setMapel(event.target.value); setKelas("") }}>
              <option value="">Semua mapel</option>
              {subjects.map((name) => <option key={name}>{name}</option>)}
            </select>
            <Input className="w-full sm:w-56" aria-label="Cari peserta" placeholder="Cari nama peserta" value={search}
              onChange={(event) => setSearch(event.target.value)} />
            <Button size="sm" variant="outline" onClick={() => setRevision((value) => value + 1)}>Refresh</Button>
            <span className="text-xs text-muted-foreground">Data {formatDateTimeWIB(current.serverTime)}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {classes.map((name) => {
              const group = rows.filter((row) => row.kelas === name)
              return <button key={name} type="button" aria-pressed={kelas === name} onClick={() => setKelas(kelas === name ? "" : name)}
                className="rounded-lg border bg-card p-3 text-left text-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/5">
                <strong>{name || "Kelas belum diisi"}</strong>
                <div className="mt-1 grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                  {Object.entries(statusLabels).map(([key, label]) => <span key={key}>{label} {group.filter((row) => row.status === key).length}</span>)}
                </div>
              </button>
            })}
          </div>
          {!mapel && visibleExams.length > 1 && (
            <p className="text-xs text-muted-foreground">Ringkasan menghitung status per siswa per ujian. Pilih mapel untuk mempersempit tampilan.</p>
          )}
          {visibleExams.some((exam) => exam.active && exam.token) && <section className="flex flex-wrap gap-2" aria-label="Token ujian aktif">
            {visibleExams.filter((exam) => exam.active && exam.token).map((exam) => {
              const valid = exam.tokenExpiresAt && Date.parse(exam.tokenExpiresAt) > Date.parse(current.serverTime)
              return <div key={exam.id} className="rounded-lg border bg-card p-2 text-sm">
                {exam.judul} · {valid ? <strong className="font-mono">{exam.token}</strong> : "Token kedaluwarsa"}
              </div>
            })}
          </section>}
          <div className="max-h-[65dvh] overflow-auto rounded-lg border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr>{["Siswa", "Kelas", "Ujian", "Status", "Progres", "Pelanggaran", "Aksi"].map((title) => <th key={title} scope="col" className="px-3 py-2">{title}</th>)}</tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={`${row.exam.id}-${row.studentId}`} className="border-t">
                    <td className="px-3 py-2 font-medium">{row.nama}</td>
                    <td className="px-3 py-2">{row.kelas}</td>
                    <td className="px-3 py-2">{row.exam.canManageExam
                      ? <Link className="text-primary hover:underline" href={`/guru/cbt/${row.exam.id}`}>{row.exam.judul}</Link>
                      : row.exam.judul}</td>
                    <td className="px-3 py-2">{statusLabels[row.status as keyof typeof statusLabels] ?? row.status}</td>
                    <td className="px-3 py-2">{row.answered}/{row.exam.questionCount}</td>
                    <td className="px-3 py-2">{row.violations}</td>
                    <td className="px-3 py-2">{row.exam.active && row.status === "CURANG" && row.participantId !== null &&
                      <Button size="sm" variant="outline" disabled={unlocking !== null}
                        onClick={() => void unlock(row.participantId!)}>Buka Kunci</Button>}</td>
                  </tr>
                ))}
                {!visibleRows.length && <tr><td colSpan={7} className="p-4 text-muted-foreground">Belum ada peserta untuk pilihan ini.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
