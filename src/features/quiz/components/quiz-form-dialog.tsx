"use client"

import { examTimeInput } from "@/lib/exam-datetime"
import { useState, useEffect } from "react"
import {
  ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogDescription, ResponsiveDialogFooter, ResponsiveDialogHeader, ResponsiveDialogTitle, ResponsiveDialogBody,
} from "@/components/ui/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Loader2 } from "lucide-react"
import {
  STATUS_QUIZ_OPTIONS, EMPTY_QUIZ_FORM,
} from "../constants/quiz.constants"
import type { Quiz, QuizFormData } from "../types/quiz"
import { DateTimePickerWIB } from "@/components/ui/date-time-picker-wib"

interface QuizFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingItem: Quiz | null
  onSubmit: (data: QuizFormData) => Promise<void>
  isLoading?: boolean
}

export function QuizFormDialog({
  open, onOpenChange, editingItem, onSubmit, isLoading = false,
}: QuizFormDialogProps) {
  const [form, setForm] = useState<QuizFormData>(EMPTY_QUIZ_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [classes, setClasses] = useState<Array<{ id: number, name: string }>>([])
  const [teachingClasses, setTeachingClasses] = useState<Array<{ id: number, mata_pelajaran: string, kelas: string, guru_nama: string }>>([])
  const [packages, setPackages] = useState<Array<{ id: number, judul: string, mata_pelajaran: string, tingkat?: string | null, durasi_menit: number }>>([])

  useEffect(() => {
    async function fetchMasterData() {
      try {
        const [resClasses, resPackages, resTeachingClasses] = await Promise.all([
          fetch("/api/classes"),
          fetch("/api/exams/packages"),
          fetch("/api/teaching-classes"),
        ])
        
        const [dataClasses, dataPackages, dataTeachingClasses] = await Promise.all([
          resClasses.json(),
          resPackages.json(),
          resTeachingClasses.json(),
        ])

        if (dataClasses.data) {
           const items = dataClasses.data.data ? dataClasses.data.data : dataClasses.data
           setClasses(items)
        }
        if (dataTeachingClasses.data) {
           const items = dataTeachingClasses.data.data ? dataTeachingClasses.data.data : dataTeachingClasses.data
           setTeachingClasses(items)
        }
        if (dataPackages.data) {
           setPackages(dataPackages.data.data ?? dataPackages.data)
        }
      } catch (error) {
        console.error("Gagal memuat data master", error)
      }
    }
    if (open) fetchMasterData()
  }, [open])

  useEffect(() => {
    if (editingItem) {
      setForm({
        judul: editingItem.judul,
        deskripsi: editingItem.deskripsi,
        paket_soal_id: editingItem.paket_soal_id,
        teaching_class_id: editingItem.teaching_class_id ?? null,
        kelas: editingItem.kelas,
        tanggal_mulai: examTimeInput(editingItem.tanggal_mulai),
        tanggal_berakhir: examTimeInput(editingItem.tanggal_berakhir),
        durasi: editingItem.durasi,
        percobaan_maksimal: editingItem.percobaan_maksimal,
        acak_urutan_soal: editingItem.acak_urutan_soal,
        acak_urutan_jawaban: editingItem.acak_urutan_jawaban,
        tampilkan_nilai: editingItem.tampilkan_nilai,
        status: editingItem.status,
      })
    } else {
      setForm(EMPTY_QUIZ_FORM)
    }
    setErrors({})
  }, [editingItem, open])

  function handleChange(field: keyof QuizFormData, value: string | number | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }))
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {}
    if (!form.judul.trim()) newErrors.judul = "Judul quiz wajib diisi"
    if (!form.paket_soal_id) newErrors.paket_soal_id = "Paket soal wajib dipilih"
    if (!form.teaching_class_id && !form.kelas) newErrors.teaching_class_id = "Kelas Mengajar wajib dipilih"
    if (!form.tanggal_mulai) newErrors.tanggal_mulai = "Tanggal mulai wajib diisi"
    if (!form.tanggal_berakhir) newErrors.tanggal_berakhir = "Tanggal berakhir wajib diisi"
    if (form.tanggal_berakhir && form.tanggal_mulai >= form.tanggal_berakhir) {
      newErrors.tanggal_berakhir = "Waktu selesai harus setelah waktu mulai"
    }
    if (form.durasi <= 0) newErrors.durasi = "Durasi harus lebih dari 0"
    if (form.percobaan_maksimal <= 0) newErrors.percobaan_maksimal = "Percobaan maksimal harus lebih dari 0"
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    await onSubmit(form)
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{editingItem ? "Edit Quiz" : "Tambah Quiz Baru"}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {editingItem ? "Ubah data quiz di bawah ini." : "Isi data quiz baru untuk siswa."}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <ResponsiveDialogBody>
            <div className="space-y-4 py-1">
          <div className="space-y-2">
            <Label>Judul Quiz *</Label>
            <Input
              value={form.judul}
              onChange={(e) => handleChange("judul", e.target.value)}
              placeholder="Contoh: Quiz Matematika - Persamaan Kuadrat"
            />
            {errors.judul && <p className="text-xs text-destructive">{errors.judul}</p>}
          </div>

          <div className="space-y-2">
            <Label>Deskripsi</Label>
            <Textarea
              value={form.deskripsi}
              onChange={(e) => handleChange("deskripsi", e.target.value)}
              placeholder="Deskripsi quiz..."
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Paket Soal *</Label>
            <Select
              value={form.paket_soal_id ? String(form.paket_soal_id) : ""}
              onValueChange={(value) => {
                const selectedPackage = packages.find((item) => String(item.id) === value)
                if (!selectedPackage) return
                handleChange("paket_soal_id", selectedPackage.id)
                if (selectedPackage.durasi_menit > 0) {
                  handleChange("durasi", selectedPackage.durasi_menit)
                }
              }}
            >
              <SelectTrigger><SelectValue placeholder="Pilih Paket Soal" /></SelectTrigger>
              <SelectContent>
                {packages.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.judul} ({p.mata_pelajaran}{p.tingkat && p.tingkat !== "Semua" ? ` • Kelas ${p.tingkat}` : ""})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.paket_soal_id && <p className="text-xs text-destructive">{errors.paket_soal_id}</p>}
          </div>

          <div className="space-y-2">
            <Label>Kelas Mengajar *</Label>
            <Select
              value={form.teaching_class_id ? String(form.teaching_class_id) : ""}
              onValueChange={(v) => {
                if (!v) return
                const tcId = Number(v)
                const tc = teachingClasses.find((t) => t.id === tcId)
                setForm((prev) => ({
                  ...prev,
                  teaching_class_id: tcId,
                  kelas: tc ? tc.kelas : prev.kelas,
                }))
                if (errors.teaching_class_id) {
                  setErrors((prev) => ({ ...prev, teaching_class_id: "" }))
                }
              }}
            >
              <SelectTrigger><SelectValue placeholder="Pilih Kelas Mengajar" /></SelectTrigger>
              <SelectContent>
                {teachingClasses.length > 0 ? (
                  teachingClasses.map((tc) => (
                    <SelectItem key={tc.id} value={String(tc.id)}>
                      {tc.mata_pelajaran} - {tc.kelas} ({tc.guru_nama})
                    </SelectItem>
                  ))
                ) : (
                  classes.map((k) => (
                    <SelectItem key={k.id} value={String(k.id)}>{k.name}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.teaching_class_id && <p className="text-xs text-destructive">{errors.teaching_class_id}</p>}
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Tanggal & Jam Mulai (WIB) *</Label>
              <DateTimePickerWIB
                value={form.tanggal_mulai}
                onChange={(val) => handleChange("tanggal_mulai", val)}
              />
              {errors.tanggal_mulai && <p className="text-xs text-destructive">{errors.tanggal_mulai}</p>}
            </div>

            <div className="space-y-2">
              <Label>Tanggal & Jam Berakhir (WIB) *</Label>
              <DateTimePickerWIB
                value={form.tanggal_berakhir}
                onChange={(val) => handleChange("tanggal_berakhir", val)}
              />
              {errors.tanggal_berakhir && <p className="text-xs text-destructive">{errors.tanggal_berakhir}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Durasi (menit) *</Label>
              <Input
                type="number"
                min={1}
                value={form.durasi}
                onChange={(e) => handleChange("durasi", Number(e.target.value))}
              />
              {errors.durasi && <p className="text-xs text-destructive">{errors.durasi}</p>}
            </div>
            <div className="space-y-2">
              <Label>Percobaan Maksimal *</Label>
              <Input
                type="number"
                min={1}
                value={form.percobaan_maksimal}
                onChange={(e) => handleChange("percobaan_maksimal", Number(e.target.value))}
              />
              {errors.percobaan_maksimal && <p className="text-xs text-destructive">{errors.percobaan_maksimal}</p>}
            </div>
          </div>

          <div className="space-y-3">
            <Label>Pengaturan</Label>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Acak Urutan Soal</p>
                <p className="text-xs text-muted-foreground">Soal ditampilkan secara acak</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("acak_urutan_soal", !form.acak_urutan_soal)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.acak_urutan_soal ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.acak_urutan_soal ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Acak Urutan Jawaban</p>
                <p className="text-xs text-muted-foreground">Pilihan jawaban ditampilkan secara acak</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("acak_urutan_jawaban", !form.acak_urutan_jawaban)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.acak_urutan_jawaban ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.acak_urutan_jawaban ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Tampilkan Nilai Setelah Selesai</p>
                <p className="text-xs text-muted-foreground">Siswa melihat nilai langsung</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("tampilkan_nilai", !form.tampilkan_nilai)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.tampilkan_nilai ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.tampilkan_nilai ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && handleChange("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_QUIZ_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
            </div>
          </ResponsiveDialogBody>

          <ResponsiveDialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">Batal</Button>
            <Button type="submit" disabled={isLoading} className="w-full sm:w-auto">
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : editingItem ? (
                "Simpan Perubahan"
              ) : (
                "Tambah Quiz"
              )}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
