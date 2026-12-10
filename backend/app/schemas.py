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
    created_at: datetime
    updated_at: datetime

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
    engine: str
    notes: str | None = None


class MetaOut(BaseModel):
    departments: list[DepartmentOut]
    categories: list[CategoryOut]
    localities: list[str]
    statuses: list[str]


class LoginRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    authority_code: str | None = Field(default=None, max_length=64)
    department_id: str | None = Field(default=None, max_length=32)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    phone: str
    role: str
    department: DepartmentOut | None = None
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
