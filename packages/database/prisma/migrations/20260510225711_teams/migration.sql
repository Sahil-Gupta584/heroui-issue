-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TenantAuditAction" ADD VALUE 'team_created';
ALTER TYPE "TenantAuditAction" ADD VALUE 'team_updated';
ALTER TYPE "TenantAuditAction" ADD VALUE 'team_deleted';
ALTER TYPE "TenantAuditAction" ADD VALUE 'team_assigned';

-- AlterEnum
ALTER TYPE "TenantAuditTargetType" ADD VALUE 'team';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "teamId" INTEGER;

-- CreateTable
CREATE TABLE "tenant_team" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '000000',
    "defaultRoleId" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_team_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenant_team_tenantId_idx" ON "tenant_team"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_team_tenantId_id_key" ON "tenant_team"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_team_tenantId_name_key" ON "tenant_team"("tenantId", "name");

-- AddForeignKey
ALTER TABLE "tenant_team" ADD CONSTRAINT "tenant_team_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_team" ADD CONSTRAINT "tenant_team_defaultRoleId_fkey" FOREIGN KEY ("defaultRoleId") REFERENCES "tenant_role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "tenant_team"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
