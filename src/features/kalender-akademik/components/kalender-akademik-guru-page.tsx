"use client"

import { TahunAjaranOptions } from "@/components/tahun-ajaran-options"

import { useState, useMemo, useEffect } from "react"
import { Search } from "lucide-react"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs } from "@/components/ui/tabs"
import type { KalenderEvent } from "../types/kalender-akademik"
import {
  KATEGORI_OPTIONS,
  SEMESTER_OPTIONS,
  TAHUN_AJARAN_OPTIONS,
  BULAN_OPTIONS,
} from "../constants/kalender-akademik.constants"
import { KalenderSummaryCards } from "./kalender-summary-cards"
import { KalenderMonthView } from "./kalender-month-view"
import { KalenderWeekView } from "./kalender-week-view"
import { KalenderAgendaView } from "./kalender-agenda-view"
import { KalenderEventDetailDialog } from "./kalender-event-detail-dialog"

export function KalenderAkademikGuruPage() {
  const [events, setEvents] = useState<KalenderEvent[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [kategoriFilter, setKategoriFilter] = useState("semua")
  const [semesterFilter, setSemesterFilter] = useState("semua")
  const [tahunAjaranFilter, setTahunAjaranFilter] = useState("semua")
  const [bulanFilter, setBulanFilter] = useState("semua")
  const [viewMode, setViewMode] = useState("month")
  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<KalenderEvent | null>(null)

  useEffect(() => {
    const fetchEvents = async () => {
      setIsLoading(true)
      try {
        const res = await fetch("/api/kalender")
        const json = await res.json()
        if (res.ok) {
          setEvents(json.data)
        }
      } catch (e) {
        console.error("Failed to fetch events", e)
      } finally {
        setIsLoading(false)
      }
    }
    fetchEvents()
  }, [])

  const filteredData = useMemo(() => {
    let data = [...events]
    if (search) {
      const q = search.toLowerCase()
      data = data.filter((e) => e.nama_event.toLowerCase().includes(q))
    }
    if (kategoriFilter !== "semua") {
      data = data.filter((e) => e.kategori === kategoriFilter)
    }
    if (semesterFilter !== "semua") {
      data = data.filter((e) => e.semester === semesterFilter)
    }
    if (tahunAjaranFilter !== "semua") {
      data = data.filter((e) => e.tahun_ajaran === tahunAjaranFilter)
    }
    if (bulanFilter !== "semua") {
      const month = Number.parseInt(bulanFilter)
      data = data.filter((e) => {
        const d = new Date(e.tanggal_mulai + "T00:00:00")
        return d.getMonth() === month
      })
    }
    return data
  }, [events, search, kategoriFilter, semesterFilter, tahunAjaranFilter, bulanFilter])

  const handleEventClick = (event: KalenderEvent) => {
    setSelectedEvent(event)
    setDetailOpen(true)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalender Akademik"
        description="Lihat kalender kegiatan akademik sekolah"
      />

      <KalenderSummaryCards events={events} />
      {isLoading && <p role="status">Memuat kalender...</p>}

      <Tabs.Root value={viewMode} onValueChange={(v) => setViewMode(v as string)}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <Tabs.List>
            <Tabs.Tab value="month">Month</Tabs.Tab>
            <Tabs.Tab value="week">Week</Tabs.Tab>
            <Tabs.Tab value="agenda">Agenda</Tabs.Tab>
          </Tabs.List>
        </div>

        <Tabs.Panel value="month">
          <KalenderMonthView events={filteredData} onEventClick={handleEventClick} />
        </Tabs.Panel>
        <Tabs.Panel value="week">
          <KalenderWeekView events={filteredData} onEventClick={handleEventClick} />
        </Tabs.Panel>
        <Tabs.Panel value="agenda">
          <KalenderAgendaView events={filteredData} onEventClick={handleEventClick} />
        </Tabs.Panel>
      </Tabs.Root>

      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari event..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={kategoriFilter === "semua" ? undefined : kategoriFilter} onValueChange={(v) => setKategoriFilter(v ?? "semua")}>
          <SelectTrigger className="w-full sm:w-[150px]">
            <SelectValue placeholder="Kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Kategori</SelectItem>
            {KATEGORI_OPTIONS.map((k) => (
              <SelectItem key={k} value={k}>{k}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={semesterFilter === "semua" ? undefined : semesterFilter} onValueChange={(v) => setSemesterFilter(v ?? "semua")}>
          <SelectTrigger className="w-full sm:w-[130px]">
            <SelectValue placeholder="Semester" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Semester</SelectItem>
            {SEMESTER_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={tahunAjaranFilter === "semua" ? undefined : tahunAjaranFilter} onValueChange={(v) => setTahunAjaranFilter(v ?? "semua")}>
          <SelectTrigger className="w-full sm:w-[130px]">
            <SelectValue placeholder="Tahun Ajaran" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">TA</SelectItem>
            <TahunAjaranOptions legacyYears={TAHUN_AJARAN_OPTIONS} />
          </SelectContent>
        </Select>
        <Select value={bulanFilter === "semua" ? undefined : bulanFilter} onValueChange={(v) => setBulanFilter(v ?? "semua")}>
          <SelectTrigger className="w-full sm:w-[130px]">
            <SelectValue placeholder="Bulan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="semua">Bulan</SelectItem>
            {BULAN_OPTIONS.map((b) => (
              <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <KalenderEventDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        event={selectedEvent}
      />
    </div>
  )
}
