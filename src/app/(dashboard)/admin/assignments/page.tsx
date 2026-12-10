"use client"

import { useState } from "react"
import { PageHeader } from "@/components/ui/page-header"
import { DataTable, type Column } from "@/components/ui/data-table"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react"
import { useTeacherSubjects, useCreateTeacherSubject, useDeleteTeacherSubject, useUpdateTeacherSubject } from "@/hooks/use-teacher-subjects"
import type { ApiClientError } from "@/lib/client-api"
import { toast } from "sonner"
import { useTeachers } from "@/hooks/use-teachers"
import { useSubjects } from "@/hooks/use-subjects"
import { useClasses } from "@/hooks/use-classes"
import type { TeacherSubject } from "@/types"

interface FormData {
  teacher_id: string
  subject_id: string
  class_id: string
}

const EMPTY_FORM: FormData = {
  teacher_id: "",
  subject_id: "",
  class_id: "",
}

export default function TeacherAssignmentsPage() {
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState<TeacherSubject | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingAssignment, setDeletingAssignment] = useState<TeacherSubject | null>(null)
  const [form, setForm] = useState<FormData>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string[]>>({})

  const { data: teacherData } = useTeachers()
  const { data: subjectData } = useSubjects({ is_active: true, per_page: 100 })
  const { data: classData } = useClasses({ per_page: 100 })

  const { data, isLoading } = useTeacherSubjects({ page })
  const createAssignment = useCreateTeacherSubject()
  const updateAssignment = useUpdateTeacherSubject()
  const deleteAssignment = useDeleteTeacherSubject()
  const saving = createAssignment.isPending || updateAssignment.isPending

  const assignments = data?.data ?? []
  const meta = data?.meta

  const teachers = teacherData ?? []
  const subjects = subjectData?.data ?? []
  const classes = classData?.data ?? []

  const columns: Column<Record<string, unknown>>[] = [
    {
      key: "teacher",
      header: "Guru",
      render: (item) => {
        const ts = item as unknown as TeacherSubject
        return <span className="font-medium">{ts.teacher?.name ?? "-"}</span>
      },
    },
    {
      key: "subject",
      header: "Mata Pelajaran",
      render: (item) => {
        const ts = item as unknown as TeacherSubject
        return <span>{ts.subject?.name ?? "-"}</span>
      },
    },
    {
      key: "class",
      header: "Kelas",
      render: (item) => {
        const ts = item as unknown as TeacherSubject
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            {ts.class?.name ?? "-"}
          </span>
        )
      },
    },
    {
      key: "actions",
      header: "",
      className: "w-[90px]",
      render: (item) => (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label="Edit penugasan" title="Edit penugasan"
            onClick={() => openForm(item as unknown as TeacherSubject)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Hapus penugasan"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              setDeletingAssignment(item as unknown as TeacherSubject)
              setDeleteDialogOpen(true)
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ]

  function openForm(assignment: TeacherSubject | null) {
    setEditingAssignment(assignment)
    setForm(assignment ? {
      teacher_id: String(assignment.teacher_id || ""),
      subject_id: String(assignment.subject_id || ""),
      class_id: String(assignment.class_id || ""),
    } : EMPTY_FORM)
    setErrors({})
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setErrors({})

    try {
      const data = {
        teacher_id: Number(form.teacher_id),
        subject_id: Number(form.subject_id),
        class_id: Number(form.class_id),
      }
      if (editingAssignment) {
        await updateAssignment.mutateAsync({ id: editingAssignment.id, data })
        toast.success("Penugasan guru diperbarui.")
      } else {
        await createAssignment.mutateAsync(data)
      }
      setDialogOpen(false)
    } catch (err: unknown) {
      const apiErr = err as ApiClientError
      setErrors(apiErr.errors ?? {})
      toast.error(apiErr.message || "Gagal menyimpan penugasan.")
    }
  }

  async function handleDelete() {
    if (!deletingAssignment) return
    try {
      await deleteAssignment.mutateAsync(deletingAssignment.id)
      setDeleteDialogOpen(false)
      setDeletingAssignment(null)
    } catch {
      // handled
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Penugasan Guru"
        description="Tugaskan guru ke mata pelajaran dan kelas"
        action={
          <Button onClick={() => openForm(null)} className="bg-primary hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" />
            Tambah Penugasan
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={assignments as unknown as Record<string, unknown>[]}
        loading={isLoading}
        emptyMessage="Belum ada penugasan guru"
      />

      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Halaman {meta.current_page} dari {meta.last_page} ({meta.total} data)
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Sebelumnya
            </Button>
            <Button variant="outline" size="sm" disabled={page >= meta.last_page} onClick={() => setPage(page + 1)}>
              Selanjutnya
            </Button>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!saving) setDialogOpen(open) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingAssignment ? "Edit Penugasan Guru" : "Tambah Penugasan Guru"}</DialogTitle>
            <DialogDescription>
              {editingAssignment ? "Perubahan berlaku pada kelas mengajar yang terhubung dengan penugasan ini." : "Pilih guru, mata pelajaran, dan kelas yang akan ditugaskan."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Guru *</Label>
              <Select value={form.teacher_id} onValueChange={(value) => setForm({ ...form, teacher_id: value ?? "" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih guru" />
                </SelectTrigger>
                <SelectContent>
                  {editingAssignment?.teacher && !teachers.some((t) => t.id === editingAssignment.teacher_id) &&
                    <SelectItem value={String(editingAssignment.teacher_id)}>{editingAssignment.teacher.name}</SelectItem>}
                  {teachers.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.nama_lengkap}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.teacher_id && <p className="text-xs text-destructive">{errors.teacher_id[0]}</p>}
            </div>
            <div className="space-y-2">
              <Label>Mata Pelajaran *</Label>
              <Select value={form.subject_id} onValueChange={(value) => setForm({ ...form, subject_id: value ?? "" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih mata pelajaran" />
                </SelectTrigger>
                <SelectContent>
                  {editingAssignment?.subject && !subjects.some((s) => s.id === editingAssignment.subject_id) &&
                    <SelectItem value={String(editingAssignment.subject_id)}>{editingAssignment.subject.name}</SelectItem>}
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.subject_id && <p className="text-xs text-destructive">{errors.subject_id[0]}</p>}
            </div>
            <div className="space-y-2">
              <Label>Kelas *</Label>
              <Select value={form.class_id} onValueChange={(value) => setForm({ ...form, class_id: value ?? "" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih kelas" />
                </SelectTrigger>
                <SelectContent>
                  {editingAssignment?.class && !classes.some((c) => c.id === editingAssignment.class_id) &&
                    <SelectItem value={String(editingAssignment.class_id)}>{editingAssignment.class.name}</SelectItem>}
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name} - {c.major}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.class_id && <p className="text-xs text-destructive">{errors.class_id[0]}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setDialogOpen(false)}>
                Batal
              </Button>
              <Button
                type="submit"
                className="bg-primary hover:bg-primary/90"
                disabled={saving || !form.teacher_id || !form.subject_id || !form.class_id}
              >
                {saving && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Penugasan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Hapus Penugasan"
        description="Apakah Anda yakin ingin menghapus penugasan ini?"
        onConfirm={handleDelete}
        isLoading={deleteAssignment.isPending}
      />
    </div>
  )
}
