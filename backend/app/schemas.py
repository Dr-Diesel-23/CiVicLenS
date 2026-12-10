from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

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
