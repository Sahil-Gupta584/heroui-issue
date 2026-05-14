import 'dotenv/config';
import * as Sentry from "@sentry/tanstackstart-react";


if (!process.env.SENTRY_DSN) {
  console.error("[Sentry] SENTRY_DSN is not set!");
} else {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    sendDefaultPii: true,
    enableLogs: true,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ['error'] })]
  });
}