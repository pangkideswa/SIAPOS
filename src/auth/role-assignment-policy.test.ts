import assert from "node:assert/strict"
import test from "node:test"
import { canAssignRoleDefinition } from "./user-management-policy"

test("ordinary admin can assign only ordinary built-in roles", () => {
  assert.equal(canAssignRoleDefinition("admin", { isBuiltin: true, baseRole: "guru" }), true)
  assert.equal(canAssignRoleDefinition("admin", { isBuiltin: false, baseRole: "guru" }), false)
  assert.equal(canAssignRoleDefinition("admin", { isBuiltin: true, baseRole: "super_admin" }), false)
})

test("superadmin can assign custom definitions", () => {
  assert.equal(canAssignRoleDefinition("super_admin", { isBuiltin: false, baseRole: "siswa" }), true)
})
