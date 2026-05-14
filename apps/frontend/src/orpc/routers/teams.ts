import { z } from 'zod'
import { prisma } from '@repo/database/client'
import { authedProcedure, adminProcedure } from '../middleware'
import { ORPCError } from '@orpc/server'
import { hasAdminAccess } from '../helpers'
import { logTenantAudit } from '@/lib/audit'
import type { AuditActorRole, UserRole } from '@prisma/client'

function toAuditRole(role: UserRole | undefined): AuditActorRole {
  if (!role) return 'agent'
  if (role === 'super_admin') return 'super_admin'
  if (role === 'admin') return 'admin'
  if (role === 'supervisor') return 'supervisor'
  return 'agent'
}

const teamCreateSchema = z.object({
  tenantId: z.number(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  color: z.string().regex(/^[0-9A-Fa-f]{6}$/).default('000000'),
  defaultRoleId: z.number().optional(),
})

const teamUpdateSchema = z.object({
  id: z.number(),
  tenantId: z.number(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  color: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(),
  defaultRoleId: z.number().optional().nullable(),
})

export const teamsRouter = {
  list: authedProcedure
    .input(z.object({ tenantId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const teams = await prisma.tenant_team.findMany({
        where: { tenantId: input.tenantId },
        include: {
          defaultRole: {
            select: { id: true, name: true },
          },
          _count: {
            select: { users: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return teams
    }),

  get: authedProcedure
    .input(z.object({ id: z.number(), tenantId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const team = await prisma.tenant_team.findUnique({
        where: {
          id: input.id,
          tenantId: input.tenantId,
        },
        include: {
          defaultRole: {
            select: { id: true, name: true },
          },
          users: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
      })

      if (!team) {
        throw new ORPCError('NOT_FOUND', { message: 'Team not found' })
      }

      return team
    }),

  create: adminProcedure
    .input(teamCreateSchema)
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      // Check if team name already exists
      const existing = await prisma.tenant_team.findUnique({
        where: {
          tenantId_name: {
            tenantId: input.tenantId,
            name: input.name,
          },
        },
      })

      if (existing) {
        throw new ORPCError('CONFLICT', { message: 'Team name already exists' })
      }

      // Validate defaultRoleId if provided
      if (input.defaultRoleId) {
        const role = await prisma.tenant_role.findUnique({
          where: {
            id: input.defaultRoleId,
            tenantId: input.tenantId,
          },
        })
        if (!role) {
          throw new ORPCError('BAD_REQUEST', { message: 'Invalid default role' })
        }
      }

      const team = await prisma.tenant_team.create({
        data: {
          tenantId: input.tenantId,
          name: input.name,
          description: input.description,
          color: input.color,
          defaultRoleId: input.defaultRoleId,
        },
        include: {
          defaultRole: {
            select: { id: true, name: true },
          },
        },
      })

      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(user.id),
        actorName: user.name,
        actorRole: toAuditRole(user.role),
        action: 'team_created',
        targetType: 'team',
        targetId: String(team.id),
        details: { name: team.name },
      })

      return team
    }),

  update: adminProcedure
    .input(teamUpdateSchema)
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const existing = await prisma.tenant_team.findUnique({
        where: {
          id: input.id,
          tenantId: input.tenantId,
        },
      })

      if (!existing) {
        throw new ORPCError('NOT_FOUND', { message: 'Team not found' })
      }

      // Check name uniqueness if name is being changed
      if (input.name && input.name !== existing.name) {
        const duplicate = await prisma.tenant_team.findUnique({
          where: {
            tenantId_name: {
              tenantId: input.tenantId,
              name: input.name,
            },
          },
        })
        if (duplicate) {
          throw new ORPCError('CONFLICT', { message: 'Team name already exists' })
        }
      }

      // Validate defaultRoleId if provided
      if (input.defaultRoleId !== undefined && input.defaultRoleId !== null) {
        const role = await prisma.tenant_role.findUnique({
          where: {
            id: input.defaultRoleId,
            tenantId: input.tenantId,
          },
        })
        if (!role) {
          throw new ORPCError('BAD_REQUEST', { message: 'Invalid default role' })
        }
      }

      const team = await prisma.tenant_team.update({
        where: { id: input.id },
        data: {
          name: input.name,
          description: input.description,
          color: input.color,
          defaultRoleId: input.defaultRoleId,
        },
        include: {
          defaultRole: {
            select: { id: true, name: true },
          },
        },
      })

      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(user.id),
        actorName: user.name,
        actorRole: toAuditRole(user.role),
        action: 'team_updated',
        targetType: 'team',
        targetId: String(team.id),
        details: { name: team.name },
      })

      return team
    }),

  delete: adminProcedure
    .input(z.object({ id: z.number(), tenantId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const team = await prisma.tenant_team.findUnique({
        where: {
          id: input.id,
          tenantId: input.tenantId,
        },
      })

      if (!team) {
        throw new ORPCError('NOT_FOUND', { message: 'Team not found' })
      }

      await prisma.tenant_team.delete({
        where: { id: input.id },
      })

      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(user.id),
        actorName: user.name,
        actorRole: toAuditRole(user.role),
        action: 'team_deleted',
        targetType: 'team',
        targetId: String(team.id),
        details: { name: team.name },
      })

      return { success: true }
    }),

  assignUser: adminProcedure
    .input(z.object({
      teamId: z.number(),
      userId: z.number(),
      tenantId: z.number(),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const team = await prisma.tenant_team.findUnique({
        where: {
          id: input.teamId,
          tenantId: input.tenantId,
        },
        include: { defaultRole: true },
      })

      if (!team) {
        throw new ORPCError('NOT_FOUND', { message: 'Team not found' })
      }

      const targetUser = await prisma.user.findUnique({
        where: {
          id: input.userId,
          tenantId: input.tenantId,
        },
      })

      if (!targetUser) {
        throw new ORPCError('NOT_FOUND', { message: 'User not found' })
      }

      // Update user's team and optionally assign default role
      const updateData: { teamId: number; roleId?: number } = {
        teamId: input.teamId,
      }

      // If user has no role and team has a default role, assign it
      if (!targetUser.roleId && team.defaultRoleId) {
        updateData.roleId = team.defaultRoleId
      }

      const updatedUser = await prisma.user.update({
        where: { id: input.userId },
        data: updateData,
      })

      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(user.id),
        actorName: user.name,
        actorRole: toAuditRole(user.role),
        action: 'team_assigned',
        targetType: 'user',
        targetId: String(targetUser.id),
        details: { teamName: team.name, userName: targetUser.name },
      })

      return updatedUser
    }),

  removeUser: adminProcedure
    .input(z.object({
      userId: z.number(),
      tenantId: z.number(),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', { message: 'No access to this tenant' })
      }

      const targetUser = await prisma.user.findUnique({
        where: {
          id: input.userId,
          tenantId: input.tenantId,
        },
        include: { team: true },
      })

      if (!targetUser) {
        throw new ORPCError('NOT_FOUND', { message: 'User not found' })
      }

      const updatedUser = await prisma.user.update({
        where: { id: input.userId },
        data: { teamId: null },
      })

      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(user.id),
        actorName: user.name,
        actorRole: toAuditRole(user.role),
        action: 'team_assigned',
        targetType: 'user',
        targetId: String(targetUser.id),
        details: {
          teamName: targetUser.team?.name || 'none',
          userName: targetUser.name,
          removed: true,
        },
      })

      return updatedUser
    }),
}
