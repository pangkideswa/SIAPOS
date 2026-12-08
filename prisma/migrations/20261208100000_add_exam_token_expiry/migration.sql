ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "token_expires_at" TIMESTAMP(3);

UPDATE "exams"
SET "token_expires_at" = GREATEST("created_at", "waktu_mulai") + INTERVAL '10 minutes'
WHERE "tipe" = 'CBT' AND "token" IS NOT NULL AND "token_expires_at" IS NULL;
