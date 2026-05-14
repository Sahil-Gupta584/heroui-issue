import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { logTenantAudit, deriveActorRole } from "@/lib/audit";
import { uploadFileToS3 } from "@/lib/s3";
import { KbCategoryZod } from "@/lib/enums";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

export const Route = createFileRoute("/api/upload/sop/")({
  server: {
    handlers: {
      POST: async (ctx) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
              status: 401,
            });
          }

          const user = session.user as any;
          if (!userHasPermission(user, P.DOCUMENTS_MANAGE)) {
            return new Response(
              JSON.stringify({ error: "You don't have permission to upload documents" }),
              { status: 403 },
            );
          }

          const tenantId = session.user.tenant?.id;

          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: "User not associated with a tenant" }),
              { status: 400 },
            );
          }

          const formData = await ctx.request.formData();
          const file = formData.get("file");
          const categoryEntry = formData.get("category");

          if (!(file instanceof File)) {
            return new Response(JSON.stringify({ error: "No file provided" }), {
              status: 400,
            });
          }

          const category =
            categoryEntry == null || categoryEntry === ""
              ? "kb"
              : KbCategoryZod.parse(categoryEntry);

          const result = await uploadFileToS3({
            bucket: "sop",
            file,
            tenantId,
            category,
          });

          if (!result.success || !result.url) {
            throw new Error(result.message || "Failed to upload file");
          }

          mixpanelServer.track('knowledge_added', session.user.id, {
            knowledge_id: result.url,
            source_type: 'file',
            name: file.name,
          });

          logTenantAudit({
            tenantId,
            actorId: String(session.user.id),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'knowledge_file_uploaded',
            targetType: 'knowledge_file',
            targetId: result.url.split('.amazonaws.com/')[1],
            details: { target_name: file.name, category, size: file.size },
          });

          return new Response(
            JSON.stringify({
              success: true,
              s3Key: result.url.split(".amazonaws.com/")[1],
              url: result.url,
              filename: file.name,
              size: file.size,
            }),
            { status: 200 },
          );

        } catch (error) {
          console.error("Error uploading file:", error);
          const isValidationError =
            error instanceof Error &&
            error.name === "ZodError";

          return new Response(
            JSON.stringify({
              error:
                error instanceof Error
                  ? error.message
                  : "Failed to upload file",
            }),
            { status: isValidationError ? 400 : 500 },
          );
        }
      },
    },
  },
});
