import posthog from "posthog-js";

type AnalyticsValue = string | number | boolean | null | undefined;

let initialized = false;

function plausible(event: string, props?: Record<string, AnalyticsValue>) {
  if (typeof window === "undefined") return;
  const tracker = (
    window as unknown as {
      plausible?: (
        event: string,
        options?: { props?: Record<string, AnalyticsValue> }
      ) => void;
    }
  ).plausible;
  if (typeof tracker === "function") {
    tracker(event, props ? { props } : undefined);
  }
}

export function initAnalytics(): void {
  if (initialized || typeof window === "undefined") return;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;

  try {
    posthog.init(key, {
      api_host:
        process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      capture_pageview: true,
      capture_pageleave: true,
      person_profiles: "identified_only",
      disable_session_recording: true,
      autocapture: false,
    });
    initialized = true;
  } catch (error) {
    console.warn("PostHog could not start:", error);
  }
}

export function track(
  event: string,
  props?: Record<string, AnalyticsValue>
): void {
  plausible(event, props);
  if (!initialized) return;
  try {
    posthog.capture(event, props);
  } catch {
    // Analytics must never break the app.
  }
}

export function identifyUser(user: {
  id: string;
  role: "citizen" | "authority" | "admin";
  department?: string | null;
}): void {
  if (!initialized) return;
  try {
    posthog.identify(user.id, {
      role: user.role,
      department: user.department ?? undefined,
    });
  } catch {
    // ignore
  }
}

export function resetAnalytics(): void {
  if (!initialized) return;
  try {
    posthog.reset();
  } catch {
    // ignore
  }
}
