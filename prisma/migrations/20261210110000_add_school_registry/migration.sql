CREATE TYPE "SchoolPackage" AS ENUM ('POS', 'CBT', 'ALL_IN_ONE');

CREATE TABLE "schools" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "name_key" TEXT NOT NULL,
  "package" "SchoolPackage",
  "starts_on" DATE,
  "ends_on" DATE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "schools_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "schools_name_key_key" UNIQUE ("name_key"),
  CONSTRAINT "schools_package_dates_check" CHECK (
    ("package" IS NULL AND "starts_on" IS NULL AND "ends_on" IS NULL) OR
    ("package" IS NOT NULL AND "starts_on" IS NOT NULL AND "ends_on" IS NOT NULL AND "starts_on" <= "ends_on")
  )
);

CREATE TABLE "school_admins" (
  "id" UUID NOT NULL,
  "school_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_admins_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_admins_school_id_key" UNIQUE ("school_id"),
  CONSTRAINT "school_admins_email_key" UNIQUE ("email"),
  CONSTRAINT "school_admins_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
