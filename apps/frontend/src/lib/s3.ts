import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand, CopyObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { TKbCategoryZod } from "./enums";
import { env } from "./env";
import { prisma } from '@repo/database/client';

const s3Client = new S3Client({
  region: env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

export type GeneratePresignedUrlParams = {
  tenantId: string;
  filename: string;
  contentType: string;
  type: "sop" | "calls";
  expiresInSeconds?: number; // default 300 (5 minutes)
};

/**
 * Helper to construct the public URL for an S3 object after upload.
 * Note: This assumes the bucket is publicly accessible or you'll need signed GET URLs.
 */
export function getPublicUrl(
  bucket: string,
  region: string,
  key: string,
): string {
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
}

type UploadBucket = "sop" | "calls";

interface UploadFileToS3Params {
  bucket: UploadBucket;
  file: File;
  tenantId: number | string;
  category?: TKbCategoryZod;
}

export async function uploadFileToS3({
  bucket,
  file,
  tenantId,
  category,
}: UploadFileToS3Params) {
  try {
    if (bucket === "sop" && !category) {
      throw new Error("Document category is required for knowledge uploads");
    }

    const actualBucket =
      bucket === "sop" ? env.AWS_S3_SOP_BUCKET : env.AWS_S3_RECORDING_BUCKET;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const timestamp = Date.now();
    const s3Key =
      bucket === "calls"
        ? `${tenantId}/${timestamp}-${safeFilename}`
        : `${tenantId}/${category}/${timestamp}-${safeFilename}`;

    const command = new PutObjectCommand({
      Bucket: actualBucket,
      Key: s3Key,
      Body: buffer,
      ContentType: file.type || "application/octet-stream",
      Metadata: {
        fileType: file.type || "application/octet-stream",
        processingStatus: "pending",
      },
    });
    await s3Client.send(command);

    const url = getPublicUrl(actualBucket, env.AWS_REGION || "us-east-1", s3Key);
    return { success: true, url };
  } catch (error) {
    console.error("Failed to upload file", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Internal error occurred",
    };
  }
}

export async function getSignedProfilePhotoUrl(key: string): Promise<string> {
  const bucket = env.AWS_S3_PROFILE_IMAGES_BUCKET!;
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return await getSignedUrl(s3Client, command, { expiresIn: 3600 });
}

export interface S3FileObject {
  key: string;
  size: number;
  lastModified: Date;
  url: string;
  metadata?: {
    fileType: string;
    processingStatus: string;
  };
}


export async function listKnowledgeFiles(tenantId: number | string) {
  const bucket = env.AWS_S3_SOP_BUCKET!;

  const kbCommand = new ListObjectsV2Command({
    Bucket: bucket,
    Prefix: `${tenantId}/kb/`,
  });
  const kbResponse = await s3Client.send(kbCommand);

  const sopCommand = new ListObjectsV2Command({
    Bucket: bucket,
    Prefix: `${tenantId}/sop/`,
  });
  const sopResponse = await s3Client.send(sopCommand);
  
  const contents = [...(kbResponse.Contents || []), ...(sopResponse.Contents || [])];
  
  const files = await Promise.all(
    (contents).map(async (item) => {
      const key = item.Key || "";

      const headCommand = new HeadObjectCommand({ Bucket: bucket, Key: key });
      let fileType = "unknown"
      let processingStatus = "unknown"
      try {
        const headResponse = await s3Client.send(headCommand);
        fileType = headResponse.ContentType?.split("/")[1] || fileType;
        processingStatus = headResponse.Metadata?.processingStatus || processingStatus;
      } catch {
        console.error(`Failed to fetch metadata for ${key}, defaulting to unknown`);
      }

      const url = await getSignedUrl(
        s3Client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 3600 },
      );
      const [tenantId, category, name] = key.split("/");
      const tenant = await prisma.tenant.findUnique({ where: { id: Number(tenantId) } });
      return {
        id: key,
        name,
        category,
        tenant: {
          id: tenant?.id,
          name: tenant?.name,
        },
        fileType,
        processingStatus,
        size: item.Size || 0,
        lastModified: item.LastModified || new Date(),
        url,
      };
    }),
  );
  return files;
}

export async function getTranscriptFromS3(key: string): Promise<{ diarized?: boolean; entries: { speaker_id?: string; start: number; end: number; transcript: string }[] }> {
  const command = new GetObjectCommand({
    Bucket: env.AWS_S3_RECORDING_BUCKET!,
    Key: key,
  });
  const response = await s3Client.send(command);
  const body = await response.Body?.transformToString();
  const parsed = JSON.parse(body || '{"entries":[]}');
  // Normalize Sarvam AI field names (start_time_seconds / end_time_seconds) to start / end
  parsed.entries = (parsed.entries ?? []).map((e: Record<string, unknown>) => ({
    ...e,
    start: e.start ?? e.start_time_seconds ?? 0,
    end: e.end ?? e.end_time_seconds ?? 0,
  }));
  return parsed;
}

export async function deleteKnowledgeFile(key: string): Promise<void> {
  const bucket = env.AWS_S3_SOP_BUCKET!;
  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

// key format: {tenantId}/{category}/{filename} — moves file to new category
export async function moveKnowledgeFile(key: string, newCategory: 'sop' | 'kb'): Promise<string> {
  const bucket = env.AWS_S3_SOP_BUCKET!;
  const parts = key.split('/');
  parts[1] = newCategory;
  const newKey = parts.join('/');
  await s3Client.send(new CopyObjectCommand({
    Bucket: bucket,
    CopySource: `${bucket}/${key}`,
    Key: newKey,
  }));
  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return newKey;
}
