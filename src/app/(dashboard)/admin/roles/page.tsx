import { redirect } from "next/navigation"
import { getCurrentUser } from "@/auth/session"
import { RoleListPage } from "@/features/roles/components/role-list-page"

export default async function RolesPage() {
  if ((await getCurrentUser())?.role !== "super_admin") redirect("/forbidden")
  return <RoleListPage />
}
