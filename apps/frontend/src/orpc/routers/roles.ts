import { z } from "zod"
import { prisma } from "@repo/database/client"
import { authedProcedure, requireAnyPermission, requirePermission } from "../middleware"
import { logTenantAudit, deriveActorRole } from "@/lib/audit"
import { ORPCError } from "@orpc/server"
import {
  ROLE_NAME_REGEX,
  countAllPermissions,
  P,
} from "@/lib/permissions"
const selectTenantRole = {
  id: true,
  name: true,
  description: true,
  authority_rank: true,
  perms_conversations: true,
  perms_organisation: true,
  perms_documents: true,
  perms_rubrics: true,
  isSystem: true,
  createdAt: true,
} as const

const rolePermissionSchema = z.object({
  perms_conversations: z.string().default("0"),
  perms_organisation: z.string().default("0"),
  perms_documents: z.string().default("0"),
  perms_rubrics: z.string().default("0"),
})

function isAdminRole(role: { name: string; authority_rank: number | null; isSystem: boolean }) {
  return role.authority_rank === 0
}

async function getActorRole(userId: number, tenantId: number) {
  const actor = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: {
      tenantRole: {
        select: {
          id: true,
          name: true,
          authority_rank: true,
          isSystem: true,
        },
      },
    },
  })

  if (!actor?.tenantRole) {
    throw new ORPCError("FORBIDDEN", { message: "Current user does not have a tenant role" })
  }

  return actor.tenantRole
}

function assertOutranksRole(
  actorRole: { authority_rank: number | null; name: string; isSystem: boolean },
  targetRole: { authority_rank: number | null; name: string; isSystem: boolean },
  message: string,
) {
  if (actorRole.authority_rank === 0) {
    return
  }
  if (!actorRole.authority_rank || !targetRole.authority_rank) {
    throw new ORPCError("FORBIDDEN", { message: "Couldnt not find out authority_rank" })
  }
  if (actorRole.authority_rank >= targetRole.authority_rank) {
    throw new ORPCError("FORBIDDEN", { message })
  }
}

function parsePermissionBits(input: z.infer<typeof rolePermissionSchema>) {
  try {
    return {
      perms_conversations: BigInt(input.perms_conversations),
      perms_organisation: BigInt(input.perms_organisation),
      perms_documents: BigInt(input.perms_documents),
      perms_rubrics: BigInt(input.perms_rubrics),
    }
  } catch {
    throw new ORPCError("BAD_REQUEST", { message: "Invalid permission value" })
  }
}

