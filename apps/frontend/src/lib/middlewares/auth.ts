import { auth } from "@/lib/auth";
import { P } from "@/lib/permissions";
import { userHasAnyPermission, userHasPermission } from "@/orpc/helpers";
import { createMiddleware } from "@tanstack/react-start";

export const requireAuth = createMiddleware()
    .server(async ({ next, request, pathname }) => {
        try {
            const session = await auth.api.getSession({ headers: request.headers })
            const publicRoutes = ['/api/auth', '/login']
            if (publicRoutes.some(route => pathname.startsWith(route))) {
                return next();
            }

            if (!session?.user) {

                if (pathname.startsWith('/api/')) {
                    console.error("Unauthorized access attempt to:", pathname);
                    return new Response(JSON.stringify({ error: "Unauthorized" }), {
                        status: 401,
                        headers: { "Content-Type": "application/json" },
                    });
                }
                return Response.redirect(new URL('/login', request.url));
            }

            if (pathname === '/login') {
                return Response.redirect(new URL('/dashboard', request.url));
            }

            return next({
                context:
                {
                    ...session,
                },
            });
        } catch (error) {
            return next()
        }
    });

export const requireRoutePermissions = createMiddleware()
    .server(async ({ next, request, pathname, context }) => {
        // @ts-expect-error
        const user = context?.user;

        if (pathname.startsWith('/dashboard/roles') && user && !userHasPermission(user, P.ROLES_MANAGE)) {
            return Response.redirect(new URL('/dashboard', request.url));
        }

        if (pathname.startsWith('/dashboard/teams') && user && !userHasPermission(user, P.TEAMS_MANAGE)) {
            return Response.redirect(new URL('/dashboard', request.url));
        }

        if (pathname.startsWith('/dashboard/audit-logs') && user && !userHasPermission(user, P.ORGANISATION_VIEW_AUDIT_LOG)) {
            return Response.redirect(new URL('/dashboard', request.url));
        }
        if (pathname.startsWith('/dashboard/users') && user && !!userHasAnyPermission(user, [P.ORGANISATION_MANAGE_USERS, P.ROLES_ASSIGN, P.TEAMS_MANAGE])) {
            return Response.redirect(new URL('/dashboard', request.url));
        }

        return next();
    });
