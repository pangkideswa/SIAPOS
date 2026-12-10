import assert from "node:assert/strict"
import { test } from "node:test"
import { isDueFollowupCbt, type ScheduledFollowupExam } from "./exam-scheduled-publish"

const now = new Date("2026-12-10T08:00:00.000Z")

function exam(overrides: Partial<ScheduledFollowupExam> = {}): ScheduledFollowupExam {
  return {
    tipe: "CBT",
    status: "DRAFT",
    susulan_dari_id: 1,
    waktu_mulai: new Date("2026-12-10T08:00:00.000Z"),
    waktu_selesai: new Date("2026-12-10T09:00:00.000Z"),
    ...overrides,
  }
}

test("publishes a follow-up CBT at its start but not outside its scheduled window", () => {
  assert.equal(isDueFollowupCbt(exam(), now), true)
  assert.equal(isDueFollowupCbt(exam({ waktu_mulai: new Date(now.getTime() + 1) }), now), false)
  assert.equal(isDueFollowupCbt(exam({ waktu_selesai: now }), now), false)
})

test("does not auto-publish regular CBTs or exams outside draft status", () => {
  assert.equal(isDueFollowupCbt(exam({ susulan_dari_id: null }), now), false)
  assert.equal(isDueFollowupCbt(exam({ tipe: "QUIZ" }), now), false)
  assert.equal(isDueFollowupCbt(exam({ status: "PUBLISH" }), now), false)
  assert.equal(isDueFollowupCbt(exam({ waktu_mulai: null }), now), false)
})
