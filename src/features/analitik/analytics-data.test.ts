import assert from "node:assert/strict"
import { test } from "node:test"
import { EMPTY_FILTER } from "./constants/analitik.constants"
import { buildAnalytics, getAnalyticsRows, type AnalyticsResult } from "./analytics-data"

function result(
  siswa_id: number,
  siswa_nama: string,
  nilai: number,
  kkm: number
): AnalyticsResult {
  return {
    siswa_id,
    siswa_nama,
    siswa_kelas: "X TKJ 1",
    mata_pelajaran: "Matematika",
    jenis_ujian: "Quiz",
    cbt_asal_id: nilai,
    kkm,
    hasil_analitik: { nilai, tanggal: "2026-12-10T00:00:00.000Z" },
  }
}

test("top performers only include students whose average meets their average KKM", () => {
  const rows = getAnalyticsRows([
    result(1, "Ayu", 100, 95),
    result(1, "Ayu", 80, 70),
    result(2, "Bima", 74, 75),
    result(3, "Citra", 85, 85),
  ])
  const analytics = buildAnalytics(rows, EMPTY_FILTER)

  assert.deepEqual(analytics.topPerformers.map(({ siswa_nama }) => siswa_nama), ["Ayu", "Citra"])
})
