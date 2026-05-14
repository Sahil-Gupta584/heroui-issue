import { getSession } from "@/lib/auth-server"
import { ORPCError, os } from "@orpc/server"
import { hasAllPermissions, hasAnyPermission, type PermissionRef, type RolePermissions } from "@/lib/permissions"

export const base = os.use(async ({ next, path }) => {
  try {
    return await next()
  } catch (error) {
    console.error('[oRPC Error]', "Path", path, error)
    if (error instanceof ORPCError) throw error

    throw new ORPCError('INTERNAL_SERVER_ERROR', {
      message: 'Something went wrong',
    })
  }
})

export const authedProcedure = base.use(async ({ next }) => {
  const session = await getSession()
  if (!session?.user) {
    throw new Error('Unauthorized')
  }

  const result = await next({
    context: {
      auth: session
    }
  })

  return result
})

export const adminProcedure = authedProcedure.use(async ({ next, context }) => {
  const user = context.auth?.user
  if (user?.isSuperAdmin) return next()
  const rolePerms = resolveRolePerms(user)
  if (!rolePerms) {
    throw new ORPCError('FORBIDDEN')
  }
  return next()
})

function resolveRolePerms(user: any): RolePermissions | null {
  const perms = user?.permissions

  if (!perms) return null
  return {
    perms_conversations: BigInt(perms.perms_conversations ?? '0'),
    perms_organisation: BigInt(perms.perms_organisation ?? '0'),
    perms_documents: BigInt(perms.perms_documents ?? '0'),
    perms_rubrics: BigInt(perms.perms_rubrics ?? '0'),
  }
}

/**
 * Requires ALL of the specified permissions.
 */
export function requirePermission(...perms: [PermissionRef, ...PermissionRef[]]) {
  return authedProcedure.use(async ({ next, context }) => {
    const user = context.auth?.user
    if (user?.isSuperAdmin || user.roleName === 'Admin') return next()

    const rolePerms = resolveRolePerms(user)
    if (!rolePerms || !hasAllPermissions(rolePerms, perms)) {
      throw new ORPCError('FORBIDDEN', { message: 'Insufficient permissions' })
    }

    return next()
  })
}

/**
 * Requires ANY of the specified permissions.
 */
export function requireAnyPermission(...perms: [PermissionRef, ...PermissionRef[]]) {
  return authedProcedure.use(async ({ next, context }) => {
    const user = context.auth?.user
    if (user?.isSuperAdmin) return next()

    const rolePerms = resolveRolePerms(user)
    if (!rolePerms || !hasAnyPermission(rolePerms, perms)) {
      throw new ORPCError('FORBIDDEN', { message: 'Insufficient permissions' })
    }

    return next()
  })
}
