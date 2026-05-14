-- AlterTable
ALTER TABLE "tenant_role" ADD COLUMN     "perms_documents" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "perms_rubrics" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "permission_registry" (
    "group_name" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "column_name" TEXT NOT NULL,
    "bit_index" INTEGER NOT NULL,
    "permission_title" TEXT NOT NULL,
    "permission_description" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_registry_pkey" PRIMARY KEY ("group_name","permission")
);

-- CreateIndex
CREATE UNIQUE INDEX "permission_registry_column_name_bit_index_key" ON "permission_registry"("column_name", "bit_index");
