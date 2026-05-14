/**
 * data-export.ts — oRPC router for DPDPA data export workflow (DSAR).
 *
 * Endpoints:
 *   requestDataExport     — create a data_export_job and invoke Lambda worker
 *   getExportStatus       — fetch recent export jobs for a tenant
 */

import { z } from "zod";
import { prisma } from '@repo/database/client';
import { requirePermission } from "../middleware";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { ORPCError } from "@orpc/server";
import { env } from "@/lib/env";
import { P } from "@/lib/permissions";

// AWS Lambda invocation via API Gateway endpoint
const invokeDataExportLambda = async (jobId: number, tenantId: number) => {
  const lambdaEndpoint = env.LAMBDA_ENDPOINT + "/data-export";

  const response = await fetch(lambdaEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ job_id: jobId, tenant_id: tenantId }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Lambda invocation failed: ${response.status} ${errorText}`);
  }

  return response.json();
};

export const dataExportRouter = {
  requestDataExport: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(z.object({ tenantId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const { tenantId } = input;

      // Rate limiting: check if there's a recent successful export within 24 hours
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recentExport = await prisma.data_export_job.findFirst({
        where: {
          tenant_id: tenantId,
          status: "completed",
          created_at: {
            gte: oneDayAgo,
          },
        },
        orderBy: { created_at: "desc" },
      });

      if (recentExport) {
        throw new ORPCError("TOO_MANY_REQUESTS", {
          message: "Export rate limit: one export per 24 hours. Please try again later.",
        });
      }

      // Create export job record
      const job = await prisma.data_export_job.create({
        data: {
          tenant_id: tenantId,
          status: "pending",
        },
      });

      // Audit log
      await prisma.tenant_audit_log.create({
        data: {
          action: "data_export_requested",
          actor_id: user.id.toString(),
          actor_role: "admin",
          target_type: "audit_log",
          tenant_id: tenantId,
          details: { job_id: job.id },
        },
      });

      // Mixpanel event
      mixpanelServer.track("data_export_requested", String(user.id), {
        tenant_id: tenantId,
        job_id: job.id,
      });

      // Invoke Lambda asynchronously (fire and forget)
      try {
        await invokeDataExportLambda(job.id, tenantId);
      } catch (err) {
        console.error("[data-export] Failed to invoke Lambda:", err);

        // Mark job as failed
        await prisma.data_export_job.update({
          where: { id: job.id },
          data: {
            status: "failed",
            error_message: err instanceof Error ? err.message : "Lambda invocation failed",
          },
        });

        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to start export process. Please try again.",
        });
      }

      return {
        success: true,
        jobId: job.id,
        message: "Export started. You will receive an email with a download link when ready.",
      };
    }),

  /**
   * Fetch recent export jobs for a tenant.
   */
  getExportStatus: requirePermission(P.ORGANISATION_MANAGE_SETTINGS)
    .input(z.object({ tenantId: z.number() }))
    .handler(async ({ input }) => {
      const { tenantId } = input;

      const jobs = await prisma.data_export_job.findMany({
        where: { tenant_id: tenantId },
        orderBy: { created_at: "desc" },
        take: 5,
      });

      return { jobs };
    }),
};
