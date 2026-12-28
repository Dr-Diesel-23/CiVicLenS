from datetime import datetime, timedelta, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field

from .constants import SLA_HOURS

Status = Literal["Submitted", "Acknowledged", "In Progress", "Resolved"]


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    short_name: str
    x_handle: str
    portal_name: str
    portal_url: str
    helpline: str


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    label: str
    icon: str
    placeholder: str
    department: DepartmentOut


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tracking_number: str
    user_id: str | None = None
    category: CategoryOut
    department: DepartmentOut
    locality: str
    ward_no: int | None = None
    ward_name: str | None = None
    address: str | None = None
    description: str
    reporter_name: str
    status: Status
    latitude: float | None = None
    longitude: float | None = None
    image_url: str | None = None
    ai_category: str | None = None
    ai_confidence: float | None = None
    ai_summary: str | None = None
    authority_remark: str
    tagged_on_social: bool
    submitted_to_portal: bool
    email_sent: bool
    x_post_id: str | None = None
    x_posted_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def x_post_url(self) -> str | None:
        if not self.x_post_id:
            return None
        return f"https://x.com/i/web/status/{self.x_post_id}"

    @computed_field
    @property
    def sla_hours(self) -> int:
        return SLA_HOURS.get(self.category.id, 72)

    @computed_field
    @property
    def sla_due_at(self) -> datetime:
        created = self.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        return created + timedelta(hours=self.sla_hours)

    @computed_field
    @property
    def is_overdue(self) -> bool:
        if self.status == "Resolved":
            return False
        return datetime.now(timezone.utc) > self.sla_due_at


class ReportList(BaseModel):
    items: list[ReportOut]
    total: int


class CreateReportResponse(BaseModel):
    report: ReportOut
    possible_duplicate: ReportOut | None = None


class StatusUpdate(BaseModel):
    status: Status | None = None
    remark: str | None = Field(default=None, max_length=1000)


class ActionUpdate(BaseModel):
    tagged_on_social: bool | None = None
    submitted_to_portal: bool | None = None


class ClassifyOut(BaseModel):
    category_id: str
    category_label: str
    department_id: str
    department_short_name: str
    severity: Literal["low", "medium", "high"]
    confidence: float = Field(ge=0.0, le=1.0)
    title: str
    description: str
    tags: list[str] = []
    evidence: list[str] = []
    engine: str
    notes: str | None = None


class IntegrationsOut(BaseModel):
    reverse_geocoding: bool = True
    ward_lookup: bool = False
    telegram: bool = False
    web_push: bool = False
    x_posting: bool = False
    email_dispatch: bool = False


class MetaOut(BaseModel):
    departments: list[DepartmentOut]
    categories: list[CategoryOut]
    localities: list[str]
    statuses: list[str]
    integrations: IntegrationsOut = Field(default_factory=IntegrationsOut)


class GeocodeOut(BaseModel):
    display_name: str | None = None
    suburb: str | None = None
    neighbourhood: str | None = None
    city: str | None = None
    state: str | None = None
    postcode: str | None = None
    latitude: float
    longitude: float
    cached: bool = False


class WardOut(BaseModel):
    ward_no: int
    ward_name: str
    zone: str | None = None
    assembly_constituency: str | None = None
    suggested_locality: str | None = None
    suggested_locality_distance_meters: float | None = None


class TelegramStatusOut(BaseModel):
    configured: bool
    linked: bool
    bot_username: str | None = None
    username: str | None = None


class TelegramLinkOut(BaseModel):
    configured: bool
    linked: bool
    bot_username: str | None = None
    deep_link: str | None = None
    code: str | None = None
    expires_at: datetime | None = None


class PushKeysIn(BaseModel):
    p256dh: str = Field(min_length=10, max_length=200)
    auth: str = Field(min_length=4, max_length=64)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000)
    keys: PushKeysIn


class PushPublicKeyOut(BaseModel):
    configured: bool
    public_key: str | None = None


class PushSubscribeOut(BaseModel):
    ok: bool = True


class TweetOut(BaseModel):
    posted: bool
    tweet_id: str | None = None
    url: str | None = None
    text: str


class LoginRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    authority_code: str | None = Field(default=None, max_length=64)
    admin_code: str | None = Field(default=None, max_length=64)
    department_id: str | None = Field(default=None, max_length=32)


class OtpRequestIn(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    authority_code: str | None = Field(default=None, max_length=64)
    admin_code: str | None = Field(default=None, max_length=64)
    department_id: str | None = Field(default=None, max_length=32)


class OtpRequestOut(BaseModel):
    challenge_id: str
    phone_masked: str
    expires_in: int
    resend_in: int
    delivery: str
    is_new_user: bool = False
    name: str | None = None
    debug_code: str | None = None


class OtpVerifyIn(BaseModel):
    challenge_id: str = Field(min_length=8, max_length=64)
    phone: str = Field(min_length=8, max_length=20)
    code: str = Field(min_length=4, max_length=8)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    phone: str
    role: str
    department: DepartmentOut | None = None
    created_at: datetime
    telegram_chat_id: str | None = Field(default=None, exclude=True)

    @computed_field
    @property
    def telegram_linked(self) -> bool:
        return bool(self.telegram_chat_id)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
