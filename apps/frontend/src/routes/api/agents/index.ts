import { prisma } from '@repo/database/client';

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/agents/")({
  server: {
    handlers: {
      GET: async ({ request, context, }) => {
        try {
          const url = new URL(request.url);
          const tenantIdParam = url.searchParams.get("tenantId");
          const tenantId = tenantIdParam ? Number(tenantIdParam) : context.user.tenant.id;
          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: "User not associated with a tenant" }),
              { status: 400 },
            );
          }

          const page = parseInt(url.searchParams.get("page") || "1");
          const limit = parseInt(url.searchParams.get("limit") || "10");
          const skip = (page - 1) * limit;

          const [agents, totalCount] = await Promise.all([
            prisma.user.findMany({
              where: {
                tenantId,
                role: { not: 'supervisor' },
              },
              select: {
                id: true,
                name: true,
                email: true,
                metrics: {
                  orderBy: { date: "desc" },
                  take: 2,
                  select: {
                    quality_score: true,
                    risk_rate_numerator: true,
                    risk_rate_denominator: true,
                  },
                },
              },
              orderBy: {
                name: "asc",
              },
              take: limit,
              skip: skip,
            }),
            prisma.user.count({
              where: {
                tenantId,
                role: { not: 'supervisor' },
              },
            }),
          ]);

          return new Response(
            JSON.stringify({
              agents,
              totalCount,
              totalPages: Math.ceil(totalCount / limit),
              currentPage: page,
            }),
            { status: 200 },
          );
        } catch (error) {
          console.error("Error fetching agents:", error);
          return new Response(
            JSON.stringify({ error: "Failed to fetch agents" }),
            { status: 500 },
          );
        }
      },
    },
  },
});
