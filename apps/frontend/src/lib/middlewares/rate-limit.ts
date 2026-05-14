import { createMiddleware } from "@tanstack/react-start";
import { RateLimiter } from "@tanstack/pacer";


export const RATE_LIMITS = {
  AUTH: { limit: 5, window: 60_000 },
  UPLOAD: { limit: 10, window: 60_000 },
  READ: { limit: 60, window: 60_000 },
  WRITE: { limit: 20, window: 60_000 },
} as const;

type RateLimitConfig = (typeof RATE_LIMITS)[keyof typeof RATE_LIMITS];


type NoopFn = () => void;

const limiters = new Map<string, RateLimiter<NoopFn>>();

function maybeCleanup(): void {
  if (limiters.size > 50_000) {
    limiters.clear();
  }
}

function getLimiter(key: string, config: RateLimitConfig): RateLimiter<NoopFn> {
  let limiter = limiters.get(key);
  if (!limiter) {
    maybeCleanup();
    limiter = new RateLimiter<NoopFn>(() => {}, {
      limit: config.limit,
      window: config.window,
    });
    limiters.set(key, limiter);
  }
  return limiter;
}


export function getClientIp(request: Request): string {
  const header = request.headers.get("x-forwarded-for");
  if (header) {
    const first = header.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

export function applyRateLimit(
  request: Request,
  config: RateLimitConfig,
  category: string,
): Response | null {
  const ip = getClientIp(request);
  const key = `${ip}:${category}`;
  const limiter = getLimiter(key, config);

  const allowed = limiter.maybeExecute();

  if (!allowed) {
    const retryAfterMs = limiter.getMsUntilNextWindow();
    const retryAfterSecs = Math.max(1, Math.ceil(retryAfterMs / 1000));
    return new Response(
      JSON.stringify({
        error: "Too Many Requests",
        message: `Rate limit exceeded. Please retry after ${retryAfterSecs} second(s).`,
        retryAfter: retryAfterSecs,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfterSecs),
        },
      },
    );
  }

  return null;
}

function getRateLimitTier(pathname: string, method: string) {
  if (!pathname.startsWith("/api/")) return null;

  if (pathname.startsWith("/api/auth/")) {
    if (pathname === "/api/auth/get-session") {
      return { config: RATE_LIMITS.READ, category: "session" } as const;
    }
    return { config: RATE_LIMITS.AUTH, category: "auth" } as const;
  }

  if (
    pathname.startsWith("/api/upload/") ||
    pathname.includes("/update-photo")
  ) {
    return { config: RATE_LIMITS.UPLOAD, category: "upload" } as const;
  }

  if (pathname.startsWith("/api/rpc/")) {
    return { config: RATE_LIMITS.READ, category: "rpc" } as const;
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    return { config: RATE_LIMITS.WRITE, category: "write" } as const;
  }

  return { config: RATE_LIMITS.READ, category: "read" } as const;
}

export const rateLimitMiddleware = createMiddleware().server(
  async ({ next, request, pathname }) => {
    const actualPathname = pathname || new URL(request.url).pathname;
    const tier = getRateLimitTier(actualPathname, request.method);
    if (tier) {
      const rl = applyRateLimit(request, tier.config, tier.category);
      if (rl) return rl;
    }
    return next();
  },
);
