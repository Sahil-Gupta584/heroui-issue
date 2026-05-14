/**
 * deletion.ts — oRPC router for DPDPA data deletion workflow.
 *
 * Endpoints:
 *   requestDeletion     — create a pending deletion_request (starts 30-day grace)
 *   cancelDeletion      — cancel a pending deletion_request within grace period
 *   getDeletionStatus   — fetch current deletion_request state for a tenant
 */

import { z } from "zod";
import { prisma } from '@repo/database/client';
import { requirePermission } from "../middleware";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { ORPCError } from "@orpc/server";
import { sendDeletionRequestedEmail } from "@/lib/email/deletion-emails";
import { env } from "@/lib/env";
import { P } from "@/lib/permissions";


export const deletionRouter = {
  /**
   * Request data deletion (tenant or user scope).
   * Creates a deletion_request with a 30-day grace period and logs the event.
   */
  requestDeletion: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(
      z.object({
        tenantId: z.number(),
        confirmationName: z.string().min(1),
      }),
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const { confirmationName, tenantId } = input

      // Verify confirmation name matches tenant name
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true },
      });
      if (!tenant) {
        throw new ORPCError("NOT_FOUND", {
          message: "Tenant not found",
        });
      }

      if (
        confirmationName.trim().toLowerCase() !==
        tenant.name.trim().toLowerCase()
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Confirmation name does not match tenant name. Please type the exact organisation name.",
        });
      }

      // Prevent duplicate active requests
      const existing = await prisma.deletion_request.findFirst({
        where: {
          tenant_id: tenantId,
        },
      });
      if (existing?.status === 'pending') {
        throw new ORPCError("CONFLICT", {
          message: "A deletion request already exists.",
        });
      }
      let request;
      if (existing?.id) {

        request = await prisma.deletion_request.update({
          where: { id: existing.id },
          data: {
            status: "pending",
          },
        });
      } else {

        request = await prisma.deletion_request.create({
          data: {
            status: "pending",
            tenant_id: tenantId,
            requested_by: user.id,
          },
        });
      }

      // Audit log
      await prisma.tenant_audit_log.create({
        data: {
          action: 'tenant_deletion_request',
          actor_id: context.auth.user.id.toString(),
          actor_role: 'admin',
          target_type: 'audit_log',
          tenant_id: tenantId,
        },
      });

      // Mixpanel event
      mixpanelServer.track("data_deletion_requested", String(user.id), {
        tenant_id: tenantId,
        deletion_request_id: request.id,
      });

      // Email all admins — best-effort, don't fail the request if email fails
      try {
        const admins = await prisma.user.findMany({
          where: { tenantId, tenantRole: { name: 'Admin', isSystem: true } },
          select: { email: true },
        });
        const deadline = new Date(request.createdAt);
        deadline.setDate(deadline.getDate() + 30);
        await sendDeletionRequestedEmail({
          adminEmails: admins.map(a => a.email),
          tenantName: tenant.name,
          requestedByEmail: user.email,
          deletionDeadline: deadline,
          cancelUrl: `${env.BETTER_AUTH_URL}/dashboard/settings#data-deletion`,
        });
      } catch (err) {
        console.error('[deletion] Failed to send deletion request email:', err);
      }

      return {
        success: true,
        deletionRequestId: request.id,
      };
    }),

  /**
   * Cancel a pending deletion request within the 30-day grace period.
   */
  cancelDeletion: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(
      z.object({
        tenantId: z.number(),
        deletionRequestId: z.number(),
        reason: z.string().optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const { deletionRequestId, tenantId } = input

      const request = await prisma.deletion_request.findUnique({
        where: { id: deletionRequestId },
      });

      if (!request) {
        throw new ORPCError("NOT_FOUND", {
          message: "Deletion request not found",
        });
      }

      if (request.tenant_id !== tenantId) {
        throw new ORPCError("FORBIDDEN", {
          message: "Deletion request does not belong to this tenant",
        });
      }

      if (request.status !== "pending") {
        throw new ORPCError("BAD_REQUEST", {
          message: `Cannot cancel a deletion request with status '${request.status}'`,
        });
      }

      if (new Date() >= request.createdAt) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Grace period has elapsed — the deletion request can no longer be cancelled.",
        });
      }

      await prisma.deletion_request.update({
        where: { id: deletionRequestId },
        data: {
          status: "cancelled",
          cancelled_at: new Date(),
        },
      });

      // Audit log
      await prisma.tenant_audit_log.create({
        data: {
          action: 'cancel_tenant_deletion_request',
          actor_id: context.auth.user.id.toString(),
          actor_role: 'admin',
          target_type: 'audit_log',
          tenant_id: tenantId
        },
      });

      mixpanelServer.track("data_deletion_cancelled", String(user.id), {
        tenant_id: tenantId,
        deletion_request_id: request.id,
      });

      return { success: true };
    }),

  /**
   * Fetch the current deletion request status for a tenant (most recent active one).
   */
  getDeletionStatus: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(z.object({ tenantId: z.number() }))
    .handler(async ({ input }) => {
      const { tenantId } = input

      const request = await prisma.deletion_request.findFirst({
        where: {
          tenant_id: tenantId,
        },
      });

      return { request: request ?? null };
    }),
};
