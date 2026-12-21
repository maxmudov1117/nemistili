"""Admin/CMS REST API routes (/v1/admin)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.admin_cms.schemas import (
    AIControlsOut,
    AIControlsUpdateRequest,
    AdminSelfUpdateRequest,
    AdminTestCreateRequest,
    AdminTestUpdateRequest,
    AdminToggleBlockRequest,
    AdminUserBonusRequest,
    AdminUserCreateRequest,
    AdminUserPlanUpdateRequest,
    AdminUserUpdateRequest,
    AuditLogOut,
    B2BLeadCreateRequest,
    B2BLeadOut,
    B2BLeadUpdateRequest,
    BroadcastCampaignOut,
    BroadcastRequest,
    BroadcastResponse,
    ContentTransitionRequest,
    FeatureFlagOut,
    FeatureFlagUpsertRequest,
    PromptCreateRequest,
    PromptOut,
    TelegramAdminInviteResponse,
    WeeklyNewsCreateRequest,
    WeeklyNewsOut,
)
from app.modules.admin_cms.service import AdminCMSService
from app.modules.admin_cms.suite_service import AdminSuiteService
from app.modules.assessment.schemas import AssessmentOut
from app.modules.billing.schemas import ManualReceiptOut, PlanCreate, PlanOut, PlanUpdate, ReceiptReviewRequest
from app.modules.catalog.schemas import RubricVersionOut, TaskVersionOut
from app.modules.identity.dependencies import AuthContext, require_roles
from app.modules.identity.models import UserRole
from app.modules.identity.telegram_poller import create_admin_invite_token

router = APIRouter(prefix="/admin", tags=["Admin & CMS"])
leads_router = APIRouter(prefix="/leads", tags=["B2B Leads"])


@router.post("/content/task-versions/{task_version_id}/status", response_model=TaskVersionOut)
async def transition_task_version(
    task_version_id: uuid.UUID,
    body: ContentTransitionRequest,
    auth: AuthContext = Depends(
        require_roles(UserRole.CONTENT_EDITOR, UserRole.CONTENT_REVIEWER, UserRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    tv = await svc.transition_task_content_status(auth.user.id, task_version_id, body.status)
    return TaskVersionOut.model_validate(tv)


@router.post("/prompts", response_model=PromptOut, status_code=201)
async def create_prompt(
    body: PromptCreateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return PromptOut.model_validate(await svc.create_prompt_version(auth.user.id, body))


@router.get("/prompts", response_model=list[PromptOut])
async def list_prompts(
    _auth: AuthContext = Depends(
        require_roles(UserRole.CONTENT_EDITOR, UserRole.CONTENT_REVIEWER, UserRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [PromptOut.model_validate(p) for p in await svc.list_prompts()]


@router.get("/rubrics", response_model=list[RubricVersionOut])
async def list_rubric_registry(
    _auth: AuthContext = Depends(
        require_roles(UserRole.CONTENT_EDITOR, UserRole.CONTENT_REVIEWER, UserRole.RATER, UserRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [RubricVersionOut.model_validate(r) for r in await svc.catalog.list_rubric_versions()]


@router.put("/feature-flags", response_model=FeatureFlagOut)
async def upsert_feature_flag(
    body: FeatureFlagUpsertRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return FeatureFlagOut.model_validate(await svc.upsert_feature_flag(auth.user.id, body))


@router.get("/feature-flags", response_model=list[FeatureFlagOut])
async def list_feature_flags(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [FeatureFlagOut.model_validate(f) for f in await svc.list_feature_flags()]


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [AuditLogOut.model_validate(a) for a in await svc.list_audit_logs()]


@router.get("/moderation/human-review-queue", response_model=list[AssessmentOut])
async def get_human_review_queue(
    _auth: AuthContext = Depends(require_roles(UserRole.RATER, UserRole.TEACHER, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [AssessmentOut.model_validate(a) for a in await svc.assessment.list_human_review_queue()]


@router.get("/ai-quality/summary")
async def get_ai_quality_summary(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.RATER, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.get_ai_quality_monitoring_summary()


# ── Public B2B Demo Lead Endpoint ────────────────────────────────────────


@leads_router.post("/b2b-demo", response_model=B2BLeadOut, status_code=201)
async def submit_b2b_demo_lead(
    body: B2BLeadCreateRequest,
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    lead = await svc.create_b2b_lead(body)
    return B2BLeadOut.model_validate(lead)


# ── Full Admin Panel API ─────────────────────────────────────────────────


@router.get("/analytics")
async def get_admin_analytics(
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.get_admin_analytics()


@router.get("/users")
async def list_admin_users(
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.list_admin_users(q=q, limit=limit, offset=offset)


@router.patch("/users/{user_id}/plan")
async def update_admin_user_plan(
    user_id: uuid.UUID,
    body: AdminUserPlanUpdateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    user = await svc.identity.get_user_by_id(user_id)
    if not user:
        from app.core.errors import AppError

        raise AppError(code="USER_NOT_FOUND", message="User not found.", status_code=404)
    sub = await svc.billing.assign_plan_to_user(user_id, body.plan_id, duration_days=body.duration_days)
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="user.plan.update",
        target_type="user",
        target_id=str(user_id),
        details={"plan_id": str(body.plan_id) if body.plan_id else None, "duration_days": body.duration_days},
    )
    return {
        "user_id": str(user_id),
        "plan_id": str(body.plan_id) if body.plan_id else None,
        "subscription_status": sub.status if sub else "revoked",
        "current_period_end": sub.current_period_end.isoformat() if sub else None,
    }


@router.get("/receipts", response_model=list[ManualReceiptOut])
async def list_admin_receipts(
    status: str | None = Query(default=None),
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.billing.list_all_receipts(status=status)


@router.post("/receipts/{receipt_id}/approve", response_model=ManualReceiptOut)
async def approve_admin_receipt(
    receipt_id: uuid.UUID,
    body: ReceiptReviewRequest | None = None,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    result = await svc.billing.approve_manual_receipt(
        receipt_id,
        reviewer_id=auth.user.id,
        admin_note=body.admin_note if body else None,
    )
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="billing.receipt.approve",
        target_type="manual_receipt",
        target_id=str(receipt_id),
        details={"amount_tiyin": result.amount_tiyin},
    )
    return result


@router.post("/receipts/{receipt_id}/reject", response_model=ManualReceiptOut)
async def reject_admin_receipt(
    receipt_id: uuid.UUID,
    body: ReceiptReviewRequest | None = None,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    result = await svc.billing.reject_manual_receipt(
        receipt_id,
        reviewer_id=auth.user.id,
        admin_note=body.admin_note if body else None,
    )
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="billing.receipt.reject",
        target_type="manual_receipt",
        target_id=str(receipt_id),
        details={"admin_note": body.admin_note if body else None},
    )
    return result


@router.get("/plans", response_model=list[PlanOut])
async def list_admin_plans(
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [PlanOut.model_validate(p) for p in await svc.billing.list_all_plans()]


@router.post("/plans", response_model=PlanOut, status_code=201)
async def create_admin_plan(
    body: PlanCreate,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    plan = await svc.billing.create_plan(body)
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="billing.plan.create",
        target_type="plan",
        target_id=str(plan.id),
        details={"code": plan.code, "price_tiyin": plan.price_tiyin},
    )
    return PlanOut.model_validate(plan)


@router.patch("/plans/{plan_id}", response_model=PlanOut)
async def update_admin_plan(
    plan_id: uuid.UUID,
    body: PlanUpdate,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    plan = await svc.billing.update_plan(plan_id, body)
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="billing.plan.update",
        target_type="plan",
        target_id=str(plan.id),
        details=body.model_dump(exclude_unset=True),
    )
    return PlanOut.model_validate(plan)


@router.get("/tests")
async def list_admin_tests(
    module_code: str | None = Query(default=None),
    cefr_code: str | None = Query(default=None),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.catalog.list_all_tasks_admin(module_code=module_code, cefr_code=cefr_code)


@router.post("/tests", status_code=201)
async def create_admin_test(
    body: AdminTestCreateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    created = await svc.catalog.create_task_admin(
        module_code=body.module_code,
        cefr_code=body.cefr_code,
        title=body.title,
        slug=body.slug,
        exam_slug=body.exam_slug,
        prompt_json=body.prompt_json,
        answer_key_json=body.answer_key_json,
        skill_tags=body.skill_tags,
        status=body.status,
        difficulty_tag=body.difficulty_tag,
        is_placement=body.is_placement,
    )
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="catalog.test.create",
        target_type="task",
        target_id=created["id"],
        details={"module_code": body.module_code, "cefr_code": body.cefr_code, "title": body.title},
    )
    return created


class MockGenerateAIRequest(BaseModel):
    module_code: str = Field(..., pattern="^(lesen|hoeren|horen|schreiben|sprechen)$")
    cefr_code: str = Field(default="B1", pattern="^(A2|B1|B2|C1)$")
    topic: str = Field(..., min_length=2, max_length=200)
    instructions: str = Field(default="", max_length=500)


@router.post("/tests/generate-ai")
async def generate_admin_test_ai(
    body: MockGenerateAIRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR)),
):
    from app.modules.admin_cms.mock_generator import generate_mock_with_ai

    return await generate_mock_with_ai(
        module_code=body.module_code,
        cefr_code=body.cefr_code,
        topic=body.topic,
        instructions=body.instructions,
    )


@router.post("/tests/{task_id}/announce", response_model=BroadcastResponse)
async def announce_admin_test(
    task_id: uuid.UUID,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    from app.core.config import get_settings

    svc = AdminCMSService(db)
    bundle = await svc.catalog.get_task_bundle(task_id)
    task = bundle["task"]
    mod = bundle["module"]
    lvl = bundle["level"]

    app_url = (get_settings().APP_URL or "http://localhost:3000").rstrip("/")
    if mod.code == "sprechen":
        link_url = f"{app_url}/sprechen?mode=exam&level={lvl.cefr_code}"
        mod_label = "Sprechen (Imtihon)"
    elif mod.code == "schreiben":
        link_url = f"{app_url}/schreiben"
        mod_label = "Schreiben"
    else:
        link_url = f"{app_url}/practice"
        mod_label = "Lesen" if mod.code == "lesen" else "Hören"

    msg = (
        f"YANGI MOCK TEST QO‘SHILDI!\n\n"
        f"Bo‘lim: {mod_label} · {lvl.cefr_code}\n"
        f"Mavzu: {task.title}\n\n"
        f"Hozir kirib bilimingizni sinab ko‘ring!"
    )
    suite = AdminSuiteService(db)
    return await suite.send_broadcast_v2(
        auth.user,
        BroadcastRequest(
            segment="all",
            channel="telegram",
            title=f"Yangi {mod_label} {lvl.cefr_code}: {task.title}",
            message=msg,
            link_url=link_url,
            link_text="Mockni boshlash",
        ),
    )


@router.patch("/tests/{task_id}")
async def update_admin_test(
    task_id: uuid.UUID,
    body: AdminTestUpdateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    updated = await svc.catalog.update_task_admin(
        task_id,
        title=body.title,
        prompt_json=body.prompt_json,
        answer_key_json=body.answer_key_json,
        skill_tags=body.skill_tags,
        status=body.status,
        difficulty_tag=body.difficulty_tag,
        is_placement=body.is_placement,
    )
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="catalog.test.update",
        target_type="task",
        target_id=str(task_id),
        details=body.model_dump(exclude_unset=True, mode="json"),
    )
    return updated


@router.get("/leads", response_model=list[B2BLeadOut])
async def list_admin_leads(
    status: str | None = Query(default=None),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return [B2BLeadOut.model_validate(l) for l in await svc.list_b2b_leads(status=status)]


@router.patch("/leads/{lead_id}", response_model=B2BLeadOut)
async def update_admin_lead(
    lead_id: uuid.UUID,
    body: B2BLeadUpdateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return B2BLeadOut.model_validate(await svc.update_b2b_lead(auth.user.id, lead_id, body))


@router.post("/broadcast", response_model=BroadcastResponse)
async def send_admin_broadcast(
    body: BroadcastRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.send_broadcast_v2(auth.user, body)


# ── Admin Suite v2.0 Pro Endpoints ───────────────────────────────────────


@router.patch("/me")
async def update_admin_self_profile(
    body: AdminSelfUpdateRequest,
    auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.update_admin_self(auth.user.id, body)


@router.get("/overview")
async def get_admin_overview(
    days: int = Query(default=30, ge=7, le=365),
    include_internal: bool = Query(default=False),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_overview(days=days, include_internal=include_internal)


@router.get("/sessions")
async def list_admin_sessions(
    range_key: str = Query(default="30d"),
    status: str = Query(default="all"),
    module: str = Query(default="all"),
    q: str | None = Query(default=None),
    sort: str = Query(default="newest"),
    include_internal: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.list_sessions(
        range_key=range_key,
        status=status,
        module=module,
        q=q,
        sort=sort,
        include_internal=include_internal,
        page=page,
        limit=limit,
    )


@router.get("/sessions/{session_id}")
async def get_admin_session_detail(
    session_id: uuid.UUID,
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_session_detail(session_id)


@router.get("/api-keys")
async def get_admin_api_keys(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_api_keys_overview()


@router.get("/users/v2")
async def list_admin_users_v2(
    q: str | None = Query(default=None),
    tariff: str = Query(default="all"),
    balance: str = Query(default="all"),
    range_key: str = Query(default="all"),
    sort: str = Query(default="newest"),
    include_internal: bool = Query(default=True),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.list_users_v2(
        q=q,
        tariff=tariff,
        balance=balance,
        range_key=range_key,
        sort=sort,
        include_internal=include_internal,
        page=page,
        limit=limit,
    )


@router.get("/users/inactive")
async def list_admin_inactive_users(
    range_key: str = Query(default="all"),
    segment: str = Query(default="all"),
    q: str | None = Query(default=None),
    sort: str = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.list_inactive_users(
        range_key=range_key,
        segment=segment,
        q=q,
        sort=sort,
        page=page,
        limit=limit,
    )


@router.post("/users", status_code=201)
async def create_admin_user(
    body: AdminUserCreateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.create_user_admin(auth.user.id, body)


@router.patch("/users/{user_id}")
async def update_admin_user(
    user_id: uuid.UUID,
    body: AdminUserUpdateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.update_user_admin(auth.user.id, user_id, body)


@router.post("/users/{user_id}/bonus")
async def adjust_admin_user_bonus(
    user_id: uuid.UUID,
    body: AdminUserBonusRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.adjust_user_bonus(auth.user.id, user_id, body)


@router.get("/analytics/funnel")
async def get_admin_funnel_analytics(
    range_key: str = Query(default="30d"),
    include_internal: bool = Query(default=False),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_funnel_analytics(range_key=range_key, include_internal=include_internal)


@router.get("/analytics/cohorts")
async def get_admin_cohort_analytics(
    granularity: str = Query(default="weekly"),
    periods: int = Query(default=8, ge=4, le=12),
    include_internal: bool = Query(default=False),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_cohort_analytics(
        granularity=granularity, periods=periods, include_internal=include_internal
    )


@router.get("/analytics/retention")
async def get_admin_retention_analytics(
    range_key: str = Query(default="7d"),
    include_internal: bool = Query(default=False),
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_retention_analytics(range_key=range_key, include_internal=include_internal)


@router.get("/safety")
async def get_admin_safety(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_safety_overview()


@router.post("/safety/users/{user_id}/toggle-block")
async def toggle_admin_user_block(
    user_id: uuid.UUID,
    body: AdminToggleBlockRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.toggle_user_block(auth.user.id, user_id, body.is_active)


@router.get("/health")
async def get_admin_system_health(
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_system_health()


@router.get("/broadcast/reach")
async def get_admin_broadcast_reach(
    segment: str = Query(default="all"),
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return await suite.get_broadcast_reach(segment=segment)


@router.get("/broadcast/history", response_model=list[BroadcastCampaignOut])
async def list_admin_broadcast_history(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return [BroadcastCampaignOut.model_validate(c) for c in await suite.list_broadcast_history()]


@router.get("/weekly-news", response_model=list[WeeklyNewsOut])
async def list_admin_weekly_news(
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return [WeeklyNewsOut.model_validate(n) for n in await suite.list_weekly_news()]


@router.post("/weekly-news", response_model=WeeklyNewsOut, status_code=201)
async def create_admin_weekly_news(
    body: WeeklyNewsCreateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR)),
    db: AsyncSession = Depends(get_db),
):
    suite = AdminSuiteService(db)
    return WeeklyNewsOut.model_validate(await suite.create_weekly_news(auth.user.id, body))


@router.get("/ai-controls", response_model=AIControlsOut)
async def get_admin_ai_controls(
    _auth: AuthContext = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.CONTENT_EDITOR, UserRole.SUPPORT)
    ),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.get_ai_controls()


@router.patch("/ai-controls", response_model=AIControlsOut)
async def update_admin_ai_controls(
    body: AIControlsUpdateRequest,
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.update_ai_controls(auth.user.id, body)


@router.post("/reminders/send-exam-countdown")
async def send_exam_countdown_reminders(
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AdminCMSService(db)
    return await svc.send_exam_countdown_reminders(auth.user.id)


@router.post("/reminders/run")
async def run_automated_reminders(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    from app.modules.notifications.reminders import run_all_scheduled_reminders

    return await run_all_scheduled_reminders(db)


@router.post("/telegram-invite", response_model=TelegramAdminInviteResponse, status_code=201)
async def create_telegram_admin_invite(
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    """Generate a 10-minute single-use cryptographic token for linking the Admin Telegram chat."""
    raw_token, expires_in, token_prefix, token_hash_prefix = create_admin_invite_token(str(auth.user.id))
    svc = AdminCMSService(db)
    await svc.record_audit(
        actor_user_id=auth.user.id,
        action="admin.telegram_invite.create",
        target_type="telegram_admin_invite",
        target_id=token_hash_prefix,
        details={"token_prefix": token_prefix, "expires_in": expires_in},
    )
    return TelegramAdminInviteResponse(
        invite_token=raw_token,
        expires_in=expires_in,
        command=f"/admin {raw_token}",
    )
