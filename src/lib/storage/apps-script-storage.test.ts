import assert from "node:assert/strict"
import test from "node:test"
import { appsScriptCategories } from "./apps-script-storage-policy"

test("Apps Script storage exposes only the server-owned category allowlist", () => {
  assert.deepEqual(appsScriptCategories, [
    "platform_branding", "database_backups", "school_branding", "avatars",
    "bank_soal", "materials", "assignments", "submissions",
  ])
  assert.equal((appsScriptCategories as readonly string[]).includes("../../other-folder"), false)
})
