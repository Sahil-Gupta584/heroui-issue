import { z } from "zod"
import { prisma } from '@repo/database/client'
import { createFileRoute } from '@tanstack/react-router'
import { getSession } from "@/lib/auth-server";
import { SYSTEM_ROLES } from "@/lib/permissions";

const onboardingSchema = z.object({
  name: z.string().optional(),
  organization_name: z.string(),
  primary_use_case: z.enum(["sales", "customer_support", "operational_calls", "all_of_the_above"]),
  timezone: z.string(),
  industry: z.enum(["technology_software", "e_commerce_retail", "finance", "healthcare", "education", "real_estate", "telecommunication", "manufacturing", "professional_services", "others"]),
})

export const Route = createFileRoute('/api/onboarding')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user) {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }

          const body = await request.json()
          const { name, organization_name, primary_use_case, timezone, industry } = onboardingSchema.parse(body)

          const domain = session.user.email.split("@")[1] || "unknown";

          const tenant = await prisma.tenant.create({
            data: {
              domain,
              name: organization_name,
              active: true,
              primary_use_case,
              timezone,
              industry,
            },
          });
          const systemRoles = [
            { name: "Admin", authority_rank: 0, ...SYSTEM_ROLES.admin },
            { name: "Supervisor", authority_rank: 1, ...SYSTEM_ROLES.supervisor },
            { name: "Agent", authority_rank: 2, ...SYSTEM_ROLES.agent },
          ] as const

          const results: Record<string, number> = {}

          for (const sr of systemRoles) {
            const role = await prisma.tenant_role.upsert({
              where: { tenantId_name: { tenantId: tenant.id, name: sr.name } },
              create: {
                tenantId: tenant.id,
                name: sr.name,
                description: `System ${sr.name.toLowerCase()} role`,
                authority_rank: sr.authority_rank,
                perms_conversations: sr.perms_conversations,
                perms_organisation: sr.perms_organisation,
                perms_documents: sr.perms_documents,
                perms_rubrics: sr.perms_rubrics,
                isSystem: true,
              },
              update: {},
            })
            results[sr.name.toLowerCase()] = role.id
          }
          const adminRoleId = results.admin

          await prisma.user.update({
            where: { id: session.user.id },
            data: {
              name: name || session.user.name,
              tenantId: tenant.id,
              roleId: adminRoleId,
            },
          });

          return Response.json({ success: true })
        } catch (error) {
          console.error('Error saving onboarding:', error)
          return Response.json(
            { error: 'Failed to save onboarding' },
            { status: 500 }
          )
        }
      }
    },
  },
})
