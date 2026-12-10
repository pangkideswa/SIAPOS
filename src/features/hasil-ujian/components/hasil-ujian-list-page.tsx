"use client"

import { useState, useMemo, useEffect } from "react"
import { useRouter } from "next/navigation"
import { PageHeader } from "@/components/ui/page-header"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Button } from "@/components/ui/button"
import { CBTSusulanDialog } from "@/features/cbt/components/cbt-susulan-dialog"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Download,
  Search,
  Eye,
  Users,
  TrendingUp,
  Trophy,
  BarChart3,
  GraduationCap,
} from "lucide-react"
import { toast } from "sonner"
import type { HasilUjian } from "@/features/hasil-ujian/types/hasil-ujian"
import { useAuth } from "@/contexts/auth-context"
import {
  STATUS_HASIL_OPTIONS,
  STATUS_HASIL_COLORS,
  JENIS_UJIAN_COLORS,
} from "@/features/hasil-ujian/constants/hasil-ujian.constants"

type ResultRow = Pick<HasilUjian,
  "id" | "siswa_nama" | "siswa_nis" | "siswa_kelas" | "nama_ujian"
  | "mata_pelajaran" | "guru_nama" | "jenis_ujian" | "tanggal" | "nilai" | "status"
  | "waktu_mulai" | "waktu_selesai"
> & { ujian_id: number; kelas_ujian: string }

function filterOptions(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"))
}

const exportDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
})

type SortKey = "siswa_nama" | "nilai" | "tanggal" | "jenis_ujian" | "status"
type SortDir = "asc" | "desc"

