-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TenantAuditAction" ADD VALUE 'role_created';
ALTER TYPE "TenantAuditAction" ADD VALUE 'role_updated';
ALTER TYPE "TenantAuditAction" ADD VALUE 'role_deleted';
ALTER TYPE "TenantAuditAction" ADD VALUE 'role_assigned';

-- AlterEnum
ALTER TYPE "TenantAuditTargetType" ADD VALUE 'role';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "roleId" INTEGER;

-- CreateTable
CREATE TABLE "tenant_role" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "perms_conversations" BIGINT NOT NULL DEFAULT 0,
    "perms_organisation" BIGINT NOT NULL DEFAULT 0,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_role_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenant_role_tenantId_idx" ON "tenant_role"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_role_tenantId_name_key" ON "tenant_role"("tenantId", "name");

-- AddForeignKey
ALTER TABLE "tenant_role" ADD CONSTRAINT "tenant_role_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "tenant_role"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
