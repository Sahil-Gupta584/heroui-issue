import { z } from "zod"
import { prisma } from "@repo/database/client"
import { requirePermission } from "../middleware"
import { ORPCError } from "@orpc/server"
import { P } from "@/lib/permissions"

export const auditLogsRouter = {
  list: requirePermission(P.ORGANISATION_VIEW_AUDIT_LOG)
    .input(
      z.object({
        page: z.number().min(1).optional().default(1),
        limit: z.number().min(1).max(100).optional().default(50),
        action: z.string().optional(),
        targetType: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      })
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth
      const tenantId = user.tenant?.id
      if (!tenantId) throw new ORPCError("BAD_REQUEST", { message: "No tenant" })

      const skip = (input.page - 1) * input.limit

      const where: Record<string, unknown> = { tenant_id: tenantId, is_visible: true }
      if (input.action) where.action = input.action
      if (input.targetType) where.target_type = input.targetType
      if (input.startDate || input.endDate) {
        const created_at: Record<string, Date> = {}
        if (input.startDate) created_at.gte = new Date(input.startDate)
        if (input.endDate) created_at.lte = new Date(input.endDate)
        where.created_at = created_at
      }

      const [logs, total] = await Promise.all([
        prisma.tenant_audit_log.findMany({
          where,
          orderBy: { created_at: "desc" },
          skip,
          take: input.limit,
        }),
        prisma.tenant_audit_log.count({ where }),
      ])

      const actorIds = [...new Set(logs.map(l => Number(l.actor_id)).filter(id => !isNaN(id)))]
      const actors = actorIds.length
        ? await prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, name: true },
          })
        : []
      const actorMap = new Map(actors.map(a => [String(a.id), a.name]))

      const logsWithActor = logs.map(l => ({
        ...l,
        actor_name: actorMap.get(l.actor_id) ?? null,
      }))

      return { logs: logsWithActor, total, page: input.page, totalPages: Math.ceil(total / input.limit) }
    }),
}
