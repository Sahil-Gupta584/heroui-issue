import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  useLocation,
} from "@tanstack/react-router";
import { useEffect } from "react";
import mixpanel from "mixpanel-browser";
import { trackEvent, identifyUser } from "../lib/mixpanel";
import { authClient } from "@/lib/auth-client";

import appCss from "../styles.css?url";
import { HeroUIProvider, ToastProvider } from "@heroui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getEnv } from "@/lib/getEnv";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Vera Intelligence",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "icon",
        type: "image/png",
        href: "/favicon.png",
      },
      {
        rel: "apple-touch-icon",
        href: "/apple-touch-icon.png",
      },
    ],
  }),
  component: RootDocument,
  notFoundComponent: NotFound,
});

function NotFound() {
  return (
    <RootDocument>
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <h1 className="text-4xl font-bold mb-4">404 - Not Found</h1>
        <p className="text-gray-600 mb-6">
          The page you are looking for does not exist.
        </p>
        <a
          href="/"
          className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
        >
          Go Home
        </a>
      </div>
    </RootDocument>
  );
}

function RootDocument({ children }: { children?: React.ReactNode }) {
  const queryClient = new QueryClient()
  const location = useLocation()
  const { data: session } = authClient.useSession()
  const mixpanelToken = getEnv('VITE_MIXPANEL_SECRET')

  useEffect(() => {
    if (mixpanelToken) {
      mixpanel.init(mixpanelToken, {
        api_host: "/_mp/api",
        // @ts-ignore
        lib_base_path: "/_mp/libs/", // Must end with a slash
        record_sessions_percent: 100,
        property_blacklist: ['$email', '$name', '$avatar', 'email', 'name', 'avatar'], // Block PII properties
      });
    } else {
      console.warn('[Mixpanel] VITE_MIXPANEL_SECRET is missing');
    }
  }, [mixpanelToken])

  useEffect(() => {
    if (session?.user) {
      identifyUser(String(session.user.id), {
        tenant_id: session.user.tenant?.id,
      });
    }
  }, [session?.user])

  useEffect(() => {
    const path = location.pathname.replace('/', '') || 'index';
    trackEvent('page_viewed', { page_name: path });
  }, [location.pathname])

  return (
    <>
      <head>
        <HeadContent />
      </head>
      <HeroUIProvider>
        <QueryClientProvider client={queryClient}>

          <ToastProvider />
          <main className="font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)]">
            {children || <Outlet />}
            <Scripts />
          </main>
        </QueryClientProvider>
      </HeroUIProvider>
    </>
  );
}
