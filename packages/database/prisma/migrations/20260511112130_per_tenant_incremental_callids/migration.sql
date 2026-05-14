/*
  Warnings:

  - The primary key for the `call` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- DropForeignKey
ALTER TABLE "call_comment" DROP CONSTRAINT "call_comment_call_id_fkey";

-- DropIndex
DROP INDEX "call_comment_call_id_created_at_idx";

-- AlterTable
ALTER TABLE "call" DROP CONSTRAINT "call_pkey",
ALTER COLUMN "call_id" DROP DEFAULT,
ADD CONSTRAINT "call_pkey" PRIMARY KEY ("tenant_id", "call_id");
DROP SEQUENCE "call_call_id_seq";

-- CreateIndex
CREATE INDEX "call_tenant_id_call_id_idx" ON "call"("tenant_id", "call_id" DESC);

-- CreateIndex
CREATE INDEX "call_timestamp_idx" ON "call"("timestamp" DESC);

-- CreateIndex
CREATE INDEX "call_comment_tenant_id_call_id_created_at_idx" ON "call_comment"("tenant_id", "call_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "call_comment" ADD CONSTRAINT "call_comment_tenant_id_call_id_fkey" FOREIGN KEY ("tenant_id", "call_id") REFERENCES "call"("tenant_id", "call_id") ON DELETE CASCADE ON UPDATE CASCADE;
