CREATE TABLE IF NOT EXISTS "asas_sessions" (
  "id" SERIAL PRIMARY KEY,
  "nama" TEXT NOT NULL,
  "waktu_mulai" TIMESTAMP(3) NOT NULL,
  "waktu_selesai" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "asas_session_exams" (
  "session_id" INTEGER NOT NULL REFERENCES "asas_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "exam_id" INTEGER NOT NULL REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("session_id", "exam_id")
);

CREATE INDEX IF NOT EXISTS "asas_session_exams_exam_id_idx" ON "asas_session_exams"("exam_id");

CREATE TABLE IF NOT EXISTS "asas_proctors" (
  "session_id" INTEGER NOT NULL REFERENCES "asas_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kelas" TEXT[] NOT NULL,
  PRIMARY KEY ("session_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "asas_proctors_user_id_idx" ON "asas_proctors"("user_id");

ALTER TABLE "asas_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asas_session_exams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asas_proctors" ENABLE ROW LEVEL SECURITY;
