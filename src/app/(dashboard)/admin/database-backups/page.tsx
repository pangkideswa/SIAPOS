import { redirect } from "next/navigation"
import { getCurrentUser } from "@/auth/session"
import { DatabaseBackupsPage } from "@/features/database-backups/components/database-backups-page"

export default async function Page() {
  const user = await getCurrentUser()
  if (!user) redirect("/masuk")
  if (user.role !== "super_admin") redirect("/forbidden")
  return <DatabaseBackupsPage />
}
