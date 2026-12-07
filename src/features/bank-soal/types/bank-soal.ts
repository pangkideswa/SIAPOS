export type TipeSoal = "Pilihan Ganda" | "Pilihan Ganda Kompleks" | "Benar / Salah" | "Isian Singkat" | "Essay"
export type KesulitanSoal = "Mudah" | "Sedang" | "Sulit"
export type StatusBankSoal = "Draft" | "Aktif"

export interface PilihanGanda {
  A: string
  B: string
  C: string
  D: string
  E: string
}

export interface BankSoal {
  id: number
  kode_soal: string
  pertanyaan: string
  gambar_url: string | null
  tipe_soal: TipeSoal
  pilihan: PilihanGanda | null
  jawaban_benar: string
  rubrik?: string | null
  bobot_default?: number | null
  mata_pelajaran: string
  tingkat: string | null
  guru_nama: string
  guru_id: number | null
  kesulitan: KesulitanSoal
  status: StatusBankSoal
  created_at: string
  updated_at: string
}

export type BankSoalFormData = Omit<BankSoal, "id" | "created_at" | "updated_at" | "guru_nama">
