"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import {
  type AdminStats,
  type AdminUser,
  type ApiDepartment,
  type ApiReport,
  type ApiStatus,
  type ApiUser,
  bulkDeleteAdminReports,
  deleteAdminReport,
  deleteAdminUser,
  fetchAdminReports,
  fetchAdminStats,
  fetchAdminUsers,
  mediaUrl,
} from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import { formatDate, STATUS_BADGE } from "@/lib/ui";

interface AdminConsoleProps {
  user: ApiUser;
  departments: ApiDepartment[];
  onReportsChanged?: () => void;
}

const STATUS_OPTIONS: ApiStatus[] = [
  "Submitted",
  "Acknowledged",
  "In Progress",
  "Resolved",
];

const ROLE_BADGE: Record<string, string> = {
  citizen: "bg-slate-100 text-slate-700 border-slate-200",
  authority: "bg-indigo-50 text-indigo-700 border-indigo-200",
  admin: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function AdminConsole({
  user,
  departments,
  onReportsChanged,
}: AdminConsoleProps) {
  const { t } = useLanguage();
  const [section, setSection] = useState<"reports" | "users">("reports");

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<ApiReport[]>([]);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportsLoading, setReportsLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const [debouncedUserQuery, setDebouncedUserQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [usersReloadKey, setUsersReloadKey] = useState(0);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  // Debounce the free-text searches so typing does not hammer the API.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedUserQuery(userQuery.trim()),
      300
    );
    return () => clearTimeout(timer);
  }, [userQuery]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminStats()
      .then((result) => {
        if (!cancelled) setStats(result);
      })
      .catch(() => {
        // The stats strip is non-critical; the table shows its own error.
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminReports({
      q: debouncedQuery || undefined,
      status: statusFilter || undefined,
      departmentId: departmentFilter || undefined,
      limit: 300,
    })
      .then((result) => {
        if (cancelled) return;
        setReports(result.items);
        setReportsTotal(result.total);
        setSelected((current) =>
          current.filter((id) => result.items.some((item) => item.id === id))
        );
      })
      .catch((error) => {
        if (cancelled) return;
        setMessage({
          tone: "error",
          text: t("admin.loadFailed", {
            detail:
              error instanceof Error ? error.message : "network error",
          }),
        });
      })
      .finally(() => {
        if (!cancelled) setReportsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, statusFilter, departmentFilter, reloadKey, t]);

  useEffect(() => {
    if (section !== "users") return;
    let cancelled = false;
    fetchAdminUsers({
      q: debouncedUserQuery || undefined,
      role: roleFilter || undefined,
    })
      .then((result) => {
        if (!cancelled) setUsers(result.items);
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage({
            tone: "error",
            text: t("admin.loadFailed", {
              detail:
                error instanceof Error ? error.message : "network error",
            }),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setUsersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [section, debouncedUserQuery, roleFilter, usersReloadKey, t]);

  function refreshAll() {
    setReportsLoading(true);
    if (section === "users") setUsersLoading(true);
    setReloadKey((value) => value + 1);
    setUsersReloadKey((value) => value + 1);
  }

  function errorText(error: unknown) {
    return error instanceof Error ? error.message : "network error";
  }

  function toggleSelected(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  const allVisibleSelected = useMemo(
    () => reports.length > 0 && reports.every((report) => selected.includes(report.id)),
    [reports, selected]
  );

  function toggleSelectAll() {
    setSelected(allVisibleSelected ? [] : reports.map((report) => report.id));
  }

  async function handleDeleteReport(report: ApiReport) {
    if (busy) return;
    if (!window.confirm(t("admin.confirmDelete", { tracking: report.tracking_number }))) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await deleteAdminReport(report.id);
      setMessage({
        tone: "ok",
        text: t("admin.deletedOne", { tracking: report.tracking_number }),
      });
      refreshAll();
      onReportsChanged?.();
    } catch (error) {
      setMessage({
        tone: "error",
        text: t("admin.error", { detail: errorText(error) }),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSelected() {
    if (busy || selected.length === 0) return;
    if (!window.confirm(t("admin.confirmBulk", { count: selected.length }))) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await bulkDeleteAdminReports({
        scope: "selected",
        ids: selected,
      });
      setSelected([]);
      setMessage({
        tone: "ok",
        text: t("admin.deletedBulk", {
          count: result.deleted,
          images: result.images_removed,
        }),
      });
      refreshAll();
      onReportsChanged?.();
    } catch (error) {
      setMessage({
        tone: "error",
        text: t("admin.error", { detail: errorText(error) }),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteByStatus() {
    if (busy || !statusFilter) return;
    if (
      !window.confirm(
        t("admin.confirmStatus", { status: statusFilter })
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await bulkDeleteAdminReports({
        scope: "status",
        status: statusFilter,
        confirm: true,
      });
      setSelected([]);
      setMessage({
        tone: "ok",
        text: t("admin.deletedBulk", {
          count: result.deleted,
          images: result.images_removed,
        }),
      });
      refreshAll();
      onReportsChanged?.();
    } catch (error) {
      setMessage({
        tone: "error",
        text: t("admin.error", { detail: errorText(error) }),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAll() {
    if (busy) return;
    if (
      !window.confirm(t("admin.confirmAll", { count: stats?.reports ?? reportsTotal }))
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await bulkDeleteAdminReports({
        scope: "all",
        confirm: true,
      });
      setSelected([]);
      setMessage({
        tone: "ok",
        text: t("admin.deletedBulk", {
          count: result.deleted,
          images: result.images_removed,
        }),
      });
      refreshAll();
      onReportsChanged?.();
    } catch (error) {
      setMessage({
        tone: "error",
        text: t("admin.error", { detail: errorText(error) }),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteUser(account: AdminUser) {
    if (busy) return;
    if (!window.confirm(t("admin.confirmUser", { name: account.name }))) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await deleteAdminUser(account.id);
      setMessage({
        tone: "ok",
        text: t("admin.userDeleted", {
          name: account.name,
          count: result.reports_unlinked,
        }),
      });
      refreshAll();
      onReportsChanged?.();
    } catch (error) {
      setMessage({
        tone: "error",
        text: t("admin.error", { detail: errorText(error) }),
      });
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none";

  const statCards = [
    { label: t("admin.statReports"), value: stats?.reports ?? 0, tone: "text-slate-900" },
    {
      label: t("admin.statResolved"),
      value: stats?.reports_by_status?.Resolved ?? 0,
      tone: "text-emerald-700",
    },
    {
      label: t("admin.statEmailed"),
      value: stats?.reports_emailed ?? 0,
      tone: "text-indigo-700",
    },
    { label: t("admin.statUsers"), value: stats?.users ?? 0, tone: "text-slate-900" },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span>🛡️</span>
              {t("admin.title")}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              {t("admin.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={refreshAll}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            ↻ {t("admin.refresh")}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {statCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {card.label}
              </div>
              <div className={`mt-1 text-2xl font-bold ${card.tone}`}>
                {card.value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 inline-flex gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSection("reports")}
            className={`rounded-lg px-3 py-1.5 transition ${
              section === "reports"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📋 {t("admin.tabReports")} ({reportsTotal})
          </button>
          <button
            type="button"
            onClick={() => {
              setUsersLoading(true);
              setSection("users");
            }}
            className={`rounded-lg px-3 py-1.5 transition ${
              section === "users"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            👥 {t("admin.tabUsers")} ({stats?.users ?? 0})
          </button>
        </div>
      </div>

      {message && (
        <p
          className={`rounded-xl px-4 py-2.5 text-sm ${
            message.tone === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {message.text}
        </p>
      )}

      {section === "reports" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={query}
              onChange={(event) => {
                setReportsLoading(true);
                setQuery(event.target.value);
              }}
              placeholder={t("admin.search")}
              className={`${inputClass} min-w-[14rem] flex-1`}
            />
            <select
              value={statusFilter}
              onChange={(event) => {
                setReportsLoading(true);
                setStatusFilter(event.target.value);
              }}
              className={inputClass}
              aria-label={t("admin.allStatuses")}
            >
              <option value="">{t("admin.allStatuses")}</option>
              {[...new Set([...STATUS_OPTIONS, ...reports.map((report) => report.status)])].map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                )
              )}
            </select>
            <select
              value={departmentFilter}
              onChange={(event) => {
                setReportsLoading(true);
                setDepartmentFilter(event.target.value);
              }}
              className={inputClass}
              aria-label={t("admin.allDepartments")}
            >
              <option value="">{t("admin.allDepartments")}</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.short_name}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              {t("admin.selected", { count: selected.length })}
            </span>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={busy || selected.length === 0}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              🗑 {t("admin.deleteSelected")}
            </button>
            {statusFilter && (
              <button
                type="button"
                onClick={handleDeleteByStatus}
                disabled={busy}
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                🗑 {t("admin.deleteStatus", { status: statusFilter })}
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteAll}
              disabled={busy || (stats?.reports ?? 0) === 0}
              className="ml-auto rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ⚠ {t("admin.deleteAll")}
            </button>
          </div>

          {reportsLoading ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              {t("admin.loading")}
            </p>
          ) : reports.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              {t("admin.emptyReports")}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="w-8 px-2 py-2">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all visible reports"
                      />
                    </th>
                    <th className="px-2 py-2">Tracking</th>
                    <th className="px-2 py-2">Reporter</th>
                    <th className="px-2 py-2">Issue</th>
                    <th className="px-2 py-2">Locality</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2">Created</th>
                    <th className="px-2 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => {
                    const image = mediaUrl(report.image_url);
                    const checked = selected.includes(report.id);
                    return (
                      <tr
                        key={report.id}
                        className={`border-b border-slate-100 align-top ${
                          checked ? "bg-rose-50/40" : ""
                        }`}
                      >
                        <td className="px-2 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelected(report.id)}
                            aria-label={`Select ${report.tracking_number}`}
                          />
                        </td>
                        <td className="px-2 py-3 font-mono text-xs font-semibold text-slate-800">
                          {report.tracking_number}
                          {report.email_sent && (
                            <span className="mt-1 block w-fit rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              ✓ Emailed
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-xs text-slate-700">
                          {report.reporter_name || "—"}
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex items-start gap-2">
                            {image && (
                              <img
                                src={image}
                                alt=""
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800">
                                {report.category.icon} {report.category.label}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {report.department.short_name}
                              </div>
                              <p className="mt-0.5 line-clamp-2 max-w-[16rem] text-[11px] text-slate-500">
                                {report.description}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-xs text-slate-600">
                          <div>{report.locality}</div>
                          {report.ward_no && (
                            <div className="text-[11px] text-slate-400">
                              Ward {report.ward_no} · {report.ward_name}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              STATUS_BADGE[report.status]
                            }`}
                          >
                            {report.status}
                          </span>
                        </td>
                        <td className="px-2 py-3 text-xs text-slate-500">
                          {formatDate(report.created_at)}
                        </td>
                        <td className="px-2 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(report)}
                            disabled={busy}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {t("admin.deleteOne")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {section === "users" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={userQuery}
              onChange={(event) => {
                setUsersLoading(true);
                setUserQuery(event.target.value);
              }}
              placeholder={t("admin.search")}
              className={`${inputClass} min-w-[14rem] flex-1`}
            />
            <select
              value={roleFilter}
              onChange={(event) => {
                setUsersLoading(true);
                setRoleFilter(event.target.value);
              }}
              className={inputClass}
              aria-label={t("admin.userRole")}
            >
              <option value="">{t("admin.userRole")}</option>
              <option value="citizen">{t("admin.roleCitizen")}</option>
              <option value="authority">{t("admin.roleAuthority")}</option>
              <option value="admin">{t("admin.roleAdmin")}</option>
            </select>
          </div>

          {usersLoading ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              {t("admin.loading")}
            </p>
          ) : users.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              {t("admin.emptyUsers")}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-2 py-2">Name</th>
                    <th className="px-2 py-2">Phone</th>
                    <th className="px-2 py-2">{t("admin.userRole")}</th>
                    <th className="px-2 py-2">{t("admin.userReports")}</th>
                    <th className="px-2 py-2">{t("admin.userJoined")}</th>
                    <th className="px-2 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((account) => {
                    const isSelf = account.id === user.id;
                    const roleKey =
                      account.role === "authority"
                        ? "admin.roleAuthority"
                        : account.role === "admin"
                          ? "admin.roleAdmin"
                          : "admin.roleCitizen";
                    return (
                      <tr
                        key={account.id}
                        className="border-b border-slate-100 align-top"
                      >
                        <td className="px-2 py-3 text-xs font-semibold text-slate-800">
                          {account.name}
                          {isSelf && (
                            <span className="mt-1 block w-fit rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              {t("admin.self")}
                            </span>
                          )}
                          {account.department && (
                            <span className="mt-1 block text-[11px] font-normal text-slate-500">
                              {account.department.short_name}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 font-mono text-xs text-slate-600">
                          {account.phone}
                        </td>
                        <td className="px-2 py-3">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              ROLE_BADGE[account.role] ?? ROLE_BADGE.citizen
                            }`}
                          >
                            {t(roleKey)}
                          </span>
                        </td>
                        <td className="px-2 py-3 text-xs text-slate-600">
                          {account.report_count}
                        </td>
                        <td className="px-2 py-3 text-xs text-slate-500">
                          {formatDate(account.created_at)}
                        </td>
                        <td className="px-2 py-3 text-right">
                          {isSelf || account.role === "admin" ? (
                            <span className="text-[11px] text-slate-400">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(account)}
                              disabled={busy}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {t("admin.deleteUser")}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
