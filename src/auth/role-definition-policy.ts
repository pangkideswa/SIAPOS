export interface RoleDefinitionPolicyInput { key: string; isBuiltin: boolean; assignedUsers?: number }

export function canMutateRoleDefinition(role: RoleDefinitionPolicyInput): boolean {
  return !role.isBuiltin || role.key === "wali"
}

export function canDeleteRoleDefinition(role: RoleDefinitionPolicyInput): boolean {
  return canMutateRoleDefinition(role) && (role.assignedUsers ?? 0) === 0
}
