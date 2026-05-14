import { z } from 'zod';
import { getSession } from '@/lib/auth-server';
import { prisma } from '@repo/database/client';
import { logTenantAudit, deriveActorRole } from '@/lib/audit';
import { createFileRoute } from '@tanstack/react-router';
import { mixpanelServer } from '@/lib/mixpanel-server';
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

const callSourceZod = z
  .enum(['manual', 'google_meet', 'teams', 'exotel'])
  .default('manual');

const createCallSchema = z.object({
  recording_url: z.string().min(1),
  duration: z.number().int().min(0),
  source: callSourceZod,
  agent_id: z.number(),
});

async function getNextCallId(tenantId: number): Promise<number> {
  const result = await prisma.$queryRaw<[{ max_call_id: number | null }]>`
    SELECT MAX(call_id) as max_call_id
    FROM call
    WHERE tenant_id = ${tenantId}
    FOR UPDATE
  `;

  const maxCallId = result[0]?.max_call_id;
  return maxCallId === null ? 0 : maxCallId + 1;
}

export const Route = createFileRoute('/api/$tenantId/calls/')({
  server: {
    handlers: {
      GET: async ({ request, params, context }) => {
        try {
          const session = context;
          const tenantId = Number(params.tenantId);
          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: 'User not associated with a tenant' }),
              { status: 400 }
            );
          }

          const url = new URL(request.url);
          const page = parseInt(url.searchParams.get('page') || '1');
          const limit = parseInt(url.searchParams.get('limit') || '10');
          const skip = (page - 1) * limit;

          const filter = url.searchParams.get('filter');
          const search = url.searchParams.get('search');
          const userId = url.searchParams.get('userId');
          const scopedToSelf = userId ? false : !userHasPermission(session.user, P.CONVERSATIONS_VIEW_ALL_CALLS);

          const where: any = {
            tenant_id: tenantId,
            ...(scopedToSelf && { agent_id: session.user.id }),
            ...(userId && { agent_id: userId }),
            // Never show upload_expired calls to end users
            status: { not: 'upload_expired' },
          };

          if (filter) {
            if (filter === 'red_flag') where.flagged = true;
            if (filter === 'green_flag') where.flagged = false;
            if (['manual', 'google_meet', 'teams', 'exotel'].includes(filter)) {
              where.source = filter;
            }
          }

          if (search) {
            where.OR = [
              { agent: { name: { contains: search, mode: 'insensitive' } } },
              { agent: { email: { contains: search, mode: 'insensitive' } } },
            ];
            if (!isNaN(parseInt(search))) {
              where.OR.push({ call_id: parseInt(search) });
            }
          }

          const [calls, totalCount] = await Promise.all([
            prisma.call.findMany({
              where,
              orderBy: { timestamp: 'desc' },
              skip,
              take: limit,
              include: {
                agent: {
                  select: { id: true, name: true, email: true },
                },
              },
            }),
            prisma.call.count({ where }),
          ]);

          return new Response(
            JSON.stringify({
              calls: calls.map((call) => ({
                ...call,
              })),
              totalCount,
              page,
              limit,
              totalPages: Math.ceil(totalCount / limit),
            }),
            { status: 200 }
          );
        } catch (error) {
          console.error('Error fetching conversations:', error);
          return new Response(
            JSON.stringify({ error: 'Failed to fetch conversations' }),
            { status: 500 }
          );
        }
      },
      POST: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
              status: 401,
            });
          }

          const body = await request.json();
          const { recording_url, duration, source, agent_id } = createCallSchema.parse(body);
          const tenantId = session.user.tenant?.id;

          if (!tenantId) {
            return new Response(
              JSON.stringify({ error: 'User not associated with a tenant' }),
              { status: 400 }
            );
          }

          if (!userHasPermission(session.user, P.CONVERSATIONS_VIEW_ALL_CALLS)) {
            return new Response(JSON.stringify({ error: 'Forbidden' }), {
              status: 403,
            });
          }

          const callId = await getNextCallId(tenantId);

          const call = await prisma.call.create({
            data: {
              tenant_id: tenantId,
              call_id: callId,
              status: 'completed',
              duration,
              agent_id,
              creator_id: session.user.id,
              recording_url,
              timestamp: new Date(),
              source,
            },
          });

          mixpanelServer.track('conversation_created', session.user.id, {
            conversation_id: call.call_id,
            agent: agent_id,
            channel: source,
            source: source,
          });

          logTenantAudit({
            tenantId,
            actorId: String(session.user.id),
            actorName: session.user.name || session.user.email,
            actorRole: deriveActorRole(session.user),
            action: 'call_uploaded',
            targetType: 'call',
            targetId: call.call_id,
            details: { target_name: `Call #${call.call_id}`, source, agent_id, duration },
          });

          return new Response(
            JSON.stringify({
              success: true,
              call: {
                id: call.call_id,
                recording_url: call.recording_url,
                status: call.status,
              },
            }),
            { status: 201 }
          );
        } catch (error) {
          console.error('Error creating call record:', error);

          if (error instanceof z.ZodError) {
            return new Response(
              JSON.stringify({
                error: 'Invalid request',
                details: error.format(),
              }),
              { status: 400 }
            );
          }

          return new Response(
            JSON.stringify({ error: 'Failed to create call record' }),
            { status: 500 }
          );
        }
      },
    },
  },
});
