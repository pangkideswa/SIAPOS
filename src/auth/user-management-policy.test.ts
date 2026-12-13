import assert from "node:assert/strict"
import test from "node:test"
import { canManageUserWithRole } from "./user-management-policy"

test("admins can manage ordinary roles but not super-admin accounts", () => {
  assert.equal(canManageUserWithRole("admin", "guru"), true)
  assert.equal(canManageUserWithRole("admin", "wali"), true)
  assert.equal(canManageUserWithRole("admin", "super_admin"), false)
})

test("only super admins can manage super-admin accounts", () => {
  assert.equal(canManageUserWithRole("super_admin", "super_admin"), true)
  assert.equal(canManageUserWithRole("guru", "super_admin"), false)
})