export const rolesRouter = {
  listPermissions: authedProcedure.handler(async () => {
    const permissions = await prisma.permission_registry.findMany({
      where: { visible: true },
      orderBy: [{ group_name: "asc" }, { bit_index: "asc" }],
    })

    const groups: Record<string, {
      group_name: string
      permissions: {
        permission: string
        column_name: string
        bit_index: number
        permission_title: string
        permission_description: string
      }[]
    }> = {}

    for (const permission of permissions) {
      if (!groups[permission.group_name]) {
        groups[permission.group_name] = {
          group_name: permission.group_name,
          permissions: [],
        }
      }

      groups[permission.group_name].permissions.push({
        permission: permission.permission,
        column_name: permission.column_name,
        bit_index: permission.bit_index,
        permission_title: permission.permission_title,
        permission_description: permission.permission_description,
      })
    }

    return { groups: Object.values(groups) }
  }),

  listRoles: requireAnyPermission(
    P.ROLES_MANAGE,
    P.ROLES_ASSIGN,
    P.ORGANISATION_MANAGE_USERS,
    P.TEAMS_MANAGE,
  )
    .input(z.object({ tenantId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = input.tenantId ?? user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const roles = await prisma.tenant_role.findMany({
        where: { tenantId },
        select: {
          ...selectTenantRole,
          _count: { select: { users: true } },
        },
        orderBy: [{ authority_rank: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      })

      return {
        roles: roles.map((r) => ({
          id: r.id,
          name: r.name,
          description: r.description,
          perms_conversations: r.perms_conversations.toString(),
          perms_organisation: r.perms_organisation.toString(),
          perms_documents: r.perms_documents.toString(),
          perms_rubrics: r.perms_rubrics.toString(),
          permissionCount: countAllPermissions({
            perms_conversations: r.perms_conversations,
            perms_organisation: r.perms_organisation,
            perms_documents: r.perms_documents,
            perms_rubrics: r.perms_rubrics,
          }),
          isSystem: r.isSystem,
          userCount: r._count.users,
          createdAt: r.createdAt,
          authority_rank: r.authority_rank,
        })),
      }
    }),
  createRole: requirePermission(P.ROLES_MANAGE)
    .input(z.object({
      name: z.string().min(1).max(50).regex(
        ROLE_NAME_REGEX,
        "Role name must start with a letter or number and contain only letters, numbers, spaces, hyphens, or underscores",
      ),
      description: z.string().max(200).optional(),
    }).merge(rolePermissionSchema))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const [actorRole, existing, maxRankRole] = await Promise.all([
        getActorRole(user.id, tenantId),
        prisma.tenant_role.findUnique({
          where: { tenantId_name: { tenantId, name: input.name } },
        }),
        prisma.tenant_role.findFirst({
          where: { tenantId },
          orderBy: [{ authority_rank: "desc" }, { id: "desc" }],
          select: { authority_rank: true },
        }),
      ])

      if (existing) {
        throw new ORPCError("CONFLICT", { message: "A role with this name already exists" })
      }

      const permissionBits = parsePermissionBits(input)
      if (countAllPermissions(permissionBits) === 0) {
        throw new ORPCError("BAD_REQUEST", { message: "At least one permission must be granted" })
      }
      const actorRank = actorRole.authority_rank
      if (actorRank == null) {
        throw new ORPCError("BAD_REQUEST", { message: "Current user role is missing authority rank" })
      }

      const maxExistingRank = maxRankRole?.authority_rank ?? actorRank
      const nextRank = Math.max(maxExistingRank + 1, actorRank + 1)

      const role = await prisma.tenant_role.create({
        data: {
          tenantId,
          name: input.name,
          description: input.description,
          authority_rank: nextRank,
          ...permissionBits,
        },
        select: {
          id: true,
          name: true,
          description: true,
          authority_rank: true,
          isSystem: true,
          createdAt: true,
        },
      })

      logTenantAudit({
        tenantId,
        actorId: String(user.id),
        actorName: user.name || user.email,
        actorRole: deriveActorRole(user),
        action: "role_created",
        targetType: "role",
        targetId: role.id,
        details: { name: input.name, authority_rank: role.authority_rank },
      })

      return role
    }),

  updateRole: requirePermission(P.ROLES_MANAGE)
    .input(z.object({
      roleId: z.number(),
      name: z.string().min(1).max(50).regex(ROLE_NAME_REGEX, "Invalid role name").optional(),
      description: z.string().max(200).optional(),
      perms_conversations: z.string().optional(),
      perms_organisation: z.string().optional(),
      perms_documents: z.string().optional(),
      perms_rubrics: z.string().optional(),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const [actorRole, role] = await Promise.all([
        getActorRole(user.id, tenantId),
        prisma.tenant_role.findFirst({
          where: { id: input.roleId, tenantId },
          select: selectTenantRole,
        }),
      ])

      if (!role) {
        throw new ORPCError("NOT_FOUND", { message: "Role not found" })
      }

      if (isAdminRole(role)) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Admin role cannot be edited from the UI",
        })
      }

      assertOutranksRole(actorRole, role, "You can only edit roles below your own rank")

      if (input.name && input.name !== role.name) {
        const conflict = await prisma.tenant_role.findUnique({
          where: { tenantId_name: { tenantId, name: input.name } },
        })
        if (conflict) {
          throw new ORPCError("CONFLICT", { message: "A role with this name already exists" })
        }
      }

      const data: {
        name?: string
        description?: string
        perms_conversations?: bigint
        perms_organisation?: bigint
        perms_documents?: bigint
        perms_rubrics?: bigint
      } = {}

      if (input.name) data.name = input.name
      if (input.description !== undefined) data.description = input.description

      if (
        input.perms_conversations !== undefined ||
        input.perms_organisation !== undefined ||
        input.perms_documents !== undefined ||
        input.perms_rubrics !== undefined
      ) {
        const nextPermissionBits = parsePermissionBits({
          perms_conversations: input.perms_conversations ?? role.perms_conversations.toString(),
          perms_organisation: input.perms_organisation ?? role.perms_organisation.toString(),
          perms_documents: input.perms_documents ?? role.perms_documents.toString(),
          perms_rubrics: input.perms_rubrics ?? role.perms_rubrics.toString(),
        })

        if (countAllPermissions(nextPermissionBits) === 0) {
          throw new ORPCError("BAD_REQUEST", { message: "At least one permission must be granted" })
        }

        Object.assign(data, nextPermissionBits)
      }

      await prisma.tenant_role.update({
        where: { id: input.roleId },
        data,
      })

      logTenantAudit({
        tenantId,
        actorId: String(user.id),
        actorName: user.name || user.email,
        actorRole: deriveActorRole(user),
        action: "role_updated",
        targetType: "role",
        targetId: role.id,
        details: { name: input.name || role.name },
      })

      return { success: true }
    }),

  reorderRoles: requirePermission(P.ROLES_MANAGE)
    .input(z.object({
      roleIds: z.array(z.number()).min(1),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const [actorRole, roles] = await Promise.all([
        getActorRole(user.id, tenantId),
        prisma.tenant_role.findMany({
          where: { tenantId },
          select: selectTenantRole,
          orderBy: [{ authority_rank: "asc" }, { id: "asc" }],
        }),
      ])

      if (actorRole.authority_rank !== 0) {
        throw new ORPCError("FORBIDDEN", {
          message: "Only the top-ranked admin role can reorder roles",
        })
      }

      const reorderableRoles = roles.filter((role) => !isAdminRole(role))
      const expectedIds = [...reorderableRoles].map((role) => role.id).sort((a, b) => a - b)
      const incomingIds = [...input.roleIds].sort((a, b) => a - b)

      if (expectedIds.length !== incomingIds.length || expectedIds.some((id, index) => id !== incomingIds[index])) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Role reorder payload must include every non-admin role exactly once",
        })
      }

      await prisma.$transaction([
        ...input.roleIds.map((roleId, index) =>
          prisma.tenant_role.update({
            where: { id: roleId },
            data: { authority_rank: index + 1 },
          }),
        ),
      ])

      logTenantAudit({
        tenantId,
        actorId: String(user.id),
        actorName: user.name || user.email,
        actorRole: deriveActorRole(user),
        action: "role_updated",
        targetType: "role",
        details: {
          reorderedRoleIds: input.roleIds,
        },
      })

      return { success: true }
    }),

  deleteRole: requirePermission(P.ROLES_MANAGE)
    .input(z.object({ roleId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const [actorRole, role] = await Promise.all([
        getActorRole(user.id, tenantId),
        prisma.tenant_role.findFirst({
          where: { id: input.roleId, tenantId },
          select: {
            ...selectTenantRole,
            _count: { select: { users: true } },
          },
        }),
      ])

      if (!role) {
        throw new ORPCError("NOT_FOUND", { message: "Role not found" })
      }

      // Block deletion ONLY for Admin role (at least one must exist)
      if (role.isSystem) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cannot delete the System role."
        })
      }

      assertOutranksRole(actorRole, role, "You can only delete roles below your own rank")

      if (role._count.users > 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cannot delete a role that still has users assigned. Reassign users first.",
        })
      }

      await prisma.tenant_role.delete({ where: { id: input.roleId } })

      logTenantAudit({
        tenantId,
        actorId: String(user.id),
        actorName: user.name || user.email,
        actorRole: deriveActorRole(user),
        action: "role_deleted",
        targetType: "role",
        targetId: role.id,
        details: { name: role.name },
      })

      return { success: true }
    }),

  assignRole: requirePermission(P.ROLES_ASSIGN)
    .input(z.object({
      userId: z.number(),
      roleId: z.number(),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", { message: "User not associated with a tenant" })
      }

      const [actorRole, nextRole, targetUser] = await Promise.all([
        getActorRole(user.id, tenantId),
        prisma.tenant_role.findFirst({
          where: { id: input.roleId, tenantId },
          select: selectTenantRole,
        }),
        prisma.user.findFirst({
          where: { id: input.userId, tenantId },
          select: {
            id: true,
            roleId: true,
            tenantRole: {
              select: {
                id: true,
                name: true,
                authority_rank: true,
                isSystem: true,
              },
            },
          },
        }),
      ])

      if (!nextRole) {
        throw new ORPCError("NOT_FOUND", { message: "Role not found" })
      }

      if (!targetUser) {
        throw new ORPCError("NOT_FOUND", { message: "User not found" })
      }

      if (!targetUser.tenantRole) {
        throw new ORPCError("BAD_REQUEST", { message: "Target user does not currently have a role" })
      }

      assertOutranksRole(actorRole, targetUser.tenantRole, "You can only manage users below your own rank")

      if (isAdminRole(nextRole) && !isAdminRole(actorRole)) {
        throw new ORPCError("FORBIDDEN", {
          message: "Only an admin can assign the Admin role",
        })
      }

      assertOutranksRole(actorRole, nextRole, "You cannot assign a role equal to or above your own rank")

      if (targetUser.roleId === input.roleId) {
        return { success: true }
      }

      const currentRoleIsAdmin = isAdminRole(targetUser.tenantRole)
      if (currentRoleIsAdmin && !isAdminRole(nextRole)) {
        const adminUsers = await prisma.user.count({ where: { roleId: targetUser.tenantRole.id } })
        if (adminUsers <= 1) {
          throw new ORPCError("BAD_REQUEST", {
            message: "At least one user must remain assigned to the Admin role",
          })
        }
      }

      await prisma.user.update({
        where: { id: input.userId },
        data: { roleId: input.roleId },
      })

      logTenantAudit({
        tenantId,
        actorId: String(user.id),
        actorName: user.name || user.email,
        actorRole: deriveActorRole(user),
        action: "role_assigned",
        targetType: "user",
        targetId: input.userId,
        details: {
          oldRole: targetUser.tenantRole.name,
          newRole: nextRole.name,
        },
      })

      return { success: true }
    }),
}
