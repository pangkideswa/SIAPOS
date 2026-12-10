import { redirect } from "next/navigation"
import { z } from "zod"
import { auth, signOut } from "@/auth"
import { schoolService } from "@/services/school.service"
import { SchoolDashboardSummary } from "@/components/school-dashboard-summary"
import { Button } from "@/components/ui/button"

export default async function SchoolHomePage() {
  const session = await auth()
  const id = z.string().uuid().safeParse(session?.user?.id)
  if (session?.user?.role !== "school_admin" || !id.success) redirect("/sekolah/masuk")
  const school = await schoolService.getForAdmin(id.data)

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{school?.name ?? "Akun sekolah tidak tersedia"}</h1>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/sekolah/masuk" }) }}>
          <Button type="submit" variant="outline">Keluar</Button>
        </form>
      </div>
      {school && <SchoolDashboardSummary school={{
        ...school,
        start: school.starts_on?.toISOString().slice(0, 10) ?? "",
        end: school.ends_on?.toISOString().slice(0, 10) ?? "",
      }} />}
      <p className="text-sm text-muted-foreground">Modul akademik sekolah belum diaktifkan di dasbor ini.</p>
    </main>
  )
}
