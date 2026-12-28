"use client";

import { useEffect, useState } from "react";
import {
  ApiError,
  type ApiDepartment,
  type AuthResponse,
  requestOtp,
  verifyOtp,
} from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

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
  const { t } = useLanguage();
  const [mode, setMode] = useState<"citizen" | "authority" | "admin">("citizen");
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

  function switchMode(next: "citizen" | "authority" | "admin") {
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
        adminCode: mode === "admin" ? accessCode.trim() : undefined,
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
              {t("auth.title")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{t("auth.subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t("auth.close")}
            className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode("citizen")}
            className={`rounded-lg px-2 py-2 transition ${
              mode === "citizen"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t("auth.citizenTab")}
          </button>
          <button
            type="button"
            onClick={() => switchMode("authority")}
            className={`rounded-lg px-2 py-2 transition ${
              mode === "authority"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t("auth.authorityTab")}
          </button>
          <button
            type="button"
            onClick={() => switchMode("admin")}
            className={`rounded-lg px-2 py-2 transition ${
              mode === "admin"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t("auth.adminTab")}
          </button>
        </div>

        <form
          onSubmit={step === "request" ? handleRequest : handleVerify}
          className="mt-4 space-y-3"
        >
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t("auth.mobile")}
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
              {t("auth.mobileHint")}
            </span>
          </label>

          {needsName && (
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t("auth.fullName")}{" "}
              <span className="font-normal normal-case text-emerald-700">
                {t("auth.newAccount")}
              </span>
              <input
                required
                autoFocus
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  mode === "authority"
                    ? "Inspector Rao"
                    : mode === "admin"
                      ? "CivicLens Admin"
                      : "Rahul V."
                }
                className={inputClass}
              />
            </label>
          )}

          {mode === "authority" && (
            <>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("auth.department")}
                <select
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="">{t("auth.selectDepartment")}</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.short_name} — {department.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("auth.accessCode")}
                <input
                  required
                  type="password"
                  autoComplete="off"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder={t("auth.accessCodePlaceholder")}
                  className={inputClass}
                />
              </label>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                {t("auth.accessNote")}
              </p>
            </>
          )}

          {mode === "admin" && (
            <>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("auth.adminCode")}
                <input
                  required
                  type="password"
                  autoComplete="off"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder={t("auth.adminCodePlaceholder")}
                  className={inputClass}
                />
              </label>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                {t("auth.adminAccessNote")}
              </p>
            </>
          )}

          {step === "request" ? (
            <>
              {needsName && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  {t("auth.newNumberNote")}
                </p>
              )}
              <button
                type="submit"
                disabled={busy || resendWait > 0}
                className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy
                  ? t("auth.sending")
                  : resendWait > 0
                    ? t("auth.resendIn", { seconds: resendWait })
                    : needsName
                      ? t("auth.createAccount")
                      : t("auth.sendCode")}
              </button>
            </>
          ) : (
            <>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                {isNewUser ? t("auth.creatingAccount") : ""}
                {delivery === "console"
                  ? t("auth.demoNoSms", { phone: phoneMasked || phone })
                  : t("auth.codeSent", { phone: phoneMasked || phone })}
              </p>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("auth.otpLabel")}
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
                {busy ? t("auth.verifying") : t("auth.verify")}
              </button>
              <p className="text-[11px] text-slate-400">
                {delivery === "console"
                  ? t("auth.needFresh")
                  : t("auth.didntReceive")}
                {resendWait > 0 ? (
                  t("auth.requestIn", { seconds: resendWait })
                ) : (
                  <button
                    type="button"
                    onClick={resetToRequest}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {t("auth.requestAgain")}
                  </button>
                )}
              </p>
            </>
          )}

          {devCode && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span className="font-semibold">{t("auth.demoPrefix")}</span>
              <span className="font-mono text-sm font-bold">{devCode}</span>
              {t("auth.demoSuffix")}
            </p>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          {step === "verify" && !isNewUser && accountName && (
            <p className="text-center text-[11px] text-slate-400">
              {t("auth.signingInAs", { name: accountName })}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
