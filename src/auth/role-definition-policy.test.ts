import assert from "node:assert/strict"
import test from "node:test"
import { canDeleteRoleDefinition, canMutateRoleDefinition } from "./role-definition-policy"

test("protected built-in roles cannot be edited or deleted", () => {
  assert.equal(canMutateRoleDefinition({ key: "admin", isBuiltin: true }), false)
  assert.equal(canDeleteRoleDefinition({ key: "super_admin", isBuiltin: true, assignedUsers: 0 }), false)
  assert.equal(canMutateRoleDefinition({ key: "wali", isBuiltin: true }), true)
})

test("assigned custom roles cannot be deleted", () => {
  assert.equal(canDeleteRoleDefinition({ key: "operator", isBuiltin: false, assignedUsers: 1 }), false)
  assert.equal(canDeleteRoleDefinition({ key: "operator", isBuiltin: false, assignedUsers: 0 }), true)
})
