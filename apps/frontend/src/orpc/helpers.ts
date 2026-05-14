import { hasPermission, type PermissionRef, type RolePermissions } from "@/lib/permissions"

export function hasAdminAccess(user: any, tenantId: number): boolean {
  if (user.isSuperAdmin) return true
  if (!user.tenant?.id) return false
  return user.tenant.id === tenantId && !!user.permissions
}

export function userHasPermission(user: any, perm: PermissionRef): boolean {
  if(!user){
    return false
  }
  if (user.isSuperAdmin || user.roleName === 'Admin') return true

  if (user.permissions) {
    const rolePerms: RolePermissions = {
      perms_conversations: BigInt(user.permissions.perms_conversations ?? '0'),
      perms_organisation: BigInt(user.permissions.perms_organisation ?? '0'),
      perms_documents: BigInt(user.permissions.perms_documents ?? '0'),
      perms_rubrics: BigInt(user.permissions.perms_rubrics ?? '0'),
    }
    return hasPermission(rolePerms, perm)
  }
  console.error("User permissions not found", { user });
  return false
}

export function userHasAnyPermission(user: any, perms: PermissionRef[]): boolean {
  return perms.some((perm) => userHasPermission(user, perm))
}
