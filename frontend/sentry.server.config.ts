import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN || undefined;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0"),
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
  });
}
