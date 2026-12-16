import type { UserRole } from "@/types/auth"

export const APP_MODULES = [
  "dashboard", "pengumuman", "pengguna", "jurusan", "guru", "siswa", "kelas",
  "mata_pelajaran", "jadwal_asas", "kalender_akademik", "jadwal_pelajaran",
  "penugasan_guru", "kelas_mengajar", "absensi", "nilai_akademik",
  "simulasi_tugas", "bank_soal", "paket_soal", "quiz", "cbt", "hasil_ujian",
  "analitik", "tugas", "pengumpulan", "penilaian", "pengaturan",
] as const

export type AppModule = (typeof APP_MODULES)[number]

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: "Dashboard", pengumuman: "Pengumuman", pengguna: "Pengguna",
  jurusan: "Jurusan", guru: "Guru", siswa: "Siswa", kelas: "Kelas",
  mata_pelajaran: "Mata Pelajaran", jadwal_asas: "Slot Jadwal ASAS",
  kalender_akademik: "Kalender Akademik", jadwal_pelajaran: "Jadwal Pelajaran",
  penugasan_guru: "Penugasan Guru", kelas_mengajar: "Kelas Mengajar",
  absensi: "Absensi", nilai_akademik: "Nilai Akademik",
  simulasi_tugas: "Simulasi Tugas", bank_soal: "Bank Soal",
  paket_soal: "Paket Soal", quiz: "Quiz", cbt: "CBT",
  hasil_ujian: "Hasil Ujian", analitik: "Analitik", tugas: "Tugas",
  pengumpulan: "Pengumpulan", penilaian: "Penilaian", pengaturan: "Pengaturan",
}

const pageRoutes: Array<[string, AppModule]> = [
  ["/admin/users", "pengguna"], ["/admin/roles", "pengguna"],
  ["/admin/jurusan", "jurusan"], ["/admin/guru", "guru"], ["/admin/siswa", "siswa"],
  ["/admin/classes", "kelas"], ["/admin/subjects", "mata_pelajaran"],
  ["/admin/jadwal-asas", "jadwal_asas"], ["/admin/kalender-akademik", "kalender_akademik"],
  ["/guru/kalender-akademik", "kalender_akademik"], ["/siswa/kalender-akademik", "kalender_akademik"],
  ["/admin/jadwal-pelajaran", "jadwal_pelajaran"], ["/admin/assignments", "penugasan_guru"],
  ["/admin/kelas-mengajar", "kelas_mengajar"], ["/admin/absensi", "absensi"],
  ["/admin/nilai-akademik", "nilai_akademik"], ["/admin/simulasi-tugas", "simulasi_tugas"],
  ["/admin/bank-soal", "bank_soal"], ["/admin/paket-soal", "paket_soal"],
  ["/admin/pengumuman", "pengumuman"], ["/guru/analitik", "analitik"],
  ["/guru/hasil-ujian", "hasil_ujian"], ["/guru/cbt", "cbt"], ["/guru/quiz", "quiz"],
  ["/guru/bank-soal", "bank_soal"], ["/guru/paket-soal", "paket_soal"],
  ["/guru/pengumpulan", "pengumpulan"], ["/guru/penilaian", "penilaian"],
  ["/guru/tugas", "tugas"], ["/siswa/tugas", "tugas"], ["/siswa/quiz", "quiz"],
  ["/guru/simulasi-tugas", "simulasi_tugas"],
  ["/guru/materi", "kelas"], ["/siswa/pelajaran", "kelas"],
  ["/siswa/hasil-ujian", "hasil_ujian"],
  ["/siswa/cbt", "cbt"], ["/guru/absensi", "absensi"], ["/siswa/absensi", "absensi"],
  ["/guru/jadwal-pelajaran", "jadwal_pelajaran"], ["/siswa/jadwal-pelajaran", "jadwal_pelajaran"],
  ["/guru/kelas", "kelas"], ["/siswa/kelas", "kelas"],
  ["/guru/pengumuman", "pengumuman"], ["/siswa/pengumuman", "pengumuman"],
  ["/guru/nilai-akademik", "nilai_akademik"], ["/siswa/nilai-akademik", "nilai_akademik"],
  ["/admin/pengaturan", "pengaturan"], ["/guru/pengaturan", "pengaturan"], ["/siswa/pengaturan", "pengaturan"],
  ["/admin", "dashboard"], ["/guru", "dashboard"], ["/siswa", "dashboard"], ["/wali", "dashboard"],
]

const apiRoutes: Array<[string, AppModule]> = [
  ["/api/users", "pengguna"], ["/api/roles", "pengguna"], ["/api/jurusan", "jurusan"],
  ["/api/teachers", "kelas"], ["/api/teacher-subjects", "guru"], ["/api/students", "kelas"],
  ["/api/classes", "kelas"], ["/api/subjects", "mata_pelajaran"],
  ["/api/asas-monitor", "jadwal_asas"], ["/api/kalender", "kalender_akademik"],
  ["/api/schedules", "jadwal_pelajaran"], ["/api/teaching-classes", "kelas"],
  ["/api/attendance", "absensi"], ["/api/nilai", "nilai_akademik"],
  ["/api/materials", "kelas"], ["/api/assignments", "tugas"], ["/api/submissions", "pengumpulan"],
  ["/api/penilaian", "penilaian"], ["/api/exams/bank", "bank_soal"],
  ["/api/exams/packages", "paket_soal"], ["/api/exams/results", "hasil_ujian"],
  ["/api/student/exams", "cbt"], ["/api/exams", "cbt"], ["/api/announcements", "pengumuman"],
  ["/api/settings", "pengaturan"], ["/api/ai", "bank_soal"],
]

const sensitive = ["/admin/database-backups", "/admin/sekolah-paket", "/admin/tahun-akademik", "/api/platform", "/api/tahun-akademik", "/api/debug"]

function match(path: string, routes: Array<[string, AppModule]>) {
  return routes.find(([prefix]) => path === prefix || path.startsWith(prefix + "/"))?.[1] ?? null
}

export function moduleForPath(path: string): AppModule | "sensitive" | null {
  if (["/admin/profil", "/guru/profil", "/siswa/profil"].some((prefix) => path === prefix || path.startsWith(prefix + "/"))) return null
  if (sensitive.some((prefix) => path === prefix || path.startsWith(prefix + "/"))) return "sensitive"
  return match(path, path.startsWith("/api/") ? apiRoutes : pageRoutes)
}

export function hasModuleAccess(role: UserRole, modules: readonly string[], path: string): boolean {
  if (role === "super_admin") return true
  const requiredModule = moduleForPath(path)
  if (requiredModule === "sensitive") return false
  return requiredModule === null || modules.includes(requiredModule)
}

export function hasScopedClassroomReadAccess(
  role: UserRole, modules: readonly string[], path: string, method: string | null
): boolean {
  if (role !== "guru" || method !== "GET") return false
  if (path === "/api/teaching-classes" && modules.includes("dashboard")) return true
  return modules.includes("kelas") &&
    /^\/api\/(teachers|teaching-classes)(\/\d+)?$/.test(path)
}

export function isAllowedModule(value: string): value is AppModule {
  return (APP_MODULES as readonly string[]).includes(value)
}