export function HasilUjianListPage() {
  const router = useRouter()
  const { user } = useAuth()
  const isSiswa = user?.role === "siswa"
  const isTeacher = user?.role === "guru"
  const isAdmin = user?.role === "admin" || user?.role === "super_admin"
  const canExport = isTeacher || isAdmin

  const [search, setSearch] = useState("")
  const [kelasFilter, setKelasFilter] = useState<string>("semua")
  const [mapelFilter, setMapelFilter] = useState<string>("semua")
  const [examFilter, setExamFilter] = useState("semua")
  const [teacherFilter, setTeacherFilter] = useState("semua")
  const [jenisFilter, setJenisFilter] = useState<string>("semua")
  const [statusFilter, setStatusFilter] = useState<string>("semua")
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<SortKey>("tanggal")
  const [sortDir, setSortDir] = useState<SortDir>("desc")
  
  const [results, setResults] = useState<ResultRow[]>([])
  const [loadError, setLoadError] = useState("")
  const [isExporting, setIsExporting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const perPage = 10


  useEffect(() => {
    async function fetchData() {
      setIsLoading(true)
      try {
        const res = await fetch("/api/exams/results")
        const json = await res.json()
        if (!res.ok || !json.success) {
          setLoadError(json.message || "Gagal memuat hasil ujian.")
          return
        }
        setResults(json.data)
      } catch {
        setLoadError("Gagal memuat hasil ujian. Muat ulang halaman untuk mencoba lagi.")
      } finally {
        setIsLoading(false)
      }
    }
    fetchData()
  }, [])

  const examOptions = useMemo(() => {
    const exams = new Map(results.map(({ ujian_id, nama_ujian, kelas_ujian }) => [
      ujian_id, `${nama_ujian} · ${kelas_ujian} (#${ujian_id})`,
    ]))
    return [...exams].sort(([, a], [, b]) => a.localeCompare(b, "id"))
  }, [results])

  const summaryData = useMemo(() => {
    const graded = results.filter((h) => h.nilai !== null)
    const total = results.length
    const rataRata =
      graded.length > 0
        ? Math.round(
            graded.reduce((s, h) => s + (h.nilai ?? 0), 0) / graded.length
          )
        : 0
    const tertinggi =
      graded.length > 0
        ? Math.max(...graded.map((h) => h.nilai ?? 0))
        : 0
    const terendah =
      graded.length > 0
        ? Math.min(...graded.map((h) => h.nilai ?? 0))
        : 0
    const lulus = graded.filter((h) => h.status === "Lulus").length
    const persentaseLulus =
      graded.length > 0 ? Math.round((lulus / graded.length) * 100) : 0
    return { total, rataRata, tertinggi, terendah, persentaseLulus }
  }, [results])

  const filteredData = useMemo(() => {
    const data = results.filter((item) => {
      const matchesSearch =
        !search ||
        item.siswa_nama.toLowerCase().includes(search.toLowerCase()) ||
        item.siswa_nis.toLowerCase().includes(search.toLowerCase()) ||
        item.nama_ujian.toLowerCase().includes(search.toLowerCase()) ||
        item.mata_pelajaran.toLowerCase().includes(search.toLowerCase())
      const matchesKelas =
        kelasFilter === "semua" || item.siswa_kelas === kelasFilter
      const matchesMapel =
        mapelFilter === "semua" || item.mata_pelajaran === mapelFilter
      const matchesJenis =
        jenisFilter === "semua" || item.jenis_ujian === jenisFilter
      const matchesStatus =
        statusFilter === "semua" || item.status === statusFilter
      return (
        matchesSearch && matchesKelas && matchesMapel && matchesJenis && matchesStatus
        && (examFilter === "semua" || String(item.ujian_id) === examFilter)
        && (!isAdmin || teacherFilter === "semua" || item.guru_nama === teacherFilter)
      )
    })

    data.sort((a, b) => {
      let valA: string | number
      let valB: string | number
      switch (sortKey) {
        case "siswa_nama":
          valA = a.siswa_nama
          valB = b.siswa_nama
          break
        case "nilai":
          valA = a.nilai ?? -1
          valB = b.nilai ?? -1
          break
        case "tanggal":
          valA = a.tanggal
          valB = b.tanggal
          break
        case "jenis_ujian":
          valA = a.jenis_ujian
          valB = b.jenis_ujian
          break
        case "status":
          valA = a.status
          valB = b.status
          break
        default:
          return 0
      }
      if (typeof valA === "string") {
        return sortDir === "asc"
          ? valA.localeCompare(valB as string)
          : (valB as string).localeCompare(valA)
      }
      return sortDir === "asc"
        ? (valA as number) - (valB as number)
        : (valB as number) - (valA as number)
    })

    return data
  }, [results, search, kelasFilter, mapelFilter, jenisFilter, statusFilter, examFilter, teacherFilter, isAdmin, sortKey, sortDir])

  const totalPages = Math.ceil(filteredData.length / perPage)
  const paginatedData = filteredData.slice(
    (page - 1) * perPage,
    page * perPage
  )

  async function handleExport() {
    if (!canExport || filteredData.length === 0) return

    setIsExporting(true)
    try {
      const { exportToExcel } = await import("@/lib/excel-export")
      exportToExcel(filteredData.map((row) => ({
        "Nama Siswa": row.siswa_nama,
        NIS: row.siswa_nis,
        Kelas: row.siswa_kelas,
        Ujian: row.nama_ujian,
        "ID Ujian": row.ujian_id,
        Jenis: row.jenis_ujian,
        "Mata Pelajaran": row.mata_pelajaran,
        Guru: row.guru_nama,
        Nilai: row.nilai,
        Status: row.status,
        "Mulai (WIB)": row.waktu_mulai ? exportDate.format(new Date(row.waktu_mulai)) : "",
        "Selesai (WIB)": row.waktu_selesai ? exportDate.format(new Date(row.waktu_selesai)) : "",
      })), "Hasil_Ujian", "Hasil Ujian")
    } catch {
      toast.error("Gagal mengekspor hasil ujian.")
    } finally {
      setIsExporting(false)
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  }

  const [remedialSource, setRemedialSource] = useState<{ id: number; nama_ujian: string; kelas: string } | null>(null)
  const columns: Column<Record<string, unknown>>[] = [
    {
      key: "siswa_nama",
      header: "Nama Peserta",
      render: (item) => (
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/10 text-primary font-bold text-xs shrink-0">
            {String(item.siswa_nama)
              .split(" ")
              .map((n: string) => n[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate">
              {String(item.siswa_nama)}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "siswa_nis",
      header: "NIS",
      render: (item) => (
        <span className="text-sm text-muted-foreground">
          {String(item.siswa_nis)}
        </span>
      ),
    },
    {
      key: "siswa_kelas",
      header: "Kelas",
      render: (item) => (
        <Badge variant="outline">{String(item.siswa_kelas)}</Badge>
      ),
    },
    {
      key: "mata_pelajaran",
      header: "Mata Pelajaran",
      render: (item) => (
        <span className="text-sm">{String(item.mata_pelajaran)}</span>
      ),
    },
    {
      key: "nama_ujian",
      header: "Nama Ujian",
      render: (item) => (
        <p className="text-sm font-medium line-clamp-1 max-w-[200px]">
          {String(item.nama_ujian)}
        </p>
      ),
    },
    {
      key: "jenis_ujian",
      header: "Jenis Ujian",
      render: (item) => {
        const jenis = String(item.jenis_ujian)
        return (
          <Badge className={JENIS_UJIAN_COLORS[jenis] ?? ""}>
            {jenis}
          </Badge>
        )
      },
    },
    {
      key: "nilai",
      header: "Nilai",
      render: (item) => {
        const nilai = item.nilai as number | null
        const rincian = item.rincian_nilai as HasilUjian["rincian_nilai"]
        if (rincian) return (
          <div className="text-xs text-muted-foreground">
            <div>Awal {rincian.awal ?? "–"} · Susulan {rincian.susulan ?? "–"}</div>
            <div>Remedial {rincian.remedial ?? "–"}</div>
            <div className="font-semibold text-foreground">Akhir {nilai ?? "–"}</div>
          </div>
        )
        if (nilai === null) {
          return (
            <span className="text-sm text-muted-foreground">-</span>
          )
        }
        const color = item.status === "Lulus" ? "text-green-600" : item.status === "Tidak Lulus" ? "text-red-600" : ""
        return (
          <div>
            <span className={`text-sm font-semibold ${color}`}>{nilai}</span>
            <div className="text-xs text-muted-foreground">KKM {String(item.kkm)}</div>
          </div>
        )
      },
    },
    {
      key: "status",
      header: "Status",
      render: (item) => {
        const status = String(item.status)
        return (
          <Badge className={STATUS_HASIL_COLORS[status] ?? ""}>
            {status}
          </Badge>
        )
      },
    },
    {
      key: "tanggal",
      header: "Tanggal",
      render: (item) => (
        <span className="text-sm text-muted-foreground">
          {formatDate(String(item.tanggal))}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-[60px]",
      render: (item) => (
        <div onClick={(e) => e.stopPropagation()}>
          {!isSiswa && item.jenis_ujian === "CBT" && (
            <Button variant="outline" size="sm" onClick={() => setRemedialSource({
              id: Number(item.cbt_asal_id),
              nama_ujian: String(item.cbt_asal_judul),
              kelas: String(item.kelas_ujian),
            })}>
              Buat Remedial
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            title="Lihat Detail"
            aria-label="Lihat Detail"
            onClick={() => {
              const prefix = isSiswa ? "siswa" : "guru"
              router.push(`/${prefix}/hasil-ujian/${String(item.id)}`)
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {remedialSource && <CBTSusulanDialog remedial exam={remedialSource}
        onClose={() => setRemedialSource(null)} onCreated={() => setRemedialSource(null)} />}
      <PageHeader
        title="Hasil Ujian"
        description={
          isSiswa
            ? "Lihat hasil ujian dan review jawaban Anda."
            : isTeacher ? "Lihat hasil CBT yang Anda ampu atau buat." : "Lihat seluruh hasil ujian siswa."
        }
        action={canExport && (
          <Button onClick={handleExport} disabled={isLoading || isExporting || filteredData.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            {isExporting ? "Mengekspor…" : "Ekspor Excel"}
          </Button>
        )}
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-100">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summaryData.total}</p>
                <p className="text-xs text-muted-foreground">Total Peserta</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-violet-100">
                <TrendingUp className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summaryData.rataRata}</p>
                <p className="text-xs text-muted-foreground">
                  Rata-rata Nilai
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-green-100">
                <Trophy className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summaryData.tertinggi}</p>
                <p className="text-xs text-muted-foreground">
                  Nilai Tertinggi
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-red-100">
                <BarChart3 className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summaryData.terendah}</p>
                <p className="text-xs text-muted-foreground">
                  Nilai Terendah
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-amber-100">
                <GraduationCap className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {summaryData.persentaseLulus}%
                </p>
                <p className="text-xs text-muted-foreground">
                  Persentase Kelulusan
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari nama, NIS, ujian, atau mapel..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={kelasFilter === "semua" ? undefined : kelasFilter}
          onValueChange={(v: string | null) => {
            setKelasFilter(v ?? "semua")
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-[150px]">
            <SelectValue placeholder="Kelas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Kelas</SelectItem>
            {filterOptions(results.map((row) => row.siswa_kelas)).map((kelas: string) => (
              <SelectItem key={kelas} value={kelas}>
                {kelas}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={mapelFilter === "semua" ? undefined : mapelFilter}
          onValueChange={(v: string | null) => {
            setMapelFilter(v ?? "semua")
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Mapel" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Mapel</SelectItem>
            {filterOptions(results.map((row) => row.mata_pelajaran)).map((mapel: string) => (
              <SelectItem key={mapel} value={mapel}>
                {mapel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={examFilter} onValueChange={(value) => {
          setExamFilter(value ?? "semua")
          setPage(1)
        }}>
          <SelectTrigger aria-label="Filter ujian" className="w-full sm:w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Semua ujian</SelectItem>
            {examOptions.map(([id, label]) => (
              <SelectItem key={id} value={String(id)}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isAdmin && (
          <Select value={teacherFilter} onValueChange={(value) => {
            setTeacherFilter(value ?? "semua")
            setPage(1)
          }}>
            <SelectTrigger aria-label="Filter guru" className="w-full sm:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua guru</SelectItem>
              {filterOptions(results.map((row) => row.guru_nama)).map((name) => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select
          value={jenisFilter === "semua" ? undefined : jenisFilter}
          onValueChange={(v: string | null) => {
            setJenisFilter(v ?? "semua")
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-[160px]">
            <SelectValue placeholder="Jenis" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Jenis</SelectItem>
            {filterOptions(results.map((row) => row.jenis_ujian)).map((jenis: string) => (
              <SelectItem key={jenis} value={jenis}>
                {jenis}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter === "semua" ? undefined : statusFilter}
          onValueChange={(v: string | null) => {
            setStatusFilter(v ?? "semua")
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-[170px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Status</SelectItem>
            {STATUS_HASIL_OPTIONS.map((status: string) => (
              <SelectItem key={status} value={status}>
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={`${sortKey}-${sortDir}`}
          onValueChange={(v: string | null) => {
            if (!v) return
            const [key, dir] = v.split("-") as [SortKey, SortDir]
            setSortKey(key)
            setSortDir(dir)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Urutkan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="tanggal-desc">Tanggal Terbaru</SelectItem>
            <SelectItem value="tanggal-asc">Tanggal Terlama</SelectItem>
            <SelectItem value="nilai-desc">Nilai Tertinggi</SelectItem>
            <SelectItem value="nilai-asc">Nilai Terendah</SelectItem>
            <SelectItem value="siswa_nama-asc">Nama A-Z</SelectItem>
            <SelectItem value="siswa_nama-desc">Nama Z-A</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* DataTable */}
      <DataTable

        page={page}
        perPage={perPage}
        total={filteredData.length}
        onPageChange={setPage}
        columns={columns}
        data={paginatedData as unknown as Record<string, unknown>[]}
        loading={isLoading}
        emptyMessage={loadError || "Tidak ada hasil ujian ditemukan"}
        onRowClick={(item) => {
          const prefix = isSiswa ? "siswa" : "guru"
          router.push(`/${prefix}/hasil-ujian/${String(item.id)}`)
        }}
      />
    </div>
  )
}
