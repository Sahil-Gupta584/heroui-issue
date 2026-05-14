-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'supervisor', 'agent', 'super_admin');

-- CreateEnum
CREATE TYPE "AuditActorRole" AS ENUM ('super_admin', 'admin', 'supervisor', 'agent', 'system');

-- CreateEnum
CREATE TYPE "TenantAuditAction" AS ENUM ('user_created', 'user_updated', 'user_deleted', 'user_role_changed', 'call_uploaded', 'call_deleted', 'rule_created', 'rule_updated', 'rule_toggled', 'rule_deleted', 'knowledge_file_uploaded', 'knowledge_file_deleted', 'knowledge_file_moved', 'settings_updated', 'credits_consumed', 'credits_refunded', 'credits_added', 'credits_adjusted', 'audit_log_exported', 'tenant_deletion_request', 'cancel_tenant_deletion_request', 'tenant_deletion_executed', 'tenant_deletion_failed');

-- CreateEnum
CREATE TYPE "TenantAuditTargetType" AS ENUM ('user', 'call', 'rule', 'knowledge_file', 'tenant', 'audit_log');

-- CreateEnum
CREATE TYPE "CallSource" AS ENUM ('google_meet', 'manual', 'teams', 'exotel', 'zoom');

-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('pending', 'processing', 'retry', 'completed', 'failed', 'upload_expired');

-- CreateEnum
CREATE TYPE "PrimaryUseCase" AS ENUM ('sales', 'customer_support', 'operational_calls', 'all_of_the_above');

-- CreateEnum
CREATE TYPE "Industry" AS ENUM ('technology_software', 'e_commerce_retail', 'finance', 'healthcare', 'education', 'real_estate', 'telecommunication', 'manufacturing', 'professional_services', 'others');

-- CreateEnum
CREATE TYPE "CreditTransactionType" AS ENUM ('deduction', 'top_up', 'refund', 'adjustment');

-- CreateEnum
CREATE TYPE "DeletionScope" AS ENUM ('user', 'tenant');

-- CreateEnum
CREATE TYPE "DeletionStatus" AS ENUM ('pending', 'cancelled', 'executed', 'failed');

-- CreateTable
CREATE TABLE "tenant" (
    "id" SERIAL NOT NULL,
    "domain" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "industry" "Industry" NOT NULL,
    "primary_use_case" "PrimaryUseCase" NOT NULL,
    "timezone" TEXT NOT NULL,
    "credit_rate" INTEGER NOT NULL DEFAULT 1,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "pii_masking" BOOLEAN NOT NULL DEFAULT false,
    "prefs" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_metrics" (
    "tenant_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "green_flag_rate_numerator" INTEGER NOT NULL,
    "green_flag_rate_denominator" INTEGER NOT NULL,
    "unanswered_questions_numerator" INTEGER NOT NULL,
    "unanswered_questions_denominator" INTEGER NOT NULL,
    "compliance_rate_numerator" INTEGER NOT NULL,
    "compliance_rate_denominator" INTEGER NOT NULL,
    "resolution_rate_numerator" INTEGER NOT NULL,
    "resolution_rate_denominator" INTEGER NOT NULL,

    CONSTRAINT "tenant_metrics_pkey" PRIMARY KEY ("tenant_id","date")
);

-- CreateTable
CREATE TABLE "agent_metrics" (
    "tenant_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "quality_score" INTEGER NOT NULL,
    "risk_rate_numerator" INTEGER NOT NULL,
    "risk_rate_denominator" INTEGER NOT NULL,
    "agent_id" INTEGER NOT NULL,

    CONSTRAINT "agent_metrics_pkey" PRIMARY KEY ("tenant_id","agent_id","date")
);

-- CreateTable
CREATE TABLE "call" (
    "call_id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "recording_url" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'pending',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "CallSource" NOT NULL,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "creator_id" INTEGER,
    "agent_id" INTEGER NOT NULL,

    CONSTRAINT "call_pkey" PRIMARY KEY ("call_id")
);

