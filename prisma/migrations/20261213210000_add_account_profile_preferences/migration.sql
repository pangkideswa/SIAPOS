ALTER TABLE "users"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "birth_date" TIMESTAMP(3),
  ADD COLUMN "gender" TEXT,
  ADD COLUMN "notification_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0;

UPDATE "users" u SET "phone" = COALESCE(t."no_hp", u."phone"), "address" = COALESCE(t."alamat", u."address"),
  "birth_date" = COALESCE(t."tanggal_lahir", u."birth_date"), "gender" = COALESCE(t."jenis_kelamin", u."gender"), "avatar" = COALESCE(t."foto", u."avatar")
FROM "teachers" t WHERE t."user_id" = u."id";
UPDATE "users" u SET "phone" = COALESCE(s."no_hp_ortu", u."phone"), "address" = COALESCE(s."alamat", u."address"),
  "birth_date" = COALESCE(s."tanggal_lahir", u."birth_date"), "gender" = COALESCE(s."jenis_kelamin", u."gender"), "avatar" = COALESCE(s."foto", u."avatar")
FROM "students" s WHERE s."user_id" = u."id";
