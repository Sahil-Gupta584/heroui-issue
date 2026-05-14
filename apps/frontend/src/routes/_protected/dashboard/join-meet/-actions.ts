import { env } from "@/lib/env";
import { createServerFn } from "@tanstack/react-start";
import z from "zod";
import { prisma } from '@repo/database/client';
import { getSession } from "@/lib/auth-server";

export const joinMeet = createServerFn()
  .inputValidator(
    z.object({
      meeting_url: z.url(),
      tenant_id: z.number(),
      agent_id: z.number(),
    }),
  )
  .handler(async ({ data }) => {
    // Check authentication
    const session = await getSession();
    if (!session?.user) {
      return { success: false, message: "Unauthorized" };
    }

    // Block bot joins when tenant has a pending deletion request
    const pendingDeletion = await prisma.deletion_request.findFirst({
      where: { tenant_id: data.tenant_id, status: "pending" },
      select: { id: true },
    });
    if (pendingDeletion) {
      return { success: false, message: "Bot joining is disabled — this account is scheduled for deletion." };
    }

    try {
      const lambdaEndpoint = env.LAMBDA_ENDPOINT + "/add-bot";

      const response = await fetch(lambdaEndpoint, {
        method: "POST",
        headers: {
          "x-api-key": env.LAMBDA_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const errorData = await response.text();
        console.error({ errorData });
        return { success: false, message: "Failed to join meet" };
      }
      await response.json();
      return { success: true, message: "Bot joined meet successfully" };
    } catch (err) {
      console.error(err);
      return {
        success: false,
        message: (err as Error).message || "Failed to join meet",
      };
    }
  });
