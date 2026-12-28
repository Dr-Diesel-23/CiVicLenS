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
  ward_no: number | null;
  ward_name: string | null;
  address: string | null;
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
  email_sent: boolean;
  x_post_id: string | null;
  x_post_url: string | null;
  x_posted_at: string | null;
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
  role: "citizen" | "authority" | "admin";
  department: ApiDepartment | null;
  telegram_linked: boolean;
  created_at: string;
}

export interface AdminStats {
  reports: number;
  reports_by_status: Record<string, number>;
  reports_by_department: Record<string, number>;
  reports_emailed: number;
  users: number;
  users_by_role: Record<string, number>;
  departments: number;
  categories: number;
}

export interface AdminUser {
  id: string;
  name: string;
  phone: string;
  role: string;
  department: ApiDepartment | null;
  created_at: string;
  report_count: number;
}

export interface AdminBulkDeleteResult {
  deleted: number;
  images_removed: number;
}

export interface AdminDeleteReportResult {
  deleted: string;
  tracking_number: string;
  image_removed: boolean;
}

export interface AdminDeleteUserResult {
  deleted: string;
  reports_unlinked: number;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: ApiUser;
}

export interface ApiIntegrations {
  reverse_geocoding: boolean;
  ward_lookup?: boolean;
  telegram: boolean;
  web_push: boolean;
  x_posting: boolean;
  email_dispatch?: boolean;
}

export interface ApiMeta {
  departments: ApiDepartment[];
  categories: ApiCategory[];
  localities: string[];
  statuses: ApiStatus[];
  integrations: ApiIntegrations;
}

export interface GeocodeResult {
  display_name: string | null;
  suburb: string | null;
  neighbourhood: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  latitude: number;
  longitude: number;
  cached: boolean;
}

export interface WardResult {
  ward_no: number;
  ward_name: string;
  zone: string | null;
  assembly_constituency: string | null;
  suggested_locality: string | null;
  suggested_locality_distance_meters: number | null;
}

export interface TelegramStatus {
  configured: boolean;
  linked: boolean;
  bot_username: string | null;
  username: string | null;
}

export interface TelegramLink extends TelegramStatus {
  deep_link: string | null;
  code: string | null;
  expires_at: string | null;
}

export interface PushPublicKey {
  configured: boolean;
  public_key: string | null;
}

export interface TweetResult {
  posted: boolean;
  tweet_id: string | null;
  url: string | null;
  text: string;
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
  evidence: string[];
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

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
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
    let code: string | undefined;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail)) {
        const first = body.detail[0] as { msg?: string } | undefined;
        if (first?.msg) detail = first.msg;
      } else if (body.detail && typeof body.detail === "object") {
        const structured = body.detail as { message?: unknown; code?: unknown };
        if (typeof structured.message === "string") detail = structured.message;
        if (typeof structured.code === "string") code = structured.code;
      }
    } catch {
      // keep the generic message
    }
    throw new ApiError(detail, response.status, code);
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

export interface EmailDispatchResult {
  sent: boolean;
  reason: string;
  detail: string;
  compose_url?: string | null;
}

export function dispatchEmail(reportId: string): Promise<EmailDispatchResult> {
  return request<EmailDispatchResult>(`/api/reports/${reportId}/dispatch-email`, {
    method: "POST",
  });
}

export interface OtpRequestOut {
  challenge_id: string;
  phone_masked: string;
  expires_in: number;
  resend_in: number;
  delivery: string;
  is_new_user: boolean;
  name: string | null;
  debug_code: string | null;
}

export interface OtpVerifyIn {
  challenge_id: string;
  phone: string;
  code: string;
}

export function requestOtp(input: {
  name?: string;
  phone: string;
  authorityCode?: string;
  adminCode?: string;
  departmentId?: string;
}): Promise<OtpRequestOut> {
  return request<OtpRequestOut>("/api/auth/otp/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name || null,
      phone: input.phone,
      authority_code: input.authorityCode || null,
      admin_code: input.adminCode || null,
      department_id: input.departmentId || null,
    }),
  });
}

