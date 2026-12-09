ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "susulan_dari_id" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'exams'::regclass AND conname = 'exams_susulan_dari_id_fkey'
  ) THEN
    ALTER TABLE "exams" ADD CONSTRAINT "exams_susulan_dari_id_fkey"
      FOREIGN KEY ("susulan_dari_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "exams_susulan_dari_id_idx" ON "exams"("susulan_dari_id");
