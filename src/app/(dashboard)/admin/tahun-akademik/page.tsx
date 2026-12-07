"use client"

import { useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Textarea } from "@/components/ui/textarea"
import { apiFetch, type ApiClientError } from "@/lib/client-api"
import { SEMESTER_OPTIONS } from "@/lib/validations/tahun-akademik.schemas"
import type { TahunAkademikDTO } from "@/services/tahun-akademik.service"

const endpoint = "/api/tahun-akademik"
const queryKey = ["tahun-akademik"]
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })

function formatDate(value: unknown) {
  return typeof value === "string" ? dateFormat.format(new Date(value)) : "—"
}

export default function TahunAkademikPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TahunAkademikDTO | null>(null)
  const [deleting, setDeleting] = useState<TahunAkademikDTO | null>(null)
  const [formError, setFormError] = useState("")
  const years = useQuery({ queryKey, queryFn: () => apiFetch<TahunAkademikDTO[]>(endpoint) })
  const refresh = () => queryClient.invalidateQueries({ queryKey })

  const save = useMutation({
    mutationFn: ({ body, id }: { body: string; id?: number }) => apiFetch(
      id === undefined ? endpoint : `${endpoint}/${id}`,
      { method: id === undefined ? "POST" : "PATCH", body },
    ),
    onSuccess: async () => {
      setFormOpen(false)
      toast.success(editing ? "Semester diperbarui" : "Tahun akademik ditambahkan")
      await refresh()
    },
    onError: (error: ApiClientError) => {
      setFormError(Object.values(error.errors ?? {}).flat()[0] || error.message)
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`${endpoint}/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleting(null)
      toast.success("Tahun akademik dihapus")
      await refresh()
    },
    onError: (error: ApiClientError) => toast.error(error.message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError("")
    const form = new FormData(event.currentTarget)
    const semesters = form.getAll("semester")
    if (editing) {
      save.mutate({ id: editing.id, body: JSON.stringify({ semesters }) })
      return
    }
    save.mutate({ body: JSON.stringify({
      semesters,
      nama: form.get("nama"),
      tanggal_mulai: form.get("tanggal_mulai") || null,
      tanggal_selesai: form.get("tanggal_selesai") || null,
      keterangan: form.get("keterangan") || null,
    }) })
  }

  const columns: Column<Record<string, unknown>>[] = [
    { key: "nama", header: "Tahun Ajaran" },
    {
      key: "semesters", header: "Semester",
      render: (item) => Array.isArray(item.semesters) && item.semesters.length > 0
        ? item.semesters.join(", ") : "Belum diatur",
    },
    { key: "tanggal_mulai", header: "Tanggal Mulai", render: (item) => formatDate(item.tanggal_mulai) },
    { key: "tanggal_selesai", header: "Tanggal Selesai", render: (item) => formatDate(item.tanggal_selesai) },
    { key: "keterangan", header: "Keterangan", render: (item) => String(item.keterangan || "—") },
    {
      key: "is_active", header: "Status",
      render: (item) => <Badge variant={item.is_active ? "default" : "secondary"}>{item.is_active ? "Aktif" : "Nonaktif"}</Badge>,
    },
    {
      key: "actions", header: "",
      render: (item) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Atur semester ${item.nama}`}
            onClick={() => {
              setEditing(item as unknown as TahunAkademikDTO)
              setFormError("")
              setFormOpen(true)
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive"
            aria-label={`Hapus ${item.nama}`}
            disabled={Boolean(item.is_active)}
            onClick={() => setDeleting(item as unknown as TahunAkademikDTO)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Tahun Akademik" action={
        <Button onClick={() => { setEditing(null); setFormError(""); setFormOpen(true) }}>
          <Plus className="mr-2 h-4 w-4" />
          Tambah Tahun Ajaran
        </Button>
      } />
      <DataTable
        columns={columns}
        data={(years.data ?? []) as unknown as Record<string, unknown>[]}
        loading={years.isLoading}
        emptyMessage={years.error?.message || "Belum ada tahun akademik"}
      />

      <Dialog open={formOpen} onOpenChange={(open) => { if (!save.isPending) setFormOpen(open) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Atur Semester" : "Tambah Tahun Ajaran"}</DialogTitle>
            <DialogDescription>
              {editing ? editing.nama : "Tahun ajaran baru disimpan sebagai nonaktif."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {!editing && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="nama-tahun">Tahun Ajaran</Label>
                  <Input id="nama-tahun" name="nama" placeholder="2027/2028" required maxLength={50} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="tahun-mulai">Tanggal Mulai</Label>
                    <Input id="tahun-mulai" name="tanggal_mulai" type="date" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tahun-selesai">Tanggal Selesai</Label>
                    <Input id="tahun-selesai" name="tanggal_selesai" type="date" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="keterangan-tahun">Keterangan</Label>
                  <Textarea id="keterangan-tahun" name="keterangan" maxLength={500} />
                </div>
              </>
            )}
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Semester</legend>
              <div className="flex flex-wrap gap-4">
                {SEMESTER_OPTIONS.map((semester) => (
                  <label key={semester} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="semester"
                      value={semester}
                      defaultChecked={editing ? editing.semesters.includes(semester) : true}
                      className="h-4 w-4 accent-primary"
                    />
                    {semester}
                  </label>
                ))}
              </div>
            </fieldset>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setFormOpen(false)}>Batal</Button>
              <Button type="submit" disabled={save.isPending}>{save.isPending ? "Menyimpan..." : "Simpan"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open && !remove.isPending) setDeleting(null) }}
        title="Hapus Tahun Ajaran"
        description={`Hapus tahun ajaran ${deleting?.nama ?? ""}? Tahun ajaran yang masih digunakan akan tetap tersimpan.`}
        onConfirm={() => { if (deleting) remove.mutate(deleting.id) }}
        isLoading={remove.isPending}
      />
    </div>
  )
}