export function verifyOtp(input: OtpVerifyIn): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/otp/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function login(input: {
  name: string;
  phone: string;
  authorityCode?: string;
  adminCode?: string;
  departmentId?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name,
      phone: input.phone,
      authority_code: input.authorityCode || null,
      admin_code: input.adminCode || null,
      department_id: input.departmentId || null,
    }),
  });
}

/* ---- Admin portal ---- */

export function fetchAdminStats(): Promise<AdminStats> {
  return request<AdminStats>("/api/admin/stats");
}

export function fetchAdminReports(query: {
  q?: string;
  status?: string;
  departmentId?: string;
  emailed?: boolean;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ApiReport[]; total: number }> {
  const params = new URLSearchParams();
  params.set("limit", String(query.limit ?? 200));
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.departmentId) params.set("department_id", query.departmentId);
  if (query.emailed !== undefined) params.set("emailed", String(query.emailed));
  if (query.offset) params.set("offset", String(query.offset));
  return request<{ items: ApiReport[]; total: number }>(
    `/api/admin/reports?${params.toString()}`
  );
}

export function deleteAdminReport(
  reportId: string
): Promise<AdminDeleteReportResult> {
  return request<AdminDeleteReportResult>(`/api/admin/reports/${reportId}`, {
    method: "DELETE",
  });
}

export function bulkDeleteAdminReports(input: {
  ids?: string[];
  scope: "selected" | "status" | "all";
  status?: string;
  confirm?: boolean;
}): Promise<AdminBulkDeleteResult> {
  return request<AdminBulkDeleteResult>("/api/admin/reports/bulk-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ids: input.ids ?? [],
      scope: input.scope,
      status: input.status ?? null,
      confirm: input.confirm ?? false,
    }),
  }, 30_000);
}

export function fetchAdminUsers(query: {
  q?: string;
  role?: string;
} = {}): Promise<{ items: AdminUser[]; total: number }> {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.role) params.set("role", query.role);
  return request<{ items: AdminUser[]; total: number }>(
    `/api/admin/users?${params.toString()}`
  );
}

export function deleteAdminUser(
  userId: string
): Promise<AdminDeleteUserResult> {
  return request<AdminDeleteUserResult>(`/api/admin/users/${userId}`, {
    method: "DELETE",
  });
}

export function fetchMe(): Promise<ApiUser> {
  return request<ApiUser>("/api/auth/me");
}

export function logout(): Promise<void> {
  return request<void>("/api/auth/logout", { method: "POST" });
}

export function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<GeocodeResult> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(6),
    lng: longitude.toFixed(6),
  });
  return request<GeocodeResult>(`/api/geo/reverse?${params.toString()}`, undefined, 15_000);
}

export function reverseWard(
  latitude: number,
  longitude: number
): Promise<WardResult> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(6),
    lng: longitude.toFixed(6),
  });
  return request<WardResult>(`/api/geo/ward?${params.toString()}`, undefined, 10_000);
}

export function fetchTelegramStatus(): Promise<TelegramStatus> {
  return request<TelegramStatus>("/api/telegram/status");
}

export function createTelegramLink(): Promise<TelegramLink> {
  return request<TelegramLink>("/api/telegram/link", { method: "POST" });
}

export function unlinkTelegram(): Promise<TelegramStatus> {
  return request<TelegramStatus>("/api/telegram/link", { method: "DELETE" });
}

export function fetchPushPublicKey(): Promise<PushPublicKey> {
  return request<PushPublicKey>("/api/push/public-key");
}

export function savePushSubscription(subscription: PushSubscriptionJSON): Promise<void> {
  return request<void>("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: subscription.keys,
    }),
  });
}

export function deletePushSubscription(endpoint: string): Promise<void> {
  const params = new URLSearchParams({ endpoint });
  return request<void>(`/api/push/subscribe?${params.toString()}`, {
    method: "DELETE",
  });
}

export function sendTestPush(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/push/test", { method: "POST" });
}

export function postReportToX(reportId: string): Promise<TweetResult> {
  return request<TweetResult>(`/api/reports/${reportId}/tweet`, {
    method: "POST",
  }, 20_000);
}
