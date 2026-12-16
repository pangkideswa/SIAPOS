import assert from "node:assert/strict"
import test from "node:test"
import { hasModuleAccess, hasScopedClassroomReadAccess, isAllowedModule, moduleForPath } from "./module-policy"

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
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/guru/kalender-akademik"), false)
  assert.equal(hasModuleAccess("siswa", ["kalender_akademik"], "/siswa/kalender-akademik"), true)
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/guru/simulasi-tugas"), false)
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/guru/tugas/1"), false)
  assert.equal(hasModuleAccess("guru", ["dashboard"], "/api/assignments/1"), false)
  assert.equal(hasModuleAccess("guru", ["dashboard", "tugas"], "/api/assignments/1"), true)
})

test("module identifiers are allowlisted", () => {
  assert.equal(isAllowedModule("cbt"), true)
  assert.equal(isAllowedModule("/api/platform/*"), false)
})

test("classroom dependencies allow only the scoped teacher reads needed by the permitted page", () => {
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teachers/42", "GET"), true)
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teaching-classes/42", "GET"), true)
  assert.equal(hasScopedClassroomReadAccess("guru", ["dashboard"], "/api/teaching-classes", "GET"), true)
  assert.equal(hasScopedClassroomReadAccess("guru", ["dashboard"], "/api/teaching-classes/42", "GET"), false)
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teachers/kinerja/export", "GET"), false)
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teachers/42", "PUT"), false)
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teaching-classes/42", "DELETE"), false)
  assert.equal(hasScopedClassroomReadAccess("guru", ["kelas"], "/api/teaching-classes", "POST"), false)
  assert.equal(hasScopedClassroomReadAccess("siswa", ["kelas"], "/api/teachers", "GET"), false)
})
