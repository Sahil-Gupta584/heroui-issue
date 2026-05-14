import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { prisma } from '@repo/database/client';
import { getTranscriptFromS3 } from "@/lib/s3";
import { getCallAnalysis } from "@/lib/dynamodb";
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

export const Route = createFileRoute("/api/$tenantId/calls/$callId/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
          }

          const tenantId = session.user.tenant?.id;
          if (!tenantId) {
            return new Response(JSON.stringify({ error: "User not associated with a tenant" }), { status: 400 });
          }

          // Extract callId from URL path: /api/calls/123
          const segments = new URL(request.url).pathname.split("/").filter(Boolean);
          const callId = parseInt(segments[segments.length - 1]);
          if (isNaN(callId)) {
            return new Response(JSON.stringify({ error: "Invalid call ID" }), { status: 400 });
          }

          const whereClause: { call_id: number; tenant_id: number; agent_id?: number } = {
            call_id: callId,
            tenant_id: tenantId,
          };
          // Agents can only view their own calls
          if (!userHasPermission(session.user, P.CONVERSATIONS_VIEW_ALL_CALLS)) {
            whereClause.agent_id = session.user.id;
          }

          const call = await prisma.call.findFirst({
            where: whereClause,
            select: {
              call_id: true,
              recording_url: true,
              status: true,
              created_at: true,
              agent: { select: { name: true, email: true } },
            },
          });

          if (!call) {
            return new Response(JSON.stringify({ error: "Call not found" }), { status: 404 });
          }

          // Derive transcript key from recording_url: replace last segment with transcript.json
          const transcriptKey = call.recording_url
            ? call.recording_url.replace(/\/[^/]+$/, "/transcript.json")
            : null;

          const [transcript, analysisRow] = await Promise.allSettled([
            transcriptKey ? getTranscriptFromS3(transcriptKey) : Promise.resolve(null),
            getCallAnalysis(tenantId, callId),
          ]);

          return new Response(
            JSON.stringify({
              call,
              transcript: transcript.status === "fulfilled" ? transcript.value : null,
              analysis: analysisRow.status === "fulfilled" ? analysisRow.value : null,
            }),
            { status: 200 }
          );
        } catch (error) {
          console.error("Error fetching call detail:", error);
          return new Response(JSON.stringify({ error: "Failed to fetch call detail" }), { status: 500 });
        }
      },
    },
  },
});
