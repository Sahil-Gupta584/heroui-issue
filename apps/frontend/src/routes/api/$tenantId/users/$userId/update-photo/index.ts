import { createFileRoute } from '@tanstack/react-router'
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/lib/env";
import { logger } from '@/lib/logger';
import { prisma } from '@repo/database/client';
import { getPublicUrl } from "@/lib/s3";

const s3Client = new S3Client({
  region: env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

export const Route = createFileRoute('/api/$tenantId/users/$userId/update-photo/')({
  server: {
    handlers: {
      POST: async ({ request, params, context }) => {
        try {
          const session  = context;
          if (!session?.user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
              status: 401,
            });
          }

          const { userId } = params;
          const userIdNum = Number(userId);
          if (session.user.id !== userIdNum && session.user.role !== 'admin') {
            return new Response(JSON.stringify({ error: "Forbidden" }), {
              status: 403,
            });
          }

          const formData = await request.formData();
          const file = formData.get("file") as File;
          const tenantId = formData.get("tenantId") as string;

          if (!file) {
            return new Response(JSON.stringify({ error: "No file provided" }), {
              status: 400,
            });
          }

          const bucket = env.AWS_S3_PROFILE_IMAGES_BUCKET!;
          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);

          const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const timestamp = Date.now();
          const s3Key = `profileImgs/${tenantId || `default`}/${userId}/${timestamp}-${safeFilename}`;

          const command = new PutObjectCommand({
            Bucket: bucket,
            Key: s3Key,
            Body: buffer,
            ContentType: file.type || "image/jpeg",
          });

          await s3Client.send(command);

          const publicUrl = getPublicUrl(bucket, env.AWS_REGION, s3Key);

          // Update user in database directly with the public URL
          await prisma.user.update({
            where: { id: userIdNum },
            data: { image: publicUrl }
          });

          return new Response(JSON.stringify({ success: true, url: publicUrl }), {
            status: 200,
          });
        } catch (error) {
          logger.error(error, { context: "Failed to upload profile photo" });
          return new Response(
            JSON.stringify({ error: (error as Error).message || "Internal error" }),
            { status: 500 }
          );
        }
      },
    },
  },
});
