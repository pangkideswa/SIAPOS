import assert from "node:assert/strict"
import { test } from "node:test"
import { prioritizePublishedExams } from "../utils/prioritize-student-exams"

test("promotes unfinished published exams and keeps completed exams in their base order", () => {
  const exams = [
    { id: 1, status: "SELESAI", participant: { status: "SELESAI" } },
    { id: 2, status: "PUBLISH", participant: null },
    { id: 3, status: "SELESAI", participant: null },
    { id: 4, status: "PUBLISH", participant: { status: "SELESAI" } },
    { id: 5, status: "PUBLISH", participant: { status: "MENGERJAKAN" } },
  ]

  const sortedExams = prioritizePublishedExams(exams)

  assert.deepEqual(sortedExams.map((exam) => exam.id), [2, 5, 1, 3, 4])
  assert.deepEqual(exams.map((exam) => exam.id), [1, 2, 3, 4, 5])
})
