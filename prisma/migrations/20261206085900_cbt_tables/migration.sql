BEGIN;

-- Reconcile CBT tables for databases initialized from the older migration history.
DO $$ BEGIN
  CREATE TYPE "QuestionType" AS ENUM ('PILIHAN_GANDA', 'ESAI');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "QuestionDifficulty" AS ENUM ('MUDAH', 'SEDANG', 'SULIT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "BankSoalStatus" AS ENUM ('DRAFT', 'PUBLISH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ExamType" AS ENUM ('QUIZ', 'CBT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ExamStatus" AS ENUM ('DRAFT', 'PUBLISH', 'SELESAI');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ExamParticipantStatus" AS ENUM ('BELUM_MULAI', 'MENGERJAKAN', 'SELESAI', 'CURANG');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "bank_soal" (
    "id" SERIAL NOT NULL,
    "kode_soal" TEXT NOT NULL,
    "mata_pelajaran" TEXT NOT NULL,
    "pertanyaan" TEXT NOT NULL,
    "tipe_soal" "QuestionType" NOT NULL DEFAULT 'PILIHAN_GANDA',
    "kesulitan" "QuestionDifficulty" NOT NULL DEFAULT 'SEDANG',
    "status" "BankSoalStatus" NOT NULL DEFAULT 'DRAFT',
    "pembahasan" TEXT,
    "lampiran" JSONB,
    "guru_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bank_soal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bank_soal_guru_id_fkey" FOREIGN KEY ("guru_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "bank_soal_kode_soal_key" ON "bank_soal"("kode_soal");
CREATE INDEX IF NOT EXISTS "bank_soal_guru_id_idx" ON "bank_soal"("guru_id");
CREATE INDEX IF NOT EXISTS "bank_soal_mata_pelajaran_idx" ON "bank_soal"("mata_pelajaran");

CREATE TABLE IF NOT EXISTS "question_options" (
    "id" SERIAL NOT NULL,
    "bank_soal_id" INTEGER NOT NULL,
    "teks" TEXT NOT NULL,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "question_options_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_options_bank_soal_id_fkey" FOREIGN KEY ("bank_soal_id") REFERENCES "bank_soal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "question_options_bank_soal_id_idx" ON "question_options"("bank_soal_id");

CREATE TABLE IF NOT EXISTS "paket_soal" (
    "id" SERIAL NOT NULL,
    "kode_paket" TEXT NOT NULL,
    "judul" TEXT NOT NULL,
    "deskripsi" TEXT,
    "mata_pelajaran" TEXT NOT NULL,
    "tingkat" TEXT,
    "guru_id" INTEGER,
    "durasi_menit" INTEGER NOT NULL DEFAULT 60,
    "status" "BankSoalStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paket_soal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "paket_soal_guru_id_fkey" FOREIGN KEY ("guru_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "paket_soal_kode_paket_key" ON "paket_soal"("kode_paket");
CREATE INDEX IF NOT EXISTS "paket_soal_guru_id_idx" ON "paket_soal"("guru_id");

CREATE TABLE IF NOT EXISTS "paket_soal_items" (
    "id" SERIAL NOT NULL,
    "paket_soal_id" INTEGER NOT NULL,
    "bank_soal_id" INTEGER NOT NULL,
    "bobot" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "nomor_urut" INTEGER NOT NULL,

    CONSTRAINT "paket_soal_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "paket_soal_items_paket_soal_id_fkey" FOREIGN KEY ("paket_soal_id") REFERENCES "paket_soal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "paket_soal_items_bank_soal_id_fkey" FOREIGN KEY ("bank_soal_id") REFERENCES "bank_soal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "paket_soal_items_paket_soal_id_bank_soal_id_key" ON "paket_soal_items"("paket_soal_id", "bank_soal_id");

CREATE TABLE IF NOT EXISTS "exams" (
    "id" SERIAL NOT NULL,
    "judul" TEXT NOT NULL,
    "tipe" "ExamType" NOT NULL DEFAULT 'QUIZ',
    "paket_soal_id" INTEGER NOT NULL,
    "teaching_class_id" INTEGER,
    "kelas" TEXT,
    "deskripsi" TEXT,
    "waktu_mulai" TIMESTAMP(3),
    "waktu_selesai" TIMESTAMP(3),
    "durasi_menit" INTEGER,
    "kkm" INTEGER NOT NULL DEFAULT 75,
    "percobaan_maksimal" INTEGER NOT NULL DEFAULT 1,
    "acak_urutan_soal" BOOLEAN NOT NULL DEFAULT false,
    "acak_urutan_jawaban" BOOLEAN NOT NULL DEFAULT false,
    "tampilkan_nilai" BOOLEAN NOT NULL DEFAULT false,
    "token" TEXT,
    "status" "ExamStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "exams_paket_soal_id_fkey" FOREIGN KEY ("paket_soal_id") REFERENCES "paket_soal"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_teaching_class_id_fkey" FOREIGN KEY ("teaching_class_id") REFERENCES "teaching_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "exams_paket_soal_id_idx" ON "exams"("paket_soal_id");
CREATE INDEX IF NOT EXISTS "exams_teaching_class_id_idx" ON "exams"("teaching_class_id");

CREATE TABLE IF NOT EXISTS "exam_participants" (
    "id" SERIAL NOT NULL,
    "exam_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "status" "ExamParticipantStatus" NOT NULL DEFAULT 'BELUM_MULAI',
    "waktu_mulai" TIMESTAMP(3),
    "waktu_selesai" TIMESTAMP(3),
    "nilai_akhir" DOUBLE PRECISION,
    "ip_address" TEXT,
    "browser_info" TEXT,
    "violation_count" INTEGER NOT NULL DEFAULT 0,
    "catatan_guru" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_participants_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "exam_participants_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_participants_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_participants_exam_id_student_id_key" ON "exam_participants"("exam_id", "student_id");

CREATE TABLE IF NOT EXISTS "exam_answers" (
    "id" SERIAL NOT NULL,
    "participant_id" INTEGER NOT NULL,
    "bank_soal_id" INTEGER NOT NULL,
    "selected_option_id" INTEGER,
    "jawaban_esai" TEXT,
    "is_correct" BOOLEAN,
    "nilai" DOUBLE PRECISION,

    CONSTRAINT "exam_answers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "exam_answers_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "exam_participants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_answers_bank_soal_id_fkey" FOREIGN KEY ("bank_soal_id") REFERENCES "bank_soal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_answers_participant_id_bank_soal_id_key" ON "exam_answers"("participant_id", "bank_soal_id");

COMMIT;
