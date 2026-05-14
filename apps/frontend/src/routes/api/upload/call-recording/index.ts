import { createFileRoute } from "@tanstack/react-router";
import { getSession } from "@/lib/auth-server";
import { logTenantAudit, deriveActorRole } from "@/lib/audit";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { convertMp4ToMp3 } from "@/lib/ffmpeg";
import {
  validateFileSize,
  MAX_FILE_SIZE_BYTES,
} from "@/lib/audio-utils";
import { prisma } from '@repo/database/client';
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

export const Route = createFileRoute("/api/upload/call-recording/")({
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
          const canUploadOwn = userHasPermission(user, P.CONVERSATIONS_UPLOAD_OWN_CALLS);
          const canUploadAll = userHasPermission(user, P.CONVERSATIONS_UPLOAD_ALL_CALLS);

          if (!canUploadOwn && !canUploadAll) {
            return new Response(
              JSON.stringify({ error: "You don't have permission to upload recordings" }),
              { status: 403 },
            );
          }

          const tenantId = session.user.tenant?.id;
          const userId = session.user.id;

          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: "User not associated with a tenant" }),
              { status: 400 },
            );
          }

          // Block uploads when tenant has a pending deletion request
          const pendingDeletion = await prisma.deletion_request.findFirst({
            where: { tenant_id: tenantId, status: "pending" },
            select: { id: true },
          });
          if (pendingDeletion) {
            return new Response(
              JSON.stringify({ error: "Uploads are disabled — this account is scheduled for deletion." }),
              { status: 403 },
            );
          }

          const formData = await ctx.request.formData();
          const file = formData.get("file") as File | null;
          const agentId = formData.get("agentId") as string | null;

          if (!file) {
            return new Response(JSON.stringify({ error: "No file provided" }), {
              status: 400,
            });
          }

          if (!agentId) {
            return new Response(JSON.stringify({ error: "agentId is required" }), {
              status: 400,
            });
          }

          // Check if user can only upload own recordings
          if (canUploadOwn && !canUploadAll && agentId !== String(userId)) {
            return new Response(
              JSON.stringify({ error: "You can only upload recordings for yourself" }),
              { status: 403 },
            );
          }

          // Validate file size
          const sizeValidation = validateFileSize(file.size, MAX_FILE_SIZE_BYTES);
          if (!sizeValidation.valid) {
            return new Response(JSON.stringify({ error: sizeValidation.error }), {
              status: 400,
            });
          }

          let fileBuffer = await file.arrayBuffer();
          let finalFilename = file.name;
          let contentType = file.type;

          if (file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4")) {
            try {
              const buffer = Buffer.from(fileBuffer);
              const mp3Buffer = await convertMp4ToMp3(buffer);
              //  @ts-expect-error - Buffer type is not recognized in this context, but it works at runtime
              fileBuffer = mp3Buffer;
              finalFilename = file.name.replace(/\.mp4$/i, ".mp3");
              contentType = "audio/mpeg";
            } catch (error) {
              logger.error(error, { context: "MP4 to MP3 conversion failed" });
              return new Response(JSON.stringify({ error: "Failed to convert MP4 to MP3" }), {
                status: 500,
              });
            }
          } else if (file.type !== "audio/mpeg" && !file.name.toLowerCase().endsWith(".mp3")) {
            return new Response(JSON.stringify({ error: "Only MP3 and MP4 files are accepted" }), {
              status: 400,
            });
          }

          const lambdaEndpoint = env.LAMBDA_ENDPOINT + "/recording-upload-url";

          const presignedResponse = await fetch(lambdaEndpoint, {
            method: "POST",
            headers: {
              "X-API-Key": env.LAMBDA_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              tenant_id: tenantId,
              agent_id: agentId,
              creator_id: userId,
            }),
          });

          if (!presignedResponse.ok) {
            const errorData = await presignedResponse.text();
            console.error({ errorData });

            throw new Error(
              `Failed to get presigned URL from Lambda: ${presignedResponse.status} - ${errorData}`,
            );
          }

          const presignedData = await presignedResponse.json();
          const uploadUrl = presignedData.upload_url;
          const s3Key = presignedData.s3_key;
          const callId = presignedData.call_id;

          if (!uploadUrl) {
            throw new Error("No upload_url returned from Lambda");
          }
          if (!s3Key || callId == null) {
            throw new Error("Lambda response missing s3_key or call_id");
          }

          // Step 2: Upload file to S3 using the presigned URL
          const s3UploadResponse = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": contentType,
            },
            body: fileBuffer,
          });

          if (!s3UploadResponse.ok) {
            throw new Error(
              `Failed to upload to S3: ${s3UploadResponse.status}`,
            );
          }

          logTenantAudit({
            tenantId,
            actorId: String(userId),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'call_uploaded',
            targetType: 'call',
            targetId: callId,
            details: { target_name: finalFilename, agentId },
          });

          return new Response(
            JSON.stringify({
              success: true,
              s3Key,
              callId,
              filename: finalFilename,
              size: file.size,
            }),
            { status: 200 },
          );

        } catch (error) {
          logger.error(error, {
            context: "Recording Upload",
            tags: { endpoint: "/api/upload/call-recording" }
          });

          return new Response(
            JSON.stringify({
              error: error instanceof Error ? error.message : "Failed to upload file",
            }),
            { status: 500 },
          );
        }
      },
    },
  },
});
