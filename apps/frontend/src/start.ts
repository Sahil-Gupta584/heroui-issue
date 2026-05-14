import {
  sentryGlobalFunctionMiddleware,
  sentryGlobalRequestMiddleware,
} from "@sentry/tanstackstart-react";
import { createStart } from "@tanstack/react-start";
import { requireAuth, requireRoutePermissions } from "./lib/middlewares/auth";
import { rateLimitMiddleware } from "./lib/middlewares/rate-limit";

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [
      sentryGlobalRequestMiddleware,
      rateLimitMiddleware,
      requireAuth,
      requireRoutePermissions,
    ],
    functionMiddleware: [sentryGlobalFunctionMiddleware],
  };
});
