/*
  Warnings:

  - You are about to drop the `data_export` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "DataExportStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- AlterEnum
ALTER TYPE "TenantAuditAction" ADD VALUE 'data_export_requested';

-- AlterTable
ALTER TABLE "account" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "session" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- DropTable
DROP TABLE "data_export";

-- CreateTable
CREATE TABLE "data_export_job" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "duration" INTEGER NOT NULL DEFAULT -1,
    "file_size_bytes" BIGINT,
    "s3_key" TEXT,
    "status" "DataExportStatus" NOT NULL DEFAULT 'pending',
    "error_message" TEXT,

    CONSTRAINT "data_export_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_export_job_tenant_id_idx" ON "data_export_job"("tenant_id");

-- CreateIndex
CREATE INDEX "data_export_job_status_idx" ON "data_export_job"("status");

-- CreateIndex
CREATE INDEX "data_export_job_created_at_idx" ON "data_export_job"("created_at");
