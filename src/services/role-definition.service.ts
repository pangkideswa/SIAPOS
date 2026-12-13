import "server-only"
import { prisma } from "@/lib/prisma"
import { AppError, NotFoundError } from "@/lib/api-utils"
import { toRole } from "@/lib/db-mappers"
import type { AppModule } from "@/auth/module-policy"
import type { UserRole } from "@/types/auth"
import { canDeleteRoleDefinition, canMutateRoleDefinition } from "@/auth/role-definition-policy"

type Input = { name: string; base_role: Exclude<UserRole, "super_admin">; modules: AppModule[] }

function keyFromName(name: string) {
  const key = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
  return key || `role_${Date.now()}`
}

export const roleDefinitionService = {
  list() {
    return prisma.roleDefinition.findMany({
      include: { _count: { select: { users: true } } }, orderBy: [{ is_builtin: "desc" }, { name: "asc" }],
    })
  },
  async create(input: Input) {
    return prisma.roleDefinition.create({ data: {
      key: keyFromName(input.name), name: input.name, base_role: toRole(input.base_role), modules: input.modules,
    } })
  },
  async update(id: number, input: Input) {
    const current = await prisma.roleDefinition.findUnique({ where: { id } })
    if (!current) throw new NotFoundError("Role tidak ditemukan")
    if (!canMutateRoleDefinition({ key: current.key, isBuiltin: current.is_builtin })) throw new AppError("Role bawaan tidak dapat diubah", 403)
    return prisma.$transaction(async (tx) => {
      const updated = await tx.roleDefinition.update({ where: { id }, data: {
        name: input.name, base_role: toRole(input.base_role), modules: input.modules,
      } })
      await tx.user.updateMany({ where: { role_definition_id: id }, data: { role: updated.base_role } })
      return updated
    })
  },
  async remove(id: number) {
    const current = await prisma.roleDefinition.findUnique({ where: { id }, include: { _count: { select: { users: true } } } })
    if (!current) throw new NotFoundError("Role tidak ditemukan")
    if (!canMutateRoleDefinition({ key: current.key, isBuiltin: current.is_builtin })) throw new AppError("Role bawaan tidak dapat dihapus", 403)
    if (!canDeleteRoleDefinition({ key: current.key, isBuiltin: current.is_builtin, assignedUsers: current._count.users })) throw new AppError("Role masih dipakai akun. Pindahkan akun ke role lain terlebih dahulu.", 409)
    await prisma.roleDefinition.delete({ where: { id } })
  },
}
