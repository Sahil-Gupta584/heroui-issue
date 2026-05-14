import { createServerFn } from "@tanstack/react-start";
import { prisma } from '@repo/database/client';
import z from "zod";
import { getSession } from "@/lib/auth-server";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

export const assignTenantByDomain = createServerFn()
  .inputValidator(z.object({ userId: z.number(), email: z.string() }))
  .handler(async ({ data }) => {
    const domain = data.email.split("@")[1];
    if (!domain) return null;

    const tenant = await prisma.tenant.findFirst({
      where: { domain, active: true },
      select: { id: true, prefs: true },
    });

    if (!tenant) return null;

    const matchedRole = await prisma.tenant_role.findFirst({
      where: {
        tenantId: tenant.id,
        name: { equals: "Admin", mode: 'insensitive' },
      },
      select: { id: true },
    });

    await prisma.user.update({
      where: { id: data.userId },
      data: { tenantId: tenant.id, roleId: matchedRole?.id ?? undefined },
    });

    return tenant;
  });

export const updateTenant = createServerFn()
  .inputValidator(
    z.object({
      name: z.string(),
      timezone: z.string(),
      industry: z.string(),
      tenantId: z.number(),
    }),
  )
  .handler(async ({ data }) => {
    const { industry, tenantId, name, timezone } = data;
    const session = await getSession();

    if (!session?.user || session.user.tenant?.id !== tenantId) {
      throw new Error("Unauthorized");
    }

    if (!userHasPermission(session.user, P.ORGANISATION_MANAGE_SETTINGS)) {
      throw new Error("Insufficient permissions");
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        industry: industry as never,
        name,
        timezone,
      },
    });
  });
