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
  dispatchEmail,
  fetchMe,
  fetchMeta,
  fetchReports,
  logout,
  reverseGeocode,
  reverseWard,
  updateReportActions,
  updateReportStatus,
  WardResult,
} from "@/lib/api";
import { clearSession, getStoredUser, saveSession } from "@/lib/session";
import { identifyUser, resetAnalytics, track } from "@/lib/analytics";
import { LanguageSwitcher, useLanguage } from "@/lib/i18n";
import AuthDialog from "@/components/AuthDialog";
import AlertsPanel from "@/components/AlertsPanel";
import MapPicker, { MapCoordinates } from "@/components/MapPicker";
import ReportCard from "@/components/ReportCard";
import AuthorityConsole from "@/components/AuthorityConsole";
import AdminConsole from "@/components/AdminConsole";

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

type Tab = "report" | "track" | "mine" | "authority" | "admin";

const TABS: { id: Tab; labelKey: string; icon: string }[] = [
  { id: "report", labelKey: "nav.report", icon: "📝" },
  { id: "track", labelKey: "nav.track", icon: "🔎" },
  { id: "mine", labelKey: "nav.mine", icon: "👤" },
  { id: "authority", labelKey: "nav.authority", icon: "🏛️" },
  { id: "admin", labelKey: "nav.admin", icon: "🛡️" },
];

