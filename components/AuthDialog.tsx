"use client";

import { useState } from "react";
import { type ApiDepartment, type AuthResponse, requestOtp, verifyOtp } from "@/lib/api";

interface AuthDialogProps {
  open: boolean;
  departments: ApiDepartment[];
  onClose: () => void;
  onAuthenticated: (auth: AuthResponse) => void;
}

export default function AuthDialog({
  open,
  departments,
  onClose,
  onAuthenticated,
}: AuthDialogProps) {
  const [mode, setMode] = useState<"citizen" | "authority">("citizen");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"request" | "verify">("request");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [resendWait, setResendWait] = useState(0);
  const [phoneMasked, setPhoneMasked] = useState("");

  if (!open) return null;

  async function handleRequest(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);
    try {
      const response = await requestOtp({
        name: name.trim(),
        phone: phone.trim(),
        authorityCode: mode === "authority" ? code.trim() : undefined,
        departmentId:
          mode === "authority" ? departmentId || undefined : undefined,
      });
      setChallengeId(response.challenge_id);
      setPhoneMasked(response.phone_masked);
      setStep("verify");
      if (resendWait > 0) setResendWait(resendWait);
      // The debug code is returned for local console demos only.
      if (response.debug_code) {
        setError(
          `Development OTP: ${response.debug_code} (enter it below). Real OTPs are sent by SMS.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !challengeId) return;

    setBusy(true);
    setError(null);
    try {
      const auth = await verifyOtp({
        challenge_id: challengeId,
        phone: phone.trim(),
        code: code.trim(),
      });
      onAuthenticated(auth);
      setName("");
      setPhone("");
      setCode("");
      setDepartmentId("");
      setChallengeId(null);
      setPhoneMasked("");
      setStep("request");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code incorrect or expired.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="auth-title" className="text-lg font-bold text-slate-900">
              Sign in to CivicLens
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your phone number. We’ll send a one-time code — no password
              needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("citizen");
              setStep("request");
              setChallengeId(null);
            }}
            className={`rounded-lg px-3 py-2 transition ${
              mode === "citizen"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🧑 Citizen
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("authority");
              setStep("request");
              setChallengeId(null);
            }}
            className={`rounded-lg px-3 py-2 transition ${
              mode === "authority"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🏛️ Authority
          </button>
        </div>

        <form
          onSubmit={step === "request" ? handleRequest : handleVerify}
          className="mt-4 space-y-3"
        >
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Full name
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={mode === "authority" ? "Inspector Rao" : "Rahul V."}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Phone number
            <input
              required
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98765 43210"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          {mode === "authority" && (
            <>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Department
                <select
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select your department</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.short_name} — {department.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Authority access code
                <input
                  required
                  type="password"
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter access code"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                Authority access is restricted. Contact the CivicLens
                administrator if you need a department account.
              </p>
            </>
          )}

          {step === "request" ? (
            <>
              {phoneMasked && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Pending code for {phoneMasked}.
                </p>
              )}
              <button
                type="submit"
                disabled={busy || resendWait > 0}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy
                  ? "Sending code…"
                  : resendWait > 0
                    ? `Resend in ${resendWait}s`
                    : "Send code"}
              </button>
            </>
          ) : (
            <>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                Code sent to {phoneMasked || phone}. Enter the 6-digit code.
              </p>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                One-time code
                <input
                  required
                  inputMode="numeric"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Verifying…" : "Verify code"}
              </button>
              <p className="text-[11px] text-slate-400">
                Didn’t receive it?{" "}
                {resendWait > 0 ? (
                  `Request again in ${resendWait}s`
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep("request")}
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Request again
                  </button>
                )}
              </p>
            </>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
