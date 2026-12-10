"use client"

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { apiFetch } from "@/lib/client-api"
import { AnalyticsSummaryCards, AnalyticsSecondaryCards } from "./analytics-summary-cards"
import { AnalyticsCharts } from "./analytics-charts"
import { AnalyticsAnalysisTables } from "./analytics-analysis-tables"
import { AnalyticsFilterBar } from "./analytics-filter-bar"
import { buildAnalytics, getAnalyticsRows, type AnalyticsResult } from "../analytics-data"
import { EMPTY_FILTER } from "../constants/analitik.constants"
import type { AnalyticsFilterState } from "../types/analitik"

export function AnalyticsPage() {
  const [filters, setFilters] = useState<AnalyticsFilterState>(EMPTY_FILTER)
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["analitik-hasil-ujian"],
    queryFn: () => apiFetch<AnalyticsResult[]>("/api/exams/results", { cache: "no-store" }),
  })
  const rows = useMemo(() => getAnalyticsRows(data ?? []), [data])
  const model = useMemo(() => buildAnalytics(rows, filters), [rows, filters])
  const options = useMemo(() => ({
    kelas: [...new Set(rows.map((row) => row.siswa_kelas))].sort(),
    mata_pelajaran: [...new Set(rows.map((row) => row.mata_pelajaran))].sort(),
    jenis_ujian: [...new Set(rows.map((row) => row.jenis_ujian))].sort(),
  }), [rows])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analitik Penilaian"
        description="Perkembangan nilai Quiz dan CBT berdasarkan hasil ujian."
        action={<Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>Muat Ulang</Button>}
      />

      <AnalyticsFilterBar filters={filters} onFilterChange={setFilters} options={options} />
      {isPending ? <p role="status" className="text-muted-foreground">Memuat hasil ujian…</p>
        : isError ? <p role="alert" className="text-destructive">Gagal memuat hasil ujian. Coba muat ulang.</p>
        : model.empty ? <p className="text-muted-foreground">Belum ada hasil ujian untuk pilihan ini.</p>
        : <>
          <AnalyticsSummaryCards summary={model.summary} />
          <AnalyticsSecondaryCards summary={model.summary} />
          <AnalyticsCharts bySubject={model.bySubject} byExamType={model.byExamType} byClass={model.byClass} timeline={model.timeline} />
          <AnalyticsAnalysisTables topPerformers={model.topPerformers}
            studentsNeedingAttention={model.studentsNeedingAttention} byExamType={model.byExamType} />
        </>}
    </div>
  )
}
