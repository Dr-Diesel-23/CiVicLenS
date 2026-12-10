"use client";

import { useEffect, useRef, useState } from "react";
import {
  ApiUser,
  createTelegramLink,
  fetchPushPublicKey,
  fetchTelegramStatus,
  sendTestPush,
  TelegramLink,
  TelegramStatus,
  unlinkTelegram,
} from "@/lib/api";
import { track } from "@/lib/analytics";
import {
  disablePush,
  enablePush,
  getExistingPushSubscription,
  pushSupported,
} from "@/lib/push";

interface AlertsPanelProps {
  user: ApiUser;
  onNotice: (message: string) => void;
}

type Busy = "telegram" | "push" | "test" | null;

export default function AlertsPanel({ user, onNotice }: AlertsPanelProps) {
  const [telegram, setTelegram] = useState<TelegramStatus | null>(null);
  const [link, setLink] = useState<TelegramLink | null>(null);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const permission: NotificationPermission | "unsupported" =
    typeof window !== "undefined" && pushSupported()
      ? Notification.permission
      : "unsupported";

  useEffect(() => {
    mounted.current = true;

    Promise.allSettled([fetchTelegramStatus(), fetchPushPublicKey()]).then(
      ([telegramResult, pushResult]) => {
        if (!mounted.current) return;
        if (telegramResult.status === "fulfilled") {
          setTelegram(telegramResult.value);
        }
        if (pushResult.status === "fulfilled") {
          setPushConfigured(
            Boolean(pushResult.value.configured && pushResult.value.public_key)
          );
        }
      }
    );

    void getExistingPushSubscription().then((subscription) => {
      if (mounted.current) setPushSubscribed(Boolean(subscription));
    });

    return () => {
      mounted.current = false;
    };
  }, []);

  // While a Telegram deep link is open, poll until the bot confirms the link.
  useEffect(() => {
    if (!link || telegram?.linked) return;
    let cancelled = false;

    const timer = setInterval(() => {
      fetchTelegramStatus()
        .then((status) => {
          if (cancelled) return;
          setTelegram(status);
          if (status.linked) {
            setLink(null);
            onNotice("Telegram connected. You will get status updates there.");
            track("telegram_linked", { role: user.role });
          }
        })
        .catch(() => {
          // Keep polling quietly; the user may still be inside Telegram.
        });
    }, 4_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [link, telegram?.linked, onNotice, user.role]);

  async function connectTelegram() {
    setBusy("telegram");
    setError(null);
    try {
      const created = await createTelegramLink();
      setLink(created);
      if (created.bot_username) {
        onNotice(
          `Open @${created.bot_username} on Telegram and press Start to finish connecting.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Telegram linking.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnectTelegram() {
    setBusy("telegram");
    setError(null);
    try {
      const status = await unlinkTelegram();
      setTelegram(status);
      setLink(null);
      onNotice("Telegram disconnected.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect Telegram.");
    } finally {
      setBusy(null);
    }
  }

  async function turnOnPush() {
    setBusy("push");
    setError(null);
    try {
      const result = await enablePush();
      if (result === "granted") {
        setPushSubscribed(true);
        onNotice("Browser alerts enabled for this device.");
        track("web_push_enabled", { role: user.role });
      } else if (result === "denied") {
        setError(
          "Notification permission was blocked. Allow notifications for this site in your browser settings."
        );
      } else if (result === "unconfigured") {
        setError("Web Push is not configured on this server yet.");
      } else {
        setError("This browser does not support Web Push.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable browser alerts.");
    } finally {
      setBusy(null);
    }
  }

  async function turnOffPush() {
    setBusy("push");
    setError(null);
    try {
      await disablePush();
      setPushSubscribed(false);
      onNotice("Browser alerts turned off on this device.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not turn off browser alerts.");
    } finally {
      setBusy(null);
    }
  }

  async function testPush() {
    setBusy("test");
    setError(null);
    try {
      const result = await sendTestPush();
      onNotice(
        result.ok
          ? "Test notification sent. Check your system notifications."
          : "No subscribed device received the test. Enable alerts again."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a test notification.");
    } finally {
      setBusy(null);
    }
  }

  const telegramConfigured = telegram?.configured ?? false;
  const telegramLinked = telegram?.linked ?? false;
  const telegramBusy = busy === "telegram";
  const pushBusy = busy === "push";

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Status alerts</h3>
          <p className="text-xs text-slate-500">
            Get a message when an authority acknowledges, starts, or resolves
            one of your reports.
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Optional
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              ✈️ Telegram
            </span>
            {telegramLinked ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                Connected
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                {telegramConfigured ? "Ready" : "Not configured"}
              </span>
            )}
          </div>

          {telegramLinked ? (
            <>
              <p className="mt-1 text-[11px] text-slate-500">
                Messages go to{" "}
                <span className="font-semibold text-slate-700">
                  {telegram?.username ? `@${telegram.username}` : "your Telegram chat"}
                </span>
                .
              </p>
              <button
                type="button"
                onClick={disconnectTelegram}
                disabled={telegramBusy}
                className="mt-2 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {telegramBusy ? "Working…" : "Disconnect"}
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 text-[11px] text-slate-500">
                {telegramConfigured
                  ? "Connect the CivicLens bot to receive free chat alerts."
                  : "Add a TELEGRAM_BOT_TOKEN to the API to enable this."}
              </p>
              {link ? (
                <div className="mt-2 space-y-2">
                  {link.deep_link && (
                    <a
                      href={link.deep_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                    >
                      Open Telegram ↗
                    </a>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Or send{" "}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
                      /start {link.code}
                    </code>{" "}
                    to the bot. Waiting for confirmation…
                  </p>
                  <button
                    type="button"
                    onClick={() => fetchTelegramStatus().then(setTelegram).catch(() => {})}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    Check status
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={connectTelegram}
                  disabled={!telegramConfigured || telegramBusy}
                  className="mt-2 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {telegramBusy ? "Preparing…" : "Connect Telegram"}
                </button>
              )}
            </>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              🔔 Browser push
            </span>
            {pushSubscribed ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                Enabled here
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                {pushConfigured ? "Ready" : "Not configured"}
              </span>
            )}
          </div>

          <p className="mt-1 text-[11px] text-slate-500">
            {permission === "unsupported"
              ? "This browser does not support Web Push."
              : pushConfigured
                ? "Works on Chrome, Edge, and Firefox over localhost or HTTPS."
                : "Generate VAPID keys on the API to enable this."}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {pushSubscribed ? (
              <>
                <button
                  type="button"
                  onClick={testPush}
                  disabled={busy === "test"}
                  className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busy === "test" ? "Sending…" : "Send test"}
                </button>
                <button
                  type="button"
                  onClick={turnOffPush}
                  disabled={pushBusy}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  {pushBusy ? "Working…" : "Turn off"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={turnOnPush}
                disabled={!pushConfigured || pushBusy || permission === "unsupported"}
                className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {pushBusy ? "Enabling…" : "Enable on this device"}
              </button>
            )}
          </div>
        </div>
      </div>

      {error && <p className="mt-2 text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
