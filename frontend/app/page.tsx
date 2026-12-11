"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AUTHORITIES,
  BANGALORE_LOCALITIES,
  buildXIntentUrl,
  detectLocality,
  generateTrackingNumber,
  GRIEVANCE_CATEGORIES,
  isWithinBengaluru,
  localityPoint,
  nearestLocality,
} from "@/lib/authorities";
import {
  fromApiReport,
  Grievance,
  loadGrievances,
  saveGrievances,
} from "@/lib/grievances";
import {
  ApiDepartment,
  ApiIntegrations,
  ApiStatus,
  ApiUser,
  AuthResponse,
  classifyIssue,
  ClassifyResult,
  createReport,
  fetchMe,
  fetchMeta,
  fetchReports,
  logout,
  postReportToX,
  reverseGeocode,
  updateReportActions,
  updateReportStatus,
} from "@/lib/api";
import { clearSession, getStoredUser, saveSession } from "@/lib/session";
import { identifyUser, resetAnalytics, track } from "@/lib/analytics";
import AuthDialog from "@/components/AuthDialog";
import AlertsPanel from "@/components/AlertsPanel";
import MapPicker, { MapCoordinates } from "@/components/MapPicker";
import ReportCard from "@/components/ReportCard";
import AuthorityConsole from "@/components/AuthorityConsole";

const SEVERITY_BADGE: Record<ClassifyResult["severity"], string> = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-rose-100 text-rose-700",
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const FALLBACK_DEPARTMENTS: ApiDepartment[] = Object.values(AUTHORITIES).map(
  (authority) => ({
    id: authority.id,
    name: authority.name,
    short_name: authority.shortName,
    x_handle: authority.xHandle,
    portal_name: authority.portalName,
    portal_url: authority.portalUrl,
    helpline: authority.helpline,
  })
);

type ConnectionMode = "connecting" | "live" | "offline";

type Tab = "report" | "track" | "mine" | "authority";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "report", label: "Report an issue", icon: "📝" },
  { id: "track", label: "Track", icon: "🔎" },
  { id: "mine", label: "My reports", icon: "👤" },
  { id: "authority", label: "Authority console", icon: "🏛️" },
];