-- CreateTable
CREATE TABLE "account" (
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ(6),
    "refreshTokenExpiresAt" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "userId" INTEGER NOT NULL,
    "id" SERIAL NOT NULL,
    "old_id_backup" TEXT,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" INTEGER NOT NULL,
    "id" SERIAL NOT NULL,
    "old_id_backup" TEXT,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user" (
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL,
    "image" TEXT,
    "tenantId" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role" "UserRole" NOT NULL DEFAULT 'admin',
    "id" SERIAL NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" SERIAL NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_transaction" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "type" "CreditTransactionType" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "admin_id" INTEGER,

    CONSTRAINT "credit_transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "superadmin_log" (
    "id" SERIAL NOT NULL,
    "admin_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "details" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "superadmin_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_audit_log" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" "AuditActorRole" NOT NULL,
    "action" "TenantAuditAction" NOT NULL,
    "target_type" "TenantAuditTargetType" NOT NULL,
    "target_id" TEXT,
    "details" JSONB,
    "ip_address" TEXT,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_prompt" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "system_prompt" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_prompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deletion_request" (
    "id" SERIAL NOT NULL,
    "status" "DeletionStatus" NOT NULL DEFAULT 'pending',
    "tenant_id" INTEGER NOT NULL,
    "requested_by" INTEGER NOT NULL,
    "executed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "deletion_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_export" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,

    CONSTRAINT "data_export_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenant_metrics_tenant_id_date_idx" ON "tenant_metrics"("tenant_id", "date" DESC);

-- CreateIndex
CREATE INDEX "agent_metrics_tenant_id_agent_id_date_idx" ON "agent_metrics"("tenant_id", "agent_id", "date" DESC);

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "verification_identifier_key" ON "verification"("identifier");

-- CreateIndex
CREATE INDEX "credit_transaction_tenant_id_idx" ON "credit_transaction"("tenant_id");

-- CreateIndex
CREATE INDEX "credit_transaction_createdAt_idx" ON "credit_transaction"("createdAt");

-- CreateIndex
CREATE INDEX "rule_tenant_id_idx" ON "rule"("tenant_id");

-- CreateIndex
CREATE INDEX "rule_active_idx" ON "rule"("active");

-- CreateIndex
CREATE INDEX "superadmin_log_admin_id_idx" ON "superadmin_log"("admin_id");

-- CreateIndex
CREATE INDEX "superadmin_log_createdAt_idx" ON "superadmin_log"("createdAt");

-- CreateIndex
CREATE INDEX "superadmin_log_target_type_target_id_idx" ON "superadmin_log"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "tenant_audit_log_tenant_id_idx" ON "tenant_audit_log"("tenant_id");

-- CreateIndex
CREATE INDEX "tenant_audit_log_actor_id_idx" ON "tenant_audit_log"("actor_id");

-- CreateIndex
CREATE INDEX "tenant_audit_log_action_idx" ON "tenant_audit_log"("action");

-- CreateIndex
CREATE INDEX "tenant_audit_log_created_at_idx" ON "tenant_audit_log"("created_at");

-- CreateIndex
CREATE INDEX "tenant_audit_log_target_type_target_id_idx" ON "tenant_audit_log"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "tenant_prompt_tenant_id_idx" ON "tenant_prompt"("tenant_id");

-- CreateIndex
CREATE INDEX "deletion_request_tenant_id_status_idx" ON "deletion_request"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "deletion_request_status_idx" ON "deletion_request"("status");

-- CreateIndex
CREATE INDEX "deletion_request_requested_by_idx" ON "deletion_request"("requested_by");

-- AddForeignKey
ALTER TABLE "tenant_metrics" ADD CONSTRAINT "tenant_metrics_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_metrics" ADD CONSTRAINT "agent_metrics_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_metrics" ADD CONSTRAINT "agent_metrics_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call" ADD CONSTRAINT "call_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call" ADD CONSTRAINT "call_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call" ADD CONSTRAINT "call_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "credit_transaction" ADD CONSTRAINT "credit_transaction_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule" ADD CONSTRAINT "rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_audit_log" ADD CONSTRAINT "tenant_audit_log_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_prompt" ADD CONSTRAINT "tenant_prompt_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
