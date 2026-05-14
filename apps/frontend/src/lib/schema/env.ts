import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.string().url(),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_REGION: z.string().min(1),
  AWS_SES_SOURCE_EMAIL: z.string().email(),
  AWS_S3_RECORDING_BUCKET: z.string().min(1),
  AWS_S3_SOP_BUCKET: z.string().min(1),
  AWS_SES_REGION: z.string().min(1),
  AWS_S3_PROFILE_IMAGES_BUCKET: z.string().min(1),
  AWS_DYNAMODB_TABLE: z.string().min(1),
  AWS_DYNAMODB_CALLS_TABLE: z.string().min(1),
  LAMBDA_ENDPOINT: z.string().min(1),
  LAMBDA_API_KEY: z.string().min(1),
  SENTRY_DSN: z.string().url(),
  VITE_MIXPANEL_SECRET: z.string().optional(),
  BEDROCK_MODEL_ID: z.string().min(1).default('us.anthropic.claude-sonnet-4-20250514'),
});