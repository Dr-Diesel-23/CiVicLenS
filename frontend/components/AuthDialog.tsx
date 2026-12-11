"use client";

import { useEffect, useState } from "react";
import {
  ApiError,
  type ApiDepartment,
  type AuthResponse,
  requestOtp,
  verifyOtp,
} from "@/lib/api";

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
  const [step, setStep] = useState<"request" | "verify">("request");
  const [name, setName] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const [phone, setPhone] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [resendWait, setResendWait] = useState(0);
  const [phoneMasked, setPhoneMasked] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<string>("console");
  const [isNewUser, setIsNewUser] = useState(false);
  const [accountName, setAccountName] = useState<string | null>(null);

  // Live resend countdown.
  useEffect(() => {
    if (resendWait <= 0) return;
    const timer = setTimeout(() => setResendWait(resendWait - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendWait]);

  if (!open) return null;

  function handleClose() {
    setStep("request");
    setChallengeId(null);
    setPhoneMasked("");
    setDevCode(null);
    setDelivery("console");
    setOtp("");
    setAccessCode("");
    setError(null);
    setNeedsName(false);
    setIsNewUser(false);
    setAccountName(null);
    setResendWait(0);
    setBusy(false);
    onClose();
  }

  function resetToRequest() {
    setStep("request");
    setChallengeId(null);
    setOtp("");
    setDevCode(null);
    setError(null);
    setResendWait(0);
  }

  function switchMode(next: "citizen" | "authority") {
    setMode(next);
    resetToRequest();
    setNeedsName(false);
    setAccountName(null);
    setIsNewUser(false);
  }

  async function handleRequest(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);
    setDevCode(null);
    try {
      const response = await requestOtp({
        phone: phone.trim(),
        name: needsName ? name.trim() : undefined,
        authorityCode: mode === "authority" ? accessCode.trim() : undefined,
        departmentId: mode === "authority" ? departmentId || undefined : undefined,
      });
      setChallengeId(response.challenge_id);
      setPhoneMasked(response.phone_masked);
      setDevCode(response.debug_code);
      setDelivery(response.delivery);
      setIsNewUser(response.is_new_user);
      setAccountName(response.name);
      setStep("verify");
      setResendWait(response.resend_in);
    } catch (err) {
      if (err instanceof ApiError && err.code === "registration_required") {
        // New number: reveal the name field and keep the user on this step.
        setNeedsName(true);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Could not send the code.");
      }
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
        code: otp.trim(),
      });
      onAuthenticated(auth);
      setName("");
      setPhone("");
      setOtp("");
      setDepartmentId("");
      setAccessCode("");
      setChallengeId(null);
      setPhoneMasked("");
      setDevCode(null);
      setDelivery("console");
      setNeedsName(false);
      setIsNewUser(false);
      setAccountName(null);
      setStep("request");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code incorrect or expired.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none";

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
              Sign in or register
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Returning? Just your mobile number and a one-time code. New
              numbers register with a name.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in"
            className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode("citizen")}
            className={`rounded-lg px-3 py-2 transition ${
              mode === "citizen"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🧑 Citizen
          </button>
          <button
            type="button"
            onClick={() => switchMode("authority")}
            className={`rounded-lg px-3 py-2 transition ${
              mode === "authority"
                ? "bg-white text-emerald-800 shadow-sm"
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
            Mobile number
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
              }}
              placeholder="98765 43210"
              className={inputClass}
            />
            <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-slate-400">
              10-digit Indian mobile, or include +country code.
            </span>
          </label>

          {needsName && (
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Full name{" "}
              <span className="font-normal normal-case text-emerald-700">
                (new account)
              </span>
              <input
                required
                autoFocus
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={mode === "authority" ? "Inspector Rao" : "Rahul V."}
                className={inputClass}
              />
            </label>
          )}

          {mode === "authority" && (
            <>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Department
                <select
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-emerald-600 focus:outline-none"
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
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Enter access code"
                  className={inputClass}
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
              {needsName && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  This number is new. Enter your name once to create the account;
                  future sign-ins only need the code.
                </p>
              )}
              <button
                type="submit"
                disabled={busy || resendWait > 0}
                className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy
                  ? "Sending code…"
                  : resendWait > 0
                    ? `Resend in ${resendWait}s`
                    : needsName
                      ? "Create account & send code"
                      : "Send code"}
              </button>
            </>
          ) : (
            <>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                {isNewUser ? "Creating your account. " : ""}
                {delivery === "console"
                  ? `Demo mode: no SMS is sent to ${phoneMasked || phone}. Use the code shown below.`
                  : `Code sent to ${phoneMasked || phone}. Enter the 6-digit code.`}
              </p>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                One-time code
                <input
                  required
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-center text-lg font-mono tracking-[0.4em] text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Verifying…" : "Verify code"}
              </button>
              <p className="text-[11px] text-slate-400">
                {delivery === "console"
                  ? "Need a fresh code? "
                  : "Didn’t receive it? "}
                {resendWait > 0 ? (
                  `Request again in ${resendWait}s`
                ) : (
                  <button
                    type="button"
                    onClick={resetToRequest}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Request again
                  </button>
                )}
              </p>
            </>
          )}

          {devCode && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span className="font-semibold">Demo mode:</span> your code is{" "}
              <span className="font-mono text-sm font-bold">{devCode}</span>.
              Enter it above. Add Fast2SMS or Twilio keys in{" "}
              <code className="rounded bg-white px-1">backend/.env</code> to send
              real SMS.
            </p>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          {step === "verify" && !isNewUser && accountName && (
            <p className="text-center text-[11px] text-slate-400">
              Signing in as {accountName}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
