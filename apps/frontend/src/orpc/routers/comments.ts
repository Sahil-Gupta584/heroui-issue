import { z } from "zod";
import { prisma } from "@repo/database/client";
import { authedProcedure } from "../middleware";
import { ORPCError } from "@orpc/server";
import { userHasPermission } from "../helpers";
import { P } from "@/lib/permissions";

async function verifyCallAccess(callId: number, tenantId: number, userId: number, user: any) {
  const canViewAll = userHasPermission(user, P.CONVERSATIONS_VIEW_ALL_CALLS);
  const where: { call_id: number; tenant_id: number; agent_id?: number } = {
    call_id: callId,
    tenant_id: tenantId,
  };
  if (!canViewAll) {
    where.agent_id = userId;
  }
  const call = await prisma.call.findFirst({ where, select: { call_id: true } });
  if (!call) {
    throw new ORPCError("NOT_FOUND", { message: "Call not found" });
  }
}

export const commentsRouter = {
  list: authedProcedure
    .input(
      z.object({
        callId: z.number(),
        page: z.number().min(1).optional().default(1),
        limit: z.number().min(1).max(50).optional().default(25),
      })
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const tenantId = user.tenant?.id;
      if (!tenantId) throw new ORPCError("BAD_REQUEST", { message: "No tenant" });

      if (!userHasPermission(user, P.CONVERSATIONS_VIEW_REMARKS)) {
        throw new ORPCError("FORBIDDEN", { message: "You don't have permission to view remarks" });
      }

      await verifyCallAccess(input.callId, tenantId, user.id, user);

      const skip = (input.page - 1) * input.limit;

      const [comments, total] = await Promise.all([
        prisma.call_comment.findMany({
          where: { call_id: input.callId, tenant_id: tenantId },
          orderBy: { created_at: "desc" },
          skip,
          take: input.limit,
        }),
        prisma.call_comment.count({
          where: { call_id: input.callId, tenant_id: tenantId },
        }),
      ]);

      return { comments, total, page: input.page, totalPages: Math.ceil(total / input.limit) };
    }),

  create: authedProcedure
    .input(
      z.object({
        callId: z.number(),
        content: z.string().min(1, "Comment cannot be empty").max(5000, "Comment too long").trim(),
      })
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const tenantId = user.tenant?.id;
      if (!tenantId) throw new ORPCError("BAD_REQUEST", { message: "No tenant" });

      if (!userHasPermission(user, P.CONVERSATIONS_ADD_REMARKS)) {
        throw new ORPCError("FORBIDDEN", { message: "You don't have permission to add remarks" });
      }

      await verifyCallAccess(input.callId, tenantId, user.id, user);

      const comment = await prisma.call_comment.create({
        data: {
          call_id: input.callId,
          tenant_id: tenantId,
          author_id: user.id,
          author_name: user.name || user.email,
          content: input.content,
        },
      });

      return { comment };
    }),

  update: authedProcedure
    .input(
      z.object({
        commentId: z.number(),
        content: z.string().min(1, "Comment cannot be empty").max(5000, "Comment too long").trim(),
      })
    )
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const tenantId = user.tenant?.id;
      if (!tenantId) throw new ORPCError("BAD_REQUEST", { message: "No tenant" });

      if (!userHasPermission(user, P.CONVERSATIONS_ADD_REMARKS)) {
        throw new ORPCError("FORBIDDEN", { message: "You don't have permission to edit remarks" });
      }

      const existing = await prisma.call_comment.findFirst({
        where: { comment_id: input.commentId, tenant_id: tenantId },
      });
      if (!existing) throw new ORPCError("NOT_FOUND", { message: "Comment not found" });
      if (existing.author_id !== user.id) {
        throw new ORPCError("FORBIDDEN", { message: "Can only edit your own comments" });
      }

      const comment = await prisma.call_comment.update({
        where: { comment_id: input.commentId },
        data: { content: input.content, edited: true },
      });

      return { comment };
    }),

  delete: authedProcedure
    .input(z.object({ commentId: z.number() }))
    .handler(async ({ input, context }) => {
      const { user } = context.auth;
      const tenantId = user.tenant?.id;
      if (!tenantId) throw new ORPCError("BAD_REQUEST", { message: "No tenant" });

      if (!userHasPermission(user, P.CONVERSATIONS_ADD_REMARKS)) {
        throw new ORPCError("FORBIDDEN", { message: "You don't have permission to delete remarks" });
      }

      const existing = await prisma.call_comment.findFirst({
        where: { comment_id: input.commentId, tenant_id: tenantId },
      });
      if (!existing) throw new ORPCError("NOT_FOUND", { message: "Comment not found" });

      const isAuthor = existing.author_id === user.id;
      const canViewAll = userHasPermission(user, P.CONVERSATIONS_VIEW_ALL_CALLS);
      if (!isAuthor && !canViewAll) {
        throw new ORPCError("FORBIDDEN", { message: "Cannot delete this comment" });
      }

      await prisma.call_comment.delete({ where: { comment_id: input.commentId } });

      return { success: true };
    }),
};
