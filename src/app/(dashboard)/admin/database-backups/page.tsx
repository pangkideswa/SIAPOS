import { redirect } from "next/navigation"
import { Database } from "lucide-react"
import { getCurrentUser } from "@/auth/session"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent } from "@/components/ui/card"

export default async function Page() {
  const user = await getCurrentUser()
  if (!user) redirect("/masuk")
  if (user.role !== "super_admin") redirect("/forbidden")

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup Database"
        description="Backup & pemulihan database"
      />
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <Database className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold">Fitur Mendatang</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md">
            Backup otomatis saat ini dijalankan di luar aplikasi melalui
            GitHub Actions (harian, retensi 90 hari). Backup & pemulihan
            langsung dari dalam aplikasi akan tersedia pada pembaruan mendatang.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
