import { Badge } from "@/components/ui/badge"
import { schoolPackages, schoolDateLabel, schoolPackageStatus, type SchoolDirectoryEntry } from "@/lib/school-packages"

export function SchoolDashboardSummary({ school }: { school: SchoolDirectoryEntry }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{school.package ? "Paket " + schoolPackages[school.package].label : "Paket belum dipilih"}</h2>
        <Badge variant="secondary">{schoolPackageStatus(school)}</Badge>
      </div>
      {school.start && school.end && <p className="text-sm">{schoolDateLabel(school.start)} – {schoolDateLabel(school.end)}</p>}
      {school.first_admin && <p className="break-words text-sm text-muted-foreground">Admin Sekolah {school.first_admin.name} · {school.first_admin.email}</p>}
    </section>
  )
}
