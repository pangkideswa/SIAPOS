"use client"

import { QUESTION_GRADES } from "@/lib/question-grade"
import { useState, useEffect, useRef } from "react"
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
import { Loader2, ImagePlus, X } from "lucide-react"
import { toast } from "sonner"

import {
  TIPE_SOAL_OPTIONS, KESULITAN_OPTIONS, STATUS_BANK_SOAL_OPTIONS,
  EMPTY_BANK_SOAL_FORM, generateKodeSoal,
} from "../constants/bank-soal.constants"
import type { BankSoal, BankSoalFormData, PilihanGanda } from "../types/bank-soal"

interface BankSoalFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingItem: BankSoal | null
  onSubmit: (data: BankSoalFormData) => Promise<void>
  isLoading?: boolean
}

export function BankSoalFormDialog({
  open, onOpenChange, editingItem, onSubmit, isLoading = false,
}: BankSoalFormDialogProps) {
  const [form, setForm] = useState<BankSoalFormData>(EMPTY_BANK_SOAL_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
  
  const [teachers, setTeachers] = useState<Array<{ id: number, nama_lengkap: string }>>([])
  const [subjects, setSubjects] = useState<Array<{ id: number, name: string }>>([])

  useEffect(() => {
    async function fetchMasterData() {
      try {
        const [resTeachers, resSubjects] = await Promise.all([
          fetch("/api/teachers"),
          fetch("/api/subjects")
        ])
        
        const [dataTeachers, dataSubjects] = await Promise.all([
          resTeachers.json(),
          resSubjects.json()
        ])

        if (dataTeachers.data) {
           // check if paginated response
           const items = dataTeachers.data.data ? dataTeachers.data.data : dataTeachers.data
           setTeachers(items)
        }
        if (dataSubjects.data) {
           const items = dataSubjects.data.data ? dataSubjects.data.data : dataSubjects.data
           setSubjects(items)
        }
      } catch (error) {
        console.error("Gagal memuat data master", error)
      }
    }
    fetchMasterData()
  }, [])

  useEffect(() => {
    if (editingItem) {
      setForm({
        kode_soal: editingItem.kode_soal,
        pertanyaan: editingItem.pertanyaan,
        gambar_url: editingItem.gambar_url,
        tipe_soal: editingItem.tipe_soal,
        pilihan: editingItem.pilihan,
        jawaban_benar: editingItem.jawaban_benar,
        rubrik: editingItem.rubrik,
        bobot_default: editingItem.bobot_default,
        mata_pelajaran: editingItem.mata_pelajaran,
        tingkat: editingItem.tingkat ?? null,
        guru_id: editingItem.guru_id ?? null,
        kesulitan: editingItem.kesulitan,
        status: editingItem.status,
      })
    } else {
      setForm(EMPTY_BANK_SOAL_FORM)
    }
    setErrors({})
  }, [editingItem, open])

  function handleChange(field: keyof BankSoalFormData, value: string | number | PilihanGanda | null) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }))
  }

  function handlePilihanChange(key: keyof PilihanGanda, value: string) {
    setForm((prev) => ({
      ...prev,
      pilihan: prev.pilihan ? { ...prev.pilihan, [key]: value } : { A: value, B: "", C: "", D: "", E: "" },
    }))
  }

  function handleTipeChange(tipe: string) {
    const newForm = { ...form, tipe_soal: tipe as BankSoalFormData["tipe_soal"] }
    if (tipe === "Pilihan Ganda" || tipe === "Pilihan Ganda Kompleks") {
      newForm.pilihan = form.pilihan ?? { A: "", B: "", C: "", D: "", E: "" }
      newForm.jawaban_benar = form.jawaban_benar || "A"
    } else if (tipe === "Benar / Salah") {
      newForm.pilihan = null
      newForm.jawaban_benar = "Benar"
    } else {
      newForm.pilihan = null
      newForm.jawaban_benar = ""
    }
    if (!editingItem && form.mata_pelajaran) {
      newForm.kode_soal = generateKodeSoal(tipe, form.mata_pelajaran)
    }
    setForm(newForm)
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {}
    if (!form.pertanyaan.trim()) newErrors.pertanyaan = "Pertanyaan wajib diisi"
    if (!editingItem && !form.tingkat) newErrors.tingkat = "Kelas wajib dipilih"
    if (!form.mata_pelajaran) newErrors.mata_pelajaran = "Mata pelajaran wajib dipilih"
    if (!form.guru_id) newErrors.guru_id = "Guru wajib dipilih"
    if (form.tipe_soal === "Pilihan Ganda" || form.tipe_soal === "Pilihan Ganda Kompleks") {
      if (!form.jawaban_benar) newErrors.jawaban_benar = "Jawaban benar wajib dipilih"
    } else if (form.tipe_soal === "Isian Singkat") {
      if (!form.jawaban_benar.trim()) newErrors.jawaban_benar = "Jawaban benar wajib diisi"
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    if (!["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(file.type)) {
      toast.error("Format gambar harus JPG, PNG, WebP, atau SVG")
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Ukuran gambar maksimal 2MB")
      return
    }

    setIsUploadingImage(true)
    try {
      const res = await fetch("/api/exams/bank/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json?.data?.uploadUrl) {
        throw new Error(json?.message || "Gagal menyiapkan upload gambar")
      }

      const uploadRes = await fetch(json.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      })
      if (!uploadRes.ok) throw new Error("Gagal mengunggah gambar ke server")

      handleChange("gambar_url", json.data.publicUrl)
      toast.success("Gambar soal berhasil diunggah")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah gambar")
    } finally {
      setIsUploadingImage(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    const kode = editingItem ? form.kode_soal : generateKodeSoal(form.tipe_soal, form.mata_pelajaran)
    await onSubmit({ ...form, kode_soal: kode })
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{editingItem ? "Edit Soal" : "Tambah Soal Baru"}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {editingItem ? "Ubah data soal di bawah ini." : "Isi data soal baru untuk bank soal."}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <ResponsiveDialogBody>
            <div className="space-y-4 py-1">
          <div className="space-y-2">
            <Label>Tipe Soal *</Label>
            <Select value={form.tipe_soal} onValueChange={(v) => v && handleTipeChange(v)}>
              <SelectTrigger><SelectValue placeholder="Pilih Tipe Soal" /></SelectTrigger>
              <SelectContent>
                {TIPE_SOAL_OPTIONS.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Pertanyaan *</Label>
            <Textarea
              value={form.pertanyaan}
              onChange={(e) => handleChange("pertanyaan", e.target.value)}
              placeholder="Tulis pertanyaan soal..."
              rows={4}
            />
            {errors.pertanyaan && <p className="text-xs text-destructive">{errors.pertanyaan}</p>}
          </div>

          <div className="space-y-2">
            <Label>Gambar Soal (Opsional)</Label>
            <div className="flex items-center gap-2">
              <Input
                value={form.gambar_url ?? ""}
                onChange={(e) => handleChange("gambar_url", e.target.value || null)}
                placeholder="Tempel URL gambar (https://...) atau unggah file"
                disabled={isUploadingImage}
              />
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleImageUpload}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5"
                disabled={isUploadingImage}
                onClick={() => imageInputRef.current?.click()}
              >
                {isUploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                <span>Unggah</span>
              </Button>
            </div>
            {form.gambar_url && (
              <div className="relative inline-block mt-2 rounded-lg border bg-muted/20 p-2">
                <img
                  src={form.gambar_url}
                  alt="Preview gambar soal"
                  className="max-h-40 rounded object-contain"
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full"
                  onClick={() => handleChange("gambar_url", null)}
                  aria-label="Hapus gambar"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>

          {(form.tipe_soal === "Pilihan Ganda" || form.tipe_soal === "Pilihan Ganda Kompleks") && form.pilihan && (
            <div className="space-y-2">
              <Label>Pilihan Jawaban</Label>
              {(["A", "B", "C", "D", "E"] as const).map((key) => (
                <div key={key} className="flex items-center gap-2">
                  <span className="w-6 text-sm font-medium">{key}.</span>
                  <Input
                    value={form.pilihan?.[key] ?? ""}
                    onChange={(e) => handlePilihanChange(key, e.target.value)}
                    placeholder={`Pilihan ${key}`}
                  />
                </div>
              ))}
            </div>
          )}

          {(form.tipe_soal === "Pilihan Ganda" || form.tipe_soal === "Pilihan Ganda Kompleks" || form.tipe_soal === "Isian Singkat" || form.tipe_soal === "Essay") && (
            <div className="space-y-2">
              <Label>{form.tipe_soal === "Essay" ? "Contoh Jawaban" : "Jawaban Benar"}</Label>
              {form.tipe_soal === "Pilihan Ganda" ? (
                <Select value={form.jawaban_benar} onValueChange={(v) => v && handleChange("jawaban_benar", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["A", "B", "C", "D", "E"].map((h) => (
                      <SelectItem key={h} value={h}>{h}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={form.jawaban_benar}
                  onChange={(e) => handleChange("jawaban_benar", e.target.value)}
                  placeholder={form.tipe_soal === "Pilihan Ganda Kompleks" ? "Contoh: B, C, D"
                    : form.tipe_soal === "Isian Singkat" ? "Alternatif dipisahkan dengan |" : "Contoh jawaban esai"}
                />
              )}
              {errors.jawaban_benar && <p className="text-xs text-destructive">{errors.jawaban_benar}</p>}
            </div>
          )}

          {form.tipe_soal === "Essay" && (
            <div className="space-y-2">
              <Label htmlFor="rubrik-soal">Rubrik Penilaian</Label>
              <textarea id="rubrik-soal" className="w-full rounded-md border bg-background p-2 text-sm"
                value={form.rubrik ?? ""} onChange={(event) => handleChange("rubrik", event.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="bobot-soal">Bobot dari Pedoman (opsional)</Label>
            <Input id="bobot-soal" type="number" min="0.01" step="any" value={form.bobot_default ?? ""}
              onChange={(event) => handleChange("bobot_default", event.target.value ? Number(event.target.value) : null)} />
          </div>

          {form.tipe_soal === "Benar / Salah" && (
            <div className="space-y-2">
              <Label>Jawaban Benar *</Label>
              <Select value={form.jawaban_benar} onValueChange={(v) => v && handleChange("jawaban_benar", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Benar">Benar</SelectItem>
                  <SelectItem value="Salah">Salah</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mata Pelajaran *</Label>
              <Select value={form.mata_pelajaran} onValueChange={(v) => v && handleChange("mata_pelajaran", v)}>
                <SelectTrigger><SelectValue placeholder="Pilih Mapel" /></SelectTrigger>
                <SelectContent>
                  {subjects.map((m) => (
                    <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.mata_pelajaran && <p className="text-xs text-destructive">{errors.mata_pelajaran}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank-soal-tingkat">Kelas</Label>
              <Select value={form.tingkat ?? ""} onValueChange={(value) => handleChange("tingkat", value || null)}>
                <SelectTrigger id="bank-soal-tingkat"><SelectValue placeholder="Pilih kelas" /></SelectTrigger>
                <SelectContent>
                  {QUESTION_GRADES.map((grade) => <SelectItem key={grade} value={grade}>{grade}</SelectItem>)}
                </SelectContent>
              </Select>
              {errors.tingkat && <p className="text-xs text-destructive">{errors.tingkat}</p>}
            </div>
            <div className="space-y-2">
              <Label>Guru *</Label>
              <Select value={form.guru_id ? String(form.guru_id) : ""} onValueChange={(v) => v && handleChange("guru_id", Number(v))}>
                <SelectTrigger><SelectValue placeholder="Pilih Guru" /></SelectTrigger>
                <SelectContent>
                  {teachers.map((g) => (
                    <SelectItem key={g.id} value={String(g.id)}>{g.nama_lengkap}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.guru_id && <p className="text-xs text-destructive">{errors.guru_id}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Kesulitan</Label>
              <Select value={form.kesulitan} onValueChange={(v) => v && handleChange("kesulitan", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KESULITAN_OPTIONS.map((k) => (
                    <SelectItem key={k} value={k}>{k}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && handleChange("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_BANK_SOAL_OPTIONS.map((s) => (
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
                "Tambah Soal"
              )}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
