import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { prisma } from '@repo/database/client';
import { z } from "zod";
import { mixpanelServer } from "@/lib/mixpanel-server";

const VALID_ROLES = ['admin', 'supervisor', 'agent'] as const;
const updateRoleSchema = z.object({
  userId: z.number(),
  role: z.enum(VALID_ROLES),
});

export const Route = createFileRoute("/api/users/")({
  server: {
    handlers: {
      GET: async ({ context, request }) => {
        try {

          const url = new URL(request.url);
          const tenantId = url.searchParams.get("tenantId") || context.user.tenant.id;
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
              role: true,
              image: true,
              createdAt: true,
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
          if (session.user.role !== 'admin') {
            return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
          }

          const tenantId = session.user.tenant?.id;
          if (!tenantId) {
            return new Response(JSON.stringify({ error: "User not associated with a tenant" }), { status: 400 });
          }

          const body = await request.json();
          const { userId, role } = updateRoleSchema.parse(body);

          // Ensure target user belongs to the same tenant
          const target = await prisma.user.findFirst({
            where: { id: userId, tenantId },
            select: { id: true },
          });
          if (!target) {
            return new Response(JSON.stringify({ error: "User not found" }), { status: 404 });
          }

          await prisma.user.update({
            where: { id: userId },
            data: { role },
          });

          mixpanelServer.track('user_role_changed', userId, {
            user_id: userId,
            new_role: role,
            inviter_id: session.user.id,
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
