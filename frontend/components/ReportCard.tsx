"use client";

/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
import type { Grievance } from "@/lib/grievances";
import { useLanguage } from "@/lib/i18n";
import { formatDate, mapsUrl, slaBadge, STATUS_BADGE } from "@/lib/ui";

interface ReportCardProps {
  grievance: Grievance;
  copiedTracking: string | null;
  onCopy: (trackingNumber: string) => void;
  showSla?: boolean;
  actions?: ReactNode;
}

export default function ReportCard({
  grievance: g,
  copiedTracking,
  onCopy,
  showSla = false,
  actions,
}: ReportCardProps) {
  const { t } = useLanguage();
  const sla = showSla ? slaBadge(g) : null;
  const categoryKey = `cat.${g.categoryId}.label`;
  const translatedCategory = t(categoryKey);
  const categoryLabel =
    translatedCategory === categoryKey ? g.categoryLabel : translatedCategory;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCopy(g.trackingNumber)}
              title={t("card.copyTitle")}
              className="font-mono text-xs font-bold text-indigo-600 hover:underline"
            >
              {copiedTracking === g.trackingNumber
                ? t("card.copied")
                : g.trackingNumber}
            </button>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs font-medium text-slate-600">
              {g.locality}
            </span>
            {g.wardName && (
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                {t("card.ward", {
                  wardNo: g.wardNo ?? "",
                  name: g.wardName,
                })}
              </span>
            )}
            {g.latitude != null && g.longitude != null && (
              <a
                href={mapsUrl(g.latitude, g.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium text-indigo-600 hover:underline"
              >
                {t("card.viewPin")}
              </a>
            )}
            {g.xPostUrl && (
              <a
                href={g.xPostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium text-slate-600 hover:underline"
              >
                {t("card.xPost")}
              </a>
            )}
          </div>
          {g.address && (
            <p className="mt-1 text-[11px] text-slate-500">{g.address}</p>
          )}
          <h3 className="mt-1 text-sm font-semibold text-slate-900">
            {categoryLabel}{" "}
            <span className="font-normal text-slate-500">
              → {g.authority.shortName} ({g.authority.xHandle})
            </span>
          </h3>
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
              STATUS_BADGE[g.status]
            }`}
          >
            {t(`status.${g.status}`)}
          </span>
        </div>
      </div>

      {g.imageUrl && (
        <img
          src={g.imageUrl}
          alt={`${categoryLabel}`}
          loading="lazy"
          className="mt-3 h-40 w-full rounded-lg border border-slate-100 object-cover"
        />
      )}

      <p className="mt-2 text-sm text-slate-700">{g.description}</p>

      <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">
          {t("card.authorityUpdate")}
        </span>{" "}
        {g.authorityRemark}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-500">
          <span>{t("card.by", { name: g.reporterName })}</span>
          {g.ownerId && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700">
              {t("card.registered")}
            </span>
          )}
          {g.aiConfidence != null && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
              ✨ AI {Math.round(g.aiConfidence * 100)}%
            </span>
          )}
          {g.taggedOnSocial && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
              {t("card.tagged")}
            </span>
          )}
          {g.submittedToPortal && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
              {t("card.portalSent")}
            </span>
          )}
          {g.emailSent && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
              {t("card.emailed")}
            </span>
          )}
          <span className="text-[11px] text-slate-400">
            {formatDate(g.createdAt)}
          </span>
        </div>

        {actions ?? null}
      </div>
    </article>
  );
}
