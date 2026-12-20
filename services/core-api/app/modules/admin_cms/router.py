"""Admin/CMS REST API routes (/v1/admin)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.admin_cms.schemas import (
    AIControlsOut,
    AIControlsUpdateRequest,
    AdminTestCreateRequest,
    AdminTestUpdateRequest,
    AdminUserPlanUpdateRequest,
    AuditLogOut,
    B2BLeadCreateRequest,
    B2BLeadOut,
    B2BLeadUpdateRequest,
    BroadcastRequest,
    BroadcastResponse,
    ContentTransitionRequest,
    FeatureFlagOut,
    FeatureFlagUpsertRequest,
    PromptCreateRequest,
    PromptOut,
    TelegramAdminInviteResponse,
)
from app.modules.admin_cms.service import AdminCMSService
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
    return await svc.update_user_plan_admin(auth.user.id, user_id, body.plan_id)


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
    svc = AdminCMSService(db)
    return await svc.send_telegram_broadcast(auth.user.id, body)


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
