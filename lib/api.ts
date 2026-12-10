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

async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 10_000
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // keep the generic message
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export function checkHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/api/health", undefined, 4_000);
}

export function fetchMeta(): Promise<ApiMeta> {
  return request<ApiMeta>("/api/meta");
}

export function fetchReports(): Promise<{ items: ApiReport[]; total: number }> {
  return request<{ items: ApiReport[]; total: number }>("/api/reports?limit=200");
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
  return request<ApiReport>(`/api/reports/${reportId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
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
