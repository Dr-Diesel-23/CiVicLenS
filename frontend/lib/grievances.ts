import { Authority } from "./authorities";
import { ApiReport, mediaUrl } from "./api";

export type GrievanceStatus =
  | "Submitted"
  | "Acknowledged"
  | "In Progress"
  | "Resolved";

export interface Grievance {
  id: string;
  trackingNumber: string;
  ownerId?: string | null;
  categoryId: string;
  categoryLabel: string;
  authority: Authority;
  locality: string;
  wardNo?: number | null;
  wardName?: string | null;
  address?: string | null;
  description: string;
  reporterName: string;
  status: GrievanceStatus;
  createdAt: string;
  updatedAt: string;
  authorityRemark: string;
  taggedOnSocial: boolean;
  submittedToPortal: boolean;
  emailSent?: boolean;
  xPostUrl?: string | null;
  imageUrl?: string;
  aiConfidence?: number;
  aiSummary?: string;
  severity?: "low" | "medium" | "high";
  latitude?: number | null;
  longitude?: number | null;
  slaHours?: number;
  slaDueAt?: string;
  isOverdue?: boolean;
}

const STORAGE_KEY = "civiclens_blr_grievances_v1";

const INITIAL_GRIEVANCES: Grievance[] = [
  {
    id: "1",
    trackingNumber: "CL-BLR-2026-4821",
    categoryId: "potholes",
    categoryLabel: "Potholes / Road Damage",
    authority: {
      id: "bbmp",
      name: "Bruhat Bengaluru Mahanagara Palike",
      shortName: "BBMP",
      xHandle: "@BBMPCOMM",
      portalName: "BBMP Sahaaya 2.0",
      portalUrl: "https://bbmp.gov.in/",
      helpline: "1533",
    },
    locality: "Koramangala",
    description: "Large pothole near Sony World signal causing slow-moving traffic.",
    reporterName: "Ananya R.",
    status: "In Progress",
    createdAt: "2026-12-04T09:30:00Z",
    updatedAt: "2026-12-05T08:15:00Z",
    authorityRemark: "BBMP Ward 151 road maintenance crew dispatched.",
    taggedOnSocial: false,
    submittedToPortal: false,
  },
  {
    id: "2",
    trackingNumber: "CL-BLR-2026-3190",
    categoryId: "power",
    categoryLabel: "Power / Current Cut",
    authority: {
      id: "bescom",
      name: "Bangalore Electricity Supply Company",
      shortName: "BESCOM",
      xHandle: "@NammaBESCOM",
      portalName: "BESCOM Mithra / Portal",
      portalUrl: "https://bescom.karnataka.gov.in/",
      helpline: "1912",
    },
    locality: "Indiranagar",
    description: "Unscheduled power cut in 12th Main since 6:30 AM.",
    reporterName: "Karthik M.",
    status: "Resolved",
    createdAt: "2026-12-03T06:45:00Z",
    updatedAt: "2026-12-03T11:20:00Z",
    authorityRemark: "Feeder line restored by BESCOM East division.",
    taggedOnSocial: false,
    submittedToPortal: false,
  },
  {
    id: "3",
    trackingNumber: "CL-BLR-2026-7742",
    categoryId: "water",
    categoryLabel: "Water Stoppage / Leakage",
    authority: {
      id: "bwssb",
      name: "Bangalore Water Supply and Sewerage Board",
      shortName: "BWSSB",
      xHandle: "@BWSSB_Official",
      portalName: "BWSSB Citizen Portal",
      portalUrl: "https://bwssb.karnataka.gov.in/",
      helpline: "1916",
    },
    locality: "Whitefield",
    description: "Cauvery water supply pressure very low for the past 2 days.",
    reporterName: "Priya S.",
    status: "Acknowledged",
    createdAt: "2026-12-05T07:10:00Z",
    updatedAt: "2026-12-05T09:00:00Z",
    authorityRemark: "Ticket logged with BWSSB Mahadevapura subdivision.",
    taggedOnSocial: false,
    submittedToPortal: false,
  },
];

export function loadGrievances(): Grievance[] {
  if (typeof window === "undefined") return INITIAL_GRIEVANCES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_GRIEVANCES));
      return INITIAL_GRIEVANCES;
    }
    return JSON.parse(raw) as Grievance[];
  } catch {
    return INITIAL_GRIEVANCES;
  }
}

export function saveGrievances(list: Grievance[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage can be full or disabled; the API remains the source of truth.
  }
}

const STATUS_FLOW: GrievanceStatus[] = [
  "Submitted",
  "Acknowledged",
  "In Progress",
  "Resolved",
];

const REMARK_BY_STATUS: Record<GrievanceStatus, (auth: string) => string> = {
  Submitted: () => "Grievance registered on CivicLens. Ready to tag authority.",
  Acknowledged: (auth) => `${auth} has acknowledged the complaint.`,
  "In Progress": (auth) => `${auth} field team assigned and working on site.`,
  Resolved: (auth) => `Issue resolved and closed by ${auth}.`,
};

export function nextStatus(
  current: GrievanceStatus,
  authorityShortName: string
): { status: GrievanceStatus; remark: string } {
  const idx = STATUS_FLOW.indexOf(current);
  const next = STATUS_FLOW[Math.min(idx + 1, STATUS_FLOW.length - 1)];
  return {
    status: next,
    remark: REMARK_BY_STATUS[next](authorityShortName),
  };
}

export function fromApiReport(report: ApiReport): Grievance {
  return {
    id: report.id,
    trackingNumber: report.tracking_number,
    ownerId: report.user_id,
    categoryId: report.category.id,
    categoryLabel: report.category.label,
    authority: {
      id: report.department.id,
      name: report.department.name,
      shortName: report.department.short_name,
      xHandle: report.department.x_handle,
      portalName: report.department.portal_name,
      portalUrl: report.department.portal_url,
      helpline: report.department.helpline,
    },
    locality: report.locality,
    wardNo: report.ward_no,
    wardName: report.ward_name,
    address: report.address,
    description: report.description,
    reporterName: report.reporter_name,
    status: report.status,
    createdAt: report.created_at,
    updatedAt: report.updated_at,
    authorityRemark: report.authority_remark,
    taggedOnSocial: report.tagged_on_social,
    submittedToPortal: report.submitted_to_portal,
    emailSent: report.email_sent,
    xPostUrl: report.x_post_url,
    imageUrl: mediaUrl(report.image_url) ?? undefined,
    aiConfidence: report.ai_confidence ?? undefined,
    aiSummary: report.ai_summary ?? undefined,
    latitude: report.latitude,
    longitude: report.longitude,
    slaHours: report.sla_hours,
    slaDueAt: report.sla_due_at,
    isOverdue: report.is_overdue,
  };
}
