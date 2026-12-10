import assert from "node:assert/strict"
import { test } from "node:test"
import { canAddFollowupParticipants } from "./can-add-followup-participants"

test("allows adding participants only before any existing participant starts", () => {
  assert.equal(canAddFollowupParticipants("DRAFT", ["BELUM_MULAI"]), true)
  assert.equal(canAddFollowupParticipants("PUBLISH", ["BELUM_MULAI", "BELUM_MULAI"]), true)
  assert.equal(canAddFollowupParticipants("PUBLISH", ["MENGERJAKAN"]), false)
  assert.equal(canAddFollowupParticipants("SELESAI", ["BELUM_MULAI"]), false)
})
