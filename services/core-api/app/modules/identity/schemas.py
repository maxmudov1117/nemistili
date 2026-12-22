"""Pydantic schemas for Identity module."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, EmailStr, Field

from app.modules.identity.models import UserRole


class UserPublic(BaseModel):
    id: uuid.UUID
    phone: str | None = None
    email: str | None = None
    telegram_id: str | None = None
    telegram_username: str | None = None
    full_name: str
    birth_date: date | None = None
    preferred_locale: str
    target_cefr_level: str
    target_exam_date: date | None = None
    practice_days_per_week: int | None = None
    daily_practice_minutes: int | None = None
    roles: list[str]
    two_factor_enabled: bool
    requires_parental_consent: bool
    parental_consent_granted: bool
    data_region: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    session_id: uuid.UUID
    user: UserPublic


class OTPRequestSchema(BaseModel):
    phone: str = Field(..., min_length=9, max_length=20, examples=["+998901234567"])


class OTPRequestResponse(BaseModel):
    message: str
    expires_in: int
    debug_code: str | None = None  # Only returned in OTP_MOCK_MODE


class OTPVerifySchema(BaseModel):
    phone: str = Field(..., min_length=9, max_length=20)
    code: str = Field(..., min_length=4, max_length=8)
    full_name: str | None = None
    birth_date: date | None = None
    device_name: str = "Web Browser"


class GoogleOAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=10)
    birth_date: date | None = None
    device_name: str = "Web Browser"


class TelegramLoginRequest(BaseModel):
    id: int
    first_name: str
    last_name: str | None = None
    username: str | None = None
    photo_url: str | None = None
    auth_date: int
    hash: str
    birth_date: date | None = None
    device_name: str = "Telegram Client"


class TelegramMiniAppAuthRequest(BaseModel):
    init_data: str = Field(..., min_length=10)
    link_code: str | None = Field(default=None, min_length=6, max_length=6)
    device_name: str = "Telegram Mini App"


class TelegramLinkCodeResponse(BaseModel):
    code: str
    expires_in_seconds: int


class TelegramMiniAppLinkRequest(BaseModel):
    init_data: str = Field(..., min_length=10)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class DeviceSessionOut(BaseModel):
    id: uuid.UUID
    device_name: str
    ip_address: str | None
    last_active_at: datetime
    revoked_at: datetime | None
    two_factor_verified: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ParentalConsentRequest(BaseModel):
    parent_full_name: str = Field(..., min_length=2, max_length=255)
    parent_phone: str | None = None
    parent_email: EmailStr | None = None


class ParentalConsentResponse(BaseModel):
    consent_id: uuid.UUID
    status: str
    consent_token: str  # Delivered via SMS/Email to parent in production


class ParentalConsentConfirmRequest(BaseModel):
    consent_token: str = Field(..., min_length=10)


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    birth_date: date | None = None
    preferred_locale: str | None = None
    target_cefr_level: str | None = None
    target_exam_date: date | None = None
    practice_days_per_week: int | None = Field(default=None, ge=1, le=7)
    daily_practice_minutes: int | None = Field(default=None, ge=5, le=60)


class AssignRolesRequest(BaseModel):
    roles: list[UserRole]


class Enable2FAResponse(BaseModel):
    two_factor_enabled: bool
    recovery_code: str


class Verify2FARequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=32)


class AdminPasswordStatus(BaseModel):
    password_set: bool
    unlocked: bool
    locked_until: datetime | None = None


class AdminPasswordSetRequest(BaseModel):
    # The minimum length is checked in the service: a validation error would echo the password.
    new_password: str = Field(..., max_length=128)
    current_password: str | None = Field(default=None, max_length=128)


class AdminPasswordVerifyRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)


class VoiceTokenResponse(BaseModel):
    voice_token: str
    expires_in: int
    jti: str
    attempt_id: str
    task_id: str
