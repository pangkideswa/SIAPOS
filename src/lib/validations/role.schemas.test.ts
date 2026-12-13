import assert from "node:assert/strict"
import test from "node:test"
import { roleDefinitionSchema } from "./role.schemas"

test("role requires at least one known module", () => {
  assert.equal(roleDefinitionSchema.safeParse({ name: "Operator", base_role: "admin", modules: [] }).success, false)
  assert.equal(roleDefinitionSchema.safeParse({ name: "Operator", base_role: "admin", modules: ["/api/*"] }).success, false)
  assert.equal(roleDefinitionSchema.safeParse({ name: "Operator", base_role: "admin", modules: ["pengguna"] }).success, true)
})

test("custom role cannot use super_admin as base profile", () => {
  assert.equal(roleDefinitionSchema.safeParse({ name: "Root", base_role: "super_admin", modules: ["dashboard"] }).success, false)
})
