import * as Sentry from "@sentry/tanstackstart-react";

interface ErrorOptions {
  tags?: Record<string, string>;
  extra?: Record<string, any>;
  context?: string;
}

export const logger = {
  error: (error: unknown, options: ErrorOptions = {}) => {
    const contextPrefix = options.context ? `[${options.context}] ` : "";
    console.error(`❌ ${contextPrefix}Error:`, error);

    Sentry.captureException(error, {
      tags: options.tags,
      extra: {
        ...options.extra,
        context: options.context,
      },
    });
  },

  info: (message: string, data?: any) => {
    console.error(`ℹ️ Info: ${message}`, data || "");

    Sentry.addBreadcrumb({
      category: "app",
      message: message,
      level: "info",
      data: data,
    });
  },

  warn: (message: string, data?: any) => {
    console.warn(`⚠️ Warning: ${message}`, data || "");
    Sentry.captureMessage(message, "warning");
  }
};
