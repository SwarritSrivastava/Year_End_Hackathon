from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BKTParams(BaseModel):
    p_init: float = Field(0.2, ge=0.001, le=0.999, description="P(L0) default prior when no evidence")
    p_learn: float = Field(0.15, ge=0.0, le=0.999, description="P(T) learning per opportunity")
    p_guess: float = Field(0.2, ge=0.0, lt=0.5, description="P(G) correct while not knowing")
    p_slip: float = Field(0.1, ge=0.0, lt=0.5, description="P(S) wrong while knowing")
    p_forget: float = Field(0.0, ge=0.0, le=0.5, description="P(F) forgetting per opportunity (0 = classic BKT)")


class SkillDef(BaseModel):
    skill_id: str
    name: str
    description: str = ""
    prerequisites: list[str] = Field(default_factory=list)
    bkt: Optional[BKTParams] = None


class GoalSkillRequirement(BaseModel):
    skill_id: str
    required_level: float = Field(..., ge=0.0, le=1.0)
    importance: float = Field(1.0, ge=0.0, le=1.0)


class GoalDef(BaseModel):
    goal_id: str
    name: str
    requirements: list[GoalSkillRequirement]


class SkillEquivalence(BaseModel):
    from_skill: str
    to_skill: str
    transfer: float = Field(..., ge=0.0, le=1.0)
    note: str = ""


class KnowledgeBase(BaseModel):
    version: str
    default_bkt: BKTParams = Field(default_factory=BKTParams)
    skills: list[SkillDef]
    goals: list[GoalDef]
    equivalences: list[SkillEquivalence] = Field(default_factory=list)


class DiagnosticScore(BaseModel):
    skill_id: str
    score: float = Field(..., ge=0.0, le=1.0)
    n_items: int = Field(10, ge=1)


class Constraints(BaseModel):
    hours_per_week: float = Field(8.0, ge=0)
    notes: list[str] = Field(default_factory=list)


class StudentProfile(BaseModel):
    student_id: str
    goal_id: str
    self_declared_skills: dict[str, float] = Field(default_factory=dict, description="skill_id -> claimed level 0..1")
    diagnostic_scores: list[DiagnosticScore] = Field(default_factory=list)
    constraints: Constraints = Field(default_factory=Constraints)
    preferences: list[str] = Field(default_factory=list)


Difficulty = Literal["easy", "medium", "hard"]
AssessmentSource = Literal["diagnostic", "quiz", "exercise", "coding", "project_checkpoint", "mock_test"]


class AssessmentEvent(BaseModel):
    event_id: Optional[str] = None
    student_id: str
    question_id: str
    skill_id: str
    topic_id: Optional[str] = None
    correct: bool
    attempt_number: int = Field(1, ge=1)
    time_spent_sec: Optional[float] = Field(None, ge=0)
    expected_time_sec: Optional[float] = Field(None, gt=0)
    difficulty: Difficulty = "medium"
    misconception_tag: Optional[str] = None
    source: AssessmentSource = "quiz"
    timestamp: datetime = Field(default_factory=utcnow)

    @field_validator("timestamp")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)


class ActivityEvent(BaseModel):
    event_id: Optional[str] = None
    student_id: str
    activity_type: Literal["module_completed", "resource_completed", "session_note"]
    skill_ids: list[str] = Field(default_factory=list)
    topic_id: Optional[str] = None
    time_spent_sec: Optional[float] = Field(None, ge=0)
    details: dict = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=utcnow)

    @field_validator("timestamp")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)


class EvidenceRecord(BaseModel):
    source: Literal["default_prior", "diagnostic_aggregate", "self_declared", "transferred", "assessment"]
    value: float
    weight: float
    detail: str = ""


class SkillState(BaseModel):
    skill_id: str
    p_mastery: float
    confidence: float = 0.0
    n_obs: int = 0
    n_correct: int = 0
    diagnostic_items: int = 0
    diagnostic_accuracy: Optional[float] = None
    total_attempts: int = 0
    recent: list[bool] = Field(default_factory=list)
    w_correct: float = 0.0
    w_total: float = 0.0
    claim_discounted: bool = False
    mastery_trace: list[float] = Field(default_factory=list)
    recent_misconceptions: list[str] = Field(default_factory=list)
    misconceptions: dict[str, int] = Field(default_factory=dict)
    fast_wrong: int = 0
    slow_correct: int = 0
    claimed_level: Optional[float] = None
    transferred_from: Optional[str] = None
    last_assessed_at: Optional[datetime] = None
    last_module_completed_at: Optional[datetime] = None
    prior_evidence: list[EvidenceRecord] = Field(default_factory=list)


class TransferRecord(BaseModel):
    to_skill: str
    from_skill: str
    value: float
    transfer: float


class GoalChange(BaseModel):
    from_goal: Optional[str]
    to_goal: str
    reason: str = ""
    timestamp: datetime = Field(default_factory=utcnow)
    transfers: list[TransferRecord] = Field(default_factory=list)


class Action(str, Enum):
    ASSESS = "assess"
    FOUNDATION = "foundation"
    PREREQUISITE_REVISION = "prerequisite_revision"
    REVISION = "revision"
    PRACTICE = "practice"
    ALTERNATE_RESOURCE = "alternate_resource"
    REASSESS = "reassess"
    PROGRESS = "progress"


INTERVENTION_FOR_ACTION: dict[Action, str] = {
    Action.ASSESS: "assessment",
    Action.FOUNDATION: "foundation",
    Action.PREREQUISITE_REVISION: "foundation",
    Action.REVISION: "revision",
    Action.PRACTICE: "practice",
    Action.ALTERNATE_RESOURCE: "practice",
    Action.REASSESS: "reassessment",
    Action.PROGRESS: "progression",
}


class SkillGap(BaseModel):
    skill_id: str
    name: str
    mastery: float
    required_level: float
    gap: float
    status: Literal["demonstrated", "likely_met_low_evidence", "developing", "weak",
                    "not_assessed", "claimed_unverified", "transferred_unconfirmed"]
    confidence: float
    importance: float
    implicit: bool = False
    required_by: list[str] = Field(default_factory=list)


class Decision(BaseModel):
    skill_id: str
    target_skill_id: str
    action: Action
    intervention: str
    reason_codes: list[str]
    explanation: str
    evidence: dict = Field(default_factory=dict)
    priority: float = 0.0
    change_resource: bool = False


class Diagnosis(BaseModel):
    student_id: str
    goal_id: str
    goal_name: str
    readiness: float
    gaps: list[SkillGap]
    demonstrated: list[str]
    needs_assessment: list[str]
    alignment_flags: list[dict] = Field(default_factory=list)


class PlanChange(BaseModel):
    plan_version: int
    timestamp: datetime = Field(default_factory=utcnow)
    trigger: str
    changes: list[dict] = Field(default_factory=list)


class LearnerState(BaseModel):
    student_id: str
    kb_version: str
    profile: StudentProfile
    skills: dict[str, SkillState] = Field(default_factory=dict)
    assessment_events: list[AssessmentEvent] = Field(default_factory=list)
    activity_events: list[ActivityEvent] = Field(default_factory=list)
    processed_event_ids: list[str] = Field(default_factory=list)
    goal_history: list[GoalChange] = Field(default_factory=list)
    plan_version: int = 1
    last_actions: dict[str, str] = Field(default_factory=dict)
    plan_changes: list[PlanChange] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
