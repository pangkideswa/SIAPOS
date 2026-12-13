import type { UserRole } from "@/types/auth"

export function canManageUserWithRole(actorRole: UserRole, targetRole: UserRole): boolean {
  return actorRole === "super_admin" || targetRole !== "super_admin"
}
