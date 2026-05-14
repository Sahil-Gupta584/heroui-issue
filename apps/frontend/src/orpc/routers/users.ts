import { z } from "zod";
import { prisma } from '@repo/database/client';
import { authedProcedure, requireAnyPermission, requirePermission } from "../middleware";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { ORPCError } from "@orpc/server";
import { P } from "@/lib/permissions";

export const usersRouter = {
  getUsers: requireAnyPermission(P.ORGANISATION_MANAGE_USERS, P.ROLES_ASSIGN, P.TEAMS_MANAGE)
    .input(z.object({
      tenantId: z.number().optional(),
      roleIds: z.array(z.number()).optional(),
    }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const tenantId = input.tenantId ?? user.tenant?.id;

      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", {
          message: "User not associated with a tenant",
        });
      }

      const where: any = { tenantId };
      if (input.roleIds && input.roleIds.length > 0) {
        where.roleId = { in: input.roleIds };
      }

      const [users, tenant] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            name: true,
            email: true,
            roleId: true,
            teamId: true,
            image: true,
            createdAt: true,
            tenantRole: { select: { id: true, name: true } },
            team: { select: { id: true, name: true, color: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { prefs: true },
        }),
      ]);

      const prefs = (tenant?.prefs as Record<string, unknown>) ?? {};
      const blockedUsers = (prefs.blocked_users as number[]) ?? [];

      return {
        users: users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          roleId: u.roleId,
          roleName: u.tenantRole?.name ?? null,
          teamId: u.teamId,
          teamName: u.team?.name ?? null,
          teamColor: u.team?.color ?? null,
          image: u.image,
          active: !blockedUsers.includes(u.id),
          createdAt: u.createdAt,
        })),
      };
    }),

  toggleUserStatus: requirePermission(P.ORGANISATION_MANAGE_USERS)
    .input(z.object({ userId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth;

      const tenantId = user.tenant?.id;
      if (!tenantId) {
        throw new ORPCError("BAD_REQUEST", {
          message: "User not associated with a tenant",
        });
      }

      // Ensure target user belongs to the same tenant
      const targetUser = await prisma.user.findFirst({
        where: { id: input.userId, tenantId },
        select: { id: true, email: true },
      });

      if (!targetUser) {
        throw new ORPCError("NOT_FOUND", {
          message: "User not found",
        });
      }

      // Cannot block yourself
      if (input.userId === user.id) {
        throw new ORPCError("BAD_REQUEST", {
          message: "You cannot block your own account",
        });
      }

      // Get current tenant prefs
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { prefs: true },
      });

      const prefs = (tenant?.prefs as Record<string, unknown>) ?? {};
      const blockedUsers = (prefs.blocked_users as number[]) ?? [];
      const isBlocked = blockedUsers.includes(input.userId);
      const newStatus = isBlocked; // If currently blocked, new status is active (true)

      // Toggle blocked status
      let newBlockedUsers: number[];
      if (isBlocked) {
        // Unblock: remove from list
        newBlockedUsers = blockedUsers.filter(id => id !== input.userId);
      } else {
        // Block: add to list
        newBlockedUsers = [...blockedUsers, input.userId];
      }

      // Update tenant prefs
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          prefs: {
            ...prefs,
            blocked_users: newBlockedUsers,
          },
        },
      });

      // If blocking, invalidate all sessions
      if (!newStatus) {
        await prisma.session.deleteMany({
          where: { userId: input.userId },
        });
      }

      // Track status change
      mixpanelServer.track(newStatus ? "user_enabled" : "user_disabled", String(input.userId), {
        user_id: input.userId,
        new_status: newStatus ? "active" : "blocked",
        changed_by: user.id,
        tenant_id: tenantId,
      });

      return { success: true, active: newStatus };
    }),

  leaveTeam: authedProcedure
    .input(z.object({ userId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth;

      if (user.id !== input.userId) {
        throw new ORPCError("FORBIDDEN", {
          message: "You can only remove yourself from a team",
        });
      }

      await prisma.user.update({
        where: { id: input.userId },
        data: { tenantId: null },
      });

      mixpanelServer.track("user_left_team", String(input.userId), {
        user_id: input.userId,
        tenant_id: user.tenant?.id,
      });

      return { success: true };
    }),
};
