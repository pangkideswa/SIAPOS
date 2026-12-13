"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { Pencil, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { apiFetch } from "@/lib/client-api"
import { schoolPackages, schoolDateLabel, schoolPackageStatus, type SchoolDirectoryEntry, type SchoolPackage } from "@/lib/school-packages"

const endpoint = "/api/platform/schools"
const emptySchool: SchoolDirectoryEntry = { id: "", name: "", package: null, start: "", end: "", first_admin: null }

export default function SchoolPackagesPage() {
  const schools = useQuery({ queryKey: ["platform-schools"], queryFn: () => apiFetch<SchoolDirectoryEntry[]>(endpoint) })
  const [draft, setDraft] = useState<SchoolDirectoryEntry | null>(null)
  const [adminSchool, setAdminSchool] = useState<SchoolDirectoryEntry | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const payload = draft ? {
      id: draft.id || undefined,
      name: draft.name,
      package: draft.package,
      start: draft.package ? draft.start : "",
      end: draft.package ? draft.end : "",
    } : {
      schoolId: adminSchool?.id,
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
    }
    setSaving(true)
    setError("")
    try {
      await apiFetch(draft ? endpoint : endpoint + "/admin", { method: "POST", body: JSON.stringify(payload) })
      setDraft(null)
      setAdminSchool(null)
      await schools.refetch()
    } catch (err) {
      const message = (err as { message?: string })?.message
      setError(message || "Gagal menyimpan perubahan.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Sekolah & Paket" description="Kelola sekolah, masa aktif paket, dan akun Admin Sekolah."
        action={<Button onClick={() => { setError(""); setDraft(emptySchool) }}><Plus /> Tambah Sekolah</Button>} />
      <section aria-label="Pilihan paket" className="grid gap-3 md:grid-cols-3">
        {Object.values(schoolPackages).map(({ label, description }) => (
          <article key={label} className="card-accent rounded-lg border bg-card p-4">
            <h2 className="font-semibold">{label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </article>
        ))}
      </section>
      <section className="space-y-3" aria-labelledby="school-list">
        <h2 id="school-list" className="font-semibold">Daftar Sekolah</h2>
        {schools.isPending && <p role="status" className="text-sm text-muted-foreground">Memuat daftar sekolah…</p>}
        {schools.isError && <p role="alert" className="text-sm text-destructive">Gagal memuat daftar sekolah.</p>}
        {schools.data?.length === 0 && <p className="text-sm text-muted-foreground">Belum ada sekolah terdaftar.</p>}
        <div className="grid gap-3 xl:grid-cols-2">
          {schools.data?.map((school) => (
            <article key={school.id} className="card-accent min-w-0 space-y-3 rounded-lg border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 break-words font-medium">{school.name}</h3>
                <Badge variant="secondary">{schoolPackageStatus(school)}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-muted-foreground">Paket</dt><dd>{school.package ? schoolPackages[school.package].label : "Belum dipilih"}</dd></div>
                <div><dt className="text-muted-foreground">Masa aktif</dt><dd>{school.start && school.end ? schoolDateLabel(school.start) + " – " + schoolDateLabel(school.end) : "Belum ditetapkan"}</dd></div>
                <div className="col-span-2"><dt className="text-muted-foreground">Admin Sekolah</dt><dd className="break-words">{school.first_admin ? school.first_admin.name + " · " + school.first_admin.email : "Belum dibuat"}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setError(""); setDraft(school) }}><Pencil /> Atur Paket</Button>
                {!school.first_admin && <Button variant="outline" size="sm" onClick={() => { setError(""); setAdminSchool(school) }}>Buat Admin Sekolah</Button>}
                <Link href={"/admin/sekolah-paket/" + school.id} className={buttonVariants({ size: "sm" })}>Buka Dasbor Sekolah</Link>
              </div>
            </article>
          ))}
        </div>
      </section>
      <Dialog open={Boolean(draft || adminSchool)} onOpenChange={(open) => {
        if (!open && !saving) { setDraft(null); setAdminSchool(null) }
      }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft ? draft.id ? "Atur Paket Sekolah" : "Tambah Sekolah" : "Buat Admin Sekolah"}</DialogTitle>
            <DialogDescription>{draft ? "Daftarkan sekolah dan tentukan masa aktif jika paket sudah dipilih." : adminSchool?.name}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={save}>
            {draft ? <>
              <label className="grid gap-1.5 text-sm">Nama sekolah
                <Input value={draft.name} maxLength={100} required onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <label className="grid gap-1.5 text-sm">Paket
                <select className="h-9 w-full rounded-md border bg-background px-2" value={draft.package ?? ""}
                  onChange={(event) => setDraft({ ...draft, package: (event.target.value || null) as SchoolPackage | null })}>
                  <option value="">Belum dipilih</option>
                  {Object.entries(schoolPackages).map(([id, plan]) => <option key={id} value={id}>{plan.label}</option>)}
                </select>
              </label>
              {draft.package && <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid min-w-0 gap-1.5 text-sm">Tanggal mulai
                  <Input type="date" required value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} />
                </label>
                <label className="grid min-w-0 gap-1.5 text-sm">Tanggal berakhir
                  <Input type="date" required min={draft.start || undefined} value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} />
                </label>
              </div>}
            </> : <>
              <label className="grid gap-1.5 text-sm">Nama admin<Input name="name" maxLength={100} required /></label>
              <label className="grid gap-1.5 text-sm">Email admin<Input name="email" type="email" maxLength={254} required /></label>
              <label className="grid gap-1.5 text-sm">Kata sandi
                <Input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
              </label>
              <p className="text-sm text-muted-foreground">Admin masuk melalui halaman Masuk Admin Sekolah.</p>
            </>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={() => { setDraft(null); setAdminSchool(null) }}>Batal</Button>
              <Button type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
