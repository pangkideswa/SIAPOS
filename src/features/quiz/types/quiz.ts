export type StatusQuiz = "Draft" | "Publish" | "Ditutup"

export interface Quiz {
  id: number
  judul: string
  deskripsi: string
  paket_soal_id: number
  paket_soal_judul?: string
  mata_pelajaran?: string
  teaching_class_id?: number | null
  kelas: string
  guru_nama?: string
  tanggal_mulai: string
  tanggal_berakhir: string
  durasi: number
  percobaan_maksimal: number
  acak_urutan_soal: boolean
  acak_urutan_jawaban: boolean
  tampilkan_nilai: boolean
  status: StatusQuiz
  created_at: string
  updated_at: string
}

export type QuizFormData = Omit<Quiz, "id" | "created_at" | "updated_at">

export interface QuizParticipant {
  id: number
  quiz_id: number
  siswa_nama: string
  siswa_kelas: string
  nilai: number | null
  benar: number
  salah: number
  waktu_pengerjaan: number
  status: "Belum Mengerjakan" | "Sedang Mengerjakan" | "Selesai"
  selesai_at: string | null
}

export interface QuizAnswer {
  soal_id: number
  jawaban: string
  ditandai: boolean
}

export interface QuizQuestionOption {
  id: number
  teks: string
  is_correct?: boolean
}

export interface QuizQuestion {
  id: number
  nomor_urut?: number
  bobot?: number
  pertanyaan: string
  tipe_soal: string
  lampiran: unknown
  options: QuizQuestionOption[]
}

export interface QuizExamData {
  id: number
  judul: string
  deskripsi?: string | null
  durasi_menit?: number | null
  kkm?: number | null
  tampilkan_nilai?: boolean
  acak_urutan_soal?: boolean
  soal_items?: QuizQuestion[]
  paket_soal?: {
    id?: number
    judul?: string | null
    mata_pelajaran?: string | null
    items?: Array<{ bank_soal: QuizQuestion }>
  } | null
}

export interface QuizExamAnswer {
  bank_soal_id: number
  selected_option_id: number | null
  jawaban_esai: string | null
  is_correct?: boolean | null
}

export interface QuizExamParticipant {
  id: number
  status: string
  waktu_mulai?: string | Date | null
  waktu_selesai?: string | Date | null
  created_at?: string | Date
  updated_at?: string | Date
  violation_count?: number
  nilai_akhir?: number | null
  catatan_guru?: string | null
  answers?: QuizExamAnswer[]
  student?: {
    id?: number
    nama_lengkap?: string | null
    nisn?: string | null
    kelas?: string | null
    user?: { name?: string | null } | null
  } | null
}

export interface QuizDetailExam extends QuizExamData {
  deskripsi: string | null
  kelas: string | null
  status: string
  acak_urutan_jawaban: boolean
  waktu_mulai: string | Date | null
  waktu_selesai: string | Date | null
  paket_soal: NonNullable<QuizExamData["paket_soal"]>
}

export interface QuizDetailPayload {
  exam: QuizDetailExam
  participants: Array<QuizExamParticipant & {
    nilai_akhir: number | null
    updated_at: string | Date
    student: NonNullable<QuizExamParticipant["student"]>
  }>
}

export interface QuizResultPayload {
  exam: QuizDetailExam & {
    can_view_score: boolean
    paket_soal: {
      id: number
      judul: string
      mata_pelajaran: string
      items: Array<{
        bank_soal: QuizQuestion
      }>
    } | null
  }
  participant: QuizExamParticipant
}

export interface QuizStartPayload {
  exam: QuizExamData
  participant: QuizExamParticipant | null
  remaining_seconds: number
  total_soal: number
}
