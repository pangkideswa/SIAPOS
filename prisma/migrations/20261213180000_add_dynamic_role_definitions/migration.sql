CREATE TABLE "role_definitions" (
  "id" SERIAL NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "base_role" "Role" NOT NULL,
  "modules" TEXT[] NOT NULL,
  "is_builtin" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_definitions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "role_definitions_key_key" ON "role_definitions"("key");
CREATE UNIQUE INDEX "role_definitions_name_key" ON "role_definitions"("name");
CREATE INDEX "role_definitions_base_role_idx" ON "role_definitions"("base_role");

INSERT INTO "role_definitions" ("key", "name", "base_role", "modules", "is_builtin") VALUES
('super_admin', 'Super Admin', 'SUPER_ADMIN', ARRAY['*'], true),
('admin', 'Admin', 'ADMIN', ARRAY['dashboard','pengumuman','pengguna','jurusan','guru','siswa','kelas','mata_pelajaran','jadwal_asas','kalender_akademik','jadwal_pelajaran','penugasan_guru','kelas_mengajar','absensi','nilai_akademik','simulasi_tugas','bank_soal','paket_soal','quiz','cbt','hasil_ujian','analitik','pengaturan'], true),
('guru', 'Guru', 'GURU', ARRAY['dashboard','pengumuman','kelas','jadwal_pelajaran','absensi','tugas','pengumpulan','penilaian','simulasi_tugas','bank_soal','paket_soal','quiz','cbt','hasil_ujian','kalender_akademik','nilai_akademik','pengaturan'], true),
('siswa', 'Siswa', 'SISWA', ARRAY['dashboard','pengumuman','jadwal_pelajaran','absensi','kelas','nilai_akademik','tugas','quiz','cbt','hasil_ujian','kalender_akademik','pengaturan'], true),
('wali', 'Wali', 'WALI', ARRAY['dashboard'], true);

ALTER TABLE "users" ADD COLUMN "role_definition_id" INTEGER;
UPDATE "users" u SET "role_definition_id" = r."id"
FROM "role_definitions" r WHERE r."base_role" = u."role" AND r."is_builtin" = true;
ALTER TABLE "users" ALTER COLUMN "role_definition_id" SET NOT NULL;
CREATE INDEX "users_role_definition_id_idx" ON "users"("role_definition_id");
ALTER TABLE "users" ADD CONSTRAINT "users_role_definition_id_fkey"
FOREIGN KEY ("role_definition_id") REFERENCES "role_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
