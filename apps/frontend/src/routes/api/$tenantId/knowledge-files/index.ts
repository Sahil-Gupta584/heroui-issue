import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { logTenantAudit, deriveActorRole } from "@/lib/audit";
import { listKnowledgeFiles, deleteKnowledgeFile, moveKnowledgeFile } from "@/lib/s3";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

export const Route = createFileRoute("/api/$tenantId/knowledge-files/")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
          }
          if (!userHasPermission(session.user as any, P.DOCUMENTS_VIEW)) {
            return new Response(JSON.stringify({ error: "You don't have permission to view documents" }), { status: 403 });
          }
          const tenantId = Number(params.tenantId);
          const files = await listKnowledgeFiles(tenantId);
          return new Response(JSON.stringify({ files }), { status: 200 });
        } catch (error) {
          console.error("Error fetching knowledge files:", error);
          return new Response(JSON.stringify({ error: "Failed to fetch knowledge files" }), { status: 500 });
        }
      },
      DELETE: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
          }
          if (!userHasPermission(session.user as any, P.DOCUMENTS_MANAGE)) {
            return new Response(JSON.stringify({ error: "You don't have permission to delete documents" }), { status: 403 });
          }
          const url = new URL(request.url);
          const key = url.searchParams.get('key');
          if (!key) return new Response(JSON.stringify({ error: 'Missing key' }), { status: 400 });
          await deleteKnowledgeFile(key);
          mixpanelServer.track('knowledge_deleted', session.user.id, {
            knowledge_id: key,
            name: key,
          });
          logTenantAudit({
            tenantId: session.user.tenant!.id,
            actorId: String(session.user.id),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'knowledge_file_deleted',
            targetType: 'knowledge_file',
            targetId: key,
            details: { target_name: key.split('/').pop(), key },
          });
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        } catch (error) {
          console.error("Error deleting knowledge file:", error);
          return new Response(JSON.stringify({ error: "Failed to delete file" }), { status: 500 });
        }
      },
      PATCH: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
          }
          if (!userHasPermission(session.user as any, P.DOCUMENTS_MANAGE)) {
            return new Response(JSON.stringify({ error: "You don't have permission to manage documents" }), { status: 403 });
          }
          const { key, category } = await request.json() as { key: string; category: 'sop' | 'kb' };
          if (!key || !category) return new Response(JSON.stringify({ error: 'Missing key or category' }), { status: 400 });
          const newKey = await moveKnowledgeFile(key, category);
          logTenantAudit({
            tenantId: session.user.tenant!.id,
            actorId: String(session.user.id),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'knowledge_file_moved',
            targetType: 'knowledge_file',
            targetId: key,
            details: { target_name: key.split('/').pop(), category },
          });
          return new Response(JSON.stringify({ success: true, newKey }), { status: 200 });
        } catch (error) {
          console.error("Error moving knowledge file:", error);
          return new Response(JSON.stringify({ error: "Failed to move file" }), { status: 500 });
        }
      },
    },
  },
});
