import * as Sentry from "@sentry/nextjs";

import { initAnalytics } from "./lib/analytics";

initAnalytics();

const dsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN || undefined;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
    tracesSampleRate: Number(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? "0"
    ),
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  });
}
