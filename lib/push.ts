import {
  deletePushSubscription,
  fetchPushPublicKey,
  savePushSubscription,
} from "./api";

export type PushPermissionResult =
  | "granted"
  | "denied"
  | "unsupported"
  | "unconfigured";

const SW_PATH = "/sw.js";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output.buffer;
}

async function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(SW_PATH, {
    scope: "/",
  });
  await navigator.serviceWorker.ready;
  return registration;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return (await registration?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

export async function enablePush(): Promise<PushPermissionResult> {
  if (!pushSupported()) return "unsupported";

  const key = await fetchPushPublicKey().catch(() => null);
  if (!key?.configured || !key.public_key) return "unconfigured";

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";

  const registration = await registerServiceWorker();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key.public_key),
    });
  }

  await savePushSubscription(subscription.toJSON());
  return "granted";
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  try {
    await deletePushSubscription(endpoint);
  } catch {
    // Even if the server forgets it, unsubscribing locally is still right.
  }
  await subscription.unsubscribe();
  try {
    await registration?.unregister();
  } catch {
    // ignore
  }
}

export async function registerServiceWorkerOnly(): Promise<void> {
  if (!pushSupported()) return;
  try {
    await navigator.serviceWorker.register(SW_PATH, { scope: "/" });
  } catch {
    // Service workers can be blocked by the browser; push stays unavailable.
  }
}
