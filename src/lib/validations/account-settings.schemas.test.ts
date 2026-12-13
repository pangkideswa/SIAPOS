import assert from "node:assert/strict"
import test from "node:test"
import { accountPreferencesSchema, updateProfileSchema } from "./auth.schemas"

test("profile updates accept only bounded account fields", () => {
  const valid = { name: "Pangki", email: "pangki@example.com", phone: "0812", address: "Bandung", birth_date: "2000-01-02", gender: "Laki-laki", avatar_path: "users/1/avatar.webp" }
  assert.equal(updateProfileSchema.safeParse(valid).success, true)
  assert.equal(updateProfileSchema.safeParse({ ...valid, role: "super_admin" }).success, false)
  assert.equal(updateProfileSchema.safeParse({ ...valid, gender: "bebas" }).success, false)
})

test("notification preference accepts a strict boolean only", () => {
  assert.equal(accountPreferencesSchema.safeParse({ notification_enabled: false }).success, true)
  assert.equal(accountPreferencesSchema.safeParse({ notification_enabled: "false" }).success, false)
})
