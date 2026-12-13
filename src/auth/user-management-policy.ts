import type { UserRole } from "@/types/auth"

export function canManageUserWithRole(actorRole: UserRole, targetRole: UserRole): boolean {
  return actorRole === "super_admin" || targetRole !== "super_admin"
}

export function canAssignRoleDefinition(actorRole: UserRole, role: { isBuiltin: boolean; baseRole: UserRole }): boolean {
  if (actorRole === "super_admin") return true
  return role.isBuiltin && role.baseRole !== "super_admin"
}
