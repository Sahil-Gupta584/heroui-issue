import { getSession } from "@/lib/auth-server";
import { sendEmail } from "@/lib/email";
import { createServerFn } from "@tanstack/react-start";
import z from "zod";
import { prisma } from '@repo/database/client';
import jwt from "jsonwebtoken";
import { env } from "@/lib/env";
import { mixpanelServer } from "@/lib/mixpanel-server";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

export interface InviteTokenData {
  email: string;
  tenantId: number;
  role: string;
}

export const sendInvite = createServerFn()
  .inputValidator(
    z.object({
      email: z.email(),
      tenantId: z.int(),
      role: z.string().min(2).max(100),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const session = await getSession();
      if (!session?.user) {
        return { error: "Unauthorized", success: false };
      }

      if (!userHasPermission(session.user, P.ORGANISATION_MANAGE_USERS)) {
        return { error: "Insufficient permissions to send invitations", success: false };
      }

      const email = data.email.trim().toLowerCase();
      const { role } = data;

      if (!email || !role) {
        return { error: "Email and role are required", success: false };
      }

      const tenantId = session.user.tenant?.id;
      if (!tenantId) {
        return { error: "User not associated with a tenant", success: false };
      }

      const existingUser = await prisma.user.findFirst({
        where: {
          email: { equals: email, mode: "insensitive" },
        },
        select: {
          id: true,
          tenantId: true,
        },
      });

      if (existingUser?.tenantId === tenantId) {
        return {
          error: "A user with this email already exists in your organization",
          success: false,
        };
      }

      if (existingUser?.tenantId && existingUser.tenantId !== tenantId) {
        return {
          error: "A user with this email already belongs to another organization",
          success: false,
        };
      }

      const matchedRole = await prisma.tenant_role.findFirst({
        where: {
          tenantId,
          name: { equals: role, mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });

      if (!matchedRole) {
        return { error: "Selected role does not exist", success: false };
      }

      const secret = env.BETTER_AUTH_SECRET;

      const inviteToken = jwt.sign(data, secret, {
        expiresIn: "3d",
        algorithm: "HS256",
      });

      const inviteLink = `${process.env.BETTER_AUTH_URL || `http://localhost:5173`}/invite?token=${inviteToken}`;

      const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 12px 12px 0 0;">
      <h1 style="color: white; margin: 0; font-size: 24px;">You've Been Invited!</h1>
    </div>
    
    <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
      <p style="margin-top: 0;">Hi,</p>
      
      <p>You've been invited to join a team on <strong>Vera Intelligence</strong>.</p>
      
      <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0 0 10px 0;"><strong>Invited by:</strong> ${session.user.email}</p>
        <p style="margin: 0 0 0 0;"><strong>Role:</strong> ${role}</p>
      </div>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${inviteLink}" style="display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600;">
          Accept Invitation
        </a>
      </div>
      
      <p style="color: #6b7280; font-size: 14px; margin-bottom: 0;">
        This invitation will expire in 7 days. If you didn't expect this invitation, you can safely ignore this email.
      </p>
      </div>
    
    <div style="text-align: center; padding: 20px; color: #9ca3af; font-size: 12px;">
      <p style="margin: 0;">© 2024 Vera Intelligence. All rights reserved.</p>
    </div>
  </body>
</html>
          `;

      await sendEmail({
        to: email,
        subject: "You're invited to join Vera Intelligence",
        html,
      });

      mixpanelServer.track('user_invited', session.user.id, {
        invited_email: email,
        role: role,
        inviter_id: session.user.id,
      });

      return { success: true, message: "Invite sent successfully" };
    } catch (error) {
      console.error("Error sending invite:", error);
      return { error: "Failed to send invite", success: false };
    }
  });

function verifyInviteToken(token: string): InviteTokenData | null {
  try {
    const secret = env.BETTER_AUTH_SECRET;

    const payload = jwt.verify(
      token,
      secret,
      { algorithms: ["HS256"] }
    ) as InviteTokenData;

    return payload;
  } catch (error) {
    console.error("Err verifyInviteToken:", error);

    return null;
  }
}

export const getInviteDetails = createServerFn()
  .inputValidator(
    z.object({
      token: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const inviteData = verifyInviteToken(data.token);

      if (!inviteData) {
        return { success: false, error: "Invalid or expired invitation" };
      }

      return {
        inviteData,
        success: true,
      };
    } catch (error) {
      console.error("Error getting invite details:", error);
      return { success: false, error: "Invalid or expired invitation" };
    }
  });

export const acceptInvite = createServerFn()
  .inputValidator(
    z.object({
      token: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const { token } = data;
      const inviteData = verifyInviteToken(token);

      if (!inviteData) {
        return { error: "Invalid or expired invitation", success: false };
      }

      const matchedRole = await prisma.tenant_role.findFirst({
        where: {
          tenantId: inviteData.tenantId,
          name: { equals: inviteData.role, mode: 'insensitive' },
        },
        select: { id: true },
      });

      if (!matchedRole) {
        return { success: false, error: "The invited role no longer exists" };
      }

      const res = await prisma.user.update({
        where: { email: inviteData.email },
        data: {
          tenantId: inviteData.tenantId,
          roleId: matchedRole.id,
        },
      });
      if (res.tenantId) {
        return { success: true, message: "Invitation accepted successfully" };
      }
      return { success: false, error: "Failed to accept invitation" };
    } catch (error) {
      console.error("Error accepting invite:", error);
      return { success: false, error: "Failed to accept invitation" };
    }
  });
