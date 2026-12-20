"""Notifications module REST API routes (/v1/notifications)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.identity.dependencies import AuthContext, get_current_user, require_roles
from app.modules.identity.models import User, UserRole
from app.modules.notifications.schemas import NotificationOut, SendNotificationRequest
from app.modules.notifications.service import NotificationService

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.post("/send", response_model=NotificationOut, status_code=201)
async def send_notification(
    body: SendNotificationRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.SUPPORT, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = NotificationService(db)
    return NotificationOut.model_validate(await svc.dispatch(body))


@router.get("/mine", response_model=list[NotificationOut])
async def list_my_notifications(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = NotificationService(db)
    return [NotificationOut.model_validate(n) for n in await svc.list_for_user(user.id)]
