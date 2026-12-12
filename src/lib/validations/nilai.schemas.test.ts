import assert from "node:assert/strict"
import { test } from "node:test"
import { nilaiManualBatchSchema } from "./nilai.schemas"

const validInput = {
  teaching_class_id: 12,
  rows: [{ student_id: 5, tugas: 80, praktik: null, uts: 0, uas: 90 }],
}

test("manual grade batches accept integer scores from 0 to 100 and nullable fields", () => {
  assert.equal(nilaiManualBatchSchema.safeParse(validInput).success, true)
  assert.equal(
    nilaiManualBatchSchema.safeParse({
      ...validInput,
      rows: [{ ...validInput.rows[0], tugas: 101 }],
    }).success,
    false
  )
  assert.equal(
    nilaiManualBatchSchema.safeParse({
      ...validInput,
      rows: [{ ...validInput.rows[0], tugas: 80.5 }],
    }).success,
    false
  )
})

test("manual grade batches reject duplicate students and allow clearing an existing row", () => {
  assert.equal(
    nilaiManualBatchSchema.safeParse({
      ...validInput,
      rows: [validInput.rows[0], validInput.rows[0]],
    }).success,
    false
  )
  assert.equal(
    nilaiManualBatchSchema.safeParse({
      ...validInput,
      rows: [{ student_id: 5, tugas: null, praktik: null, uts: null, uas: null }],
    }).success,
    true
  )
})
