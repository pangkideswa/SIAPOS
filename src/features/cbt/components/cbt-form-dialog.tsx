"use client"

import { examTimeInput } from "@/lib/exam-datetime"
import { ALL_EXAM_CLASSES } from "@/lib/exam-class"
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
import { STATUS_CBT_OPTIONS, EMPTY_CBT_FORM } from "../constants/cbt.constants"
import type { CBTExam, CBTExamFormData } from "../types/cbt"
import { DateTimePickerWIB } from "@/components/ui/date-time-picker-wib"

interface CBTFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingItem: CBTExam | null
  onSubmit: (data: CBTExamFormData) => Promise<void>
  isLoading?: boolean
}

interface PackageOption {
  id: number
  judul: string
  durasi_menit?: number
  mata_pelajaran: string
  tingkat?: string | null
  guru?: { nama_lengkap: string } | null
  guru_nama?: string
}

interface TeachingClassOption {
  id: number
  mata_pelajaran: string
  kelas: string
  guru_nama: string
}

export function CBTFormDialog({
  open, onOpenChange, editingItem, onSubmit, isLoading = false,
}: CBTFormDialogProps) {
  const [form, setForm] = useState<CBTExamFormData>(EMPTY_CBT_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})
  
  const [paketOptions, setPaketOptions] = useState<PackageOption[]>([])
  const [teachingClassOptions, setTeachingClassOptions] = useState<TeachingClassOption[]>([])

  useEffect(() => {
    if (open) {
      fetch("/api/exams/packages")
        .then(r => r.json())
        .then(res => setPaketOptions(res.data?.data || res.data || []))
        .catch(console.error)

      fetch("/api/teaching-classes")
        .then(r => r.json())
        .then(res => setTeachingClassOptions(res.data?.data || res.data || []))
        .catch(console.error)
    }

    if (editingItem) {
      setForm({
        nama_ujian: editingItem.nama_ujian,
        deskripsi: editingItem.deskripsi,
        paket_soal_id: editingItem.paket_soal_id,
        teaching_class_id: editingItem.teaching_class_id ?? null,
        kelas: editingItem.kelas === ALL_EXAM_CLASSES ? ALL_EXAM_CLASSES : undefined,
        durasi: editingItem.durasi,
        tanggal_mulai: examTimeInput(editingItem.tanggal_mulai),
        tanggal_berakhir: examTimeInput(editingItem.tanggal_berakhir),
        nilai_minimum_lulus: editingItem.nilai_minimum_lulus,
        acak_soal: editingItem.acak_soal,
        acak_jawaban: editingItem.acak_jawaban,
        tampilkan_nilai: editingItem.tampilkan_nilai,
        izinkan_kembali: editingItem.izinkan_kembali,
        auto_submit: editingItem.auto_submit,
        status: editingItem.status,
      })
    } else {
      setForm(EMPTY_CBT_FORM)
    }
    setErrors({})
  }, [editingItem, open])

  function handleChange(field: keyof CBTExamFormData, value: string | number | boolean | null) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }))
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {}
    if (!form.nama_ujian.trim()) newErrors.nama_ujian = "Nama ujian wajib diisi"
    if (!form.paket_soal_id) newErrors.paket_soal_id = "Paket soal wajib dipilih"
    if (!form.teaching_class_id && form.kelas !== ALL_EXAM_CLASSES) newErrors.teaching_class_id = "Kelas peserta wajib dipilih"
    if (!form.tanggal_mulai) newErrors.tanggal_mulai = "Tanggal mulai wajib diisi"
    if (!form.tanggal_berakhir) newErrors.tanggal_berakhir = "Tanggal berakhir wajib diisi"
    if (form.tanggal_berakhir && form.tanggal_mulai >= form.tanggal_berakhir) {
      newErrors.tanggal_berakhir = "Waktu selesai harus setelah waktu mulai"
    }
    if (form.durasi <= 0) newErrors.durasi = "Durasi harus lebih dari 0"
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
          <ResponsiveDialogTitle>{editingItem ? "Edit CBT" : "Tambah CBT Baru"}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {editingItem ? "Ubah data ujian CBT di bawah ini." : "Isi data ujian CBT baru untuk siswa."}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <ResponsiveDialogBody>
            <div className="space-y-4 py-1">
          <div className="space-y-2">
            <Label>Nama Ujian *</Label>
            <Input
              value={form.nama_ujian}
              onChange={(e) => handleChange("nama_ujian", e.target.value)}
              placeholder="Contoh: UTS Matematika Ganjil"
            />
            {errors.nama_ujian && <p className="text-xs text-destructive">{errors.nama_ujian}</p>}
          </div>

          <div className="space-y-2">
            <Label>Deskripsi</Label>
            <Textarea
              value={form.deskripsi}
              onChange={(e) => handleChange("deskripsi", e.target.value)}
              placeholder="Deskripsi ujian CBT..."
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Paket Soal *</Label>
            <Select
              value={form.paket_soal_id ? String(form.paket_soal_id) : ""}
              onValueChange={(v) => {
                if (!v) return
                const pId = Number(v)
                handleChange("paket_soal_id", pId)
                const selectedPaket = paketOptions.find((p) => p.id === pId)
                if (selectedPaket?.durasi_menit && selectedPaket.durasi_menit > 0) {
                  handleChange("durasi", selectedPaket.durasi_menit)
                }
              }}
            >
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih Paket Soal" /></SelectTrigger>
              <SelectContent>
                {paketOptions.map((p) => {
                  const guruPembuat = p.guru?.nama_lengkap || p.guru_nama || "Sistem"
                  const tingkatLabel = p.tingkat && p.tingkat !== "Semua" ? ` • Kelas ${p.tingkat}` : ""
                  return (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.judul} ({p.mata_pelajaran}{tingkatLabel} • Guru: {guruPembuat})
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
            {errors.paket_soal_id && <p className="text-xs text-destructive">{errors.paket_soal_id}</p>}
          </div>

          <div className="space-y-2">
            <Label>Kelas Peserta *</Label>
            <Select
              value={form.kelas === ALL_EXAM_CLASSES ? ALL_EXAM_CLASSES : String(form.teaching_class_id ?? "")}
              onValueChange={(value) => {
                if (!value) return
                const allClasses = value === ALL_EXAM_CLASSES
                setForm((prev) => ({
                  ...prev,
                  kelas: allClasses ? ALL_EXAM_CLASSES : undefined,
                  teaching_class_id: allClasses ? null : Number(value),
                }))
                setErrors((prev) => ({ ...prev, teaching_class_id: "" }))
              }}
            >
              <SelectTrigger><SelectValue placeholder="Pilih Kelas" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_EXAM_CLASSES}>Semua Kelas (10, 11, dan 12)</SelectItem>
                {teachingClassOptions.map((tc) => (
                  <SelectItem key={tc.id} value={String(tc.id)}>
                    {tc.mata_pelajaran} - {tc.kelas} ({tc.guru_nama})
                  </SelectItem>
                ))}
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
              <Label>Nilai Minimum Lulus</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={form.nilai_minimum_lulus}
                onChange={(e) => handleChange("nilai_minimum_lulus", Number(e.target.value))}
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Pengaturan</Label>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Acak Soal</p>
                <p className="text-xs text-muted-foreground">Soal ditampilkan secara acak</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("acak_soal", !form.acak_soal)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.acak_soal ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.acak_soal ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Acak Jawaban</p>
                <p className="text-xs text-muted-foreground">Pilihan jawaban ditampilkan secara acak</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("acak_jawaban", !form.acak_jawaban)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.acak_jawaban ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.acak_jawaban ? "translate-x-6" : "translate-x-1"}`} />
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
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Izinkan Kembali ke Soal Sebelumnya</p>
                <p className="text-xs text-muted-foreground">Siswa dapat kembali ke soal sebelumnya</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("izinkan_kembali", !form.izinkan_kembali)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.izinkan_kembali ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.izinkan_kembali ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Auto Submit Saat Waktu Habis</p>
                <p className="text-xs text-muted-foreground">Otomatis kirim saat timer habis</p>
              </div>
              <button
                type="button"
                onClick={() => handleChange("auto_submit", !form.auto_submit)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.auto_submit ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${form.auto_submit ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && handleChange("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_CBT_OPTIONS.map((s) => (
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
                "Tambah CBT"
              )}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
