import type { Grievance, GrievanceStatus } from "./grievances";

export const STATUS_BADGE: Record<GrievanceStatus, string> = {
  Submitted: "bg-slate-100 text-slate-700 border-slate-200",
  Acknowledged: "bg-amber-50 text-amber-700 border-amber-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface SlaBadge {
  text: string;
  tone: string;
}

export function slaBadge(grievance: Grievance): SlaBadge | null {
  if (grievance.status === "Resolved") return null;
  if (!grievance.slaDueAt) return null;

  const due = new Date(grievance.slaDueAt);
  if (Number.isNaN(due.getTime())) return null;

  const diffMs = due.getTime() - Date.now();
  const hours = Math.round(Math.abs(diffMs) / 3_600_000);

  if (diffMs < 0) {
    return {
      text: `Overdue by ${hours}h`,
      tone: "border-rose-200 bg-rose-50 text-rose-700",
    };
  }
  if (hours <= 12) {
    return {
      text: `Due in ${hours}h`,
      tone: "border-amber-200 bg-amber-50 text-amber-700",
    };
  }
  return {
    text: `SLA ${grievance.slaHours ?? 72}h · on track`,
    tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
  };
}

export function mapsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}
