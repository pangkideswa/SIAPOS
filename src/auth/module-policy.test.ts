import assert from "node:assert/strict"
import test from "node:test"
import { hasModuleAccess, isAllowedModule, moduleForPath } from "./module-policy"

test("nested pages and APIs map to their owning module", () => {
  assert.equal(moduleForPath("/guru/cbt/monitor-asas"), "cbt")
  assert.equal(moduleForPath("/api/exams/42/participants"), "cbt")
  assert.equal(moduleForPath("/api/students/42"), "kelas")
})

test("custom grants cannot open sensitive platform routes", () => {
  assert.equal(hasModuleAccess("admin", ["dashboard", "pengguna"], "/api/platform/schools"), false)
  assert.equal(hasModuleAccess("admin", ["dashboard"], "/admin/database-backups"), false)
  assert.equal(hasModuleAccess("super_admin", [], "/api/platform/schools"), true)
})

test("direct page and API access require the same module", () => {
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/guru/tugas/1"), false)
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/api/assignments/1"), false)
  assert.equal(hasModuleAccess("guru", ["dashboard", "tugas"], "/api/assignments/1"), true)
})

test("module identifiers are allowlisted", () => {
  assert.equal(isAllowedModule("cbt"), true)
  assert.equal(isAllowedModule("/api/platform/*"), false)
})
