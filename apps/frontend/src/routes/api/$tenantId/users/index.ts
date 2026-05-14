import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { prisma } from '@repo/database/client';
import { logTenantAudit, deriveActorRole } from "@/lib/audit";
import { z } from "zod";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

const updateRoleSchema = z.object({
  userId: z.number(),
  roleId: z.number(),
});

export const Route = createFileRoute("/api/$tenantId/users/")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const tenantId = Number(params.tenantId);
          if (!tenantId) {
            return new Response(JSON.stringify({ error: "User not associated with a tenant" }), { status: 400 });
          }

          const users = await prisma.user.findMany({
            where: {
              tenantId,
            },
            select: {
              id: true,
              name: true,
              email: true,
              createdAt: true,
              tenantRole: { select: { name: true } },
            },
            orderBy: {
              createdAt: 'asc',
            },
          });

          return new Response(JSON.stringify({ users }), { status: 200 });

        } catch (error) {
          console.error("Error fetching users:", error);
          return new Response(JSON.stringify({ error: "Failed to fetch users" }), { status: 500 });
        }
      },

      PATCH: async ({ request }: { request: Request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
          }
          if (!userHasPermission(session.user, P.ORGANISATION_VIEW_AUDIT_LOG)) {
            return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
          }

          const tenantId = session.user.tenant?.id;
          if (!tenantId) {
            return new Response(JSON.stringify({ error: "User not associated with a tenant" }), { status: 400 });
          }

          const body = await request.json();
          const { userId, roleId } = updateRoleSchema.parse(body);

          // Ensure target user belongs to the same tenant
          const target = await prisma.user.findFirst({
            where: { id: userId, tenantId },
            select: { id: true, name: true, email: true },
          });
          if (!target) {
            return new Response(JSON.stringify({ error: "User not found" }), { status: 404 });
          }

          await prisma.user.update({
            where: { id: userId },
            data: { roleId },
          });

          mixpanelServer.track('user_role_changed', userId, {
            user_id: userId,
            new_role_id: roleId,
            inviter_id: session.user.id,
          });

          logTenantAudit({
            tenantId,
            actorId: String(session.user.id),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'user_role_changed',
            targetType: 'user',
            targetId: userId,
            details: { target_name: target.name || target.email, new_role_id: roleId },
          });

          return new Response(JSON.stringify({ success: true }), { status: 200 });
        } catch (error) {
          if (error instanceof z.ZodError) {
            return new Response(JSON.stringify({ error: "Invalid role" }), { status: 400 });
          }
          console.error("Error updating role:", error);
          return new Response(JSON.stringify({ error: "Failed to update role" }), { status: 500 });
        }
      },
    },
  },
});
