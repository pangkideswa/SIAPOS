"use client"

import { useQuery } from "@tanstack/react-query"
import { SelectItem } from "@/components/ui/select"
import { apiFetch } from "@/lib/client-api"

export function TahunAjaranOptions({ legacyYears }: { legacyYears: readonly string[] }) {
  const { data = [], isError, isPending } = useQuery({
    queryKey: ["tahun-akademik", "options"],
    queryFn: () => apiFetch<string[]>("/api/tahun-akademik?options=true"),
  })
  const years = [...new Set([...legacyYears, ...data])].sort()

  return (
    <>
      {years.map((year) => (
        <SelectItem key={year} value={year}>{year}</SelectItem>
      ))}
      {isPending && <p className="px-2 py-1 text-xs">Memuat tahun akademik…</p>}
      {isError && <p role="alert" className="px-2 py-1 text-xs">Gagal memuat tahun akademik</p>}
    </>
  )
}
