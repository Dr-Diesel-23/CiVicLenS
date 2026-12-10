import { getToken } from "./session";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/$/, "");

export function apiBaseUrl(): string {
  return API_BASE;
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE}${path}`;
}

export interface ApiDepartment {
  id: string;
  name: string;
  short_name: string;
  x_handle: string;
  portal_name: string;
  portal_url: string;
  helpline: string;
}

export interface ApiCategory {
  id: string;
  label: string;
  icon: string;
  placeholder: string;
  department: ApiDepartment;
}

export type ApiStatus = "Submitted" | "Acknowledged" | "In Progress" | "Resolved";

export interface ApiReport {
  id: string;
  tracking_number: string;
  user_id: string | null;
  category: ApiCategory;
  department: ApiDepartment;
  locality: string;
  description: string;
  reporter_name: string;
  status: ApiStatus;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  ai_category: string | null;
  ai_confidence: number | null;
  ai_summary: string | null;
  authority_remark: string;
  tagged_on_social: boolean;
  submitted_to_portal: boolean;
  created_at: string;
  updated_at: string;
  sla_hours: number;
  sla_due_at: string;
  is_overdue: boolean;
}

export interface ApiUser {
  id: string;
  name: string;
  phone: string;
  role: "citizen" | "authority";
  department: ApiDepartment | null;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: ApiUser;
}

export interface ApiMeta {
  departments: ApiDepartment[];
  categories: ApiCategory[];
  localities: string[];
  statuses: ApiStatus[];
}

export interface ClassifyResult {
  category_id: string;
  category_label: string;
  department_id: string;
  department_short_name: string;
  severity: "low" | "medium" | "high";
  confidence: number;
  title: string;
  description: string;
  tags: string[];
  engine: string;
  notes: string | null;
}

export interface CreateReportResult {
  report: ApiReport;
  possible_duplicate: ApiReport | null;
}

export interface ReportQuery {
  mine?: boolean;
  departmentId?: string;
  status?: string;
  q?: string;
  overdue?: boolean;
  limit?: number;
}

async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 10_000
): Promise<T> {
  const headers = new Headers(init?.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail)) {
        const first = body.detail[0] as { msg?: string } | undefined;
        if (first?.msg) detail = first.msg;
      }
    } catch {
      // keep the generic message
    }
    throw new Error(detail);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function checkHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/api/health", undefined, 4_000);
}

export function fetchMeta(): Promise<ApiMeta> {
  return request<ApiMeta>("/api/meta");
}

export function fetchReports(
  query: ReportQuery = {}
): Promise<{ items: ApiReport[]; total: number }> {
  const params = new URLSearchParams();
  params.set("limit", String(query.limit ?? 200));
  if (query.mine) params.set("mine", "true");
  if (query.departmentId) params.set("department_id", query.departmentId);
  if (query.status) params.set("status", query.status);
  if (query.q) params.set("q", query.q);
  if (query.overdue) params.set("overdue", "true");
  return request<{ items: ApiReport[]; total: number }>(
    `/api/reports?${params.toString()}`
  );
}

export function createReport(form: FormData): Promise<CreateReportResult> {
  return request<CreateReportResult>(
    "/api/reports",
    { method: "POST", body: form },
    20_000
  );
}

export function classifyIssue(input: {
  image?: File | null;
  description?: string;
  locality?: string;
}): Promise<ClassifyResult> {
  const form = new FormData();
  if (input.image) form.append("image", input.image);
  if (input.description?.trim()) form.append("description", input.description.trim());
  if (input.locality) form.append("locality", input.locality);

  return request<ClassifyResult>(
    "/api/classify",
    { method: "POST", body: form },
    40_000
  );
}

export function advanceReportStatus(reportId: string): Promise<ApiReport> {
  return updateReportStatus(reportId, {});
}

export function updateReportStatus(
  reportId: string,
  payload: { status?: ApiStatus; remark?: string }
): Promise<ApiReport> {
  return request<ApiReport>(`/api/reports/${reportId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateReportActions(
  reportId: string,
  patch: Partial<Pick<ApiReport, "tagged_on_social" | "submitted_to_portal">>
): Promise<ApiReport> {
  return request<ApiReport>(`/api/reports/${reportId}/actions`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export function login(input: {
  name: string;
  phone: string;
  authorityCode?: string;
  departmentId?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name,
      phone: input.phone,
      authority_code: input.authorityCode || null,
      department_id: input.departmentId || null,
    }),
  });
}

export function fetchMe(): Promise<ApiUser> {
  return request<ApiUser>("/api/auth/me");
}

export function logout(): Promise<void> {
  return request<void>("/api/auth/logout", { method: "POST" });
}
