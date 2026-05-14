import { prisma } from '@repo/database/client'
import type { AuditActorRole, TenantAuditAction, TenantAuditTargetType } from '@repo/database/client'

export function deriveActorRole(user: { isSuperAdmin?: boolean; roleName?: string | null }): AuditActorRole {
  if (user.isSuperAdmin) return 'super_admin'
  const name = user.roleName?.toLowerCase()
  if (name === 'admin') return 'admin'
  if (name === 'supervisor') return 'supervisor'
  return 'agent'
}

export interface TenantAuditParams {
  tenantId: number
  actorId: string
  actorName?: string
  actorRole: AuditActorRole
  action: TenantAuditAction
  targetType: TenantAuditTargetType
  targetId?: string | number
  details?: Record<string, unknown>
  ipAddress?: string
  isVisible?: boolean
}

export function logTenantAudit(params: TenantAuditParams): void {
  const details = { ...params.details }
  if (params.actorName) details.actor_name = params.actorName

  prisma.tenant_audit_log
    .create({
      data: {
        tenant_id: params.tenantId,
        actor_id: params.actorId,
        actor_role: params.actorRole,
        action: params.action,
        target_type: params.targetType,
        target_id: params.targetId != null ? String(params.targetId) : undefined,
        details: Object.keys(details).length > 0 ? (details as any) : undefined,
        ip_address: params.ipAddress,
        is_visible: params.isVisible ?? true,
      },
    })
    .catch((err) => console.error('[audit] failed to write tenant log:', err))
}
