import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitroV2Plugin } from "@tanstack/nitro-v2-vite-plugin";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
if (!env.SENTRY_AUTH_TOKEN) {
    console.error("SENTRY_AUTH_TOKEN is not defined in the environment variables.");
  }
  return {
    optimizeDeps: {
      exclude: ["@prisma/client", "@repo/database"],
    },
    ssr: {
      external: ["@prisma/client"],
    },
    server: {
      proxy: {
        '/_mp/api': {
          target: 'https://api.mixpanel.com',
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/_mp\/api/, ''),
        },
        '/_mp/libs': {
          target: 'https://cdn.mxpnl.com',
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/_mp\/libs/, '/libs'),
        },
      },
    },
    plugins: [
      tsconfigPaths({ projects: ["./tsconfig.json"] }),
      tailwindcss(),
      tanstackStart(),
      sentryTanstackStart({
        org: "sahils-org-52",
        project: "vera-front",
        authToken: env.SENTRY_AUTH_TOKEN,
      }),
      viteReact(),
      nitroV2Plugin({
        preset: "node-server",
        compatibilityDate: "2025-10-26",
        devProxy: {
          '/_mp/api': {
            target: 'https://api.mixpanel.com',
            changeOrigin: true,
          },
          '/_mp/libs': {
            target: 'https://cdn.mxpnl.com/libs',
            changeOrigin: true
          },
        },
        routeRules: {
          '/_mp/api/**': { proxy: 'https://api.mixpanel.com/**' },
          '/_mp/libs/**': { proxy: 'https://cdn.mxpnl.com/libs/**' },
        }
      }),
    ],
  };
});
