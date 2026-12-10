import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { getCurrentUser } from "@/auth/session"
import { schoolService } from "@/services/school.service"
import { SchoolDashboardSummary } from "@/components/school-dashboard-summary"
import { PageHeader } from "@/components/ui/page-header"

export default async function PlatformSchoolPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentUser())?.role !== "super_admin") redirect("/forbidden")
  const id = z.string().uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const school = await schoolService.getForPlatform(id.data)
  if (!school) notFound()

  return (
    <div className="space-y-5">
      <Link className="text-sm text-primary hover:underline" href="/admin/sekolah-paket">Kembali ke Daftar Sekolah</Link>
      <PageHeader title={school.name} description="Konteks sekolah · Super Admin Platform" />
      <SchoolDashboardSummary school={{
        ...school,
        start: school.starts_on?.toISOString().slice(0, 10) ?? "",
        end: school.ends_on?.toISOString().slice(0, 10) ?? "",
      }} />
      <p className="text-sm text-muted-foreground">Modul akademik sekolah belum diaktifkan di dasbor ini.</p>
    </div>
  )
}
