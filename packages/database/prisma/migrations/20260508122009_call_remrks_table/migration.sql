-- CreateTable
CREATE TABLE "call_comment" (
    "comment_id" SERIAL NOT NULL,
    "call_id" INTEGER NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "author_id" INTEGER,
    "author_name" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "edited" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_comment_pkey" PRIMARY KEY ("comment_id")
);

-- CreateIndex
CREATE INDEX "call_comment_call_id_created_at_idx" ON "call_comment"("call_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "call_comment_tenant_id_idx" ON "call_comment"("tenant_id");

-- AddForeignKey
ALTER TABLE "call_comment" ADD CONSTRAINT "call_comment_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "call"("call_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_comment" ADD CONSTRAINT "call_comment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_comment" ADD CONSTRAINT "call_comment_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