export default function Home() {
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [mode, setMode] = useState<ConnectionMode>("connecting");
  const [tab, setTab] = useState<Tab>("report");

  const [user, setUser] = useState<ApiUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [departments, setDepartments] =
    useState<ApiDepartment[]>(FALLBACK_DEPARTMENTS);
  const [integrations, setIntegrations] = useState<ApiIntegrations>({
    reverse_geocoding: true,
    telegram: false,
    web_push: false,
    x_posting: false,
  });

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    GRIEVANCE_CATEGORIES[0].id
  );
  const [locality, setLocality] = useState(BANGALORE_LOCALITIES[0]);
  const [detectedLocality, setDetectedLocality] = useState<string | null>(null);
  const localityTouchedRef = useRef(false);
  const [description, setDescription] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [justSubmitted, setJustSubmitted] = useState<Grievance | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<ClassifyResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [coordinates, setCoordinates] = useState<MapCoordinates | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [postingX, setPostingX] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [myReports, setMyReports] = useState<Grievance[]>([]);
  const [myLoading, setMyLoading] = useState(false);
  const [authorityReports, setAuthorityReports] = useState<Grievance[]>([]);
  const [authorityLoading, setAuthorityLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;

    fetchMeta()
      .then((meta) => {
        if (!cancelled && meta.departments.length > 0) {
          setDepartments(meta.departments);
        }
        if (!cancelled && meta.integrations) {
          setIntegrations(meta.integrations);
        }
      })
      .catch(() => {
        // Keep the built-in department list when the API is offline.
      });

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
    const stored = getStoredUser<ApiUser>();
    if (!stored) return;

    let cancelled = false;
    fetchMe()
      .then((current) => {
        if (cancelled) return;
        setUser(current);
        setDepartments((list) =>
          current.department
            ? [
                ...list.filter((item) => item.id !== current.department?.id),
                current.department,
              ]
            : list
        );
      })
      .catch(() => {
        if (cancelled) return;
        clearSession();
        setUser(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    if (tab === "mine") {
      fetchReports({ mine: true })
        .then((result) => {
          if (cancelled) return;
          setMyReports(result.items.map(fromApiReport));
        })
        .catch(() => {
          if (!cancelled) setMyReports([]);
        })
        .finally(() => {
          if (!cancelled) setMyLoading(false);
        });
    }

    if (tab === "authority" && user.role === "authority") {
      fetchReports({ departmentId: user.department?.id, limit: 300 })
        .then((result) => {
          if (cancelled) return;
          setAuthorityReports(result.items.map(fromApiReport));
        })
        .catch(() => {
          if (!cancelled) setAuthorityReports([]);
        })
        .finally(() => {
          if (!cancelled) setAuthorityLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [tab, user]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  useEffect(() => {
    if (!coordinates) {
      setTimeout(() => setAddress(""), 0);
      return;
    }

    const { latitude, longitude } = coordinates;

    const fallBackToNearest = () => {
      if (localityTouchedRef.current) return;
      const nearest = nearestLocality(latitude, longitude);
      if (isWithinBengaluru(latitude, longitude)) {
        setLocality(nearest.name);
        setLocationHint(
          `Pin set. Nearest covered locality: ${nearest.name} (${(
            nearest.distanceMeters / 1000
          ).toFixed(1)} km). You can change it above.`
        );
      }
    };

    if (mode === "offline" || !integrations.reverse_geocoding) {
      const fallbackTimer = setTimeout(fallBackToNearest, 0);
      return () => clearTimeout(fallbackTimer);
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      reverseGeocode(latitude, longitude)
        .then((result) => {
          if (cancelled) return;
          setAddress(result.display_name?.trim() || "");
          const detected = detectLocality(result);
          if (detected) {
            setDetectedLocality(detected);
            if (!localityTouchedRef.current) {
              setLocality(detected);
              setLocationHint(
                `Pin set. Detected ${detected} from the map address — change it above if the ward is wrong.`
              );
            }
          } else {
            fallBackToNearest();
          }
        })
        .catch(() => {
          if (!cancelled) fallBackToNearest();
        });
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [coordinates, mode, integrations.reverse_geocoding]);

  const selectedCategory = useMemo(
    () =>
      GRIEVANCE_CATEGORIES.find((c) => c.id === selectedCategoryId) ??
      GRIEVANCE_CATEGORIES[0],
    [selectedCategoryId]
  );

  const aiIsHeuristic = aiResult?.engine === "heuristic";
  const aiHasEvidence =
    aiResult != null && (!aiIsHeuristic || aiResult.evidence.length > 0);

  const stats = useMemo(() => {
    const total = grievances.length;
    const resolved = grievances.filter((g) => g.status === "Resolved").length;
    return { total, active: total - resolved, resolved };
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
        (g.address ?? "").toLowerCase().includes(q) ||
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

  function replaceEverywhere(updated: Grievance) {
    applyList((current) =>
      current.map((item) => (item.id === updated.id ? updated : item))
    );
    setMyReports((current) =>
      current.map((item) => (item.id === updated.id ? updated : item))
    );
    setAuthorityReports((current) =>
      current.map((item) => (item.id === updated.id ? updated : item))
    );
    setJustSubmitted((prev) => (prev?.id === updated.id ? updated : prev));
  }

  function refreshAll() {
    fetchReports()
      .then((result) => {
        const mapped = result.items.map(fromApiReport);
        setGrievances(mapped);
        saveGrievances(mapped);
        setMode("live");
      })
      .catch(() => setMode("offline"));
  }

  function resetComposer() {
    setDescription("");
    setReporterName("");
    setImageFile(null);
    setImagePreview(null);
    setAiResult(null);
    setAiError(null);
    setCoordinates(null);
    setAddress(null);
    setLocationHint(null);
    setLocationError(null);
    setShowMap(false);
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
      const result = await classifyIssue({ image: file, description, locality });
      setAiResult(result);
      track("ai_suggestion", {
        category: result.category_id,
        engine: result.engine,
        severity: result.severity,
        confidence: Math.round(result.confidence * 100),
        evidence: result.evidence.join(", "),
      });
      const hasEvidence =
        result.engine !== "heuristic" || result.evidence.length > 0;
      if (hasEvidence) {
        if (GRIEVANCE_CATEGORIES.some((c) => c.id === result.category_id)) {
          setSelectedCategoryId(result.category_id);
        }
        setDescription((prev) => (prev.trim() ? prev : result.description));
      }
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
    const hasEvidence =
      aiResult.engine !== "heuristic" || aiResult.evidence.length > 0;
    if (
      hasEvidence &&
      GRIEVANCE_CATEGORIES.some((c) => c.id === aiResult.category_id)
    ) {
      setSelectedCategoryId(aiResult.category_id);
    }
    if (hasEvidence) setDescription(aiResult.description);
  }

  function adoptCoordinates(next: MapCoordinates, accuracyMeters?: number) {
    setCoordinates(next);
    setAddress(null);
    setLocationError(null);
    localityTouchedRef.current = false;

    const nearest = nearestLocality(next.latitude, next.longitude);
    const km = nearest.distanceMeters / 1000;
    const accuracy =
      accuracyMeters != null ? ` (±${Math.round(accuracyMeters)} m)` : "";

    if (isWithinBengaluru(next.latitude, next.longitude)) {
      if (mode === "offline" || !integrations.reverse_geocoding) {
        setLocality(nearest.name);
        setLocationHint(
          `Pin set${accuracy}. Nearest covered locality: ${nearest.name} (${km.toFixed(
            1
          )} km). You can change it above.`
        );
      } else {
        setLocationHint(
          `Pin set${accuracy}. Reading the area from the map address…`
        );
      }
    } else {
      setLocationHint(
        `Pin set${accuracy}, but this looks outside Bengaluru. Pick the closest ward manually.`
      );
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationError(
        "This browser does not support geolocation. Drop a pin on the map instead."
      );
      setShowMap(true);
      return;
    }

    setLocating(true);
    setLocationError(null);
    setLocationHint(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        adoptCoordinates(
          {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          position.coords.accuracy
        );
        setShowMap(true);
        setLocating(false);
      },
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Location permission was blocked. Allow it in your browser settings, or drop a pin on the map."
            : error.code === error.POSITION_UNAVAILABLE
              ? "Your device could not determine a location. Drop a pin on the map instead."
              : "The location request timed out. Try again, or drop a pin on the map.";
        setLocationError(message);
        setLocationHint(
          "The map is open below — tap the exact spot to attach coordinates."
        );
        setShowMap(true);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  }

  function buildLocalReport(): Grievance {
    const now = new Date().toISOString();
    return {
      id: `local-${Date.now()}`,
      trackingNumber: generateTrackingNumber(),
      ownerId: user?.id ?? null,
      categoryId: selectedCategory.id,
      categoryLabel: selectedCategory.label,
      authority: selectedCategory.authority,
      locality,
      address: coordinates && address ? address : null,
      description: description.trim(),
      reporterName:
        reporterName.trim() || user?.name || "Bengaluru Citizen",
      status: "Submitted",
      createdAt: now,
      updatedAt: now,
      authorityRemark:
        "Grievance saved on this device. The API was unreachable, so it has not been sent to the server yet.",
      taggedOnSocial: false,
      submittedToPortal: false,
      aiConfidence: aiResult?.confidence,
      aiSummary: aiResult?.title,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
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
        if (coordinates && address) form.append("address", address);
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
        setMyReports((current) => [
          mapped,
          ...current.filter((item) => item.id !== mapped.id),
        ]);
        setJustSubmitted(mapped);
        setMode("live");
        track("report_submitted", {
          mode: "live",
          category: mapped.categoryId,
          locality: mapped.locality,
          has_photo: Boolean(imageFile),
          has_location: Boolean(coordinates),
        });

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
    track("report_submitted", {
      mode: "offline",
      category: localReport.categoryId,
      locality: localReport.locality,
    });
    resetComposer();
    setSubmitting(false);
  }

  async function postToX(grievance: Grievance) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setPostingX(grievance.id);
    setNotice(null);
    try {
      const result = await postReportToX(grievance.id);
      replaceEverywhere({
        ...grievance,
        taggedOnSocial: true,
        xPostUrl: result.url,
      });
      track("x_posted", {
        tracking: grievance.trackingNumber,
        category: grievance.categoryId,
      });
      setNotice(
        result.url
          ? "Posted to X. Open the post from the grievance card."
          : "Posted to X."
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not post this report to X."
      );
    } finally {
      setPostingX(null);
    }
  }

  async function handleAuthorityUpdate(
    id: string,
    status: ApiStatus,
    remark: string
  ) {
    const updated = fromApiReport(
      await updateReportStatus(id, { status, remark: remark || undefined })
    );
    replaceEverywhere(updated);
    track("status_updated", { status, tracking: updated.trackingNumber });
    return;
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
        replaceEverywhere(fromApiReport(await updateReportActions(id, patch)));
        return;
      } catch {
        setMode("offline");
      }
    }

    const existing = grievances.find((item) => item.id === id);
    if (existing) replaceEverywhere({ ...existing, [field]: true });
  }

  function handleAuthenticated(auth: AuthResponse) {
    saveSession(auth.access_token, auth.user);
    setUser(auth.user);
    identifyUser({
      id: auth.user.id,
      role: auth.user.role,
      department: auth.user.department?.id ?? null,
    });
    track("signed_in", {
      role: auth.user.role,
      department: auth.user.department?.id ?? "none",
    });
    setDepartments((list) =>
      auth.user.department
        ? [
            ...list.filter((item) => item.id !== auth.user.department?.id),
            auth.user.department,
          ]
        : list
    );
    if (!reporterName.trim()) setReporterName(auth.user.name);
    setNotice(
      auth.user.role === "authority"
        ? `Signed in as ${auth.user.name} · ${auth.user.department?.short_name ?? "Authority"}.`
        : `Signed in as ${auth.user.name}. Your reports will appear under My reports.`
    );
    refreshAll();
    if (auth.user.role === "authority") {
      setAuthorityLoading(true);
      setTab("authority");
    } else {
      setMyLoading(true);
    }
  }

  function handleSignOut() {
    void logout().catch(() => {});
    resetAnalytics();
    track("signed_out");
    clearSession();
    setUser(null);
    setMyReports([]);
    setAuthorityReports([]);
    setMyLoading(false);
    setAuthorityLoading(false);
    setTab("report");
    setNotice("Signed out. Reports can still be tracked anonymously.");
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

  const visibleTabs = TABS.filter(
    (item) => item.id !== "authority" || user?.role === "authority"
  );

  const openMine = user
    ? grievances.filter(
        (g) => g.ownerId === user.id && g.status !== "Resolved"
      ).length
    : 0;

  return (
    <div className="min-h-screen bg-[#f7f7f1] text-slate-900">
      <AuthDialog
        open={authOpen}
        departments={departments}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Header */}
      <header className="border-b border-[#dce5dc] bg-[#fffefa]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#176b55] text-lg font-bold text-white shadow-[0_5px_14px_rgba(23,107,85,0.2)]">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-6 w-6"><path d="M4 19.5 12 4l8 15.5M7.1 13.5h9.8M9 10h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><circle cx="12" cy="17.1" r="1.1" fill="#e7b85c"/></svg>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                CivicLens{" "}
                <span className="text-sm font-semibold text-[#176b55]">
                  Bengaluru
                </span>
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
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

            {user ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="leading-tight">
                  <span className="block max-w-[10rem] truncate font-semibold text-slate-800">
                    {user.name}
                  </span>
                  <span className="block text-[10px] uppercase tracking-wide text-slate-500">
                    {user.role === "authority"
                      ? user.department?.short_name ?? "Authority"
                      : "Citizen"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-white hover:text-slate-800"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Tabs */}
      <nav className="sticky top-0 z-20 border-b border-[#dce5dc] bg-[#fffefa]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {visibleTabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "mine") setMyLoading(true);
                  if (item.id === "authority") setAuthorityLoading(true);
                  setTab(item.id);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                  active
                  ? "bg-[#e5f1e9] text-[#145d49] ring-1 ring-[#c4ddcb] shadow-sm"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <span>{item.icon}</span>
                {item.label}
                {item.id === "mine" && openMine > 0 && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] text-white">
                    {openMine}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-9">
        {/* Summary strip */}
        <div className="mb-7 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-2xl border border-[#dce5dc] bg-[#fffefa] px-3 py-3 shadow-[0_5px_16px_rgba(25,55,40,0.035)] sm:px-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Total
            </p>
            <p className="text-xl font-bold text-slate-900">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-[#ead7ae] bg-[#fff7e8] px-3 py-3 shadow-[0_5px_16px_rgba(65,48,20,0.035)] sm:px-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
              Active
            </p>
            <p className="text-xl font-bold text-amber-900">{stats.active}</p>
          </div>
          <div className="rounded-2xl border border-[#cfe2d1] bg-[#eaf4e8] px-3 py-3 shadow-[0_5px_16px_rgba(25,55,40,0.035)] sm:px-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-600">
              Resolved
            </p>
            <p className="text-xl font-bold text-emerald-700">
              {stats.resolved}
            </p>
          </div>
        </div>

        {notice && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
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

        {tab === "report" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-7">
              <div className="rounded-[22px] border border-[#dce5dc] bg-[#fffefa] p-5 shadow-[0_12px_32px_rgba(25,55,40,0.06)] sm:p-7">
                <h2 className="text-xl font-bold tracking-tight text-[#193d31] sm:text-2xl">
                  Report a Grievance
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-[#56675f]">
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
                        className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#9db9a3] bg-[#f2f7ef] px-4 py-8 text-center transition hover:border-[#176b55] hover:bg-[#e9f3e7]"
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
                      <div
                        className={`mt-3 rounded-xl border p-3 ${
                          aiHasEvidence
                            ? "border-indigo-200 bg-indigo-50/60"
                            : "border-amber-200 bg-amber-50/60"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold uppercase tracking-wider ${
                              aiHasEvidence ? "text-indigo-800" : "text-amber-800"
                            }`}
                          >
                            {aiIsHeuristic
                              ? "Keyword suggestion"
                              : "AI suggestion"}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-indigo-700">
                              {Math.round(aiResult.confidence * 100)}%{" "}
                              {aiIsHeuristic ? "keyword match" : "confidence"}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold capitalize ${SEVERITY_BADGE[aiResult.severity]}`}
                            >
                              {aiResult.severity}
                            </span>
                          </div>
                        </div>
                        {aiIsHeuristic && aiResult.evidence.length > 0 && (
                          <p className="mt-1.5 text-[11px] font-medium text-emerald-800">
                            Matched in your description:{" "}
                            {aiResult.evidence.join(", ")}
                          </p>
                        )}
                        {aiIsHeuristic && aiResult.evidence.length === 0 && (
                          <p className="mt-1.5 text-[11px] font-semibold text-amber-800">
                            No matching keywords found. Add a short description
                            such as “deep pothole” or choose a category manually.
                          </p>
                        )}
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
                            disabled={!aiHasEvidence}
                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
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
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowMap((value) => !value)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          {showMap ? "Hide map" : "🗺️ Pin on map"}
                        </button>
                        <button
                          type="button"
                          onClick={useMyLocation}
                          disabled={locating}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                        >
                          {locating
                            ? "Locating…"
                            : coordinates
                              ? "Refresh location"
                              : "📍 Use my location"}
                        </button>
                      </div>
                    </div>
                    <select
                      id="locality"
                      value={locality}
                      onChange={(e) => {
                        localityTouchedRef.current = true;
                        setLocality(e.target.value);
                        setLocationHint(null);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      {detectedLocality &&
                        !BANGALORE_LOCALITIES.includes(detectedLocality) && (
                          <option value={detectedLocality}>
                            {detectedLocality} (detected from pin)
                          </option>
                        )}
                      {BANGALORE_LOCALITIES.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>

                    {showMap && (
                      <div className="mt-2">
                        <MapPicker
                          value={coordinates}
                          center={localityPoint(locality)}
                          onChange={adoptCoordinates}
                        />
                      </div>
                    )}

                    {coordinates && (
                      <div className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-700">
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            Attached: {coordinates.latitude.toFixed(5)},{" "}
                            {coordinates.longitude.toFixed(5)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCoordinates(null);
                              setAddress(null);
                              setLocationHint(null);
                              setDetectedLocality(null);
                              localityTouchedRef.current = false;
                            }}
                            className="font-semibold hover:text-emerald-900"
                          >
                            Clear
                          </button>
                        </div>
                        <p className="mt-0.5 text-emerald-800/80">
                          {address === null
                            ? "Looking up the street address…"
                            : address ||
                              (integrations.reverse_geocoding
                                ? "Street address unavailable for this pin."
                                : "Street address lookup is off.")}
                        </p>
                      </div>
                    )}
                    {locationHint && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        {locationHint}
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
                      Your Name {user ? "(optional)" : "(Optional)"}
                    </label>
                    <input
                      id="reporter"
                      type="text"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      placeholder={user ? user.name : "e.g., Rahul V."}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                    {!user && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        <button
                          type="button"
                          onClick={() => setAuthOpen(true)}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          Sign in
                        </button>{" "}
                        to keep this report under My reports.
                      </p>
                    )}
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
                        onClick={() =>
                          copyTracking(justSubmitted.trackingNumber)
                        }
                        className="rounded-md bg-white px-2 py-1 font-mono text-xs font-bold text-emerald-700 shadow-xs hover:bg-emerald-100"
                      >
                        {copiedId === justSubmitted.trackingNumber
                          ? "Copied!"
                          : justSubmitted.trackingNumber}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-emerald-800">
                      Now dispatch your complaint to{" "}
                      <strong>{justSubmitted.authority.shortName}</strong> on
                      social media and their official help portal:
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {integrations.x_posting &&
                        (justSubmitted.xPostUrl ? (
                          <a
                            href={justSubmitted.xPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                          >
                            View post on X ↗
                          </a>
                        ) : user && justSubmitted.ownerId === user.id ? (
                          <button
                            type="button"
                            onClick={() => void postToX(justSubmitted)}
                            disabled={postingX === justSubmitted.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {postingX === justSubmitted.id
                              ? "Posting…"
                              : "Post to X from CivicLens"}
                          </button>
                        ) : null)}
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

            <section className="lg:col-span-5">
              <div className="rounded-[22px] border border-[#dce5dc] bg-[#fffefa] p-5 shadow-[0_12px_32px_rgba(25,55,40,0.06)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Recent reports
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("track")}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    View all →
                  </button>
                </div>
                <div className="mt-3 space-y-3">
                  {grievances.slice(0, 4).map((g) => (
                    <ReportCard
                      key={g.id}
                      grievance={g}
                      copiedTracking={copiedId}
                      onCopy={copyTracking}
                    />
                  ))}
                  {grievances.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                      No reports yet. Be the first to report an issue.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === "track" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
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

            <div className="mt-5 space-y-4">
              {filteredGrievances.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  No grievances match your search.
                </div>
              ) : (
                filteredGrievances.map((g) => (
                  <ReportCard
                    key={g.id}
                    grievance={g}
                    copiedTracking={copiedId}
                    onCopy={copyTracking}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {tab === "mine" && (
          <div className="space-y-4">
            {!user ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <p className="text-3xl">👤</p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Sign in to see your reports
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  CivicLens uses your phone number as a demo account so you can
                  track everything you have reported.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Sign in
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      My reports
                    </h2>
                    <p className="text-sm text-slate-500">
                      {user.name} · {user.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("report")}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    + New report
                  </button>
                </div>

                <AlertsPanel user={user} onNotice={setNotice} />

                <div className="mt-5 space-y-4">
                  {myLoading ? (
                    <p className="text-sm text-slate-500">Loading your reports…</p>
                  ) : myReports.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                      You have not reported anything yet.{" "}
                      <button
                        type="button"
                        onClick={() => setTab("report")}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        Report an issue
                      </button>
                      .
                    </div>
                  ) : (
                    myReports.map((g) => (
                      <ReportCard
                        key={g.id}
                        grievance={g}
                        copiedTracking={copiedId}
                        onCopy={copyTracking}
                        showSla
                        actions={
                          integrations.x_posting && !g.xPostUrl ? (
                            <button
                              type="button"
                              onClick={() => void postToX(g)}
                              disabled={postingX === g.id}
                              className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {postingX === g.id
                                ? "Posting to X…"
                                : "Post to X from CivicLens"}
                            </button>
                          ) : null
                        }
                      />
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "authority" && (
          <div>
            {user?.role === "authority" ? (
              authorityLoading && authorityReports.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  Loading department queue…
                </div>
              ) : (
                <AuthorityConsole
                  user={user}
                  reports={authorityReports}
                  onUpdate={handleAuthorityUpdate}
                  onRefresh={() => {
                    setAuthorityLoading(true);
                    fetchReports({
                      departmentId: user.department?.id,
                      limit: 300,
                    })
                      .then((result) =>
                        setAuthorityReports(
                          result.items.map(fromApiReport)
                        )
                      )
                      .catch(() =>
                        setNotice(
                          "Could not refresh the authority queue. Check the API."
                        )
                      )
                      .finally(() => setAuthorityLoading(false));
                  }}
                  copiedTracking={copiedId}
                  onCopy={copyTracking}
                />
              )
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <p className="text-3xl">🏛️</p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Authority access required
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  Sign in with the shared authority code to open your
                  department&apos;s queue and update report statuses.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Authority sign in
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#dce5dc] bg-[#fffefa] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>
            CivicLens · AI-assisted civic reporting for Bengaluru · Prototype
          </p>
          <p>BBMP · BESCOM · BWSSB · BTP</p>
        </div>
      </footer>
    </div>
  );
}
