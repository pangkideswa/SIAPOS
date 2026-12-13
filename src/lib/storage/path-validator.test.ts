import assert from "node:assert/strict"
import test from "node:test"
import {
  assertValidAvatarPath,
  assertValidMaterialPath,
  assertValidUserAvatarPath,
  isSafeStoragePath,
} from "./path-validator"

test("storage paths reject encoded traversal and absolute locations", () => {
  assert.equal(isSafeStoragePath("materials/42/image.png"), true)
  assert.equal(isSafeStoragePath("../secrets"), false)
  assert.equal(isSafeStoragePath("materials/%2e%2e/secrets"), false)
  assert.equal(isSafeStoragePath("%252e%252e%252fsecrets"), false)
  assert.equal(isSafeStoragePath("/materials/image.png"), false)
})

test("self-service avatar paths are restricted to the current user namespace", () => {
  assert.equal(assertValidUserAvatarPath("users/42/avatar-a.webp", 42), true)
  assert.equal(assertValidUserAvatarPath("users/43/avatar-a.webp", 42), false)
  assert.equal(assertValidUserAvatarPath("users/42/nested/avatar.webp", 42), false)
})

test("material paths cannot reference another material namespace", () => {
  assert.equal(assertValidMaterialPath("materials/42/image.png", 42), true)
  assert.equal(assertValidMaterialPath("materials/43/image.png", 42), false)
})

test("avatar paths must match their resource type and owner", () => {
  assert.equal(assertValidAvatarPath("teachers/42/avatar-1.png", "teachers", 42), true)
  assert.equal(assertValidAvatarPath("teachers/43/avatar-1.png", "teachers", 42), false)
  assert.equal(assertValidAvatarPath("students/42/avatar-1.png", "teachers", 42), false)
})
