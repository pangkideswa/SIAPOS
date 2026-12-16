import assert from "node:assert/strict"
import test from "node:test"
import { formatDateID, parseDateInput } from "./date-utils"

test("announcement dates never render Invalid Date", () => {
  assert.equal(formatDateID("Invalid Date"), "—")
  assert.equal(formatDateID(""), "—")
  assert.equal(parseDateInput("undefined"), null)
})

test("date-only API values remain on the selected calendar day", () => {
  assert.equal(formatDateID("2026-12-16", "short"), "16 Des 2026")
})
