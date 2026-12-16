import "server-only"
import { getCurrentRole, getCurrentUser, type SessionUser } from "@/auth/session"
import { AppError } from "@/lib/api-utils"
import type { UserRole } from "@/types/auth"
import { headers } from "next/headers"
import { hasModuleAccess, hasScopedClassroomReadAccess } from "@/auth/module-policy"

export async function hasRole(...roles: UserRole[]): Promise<boolean> {
  const role = await getCurrentRole()
  return role !== null && roles.includes(role)
}

export function requireRole(...roles: UserRole[]): Promise<SessionUser> {
  return requireRoleWithAccess(roles)
}

export function requireAsasMonitorAccess(): Promise<SessionUser> {
  return requireRoleWithAccess(["admin", "super_admin", "guru"], (user, path) =>
    path === "/api/asas-monitor" && user.role === "guru" && user.modules.includes("cbt")
  )
}

async function requireRoleWithAccess(
  roles: UserRole[],
  allow?: (user: SessionUser, path: string) => boolean,
): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) {
    throw new AppError("Tidak terautentikasi", 401)
  }
  if (!roles.includes(user.role)) {
    throw new AppError("Anda tidak memiliki akses ke sumber daya ini", 403)
  }
  const requestHeaders = await headers()
  const path = requestHeaders.get("x-siapos-path")
  if (path && !hasModuleAccess(user.role, user.modules, path) && !allow?.(user, path) &&
      !hasScopedClassroomReadAccess(user.role, user.modules, path, requestHeaders.get("x-siapos-method"))) {
    throw new AppError("Anda tidak memiliki akses ke sumber daya ini", 403)
  }
  return user
}
