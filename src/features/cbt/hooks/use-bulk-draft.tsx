"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"

export function useBulkDraft<T>(
  resource: "package" | "cbt",
  filtered: T[],
  page: T[],
  idOf: (item: T) => number,
  eligible: (item: T) => boolean,
  refresh: () => Promise<void>,
) {
  const [selected, setSelected] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const filteredIds = filtered.filter(eligible).map(idOf)
  const pageIds = page.filter(eligible).map(idOf)
  const selectedIds = new Set(selected)
  const targets = filteredIds.filter((id) => selectedIds.has(id))
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id))

  function toggle(ids: number[], checked: boolean) {
    setSelected((current) => checked
      ? [...new Set([...current, ...ids])]
      : current.filter((id) => !ids.includes(id)))
  }

  async function save() {
    if (saving || !targets.length || targets.length > 500) return
    if (!window.confirm(`Ubah ${targets.length} ${resource === "cbt" ? "CBT" : "paket soal"} terpilih menjadi Draft?`)) return
    setSaving(true)
    try {
      const response = await fetch("/api/exams/draft", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource, ids: targets }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || "Gagal mengubah status.")
      setSelected([])
      toast.success(json.message || "Status diubah ke Draft.")
      await refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengubah status.")
    } finally {
      setSaving(false)
    }
  }

  const selectionColumn = {
    key: "select",
    className: "w-10",
    header: <Checkbox aria-label="Pilih semua item di halaman ini" checked={allPageSelected}
      disabled={saving || !pageIds.length} onCheckedChange={(checked) => toggle(pageIds, checked)} />,
    render: (item: T) => eligible(item) ? (
      <div onClick={(event) => event.stopPropagation()}>
        <Checkbox aria-label={`Pilih item ${idOf(item)}`} checked={selectedIds.has(idOf(item))}
          disabled={saving} onCheckedChange={(checked) => toggle([idOf(item)], checked)} />
      </div>
    ) : null,
  }

  const selectionActions = targets.length > 0 && (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{targets.length} terpilih dalam hasil filter</span>
      {targets.length < filteredIds.length && filteredIds.length <= 500 && (
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setSelected(filteredIds)}>
          Pilih semua hasil filter ({filteredIds.length})
        </Button>
      )}
      <Button type="button" size="sm" disabled={saving || targets.length > 500} onClick={() => void save()}>
        {saving ? "Menyimpan…" : "Ubah ke Draft"}
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setSelected([])}>Batal Pilih</Button>
      {targets.length > 500 && <span className="text-sm text-destructive">Maksimal 500 item sekali proses.</span>}
    </div>
  )

  return { selectionColumn, selectionActions }
}
