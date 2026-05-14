import { getSession } from '@/lib/auth-server';
import { prisma } from '@repo/database/client';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/metrics/')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
              status: 401,
            });
          }

          const tenantId = session.user.tenant?.id;
          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: 'User not associated with a tenant' }),
              { status: 400 }
            );
          }

          const latest = await prisma.tenant_metrics.findFirst({
            where: { tenant_id: tenantId },
            orderBy: { date: 'desc' },
          });

          const trend = await prisma.tenant_metrics.findMany({
            where: { tenant_id: tenantId },
            orderBy: { date: 'desc' },
            take: 7,
          });

          return new Response(JSON.stringify({ latest, trend: trend.reverse() }), {
            status: 200,
          });
        } catch (error) {
          console.error('Error fetching metrics:', error);
          return new Response(
            JSON.stringify({ error: 'Failed to fetch metrics' }),
            { status: 500 }
          );
        }
      },
    },
  },
});
