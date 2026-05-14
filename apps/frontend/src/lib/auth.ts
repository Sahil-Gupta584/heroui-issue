import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from '@repo/database/client';
import { customSession, magicLink } from "better-auth/plugins";
import { sendEmail } from "@/lib/email";
import { mixpanelServer } from "@/lib/mixpanel-server";

const baseURL = process.env.BETTER_AUTH_URL || "http://localhost:5173";
const trustedOrigin = new URL(baseURL).origin;

export const auth = betterAuth({
  baseURL,
  trustedOrigins: [trustedOrigin],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  advanced: {
    database: { generateId: 'serial' },
  },
  plugins: [
    tanstackStartCookies(),
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        // if (isBlockedDomain(email)) {
        //   throw new APIError("BAD_REQUEST", {
        //     message: "Personal email addresses are not allowed. Please use your work email.",
        //   });
        // }
        const appName = process.env.BETTER_AUTH_APP_NAME || 'Vera Intelligence';
        const html = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2>${appName} - Magic Link</h2>
            <p>Click the button below to sign in to your account.</p>
            <p style="margin: 20px 0;">
              <a href="${url}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
                Sign In
              </a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="color: #666; word-break: break-all;">${url}</p>
            <p>This link will expire in 5 minutes.</p>
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;" />
            <p style="color: #999; font-size: 12px;">
              If you didn't request this, please ignore this email.
            </p>
          </div>
        `;

        const text = `Sign in to ${appName} by clicking the link: ${url}`;

        await sendEmail({
          to: email,
          subject: `Magic Link for ${appName}`,
          html,
          text,
        });

        // Track magic link sent (no email in properties)
        mixpanelServer.track('magic_link_sent', email, {});
      },
    }),
    customSession(async ({ user, session }) => {
      try {
        const userWithRole = await prisma.user.findUnique({
          where: {
            id: Number(user.id),
          },
          include: {
            tenant: true,
            tenantRole: true,
          },
        });
// userWithRole.
        // Grouped bitmask columns, serialized as strings for JSON transport
        const permissions: Record<string, string> | undefined = userWithRole?.tenantRole
          ? {
              perms_conversations: userWithRole.tenantRole.perms_conversations.toString(),
              perms_organisation: userWithRole.tenantRole.perms_organisation.toString(),
              perms_documents: userWithRole.tenantRole.perms_documents.toString(),
              perms_rubrics: userWithRole.tenantRole.perms_rubrics.toString(),
            }
          : undefined;

        return {
          user: {
            ...user,
            id: Number(user.id),
            tenant: userWithRole?.tenant,
            isSuperAdmin: userWithRole?.isSuperAdmin ?? false,
            roleId: userWithRole?.roleId,
            roleName: userWithRole?.tenantRole?.name,
            permissions,
            role:userWithRole?.role
          },
          session: {
            ...session,
            id: Number(session.id),
            userId: Number(session.userId),
          }
        };
      } catch (error) {
        console.error("Failed to get user details", error)
        throw error
      }
    }),
  ],
  appName: "Vera Intelligence",
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const email = ctx.body?.email;
      // Block login for disabled users
      if (email) {
        const user = await prisma.user.findUnique({
          where: { email },
          select: { id: true, tenant: { select: { prefs: true } } },
        });
        const tenant = user?.tenant

        const prefs = (tenant?.prefs as Record<string, unknown>) ?? {};
        const blockedUsers = (prefs.blocked_users as number[]) ?? [];
        if (user && blockedUsers.includes(Number(user.id))) {
          await prisma.session.deleteMany({ where: { userId: Number(user.id) } });
          return ctx.json({ error: "Your account has been disabled. Please contact your administrator." }, { status: 403 });
        }
      }
      // Only intercept magic link sign-in
      if (ctx.path !== "/sign-in/magic-link") return;

      const BYPASS_EMAILS = ['yc@veraai.in'];

      if (!email || !BYPASS_EMAILS.includes(email)) return;


      // Create user if doesn't exist
      const userData = await ctx.context.internalAdapter.findUserByEmail(email);
      let user = userData?.user;

      if (!user) {
        user = await ctx.context.internalAdapter.createUser({
          email,
          emailVerified: true,
          name: email.split("@")[0],
        });
      }


      // Create session using the same method as better-auth
      const session = await ctx.context.internalAdapter.createSession(
        user.id,
      );


      // Get full user with tenant info
      const userTenant = await prisma.user.findUnique({
        where: { id: Number(user.id) },
        include: { tenant: true },
      });

      // Track the bypass login (no PII)
      mixpanelServer.track('user_signed_in', user.id, {
        tenant_id: userTenant?.tenant?.id,
        method: 'bypass_magic_link',
      });

      // Store in context for after hook
      ctx.context.bypassSession = {
        user: {
          ...user,
          id: Number(user.id),
          tenant: userTenant?.tenant,
          isSuperAdmin: userTenant?.isSuperAdmin ?? false,
        },
        session: {
          ...session,
          id: Number(session.id),
          userId: Number(session.userId),
        },
        token: session.token
      };

      // Set the new session in context so after hook can see it
      ctx.context.newSession = ctx.context.bypassSession;

    }),
    after: createAuthMiddleware(async (ctx) => {
      // Handle bypass session response
      if (ctx.context.bypassSession) {

        // Set the session cookie
        await ctx.setSignedCookie(
          ctx.context.authCookies.sessionToken.name,
          ctx.context.bypassSession.token,
          ctx.context.secret,
          ctx.context.authCookies.sessionToken.attributes
        );

        // Return the bypass session response
        return ctx.json(ctx.context.bypassSession);
      }

      if (ctx.path === "/sign-in/email" || ctx.path === "/sign-up/email" || ctx.path === "/verify-magic-link") {
        const newSession = ctx.context.newSession;
        if (newSession) {
          // 1. Get the anonymous ID from the browser's Mixpanel cookie
          const anonymousId = mixpanelServer.getDistinctId(ctx.request as any);
          const userId = newSession.user.id;

          // 2. Bridge the identity: Guest -> Logged In User
          if (anonymousId && anonymousId !== 'anonymous' && anonymousId !== userId) {
            mixpanelServer.alias(userId, anonymousId);
          }

          // 3. Track the sign-in (no PII)
          mixpanelServer.track('user_signed_in', userId, {
            tenant_id: newSession.user.tenant?.id,
            method: 'magic_link',
            had_anonymous_id: anonymousId !== 'anonymous'
          });
        }
      }
    }),
  }
});
