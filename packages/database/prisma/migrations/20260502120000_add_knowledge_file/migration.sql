-- CreateEnum
CREATE TYPE "ProcessingStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "KnowledgeSourceType" AS ENUM ('pdf', 'audio', 'video', 'text');

-- CreateTable
CREATE TABLE "knowledge_file" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "source_type" "KnowledgeSourceType" NOT NULL,
    "file_type" TEXT,
    "file_size" INTEGER,
    "status" "ProcessingStatus" NOT NULL DEFAULT 'pending',
    "s3_key" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "knowledge_file_tenant_id_idx" ON "knowledge_file"("tenant_id");

-- AddForeignKey
ALTER TABLE "knowledge_file" ADD CONSTRAINT "knowledge_file_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

