export type StatusPaketSoal = "Draft" | "Aktif"

export interface PaketSoal {
  id: number
  kode_paket: string
  nama_paket: string
  deskripsi: string
  mata_pelajaran: string
  tingkat?: string | null
  guru_nama: string
  guru_id: number | null
  durasi: number
  nilai_maksimal: number
  soal_ids: number[]
  custom_weights?: Record<number, number>
  items?: any[]
  status: StatusPaketSoal
  created_at: string
  updated_at: string
}

export type PaketSoalFormData = Omit<PaketSoal, "id" | "kode_paket" | "created_at" | "updated_at" | "guru_nama"> & {
  custom_weights?: Record<number, number>
}
