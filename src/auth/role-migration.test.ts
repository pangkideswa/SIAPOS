import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const sql = readFileSync("prisma/migrations/20261213180000_add_dynamic_role_definitions/migration.sql", "utf8")
test("migration backfills every existing profile before enforcing required relation", () => {
  assert.match(sql, /UPDATE "users"[\s\S]+r\."base_role" = u\."role"/)
  assert.ok(sql.indexOf('UPDATE "users"') < sql.indexOf('ALTER COLUMN "role_definition_id" SET NOT NULL'))
})
test("migration protects assigned role definitions with restrict", () => {
  assert.match(sql, /REFERENCES "role_definitions"\("id"\) ON DELETE RESTRICT/)
})