export default function Home() {
  const { t } = useLanguage();
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [mode, setMode] = useState<ConnectionMode>("connecting");
  const [tab, setTab] = useState<Tab>("report");

  const [user, setUser] = useState<ApiUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [departments, setDepartments] =
    useState<ApiDepartment[]>(FALLBACK_DEPARTMENTS);
  const [integrations, setIntegrations] = useState<ApiIntegrations>({
    reverse_geocoding: true,
    ward_lookup: true,
    telegram: false,
    web_push: false,
    x_posting: false,
    email_dispatch: false,
  });

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    GRIEVANCE_CATEGORIES[0].id
  );
  const [locality, setLocality] = useState(BANGALORE_LOCALITIES[0]);
  const [detectedLocality, setDetectedLocality] = useState<string | null>(null);
  const [ward, setWard] = useState<WardResult | null>(null);
  const localityTouchedRef = useRef(false);
  const wardLocalityRef = useRef<string | null>(null);
  const [description, setDescription] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [justSubmitted, setJustSubmitted] = useState<Grievance | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailingId, setEmailingId] = useState<string | null>(null);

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
      wardLocalityRef.current = null;
      return;
    }

    const { latitude, longitude } = coordinates;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const fallBackToNearest = () => {
      if (cancelled || localityTouchedRef.current) return;
      const nearest = nearestLocality(latitude, longitude);
      if (isWithinBengaluru(latitude, longitude)) {
        setLocality(nearest.name);
        setLocationHint(
          t("hint.nearest", {
            locality: nearest.name,
            km: (nearest.distanceMeters / 1000).toFixed(1),
          })
        );
      }
    };

    // 1. BBMP ward polygons: local lookup on the API, no external calls.
    if (mode !== "offline" && (integrations.ward_lookup ?? true)) {
      reverseWard(latitude, longitude)
        .then((result) => {
          if (cancelled) return;
          setWard(result);
          wardLocalityRef.current = result.suggested_locality;
          if (localityTouchedRef.current || !result.suggested_locality) return;
          setDetectedLocality(result.suggested_locality);
          setLocality(result.suggested_locality);
          setLocationHint(
            t("hint.wardResolved", {
              wardNo: result.ward_no,
              ward: result.ward_name,
              zone: result.zone
                ? t("hint.zoneSuffix", { zone: result.zone })
                : "",
              locality: result.suggested_locality,
            })
          );
        })
        .catch(() => {
          if (cancelled) return;
          setWard(null);
          wardLocalityRef.current = null;
        });
    }

    // 2. Street address from Nominatim (optional). The OSM suburb is only
    // used when the pin is not inside a covered BBMP ward polygon.
    if (mode === "offline" || !integrations.reverse_geocoding) {
      timers.push(setTimeout(fallBackToNearest, 0));
    } else {
      timers.push(
        setTimeout(() => {
          reverseGeocode(latitude, longitude)
            .then((result) => {
              if (cancelled) return;
              setAddress(result.display_name?.trim() || "");
              const detected = detectLocality(result);
              if (localityTouchedRef.current || wardLocalityRef.current) return;
              if (detected) {
                setDetectedLocality(detected);
                setLocality(detected);
                setLocationHint(t("hint.detected", { locality: detected }));
              } else {
                fallBackToNearest();
              }
            })
            .catch(() => {
              if (!cancelled) fallBackToNearest();
            });
        }, 400)
      );
    }

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [
    coordinates,
    mode,
    integrations.reverse_geocoding,
    integrations.ward_lookup,
    t,
  ]);

  function categoryText(categoryId: string, field: "label" | "ph"): string {
    const key = `cat.${categoryId}.${field}`;
    const translated = t(key);
    return translated === key ? "" : translated;
  }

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
    setWard(null);
    wardLocalityRef.current = null;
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
      setAiError(t("err.needPhotoOrText"));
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
          ? t("err.aiFailed", { message: error.message })
          : t("err.aiFailedPlain")
      );
    } finally {
      setAiLoading(false);
    }
  }

  function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAiError(t("err.imageType"));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setAiError(t("err.imageSize"));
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
    setWard(null);
    wardLocalityRef.current = null;
    setLocationError(null);
    localityTouchedRef.current = false;

    const accuracy =
      accuracyMeters != null ? ` (±${Math.round(accuracyMeters)} m)` : "";

    if (!isWithinBengaluru(next.latitude, next.longitude)) {
      setLocationHint(t("hint.outside", { accuracy }));
    } else if (
      mode === "live" &&
      (integrations.reverse_geocoding || (integrations.ward_lookup ?? true))
    ) {
      setLocationHint(t("hint.lookingUp", { accuracy }));
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationError(t("err.noGeo"));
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
            ? t("err.permission")
            : error.code === error.POSITION_UNAVAILABLE
              ? t("err.unavailable")
              : t("err.timeout");
        setLocationError(message);
        setLocationHint(t("hint.tapMap"));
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
      wardNo: ward?.ward_no ?? null,
      wardName: ward?.ward_name ?? null,
      address: coordinates && address ? address : null,
      description: description.trim(),
      reporterName:
        reporterName.trim() || user?.name || "Bengaluru Citizen",
      status: "Submitted",
      createdAt: now,
      updatedAt: now,
      authorityRemark: t("remark.localOffline"),
      taggedOnSocial: false,
      submittedToPortal: false,
      emailSent: false,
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
        if (ward) {
          form.append("ward_no", String(ward.ward_no));
          form.append("ward_name", ward.ward_name);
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
            t("notice.duplicate", {
              tracking: result.possible_duplicate.tracking_number,
            })
          );
        }

        resetComposer();
        return;
      } catch (error) {
        setMode("offline");
        setNotice(
          error instanceof Error && error.message
            ? t("notice.offlineSaved", { message: error.message })
            : t("notice.offlineSavedPlain")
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

  async function dispatchEmailFor(g: Grievance) {
    if (mode !== "live") {
      setNotice(t("notice.emailOffline"));
      return;
    }
    if (g.emailSent) {
      setNotice(t("notice.emailAlready"));
      return;
    }
    setEmailingId(g.id);
    try {
      const result = await dispatchEmail(g.id);
      if (result.sent) {
        replaceEverywhere({ ...g, emailSent: true });
        setNotice(t("notice.emailSent", { authority: g.authority.shortName }));
      } else if (result.reason === "already_sent") {
        replaceEverywhere({ ...g, emailSent: true });
        setNotice(t("notice.emailAlready"));
      } else if (result.reason === "email_not_configured") {
        if (result.mailto) {
          window.location.href = result.mailto;
          setNotice(
            t("notice.emailOpeningClient", {
              authority: g.authority.shortName,
            })
          );
        } else {
          setNotice(t("notice.emailNotConfigured"));
        }
      } else {
        setNotice(t("notice.emailFailed", { detail: result.detail }));
      }
    } catch (error) {
      setNotice(
        t("notice.emailFailed", {
          detail: error instanceof Error ? error.message : "network error",
        })
      );
    } finally {
      setEmailingId(null);
    }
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
      auth.user.role === "admin"
        ? t("notice.signedInAdmin", { name: auth.user.name })
        : auth.user.role === "authority"
          ? t("notice.signedInAuthority", {
              name: auth.user.name,
              department: auth.user.department?.short_name ?? "Authority",
            })
          : t("notice.signedInCitizen", { name: auth.user.name })
    );
    refreshAll();
    if (auth.user.role === "admin") {
      setTab("admin");
    } else if (auth.user.role === "authority") {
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
    setNotice(t("notice.signedOut"));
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
    (item) =>
      (item.id !== "authority" || user?.role === "authority") &&
      (item.id !== "admin" || user?.role === "admin")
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
                {t("app.tagline")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <LanguageSwitcher />
            <span
              className={`rounded-lg border px-3 py-1.5 ${modeBadge}`}
              title={
                mode === "live"
                  ? t("mode.live.title")
                  : mode === "offline"
                    ? t("mode.offline.title")
                    : t("mode.connecting.title")
              }
            >
              {mode === "live"
                ? t("mode.live")
                : mode === "offline"
                  ? t("mode.offline")
                  : t("mode.connecting")}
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
                    {user.role === "admin"
                      ? t("admin.roleAdmin")
                      : user.role === "authority"
                        ? user.department?.short_name ?? "Authority"
                        : t("admin.roleCitizen")}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-white hover:text-slate-800"
                >
                  {t("auth.signOut")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
              >
                {t("auth.signIn")}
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
                {t(item.labelKey)}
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
              {t("stats.total")}
            </p>
            <p className="text-xl font-bold text-slate-900">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-[#ead7ae] bg-[#fff7e8] px-3 py-3 shadow-[0_5px_16px_rgba(65,48,20,0.035)] sm:px-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
              {t("stats.active")}
            </p>
            <p className="text-xl font-bold text-amber-900">{stats.active}</p>
          </div>
          <div className="rounded-2xl border border-[#cfe2d1] bg-[#eaf4e8] px-3 py-3 shadow-[0_5px_16px_rgba(25,55,40,0.035)] sm:px-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-600">
              {t("stats.resolved")}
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
              aria-label={t("notice.dismiss")}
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
                  {t("form.title")}
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-[#56675f]">
                  {t("form.subtitle")}
                </p>

                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                  {/* Photo + AI */}
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {t("form.photo")}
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
                          {t("form.remove")}
                        </button>
                      </div>
                    ) : (
                      <label
                        htmlFor="photo"
                        className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#9db9a3] bg-[#f2f7ef] px-4 py-8 text-center transition hover:border-[#176b55] hover:bg-[#e9f3e7]"
                      >
                        <span className="text-2xl">📷</span>
                        <span className="text-sm font-medium text-slate-700">
                          {t("form.addPhoto")}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {t("form.photoHint")}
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
                            {t("form.analysing")}
                          </>
                        ) : (
                          <>{t("form.suggest")}</>
                        )}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        {mode === "live"
                          ? t("form.photoLive")
                          : t("form.photoOffline")}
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
                              ? t("form.keywordSuggestion")
                              : t("form.aiSuggestion")}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-indigo-700">
                              {t(
                                aiIsHeuristic
                                  ? "form.keywordMatch"
                                  : "form.confidence",
                                { value: Math.round(aiResult.confidence * 100) }
                              )}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold capitalize ${SEVERITY_BADGE[aiResult.severity]}`}
                            >
                              {t(`sev.${aiResult.severity}`)}
                            </span>
                          </div>
                        </div>
                        {aiIsHeuristic && aiResult.evidence.length > 0 && (
                          <p className="mt-1.5 text-[11px] font-medium text-emerald-800">
                            {t("form.matched", {
                              words: aiResult.evidence.join(", "),
                            })}
                          </p>
                        )}
                        {aiIsHeuristic && aiResult.evidence.length === 0 && (
                          <p className="mt-1.5 text-[11px] font-semibold text-amber-800">
                            {t("form.noMatch")}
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
                              ? t("form.keywordFallback")
                              : aiResult.engine}{" "}
                            · {aiResult.department_short_name}
                          </span>
                          <button
                            type="button"
                            onClick={applyAiSuggestion}
                            disabled={!aiHasEvidence}
                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {t("form.apply")}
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
                      {t("form.category")}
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
                            <span className="leading-tight">
                              {categoryText(cat.id, "label") || cat.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto-Tagged Authority Banner */}
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-indigo-900">
                        {t("form.autoTagged", {
                          authority: selectedCategory.authority.shortName,
                        })}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 shadow-xs">
                        {selectedCategory.authority.xHandle}
                      </span>
                    </div>
                    <p className="mt-1 text-indigo-700">
                      {selectedCategory.authority.name} •{" "}
                      {t("form.helpline")}:{" "}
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
                        {t("form.locality")}
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowMap((value) => !value)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          {showMap ? t("form.hideMap") : t("form.pinMap")}
                        </button>
                        <button
                          type="button"
                          onClick={useMyLocation}
                          disabled={locating}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                        >
                          {locating
                            ? t("form.locating")
                            : coordinates
                              ? t("form.refreshLocation")
                              : t("form.useMyLocation")}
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
                            {t("form.detectedOption", { name: detectedLocality })}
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
                            {t("form.attached", {
                              coords: `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`,
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCoordinates(null);
                              setAddress(null);
                              setWard(null);
                              wardLocalityRef.current = null;
                              setLocationHint(null);
                              setDetectedLocality(null);
                              localityTouchedRef.current = false;
                            }}
                            className="font-semibold hover:text-emerald-900"
                          >
                            {t("form.clear")}
                          </button>
                        </div>
                        <p className="mt-0.5 text-emerald-800/80">
                          {address === null
                            ? t("form.addressLoading")
                            : address ||
                              (integrations.reverse_geocoding
                                ? t("form.addressUnavailable")
                                : t("form.addressOff"))}
                        </p>
                      </div>
                    )}
                    {ward && (
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {t("pin.ward", {
                          wardNo: ward.ward_no,
                          name: ward.ward_name,
                        })}
                        {ward.zone
                          ? t("hint.zoneSuffix", { zone: ward.zone })
                          : ""}
                      </p>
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
                      {t("form.details")}
                    </label>
                    <textarea
                      id="description"
                      required
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={
                        categoryText(selectedCategory.id, "ph") ||
                        selectedCategory.placeholder
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      {t("form.detailsHint")}
                    </p>
                  </div>

                  {/* Reporter Name */}
                  <div>
                    <label
                      htmlFor="reporter"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {t("form.name")}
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
                          {t("auth.signIn")}
                        </button>{" "}
                        {t("form.keepHint")}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !description.trim()}
                    className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? t("form.submitting") : t("form.submit")}
                  </button>
                </form>

                {/* Post-Submission Action Card */}
                {justSubmitted && (
                  <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                        {t("post.registered")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyTracking(justSubmitted.trackingNumber)
                        }
                        className="rounded-md bg-white px-2 py-1 font-mono text-xs font-bold text-emerald-700 shadow-xs hover:bg-emerald-100"
                      >
                        {copiedId === justSubmitted.trackingNumber
                          ? t("post.copied")
                          : justSubmitted.trackingNumber}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-emerald-800">
                      {t("post.dispatch", {
                        authority: justSubmitted.authority.shortName,
                      })}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={buildXIntentUrl(
                          justSubmitted.authority,
                          categoryText(justSubmitted.categoryId, "label") ||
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
                        {t("post.postX")}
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
                        {t("post.openPortal", {
                          portal: justSubmitted.authority.portalName,
                        })}
                      </a>
                      {justSubmitted.emailSent ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                          {t("post.emailSent")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => dispatchEmailFor(justSubmitted)}
                          disabled={emailingId === justSubmitted.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                        >
                          {emailingId === justSubmitted.id
                            ? t("post.emailing")
                            : t("post.email", {
                                authority: justSubmitted.authority.shortName,
                              })}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="lg:col-span-5">
              <div className="rounded-[22px] border border-[#dce5dc] bg-[#fffefa] p-5 shadow-[0_12px_32px_rgba(25,55,40,0.06)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {t("recent.title")}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("track")}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {t("recent.viewAll")}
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
                      {t("recent.empty")}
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
                  {t("track.title")}
                </h2>
                <p className="text-sm text-slate-500">{t("track.subtitle")}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("track.placeholder")}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="All">{t("track.allStatuses")}</option>
                <option value="Submitted">{t("status.Submitted")}</option>
                <option value="Acknowledged">{t("status.Acknowledged")}</option>
                <option value="In Progress">{t("status.In Progress")}</option>
                <option value="Resolved">{t("status.Resolved")}</option>
              </select>
            </div>

            <div className="mt-5 space-y-4">
              {filteredGrievances.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  {t("track.empty")}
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
                  {t("mine.signInTitle")}
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  {t("mine.signInBody")}
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  {t("auth.signIn")}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t("mine.title")}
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
                    {t("mine.new")}
                  </button>
                </div>

                <AlertsPanel user={user} onNotice={setNotice} />

                <div className="mt-5 space-y-4">
                  {myLoading ? (
                    <p className="text-sm text-slate-500">{t("mine.loading")}</p>
                  ) : myReports.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                      {t("mine.empty")}{" "}
                      <button
                        type="button"
                        onClick={() => setTab("report")}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        {t("mine.emptyLink")}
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={buildXIntentUrl(
                                g.authority,
                                categoryText(g.categoryId, "label") ||
                                  g.categoryLabel,
                                g.locality,
                                g.description,
                                g.trackingNumber
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => markAction(g.id, "taggedOnSocial")}
                              className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
                            >
                              {t("post.postX")}
                            </a>
                            {!g.emailSent && (
                              <button
                                type="button"
                                onClick={() => dispatchEmailFor(g)}
                                disabled={emailingId === g.id}
                                className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                              >
                                {emailingId === g.id
                                  ? t("post.emailing")
                                  : t("post.email", {
                                      authority: g.authority.shortName,
                                    })}
                              </button>
                            )}
                          </div>
                        }
                      />
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "admin" && user?.role === "admin" && (
          <AdminConsole
            user={user}
            departments={departments}
            onReportsChanged={refreshAll}
          />
        )}

        {tab === "authority" && (
          <div>
            {user?.role === "authority" ? (
              authorityLoading && authorityReports.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  {t("mine.authorityLoading")}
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
                        setNotice(t("notice.refreshFailed"))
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
                  {t("mine.authorityTitle")}
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  {t("mine.authorityBody")}
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  {t("mine.authoritySignIn")}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#dce5dc] bg-[#fffefa] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>{t("footer.tagline")}</p>
          <p>{t("footer.depts")}</p>
        </div>
      </footer>
    </div>
  );
}
