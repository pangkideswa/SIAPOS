export const schoolPackages = {
  POS: { label: "POS", description: "Materi, tugas, pengumpulan, Quiz, dan nilai akademik." },
  CBT: { label: "CBT", description: "Bank soal, CBT, Monitor ASAS, hasil ujian, susulan, dan remedial." },
  ALL_IN_ONE: { label: "All-in-One", description: "Seluruh fitur POS dan CBT." },
} as const

export type SchoolPackage = keyof typeof schoolPackages
export type SchoolDirectoryEntry = {
  id: string
  name: string
  package: SchoolPackage | null
  start: string
  end: string
  first_admin: { name: string; email: string } | null
}

const dateWib = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" })
const dateLabel = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })

export function schoolPackageStatus(school: Pick<SchoolDirectoryEntry, "package" | "start" | "end">, now = new Date()) {
  if (!school.package) return "Berminat"
  const today = dateWib.format(now)
  if (today < school.start) return "Terjadwal"
  if (today > school.end) return "Berakhir"
  return "Aktif"
}

export function schoolDateLabel(value: string) {
  return dateLabel.format(new Date(value + "T00:00:00+07:00"))
}
