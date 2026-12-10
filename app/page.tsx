"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BANGALORE_LOCALITIES,
  buildXIntentUrl,
  generateTrackingNumber,
  GRIEVANCE_CATEGORIES,
} from "@/lib/authorities";
import {
  fromApiReport,
  Grievance,
  GrievanceStatus,
  loadGrievances,
  nextStatus,
  saveGrievances,
} from "@/lib/grievances";
import {
  advanceReportStatus,
  classifyIssue,
  ClassifyResult,
  createReport,
  fetchReports,
  updateReportActions,
} from "@/lib/api";

const STATUS_BADGE: Record<GrievanceStatus, string> = {
  Submitted: "bg-slate-100 text-slate-700 border-slate-200",
  Acknowledged: "bg-amber-50 text-amber-700 border-amber-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const SEVERITY_BADGE: Record<ClassifyResult["severity"], string> = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-rose-100 text-rose-700",
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

type ConnectionMode = "connecting" | "live" | "offline";

interface Coordinates {
  latitude: number;
  longitude: number;
}

export default function Home() {
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [mode, setMode] = useState<ConnectionMode>("connecting");

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    GRIEVANCE_CATEGORIES[0].id
  );
  const [locality, setLocality] = useState(BANGALORE_LOCALITIES[0]);
  const [description, setDescription] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [justSubmitted, setJustSubmitted] = useState<Grievance | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<ClassifyResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchReports()
      .then((result) => {
        if (cancelled) return;
        const mapped = result.items.map(fromApiReport);
        setGrievances(mapped);
        saveGrievances(mapped);
        setMode("live");
      })
      .catch(() => {
        if (cancelled) return;
        setGrievances(loadGrievances());
        setMode("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const selectedCategory = useMemo(
    () =>
      GRIEVANCE_CATEGORIES.find((c) => c.id === selectedCategoryId) ??
      GRIEVANCE_CATEGORIES[0],
    [selectedCategoryId]
  );

  const stats = useMemo(() => {
    const total = grievances.length;
    const resolved = grievances.filter((g) => g.status === "Resolved").length;
    const active = total - resolved;
    return { total, active, resolved };
  }, [grievances]);

  const filteredGrievances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return grievances.filter((g) => {
      const matchesStatus =
        statusFilter === "All" || g.status === statusFilter;
      const matchesQuery =
        !q ||
        g.trackingNumber.toLowerCase().includes(q) ||
        g.locality.toLowerCase().includes(q) ||
        g.authority.shortName.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [grievances, searchQuery, statusFilter]);

  function applyList(updater: (current: Grievance[]) => Grievance[]) {
    setGrievances((current) => {
      const updated = updater(current);
      saveGrievances(updated);
      return updated;
    });
  }

  function resetComposer() {
    setDescription("");
    setReporterName("");
    setImageFile(null);
    setImagePreview(null);
    setAiResult(null);
    setAiError(null);
    setCoordinates(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function clearImage() {
    setImageFile(null);
    setImagePreview(null);
    setAiResult(null);
    setAiError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function analyze(file: File | null) {
    if (!file && !description.trim()) {
      setAiError("Add a photo or a short description first.");
      return;
    }

    setAiLoading(true);
    setAiError(null);
    try {
      const result = await classifyIssue({
        image: file,
        description,
        locality,
      });
      setAiResult(result);
      if (GRIEVANCE_CATEGORIES.some((c) => c.id === result.category_id)) {
        setSelectedCategoryId(result.category_id);
      }
      setDescription((prev) => (prev.trim() ? prev : result.description));
    } catch (error) {
      setAiError(
        error instanceof Error
          ? `AI analysis failed: ${error.message}`
          : "AI analysis failed."
      );
    } finally {
      setAiLoading(false);
    }
  }

  function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAiError("Please choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setAiError("Image is larger than 8 MB. Try a smaller photo.");
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setAiResult(null);
    setAiError(null);
    void analyze(file);
  }

  function applyAiSuggestion() {
    if (!aiResult) return;
    if (GRIEVANCE_CATEGORIES.some((c) => c.id === aiResult.category_id)) {
      setSelectedCategoryId(aiResult.category_id);
    }
    setDescription(aiResult.description);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser.");
      return;
    }

    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocating(false);
      },
      (error) => {
        setLocationError(error.message || "Could not read your location.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  }

  function buildLocalReport(): Grievance {
    const now = new Date().toISOString();
    return {
      id: `local-${Date.now()}`,
      trackingNumber: generateTrackingNumber(),
      categoryId: selectedCategory.id,
      categoryLabel: selectedCategory.label,
      authority: selectedCategory.authority,
      locality,
      description: description.trim(),
      reporterName: reporterName.trim() || "Bengaluru Citizen",
      status: "Submitted",
      createdAt: now,
      updatedAt: now,
      authorityRemark:
        "Grievance saved on this device. The API was unreachable, so it has not been sent to the server yet.",
      taggedOnSocial: false,
      submittedToPortal: false,
      aiConfidence: aiResult?.confidence,
      aiSummary: aiResult?.title,
    };
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!description.trim() || submitting) return;

    setSubmitting(true);
    setNotice(null);

    if (mode !== "offline") {
      try {
        const form = new FormData();
        form.append("category_id", selectedCategory.id);
        form.append("locality", locality);
        form.append("description", description.trim());
        form.append("reporter_name", reporterName.trim());
        if (coordinates) {
          form.append("latitude", String(coordinates.latitude));
          form.append("longitude", String(coordinates.longitude));
        }
        if (aiResult) {
          form.append("ai_category", aiResult.category_id);
          form.append("ai_confidence", String(aiResult.confidence));
          form.append("ai_summary", aiResult.title);
        }
        if (imageFile) {
          form.append("image", imageFile);
        }

        const result = await createReport(form);
        const mapped = fromApiReport(result.report);

        applyList((current) => [
          mapped,
          ...current.filter((item) => item.id !== mapped.id),
        ]);
        setJustSubmitted(mapped);
        setMode("live");

        if (result.possible_duplicate) {
          setNotice(
            `Heads up: this looks similar to ${result.possible_duplicate.tracking_number} already reported nearby. Authorities may merge them.`
          );
        }

        resetComposer();
        return;
      } catch (error) {
        setMode("offline");
        setNotice(
          error instanceof Error && error.message
            ? `API unavailable (${error.message}). Report saved locally in this browser.`
            : "API unavailable. Report saved locally in this browser."
        );
      }
    }

    const localReport = buildLocalReport();
    applyList((current) => [localReport, ...current]);
    setJustSubmitted(localReport);
    resetComposer();
    setSubmitting(false);
  }

  async function handleAdvanceStatus(id: string) {
    const existing = grievances.find((g) => g.id === id);
    if (!existing || existing.status === "Resolved") return;

    if (mode === "live") {
      try {
        const updated = fromApiReport(await advanceReportStatus(id));
        applyList((current) =>
          current.map((item) => (item.id === id ? updated : item))
        );
        setJustSubmitted((prev) => (prev?.id === id ? updated : prev));
        return;
      } catch {
        setMode("offline");
        setNotice("Could not reach the API. Status updated locally only.");
      }
    }

    const { status, remark } = nextStatus(
      existing.status,
      existing.authority.shortName
    );
    const updated: Grievance = {
      ...existing,
      status,
      authorityRemark: remark,
      updatedAt: new Date().toISOString(),
    };
    applyList((current) =>
      current.map((item) => (item.id === id ? updated : item))
    );
    setJustSubmitted((prev) => (prev?.id === id ? updated : prev));
  }

  async function markAction(
    id: string,
    field: "taggedOnSocial" | "submittedToPortal"
  ) {
    if (mode === "live") {
      try {
        const patch =
          field === "taggedOnSocial"
            ? { tagged_on_social: true }
            : { submitted_to_portal: true };
        const updated = fromApiReport(await updateReportActions(id, patch));
        applyList((current) =>
          current.map((item) => (item.id === id ? updated : item))
        );
        setJustSubmitted((prev) => (prev?.id === id ? updated : prev));
        return;
      } catch {
        setMode("offline");
      }
    }

    const updated = grievances.map((item) =>
      item.id === id ? { ...item, [field]: true } : item
    );
    applyList(() => updated);
    setJustSubmitted((prev) =>
      prev?.id === id ? { ...prev, [field]: true } : prev
    );
  }

  function copyTracking(trackingNumber: string) {
    navigator.clipboard?.writeText(trackingNumber);
    setCopiedId(trackingNumber);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const modeBadge =
    mode === "live"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : mode === "offline"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-slate-200 bg-slate-50 text-slate-600";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white shadow-sm">
              CL
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                CivicLens{" "}
                <span className="text-sm font-medium text-indigo-600">
                  Bengaluru
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Report civic issues • Tag BBMP, BESCOM, BWSSB & BTP • Track
                resolution
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span
              className={`rounded-lg border px-3 py-1.5 ${modeBadge}`}
              title={
                mode === "live"
                  ? "Connected to the FastAPI backend"
                  : mode === "offline"
                    ? "Backend unreachable — using localStorage"
                    : "Checking backend connection"
              }
            >
              {mode === "live"
                ? "● Live API"
                : mode === "offline"
                  ? "● Offline demo"
                  : "● Connecting…"}
            </span>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              Total: <span className="font-bold text-slate-900">{stats.total}</span>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-blue-700">
              Active: <span className="font-bold">{stats.active}</span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-700">
              Resolved: <span className="font-bold">{stats.resolved}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Submit Grievance */}
        <section className="space-y-4 lg:col-span-5">
          {notice && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-semibold text-amber-700 hover:text-amber-900"
                aria-label="Dismiss notice"
              >
                ✕
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">
              Report a Grievance
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Add a photo and let CivicLens classify the issue and draft the
              complaint for you.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Photo + AI */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Photo Evidence
                </label>
                <input
                  ref={fileInputRef}
                  id="photo"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageSelect}
                  className="sr-only"
                />

                {imagePreview ? (
                  <div className="relative overflow-hidden rounded-xl border border-slate-200">
                    <img
                      src={imagePreview}
                      alt="Selected civic issue"
                      className="h-44 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={clearImage}
                      className="absolute right-2 top-2 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-900"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="photo"
                    className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40"
                  >
                    <span className="text-2xl">📷</span>
                    <span className="text-sm font-medium text-slate-700">
                      Tap to add a photo
                    </span>
                    <span className="text-[11px] text-slate-400">
                      JPEG, PNG or WebP · up to 8 MB
                    </span>
                  </label>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void analyze(imageFile)}
                    disabled={
                      aiLoading || (!imageFile && !description.trim())
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {aiLoading ? (
                      <>
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-300 border-t-indigo-700" />
                        Analysing…
                      </>
                    ) : (
                      <>✨ Suggest category & complaint</>
                    )}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    {mode === "live"
                      ? "Photo is sent to your CivicLens API"
                      : "Start the API for AI analysis"}
                  </span>
                </div>

                {aiError && (
                  <p className="mt-2 text-xs text-rose-600">{aiError}</p>
                )}

                {aiResult && (
                  <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                        AI suggestion
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-indigo-700">
                          {Math.round(aiResult.confidence * 100)}% confidence
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold capitalize ${SEVERITY_BADGE[aiResult.severity]}`}
                        >
                          {aiResult.severity}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {aiResult.title}
                    </p>
                    <p className="mt-1 line-clamp-3 text-xs text-slate-600">
                      {aiResult.description}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        {aiResult.engine === "heuristic"
                          ? "Keyword fallback"
                          : aiResult.engine}{" "}
                        · {aiResult.department_short_name}
                      </span>
                      <button
                        type="button"
                        onClick={applyAiSuggestion}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                      >
                        Apply to form
                      </button>
                    </div>
                    {aiResult.notes && (
                      <p className="mt-2 border-t border-indigo-100 pt-2 text-[11px] text-indigo-700/80">
                        {aiResult.notes}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Category Grid */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Issue Category
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {GRIEVANCE_CATEGORIES.map((cat) => {
                    const active = cat.id === selectedCategoryId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition ${
                          active
                            ? "border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-600"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-base">{cat.icon}</span>
                        <span className="leading-tight">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Auto-Tagged Authority Banner */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-indigo-900">
                    Auto-Tagged: {selectedCategory.authority.shortName}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 shadow-xs">
                    {selectedCategory.authority.xHandle}
                  </span>
                </div>
                <p className="mt-1 text-indigo-700">
                  {selectedCategory.authority.name} • Helpline:{" "}
                  <span className="font-semibold">
                    {selectedCategory.authority.helpline}
                  </span>
                </p>
              </div>

              {/* Locality + location */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="locality"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    Locality / Ward
                  </label>
                  <button
                    type="button"
                    onClick={useMyLocation}
                    disabled={locating}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                  >
                    {locating ? "Locating…" : coordinates ? "Refresh location" : "📍 Use my location"}
                  </button>
                </div>
                <select
                  id="locality"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {BANGALORE_LOCALITIES.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
                {coordinates && (
                  <p className="mt-1.5 flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-700">
                    <span>
                      Attached: {coordinates.latitude.toFixed(5)},{" "}
                      {coordinates.longitude.toFixed(5)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCoordinates(null)}
                      className="font-semibold hover:text-emerald-900"
                    >
                      Clear
                    </button>
                  </p>
                )}
                {locationError && (
                  <p className="mt-1.5 text-[11px] text-rose-600">
                    {locationError}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="description"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Grievance Details
                </label>
                <textarea
                  id="description"
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={selectedCategory.placeholder}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  AI drafts this for you — edit anything before submitting.
                </p>
              </div>

              {/* Reporter Name */}
              <div>
                <label
                  htmlFor="reporter"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Your Name (Optional)
                </label>
                <input
                  id="reporter"
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="e.g., Rahul V."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !description.trim()}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? "Submitting…"
                  : "Generate Tracking ID & Tag Authority"}
              </button>
            </form>

            {/* Post-Submission Action Card */}
            {justSubmitted && (
              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    Grievance Registered
                  </span>
                  <button
                    type="button"
                    onClick={() => copyTracking(justSubmitted.trackingNumber)}
                    className="rounded-md bg-white px-2 py-1 font-mono text-xs font-bold text-emerald-700 shadow-xs hover:bg-emerald-100"
                  >
                    {copiedId === justSubmitted.trackingNumber
                      ? "Copied!"
                      : justSubmitted.trackingNumber}
                  </button>
                </div>
                <p className="mt-2 text-xs text-emerald-800">
                  Now dispatch your complaint to{" "}
                  <strong>{justSubmitted.authority.shortName}</strong> on social
                  media and their official help portal:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={buildXIntentUrl(
                      justSubmitted.authority,
                      justSubmitted.categoryLabel,
                      justSubmitted.locality,
                      justSubmitted.description,
                      justSubmitted.trackingNumber
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      markAction(justSubmitted.id, "taggedOnSocial")
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Tag {justSubmitted.authority.xHandle} on X ↗
                  </a>
                  <a
                    href={justSubmitted.authority.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      markAction(justSubmitted.id, "submittedToPortal")
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Open {justSubmitted.authority.portalName} ↗
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Track Grievances */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Track Grievances
                </h2>
                <p className="text-sm text-slate-500">
                  Search by tracking number (e.g., CL-BLR-2026-4821) or locality.
                </p>
              </div>
            </div>

            {/* Search & Filter */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tracking ID, locality, or authority..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Acknowledged">Acknowledged</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            {/* Grievance List */}
            <div className="mt-5 space-y-4">
              {filteredGrievances.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  No grievances match your search.
                </div>
              ) : (
                filteredGrievances.map((g) => (
                  <article
                    key={g.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyTracking(g.trackingNumber)}
                            title="Copy tracking number"
                            className="font-mono text-xs font-bold text-indigo-600 hover:underline"
                          >
                            {copiedId === g.trackingNumber
                              ? "Copied!"
                              : g.trackingNumber}
                          </button>
                          <span className="text-xs text-slate-400">•</span>
                          <span className="text-xs font-medium text-slate-600">
                            {g.locality}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-slate-900">
                          {g.categoryLabel}{" "}
                          <span className="font-normal text-slate-500">
                            → {g.authority.shortName} ({g.authority.xHandle})
                          </span>
                        </h3>
                      </div>

                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGE[g.status]
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>

                    {g.imageUrl && (
                      <img
                        src={g.imageUrl}
                        alt={`Photo evidence for ${g.categoryLabel}`}
                        loading="lazy"
                        className="mt-3 h-40 w-full rounded-lg border border-slate-100 object-cover"
                      />
                    )}

                    <p className="mt-2 text-sm text-slate-700">
                      {g.description}
                    </p>

                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">
                        Authority Update:
                      </span>{" "}
                      {g.authorityRemark}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-slate-500">
                        <span>By {g.reporterName}</span>
                        {g.aiConfidence != null && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                            ✨ AI {Math.round(g.aiConfidence * 100)}%
                          </span>
                        )}
                        {g.taggedOnSocial && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                            ✓ Tagged on X
                          </span>
                        )}
                        {g.submittedToPortal && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                            ✓ Portal Sent
                          </span>
                        )}
                      </div>

                      {g.status !== "Resolved" && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceStatus(g.id)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 transition hover:bg-indigo-100"
                        >
                          Simulate Authority Update →
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
