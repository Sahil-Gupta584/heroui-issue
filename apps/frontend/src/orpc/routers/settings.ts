import { z } from 'zod'
import { prisma } from '@repo/database/client'
import { logTenantAudit, deriveActorRole } from '@/lib/audit'
import { requirePermission } from '../middleware'
import { ORPCError } from '@orpc/server'
import { P } from '@/lib/permissions'

export const settingsRouter = {
  updateTenantSettings: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(z.object({
      tenantId: z.number(),
      pii_masking: z.boolean().optional(),
      email_alerts: z.boolean().optional()
    }))
    .handler(async ({ input, context }) => {
      const updateData: any = {}
      if (input.pii_masking !== undefined) {
        updateData.pii_masking = input.pii_masking
      }

      // Handle email_alerts in prefs JSON field
      if (input.email_alerts !== undefined) {
        const tenant = await prisma.tenant.findUnique({
          where: { id: input.tenantId },
          select: { prefs: true }
        })
        const prefs = (tenant?.prefs as any) || {}
        updateData.prefs = { ...prefs, email_alerts: input.email_alerts }
      }

      await prisma.tenant.update({
        where: { id: input.tenantId },
        data: updateData
      })

      if (input.pii_masking !== undefined) {
        logTenantAudit({
          tenantId: input.tenantId,
          actorId: String(context.auth.user.id),
          actorName: context.auth.user.name || context.auth.user.email,
          actorRole: deriveActorRole(context.auth.user),
          action: 'settings_updated',
          targetType: 'tenant',
          targetId: input.tenantId,
          details: { preference: 'pii_masking', value: input.pii_masking },
        })
      }

      if (input.email_alerts !== undefined) {
        logTenantAudit({
          tenantId: input.tenantId,
          actorId: String(context.auth.user.id),
          actorName: context.auth.user.name || context.auth.user.email,
          actorRole: deriveActorRole(context.auth.user),
          action: 'settings_updated',
          targetType: 'tenant',
          targetId: input.tenantId,
          details: { preference: 'email_alerts', value: input.email_alerts },
        })
      }

      return { success: true }
    }),

  getTenantSettings: requirePermission(P.ORGANISATION_VIEW_AUDIT_LOG)
    .input(z.object({
      tenantId: z.number()
    }))
    .handler(async ({ input }) => {
      const tenant = await prisma.tenant.findUnique({
        where: { id: input.tenantId },
        select: {
          pii_masking: true,
          prefs: true
        }
      })

      if (!tenant) {
        throw new ORPCError('NOT_FOUND',{
          message: 'Tenant not found',
        })
      }

      const prefs = (tenant.prefs as any) || {}
      return {
        pii_masking: tenant.pii_masking,
        email_alerts: prefs.email_alerts ?? false
      }
    })
}
