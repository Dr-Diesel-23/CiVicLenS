"use client";

/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import type { ApiStatus, ApiUser } from "@/lib/api";
import type { Grievance } from "@/lib/grievances";
import { formatDate, mapsUrl, slaBadge, STATUS_BADGE } from "@/lib/ui";

interface AuthorityConsoleProps {
  user: ApiUser;
  reports: Grievance[];
  onUpdate: (id: string, status: ApiStatus, remark: string) => Promise<void>;
  onRefresh: () => void;
  copiedTracking: string | null;
  onCopy: (tracking: string) => void;
}

const NEXT_ACTION: Record<
  ApiStatus,
  { label: string; target: ApiStatus } | null
> = {
  Submitted: { label: "Acknowledge", target: "Acknowledged" },
  Acknowledged: { label: "Start work", target: "In Progress" },
  "In Progress": { label: "Mark resolved", target: "Resolved" },
  Resolved: null,
};

export default function AuthorityConsole({
  user,
  reports,
  onUpdate,
  onRefresh,
  copiedTracking,
  onCopy,
}: AuthorityConsoleProps) {
  const [statusFilter, setStatusFilter] = useState<string>("Open");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const open = reports.filter((r) => r.status !== "Resolved");
    return {
      open: open.length,
      overdue: open.filter((r) => r.isOverdue).length,
      inProgress: reports.filter((r) => r.status === "In Progress").length,
      resolved: reports.filter((r) => r.status === "Resolved").length,
    };
  }, [reports]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((report) => {
      if (statusFilter === "Open" && report.status === "Resolved") return false;
      if (
        statusFilter !== "All" &&
        statusFilter !== "Open" &&
        report.status !== statusFilter
      ) {
        return false;
      }
      if (overdueOnly && !report.isOverdue) return false;
      if (!q) return true;
      return (
        report.trackingNumber.toLowerCase().includes(q) ||
        report.locality.toLowerCase().includes(q) ||
        report.description.toLowerCase().includes(q) ||
        report.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [reports, statusFilter, overdueOnly, query]);

  async function apply(report: Grievance, target: ApiStatus) {
    setBusyId(report.id);
    setError(null);
    try {
      await onUpdate(report.id, target, remarks[report.id]?.trim() ?? "");
      setRemarks((current) => ({ ...current, [report.id]: "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Authority console
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              {user.department?.short_name ?? "Department"} queue
            </h2>
            <p className="text-sm text-slate-500">
              {user.department?.name ?? "All departments"} · signed in as{" "}
              {user.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            ↻ Refresh queue
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Open
            </p>
            <p className="text-xl font-bold text-slate-900">{stats.open}</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-rose-600">
              Overdue
            </p>
            <p className="text-xl font-bold text-rose-700">{stats.overdue}</p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-blue-600">
              In progress
            </p>
            <p className="text-xl font-bold text-blue-700">
              {stats.inProgress}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-600">
              Resolved
            </p>
            <p className="text-xl font-bold text-emerald-700">
              {stats.resolved}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracking ID, locality, or issue..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="Open">Open queue</option>
            <option value="All">All statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            Overdue only
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Nothing in this queue. Try another filter or refresh.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((report) => {
            const action = NEXT_ACTION[report.status];
            const sla = slaBadge(report);
            const busy = busyId === report.id;

            return (
              <article
                key={report.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm ${
                  report.isOverdue
                    ? "border-rose-200 ring-1 ring-rose-100"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onCopy(report.trackingNumber)}
                        className="font-mono text-xs font-bold text-indigo-600 hover:underline"
                      >
                        {copiedTracking === report.trackingNumber
                          ? "Copied!"
                          : report.trackingNumber}
                      </button>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs font-medium text-slate-600">
                        {report.locality}
                      </span>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs text-slate-500">
                        {report.categoryLabel}
                      </span>
                      {report.latitude != null && report.longitude != null && (
                        <a
                          href={mapsUrl(report.latitude, report.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-indigo-600 hover:underline"
                        >
                          Map ↗
                        </a>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDate(report.createdAt)} · By {report.reporterName}
                      {report.ownerId ? " (registered)" : " (guest)"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sla && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sla.tone}`}
                      >
                        {sla.text}
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[report.status]
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-sm text-slate-700">{report.description}</p>

                {report.imageUrl && (
                  <img
                    src={report.imageUrl}
                    alt={`Photo evidence for ${report.categoryLabel}`}
                    loading="lazy"
                    className="mt-2 h-28 w-full rounded-lg border border-slate-100 object-cover sm:w-56"
                  />
                )}

                <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">
                    Last update:
                  </span>{" "}
                  {report.authorityRemark || "No remark yet."}
                </div>

                <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={remarks[report.id] ?? ""}
                    onChange={(e) =>
                      setRemarks((current) => ({
                        ...current,
                        [report.id]: e.target.value,
                      }))
                    }
                    placeholder="Add a note for the citizen (optional)"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    {action && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void apply(report, action.target)}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy ? "Updating…" : action.label}
                      </button>
                    )}
                    {report.status !== "Resolved" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void apply(report, "Resolved")}
                        className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
