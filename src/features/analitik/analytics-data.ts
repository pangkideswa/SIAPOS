import { EMPTY_FILTER } from "./constants/analitik.constants"
import type { AnalyticsFilterState } from "./types/analitik"

export type AnalyticsResult = {
  siswa_id: number
  siswa_nama: string
  siswa_kelas: string
  mata_pelajaran: string
  jenis_ujian: string
  cbt_asal_id: number
  kkm: number
  hasil_analitik: { nilai: number | null; tanggal: string } | null
}

const dateWib = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" })

function groupBy<T, K>(items: T[], keyOf: (item: T) => K) {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

function round(value: number) {
  return Math.round(value * 10) / 10
}

export function getAnalyticsRows(results: AnalyticsResult[]) {
  return results.flatMap(({ hasil_analitik, ...row }) => hasil_analitik ? [{
    ...row,
    nilai: hasil_analitik.nilai,
    tanggal: dateWib.format(new Date(hasil_analitik.tanggal)),
  }] : [])
}

type Row = ReturnType<typeof getAnalyticsRows>[number]

function metrics(rows: Row[]) {
  let total = 0
  let graded = 0
  let passed = 0
  let high = 0
  let low = 100
  for (const row of rows) {
    if (row.nilai === null) continue
    total += row.nilai
    graded++
    if (row.nilai >= row.kkm) passed++
    high = Math.max(high, row.nilai)
    low = Math.min(low, row.nilai)
  }
  return {
    jumlah_ujian: new Set(rows.map(({ cbt_asal_id }) => cbt_asal_id)).size,
    jumlah_nilai_final: graded,
    jumlah_peserta: new Set(rows.filter(({ nilai }) => nilai !== null).map(({ siswa_id }) => siswa_id)).size,
    rata_rata_nilai: graded ? round(total / graded) : 0,
    persentase_lulus: graded ? round(passed / graded * 100) : 0,
    total_lulus: passed,
    total_tidak_lulus: graded - passed,
    total_menunggu: rows.length - graded,
    nilai_tertinggi: high,
    nilai_terendah: graded ? low : 0,
  }
}

export function buildAnalytics(rows: Row[], filters: AnalyticsFilterState) {
  const filtered = rows.filter((row) =>
    (filters.kelas === EMPTY_FILTER.kelas || row.siswa_kelas === filters.kelas) &&
    (filters.mata_pelajaran === EMPTY_FILTER.mata_pelajaran || row.mata_pelajaran === filters.mata_pelajaran) &&
    (filters.jenis_ujian === EMPTY_FILTER.jenis_ujian || row.jenis_ujian === filters.jenis_ujian) &&
    (!filters.tanggal_mulai || row.tanggal >= filters.tanggal_mulai) &&
    (!filters.tanggal_akhir || row.tanggal <= filters.tanggal_akhir),
  )
  const overall = metrics(filtered)
  const graded = filtered.filter((row) => row.nilai !== null)
  const byStudent = [...groupBy(graded, (row) => row.siswa_id).values()].map((attempts) => ({
    attempts,
    siswa_nama: attempts[0].siswa_nama,
    siswa_kelas: attempts[0].siswa_kelas,
    ...metrics(attempts),
  }))

  return {
    empty: !filtered.length,
    summary: { ...overall, total_ujian: overall.jumlah_ujian, total_peserta: overall.jumlah_peserta },
    bySubject: [...groupBy(filtered, (row) => row.mata_pelajaran)].map(([mata_pelajaran, group]) => {
      const counts = metrics(group)
      return { mata_pelajaran, ...counts, jumlah_menunggu: counts.total_menunggu }
    }),
    byExamType: [...groupBy(filtered, (row) => row.jenis_ujian)].map(([jenis_ujian, group]) => ({ jenis_ujian, ...metrics(group) })),
    byClass: [...groupBy(filtered, (row) => row.siswa_kelas)].map(([kelas, group]) => ({ kelas, ...metrics(group) })),
    timeline: [...groupBy(graded, (row) => row.tanggal)].sort(([a], [b]) => a.localeCompare(b))
      .map(([tanggal, group]) => ({ tanggal, ...metrics(group) })),
    topPerformers: byStudent.filter(({ attempts }) => {
      const averageScore = attempts.reduce((sum, row) => sum + (row.nilai ?? 0), 0) / attempts.length
      const averageKkm = attempts.reduce((sum, row) => sum + row.kkm, 0) / attempts.length
      return averageScore >= averageKkm
    }).sort((a, b) => b.rata_rata_nilai - a.rata_rata_nilai).slice(0, 5)
      .map(({ siswa_nama, siswa_kelas, rata_rata_nilai, jumlah_ujian, total_lulus }) =>
        ({ siswa_nama, siswa_kelas, rata_rata_nilai, jumlah_ujian, jumlah_lulus: total_lulus })),
    studentsNeedingAttention: byStudent.filter((student) => student.total_tidak_lulus > 0)
      .sort((a, b) => b.total_tidak_lulus - a.total_tidak_lulus || a.rata_rata_nilai - b.rata_rata_nilai).slice(0, 5)
      .map(({ attempts, siswa_nama, siswa_kelas, rata_rata_nilai, jumlah_ujian, total_tidak_lulus }) => {
        const weakest = [...groupBy(attempts.filter((row) => row.nilai! < row.kkm), (row) => row.mata_pelajaran)]
          .map(([subject, rows]) => ({ subject, average: metrics(rows).rata_rata_nilai }))
          .sort((a, b) => a.average - b.average)[0]
        return {
          siswa_nama, siswa_kelas, rata_rata_nilai, jumlah_ujian, jumlah_tidak_lulus: total_tidak_lulus,
          mata_pelajaran_terlemah: weakest?.subject ?? "–",
        }
      }),
  }
}
