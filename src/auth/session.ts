import "server-only"
import { auth } from "@/auth"
import type { Session } from "next-auth"
import type { UserRole } from "@/types/auth"
import { prisma } from "@/lib/prisma"
import { mapRole } from "@/lib/db-mappers"

export interface SessionUser {
  id: number
  role: UserRole
  name: string
  email: string
  nip?: string | null
  image: string | null
  roleDefinitionId: number
  roleName: string
  modules: string[]
}

export async function getCurrentSession(): Promise<Session | null> {
  return auth()
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth()
  const id = session?.user?.id
  const role = session?.user?.role
  if (!id || !role || role === "school_admin" || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) return null
  const current = await prisma.user.findUnique({
    where: { id: Number(id) },
    select: { id: true, name: true, email: true, nip: true, image: true, role: true, status: true, session_version: true,
      role_definition: { select: { id: true, name: true, modules: true, base_role: true } } },
  })
  if (!current || current.status === "DIBLOKIR" || current.role !== current.role_definition.base_role || current.session_version !== (session.user.sessionVersion ?? 0)) return null
  return {
    id: current.id,
    role: mapRole(current.role),
    name: current.name,
    email: current.email ?? "",
    nip: current.nip,
    image: current.image ?? null,
    roleDefinitionId: current.role_definition.id,
    roleName: current.role_definition.name,
    modules: current.role_definition.modules,
  }
}

export async function getCurrentRole(): Promise<UserRole | null> {
  const user = await getCurrentUser()
  return user?.role ?? null
}
