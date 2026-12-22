"""Identity module REST API routes (/v1/auth, /v1/users)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid
from datetime import date
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.logging import get_logger
from app.modules.identity.admin_password import AdminPasswordService, is_admin_unlocked
from app.modules.identity.dependencies import (
    AuthContext,
    get_admin_role_context,
    get_auth_context,
    get_current_user,
    require_roles,
)
from app.modules.identity.models import User, UserRole
from app.modules.identity.schemas import (
    AdminPasswordSetRequest,
    AdminPasswordStatus,
    AdminPasswordVerifyRequest,
    AssignRolesRequest,
    DeviceSessionOut,
    Enable2FAResponse,
    GoogleOAuthRequest,
    OTPRequestResponse,
    OTPRequestSchema,
    OTPVerifySchema,
    ParentalConsentConfirmRequest,
    ParentalConsentRequest,
    ParentalConsentResponse,
    ProfileUpdateRequest,
    RefreshTokenRequest,
    TelegramLinkCodeResponse,
    TelegramLoginRequest,
    TelegramMiniAppAuthRequest,
    TelegramMiniAppLinkRequest,
    TokenPairResponse,
    UserPublic,
    Verify2FARequest,
)
from app.modules.identity.service import IdentityService, create_telegram_link_code
from app.modules.identity.telegram_poller import (
    TELEGRAM_CODE_MAX_ATTEMPTS,
    check_telegram_code_lockout,
    consume_telegram_login_code,
    create_telegram_login_session,
    get_telegram_login_status,
    record_telegram_code_failure,
    reset_telegram_code_failures,
)

logger = get_logger("sprachwerk.identity.router")
router = APIRouter(tags=["Identity & Auth"])


class TelegramInitRequest(BaseModel):
    birth_year: int | None = None


class TelegramVerifyCodeRequest(BaseModel):
    code: str
    birth_year: int | None = None
    age_confirmed: bool = True
    terms_and_ai_consent: bool = True
    consent_version: str = "v1.0"
    login_token: str | None = None


_OAUTH_STATE_TTL_SECONDS = 600
_OAUTH_PKCE_MAX_ENTRIES = 10000
_OAUTH_NONCE_COOKIE = "sw_oauth_nonce"
_OAUTH_NONCE_COOKIE_PATH = "/v1/auth/google"

# Single-use PKCE store: nonce -> (code_verifier, expires_at_epoch)
_oauth_pkce_store: dict[str, tuple[str, float]] = {}


def _purge_expired_oauth_pkce() -> None:
    now = time.time()
    expired = [k for k, (_, exp) in _oauth_pkce_store.items() if now > exp]
    for k in expired:
        _oauth_pkce_store.pop(k, None)
    if len(_oauth_pkce_store) > _OAUTH_PKCE_MAX_ENTRIES:
        # Evict oldest entries by expiry timestamp
        oldest = sorted(_oauth_pkce_store.items(), key=lambda kv: kv[1][1])
        for k, _ in oldest[: len(_oauth_pkce_store) - _OAUTH_PKCE_MAX_ENTRIES]:
            _oauth_pkce_store.pop(k, None)


def _store_oauth_pkce(nonce: str, code_verifier: str) -> None:
    _purge_expired_oauth_pkce()
    _oauth_pkce_store[nonce] = (code_verifier, time.time() + _OAUTH_STATE_TTL_SECONDS)


def _consume_oauth_pkce(nonce: str | None) -> str | None:
    _purge_expired_oauth_pkce()
    if not nonce or not isinstance(nonce, str):
        return None
    entry = _oauth_pkce_store.pop(nonce, None)
    if entry is None:
        return None
    code_verifier, exp = entry
    if time.time() > exp:
        return None
    return code_verifier


def _sign_oauth_state(raw_b64: str) -> str:
    key = get_settings().JWT_SECRET_KEY.encode("utf-8")
    return hmac.new(key, raw_b64.encode("ascii"), hashlib.sha256).hexdigest()[:32]


def _encode_oauth_state(
    birth_year: int | None,
    age_confirmed: bool = True,
    terms_and_ai_consent: bool = True,
    consent_version: str = "v1.0",
    nonce: str | None = None,
) -> str:
    payload: dict[str, object] = {
        "nonce": nonce or secrets.token_urlsafe(16),
        "exp": int(time.time()) + _OAUTH_STATE_TTL_SECONDS,
        "age_confirmed": age_confirmed,
        "terms_and_ai_consent": terms_and_ai_consent,
        "consent_version": consent_version,
    }
    if birth_year is not None:
        payload["birth_year"] = birth_year
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = _sign_oauth_state(b64)
    return f"{b64}.{sig}"


def _decode_oauth_state(state: str | None) -> dict | None:
    if not state or "." not in state:
        return None
    try:
        b64, sig = state.rsplit(".", 1)
        expected = _sign_oauth_state(b64)
        if not hmac.compare_digest(expected, sig):
            return None
        padded = b64 + "=" * (-len(b64) % 4)
        raw = base64.urlsafe_b64decode(padded.encode("ascii"))
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            return None
        exp = data.get("exp")
        if not isinstance(exp, (int, float)) or exp < time.time():
            return None
        return data
    except Exception:
        return None


def _oauth_redirect(url: str) -> RedirectResponse:
    response = RedirectResponse(url=url, status_code=302)
    response.delete_cookie(key=_OAUTH_NONCE_COOKIE, path=_OAUTH_NONCE_COOKIE_PATH)
    return response


@router.post("/auth/otp/request", response_model=OTPRequestResponse)
async def request_otp(body: OTPRequestSchema, db: AsyncSession = Depends(get_db)):
    svc = IdentityService(db)
    return await svc.request_otp(body.phone)


@router.post("/auth/otp/verify", response_model=TokenPairResponse)
async def verify_otp(body: OTPVerifySchema, request: Request, db: AsyncSession = Depends(get_db)):
    svc = IdentityService(db)
    return await svc.verify_otp(
        phone=body.phone,
        code=body.code,
        full_name=body.full_name,
        birth_date=body.birth_date,
        device_name=body.device_name,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )


@router.get("/auth/google/login")
async def google_oauth_authorize(
    birth_year: int | None = None,
    age_confirmed: bool = True,
    terms_and_ai_consent: bool = True,
    consent_version: str = "v1.0",
):
    settings = get_settings()
    nonce = secrets.token_urlsafe(16)
    code_verifier = secrets.token_urlsafe(48)
    code_challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(code_verifier.encode("ascii")).digest())
        .decode("ascii")
        .rstrip("=")
    )
    _store_oauth_pkce(nonce, code_verifier)

    state = _encode_oauth_state(
        birth_year,
        age_confirmed=age_confirmed,
        terms_and_ai_consent=terms_and_ai_consent,
        consent_version=consent_version,
        nonce=nonce,
    )
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "select_account",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    auth_url = f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"
    response = RedirectResponse(url=auth_url, status_code=302)
    response.set_cookie(
        key=_OAUTH_NONCE_COOKIE,
        value=nonce,
        max_age=_OAUTH_STATE_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=(settings.APP_ENV == "production"),
        path=_OAUTH_NONCE_COOKIE_PATH,
    )
    return response


@router.get("/auth/google/callback")
async def google_oauth_callback(
    request: Request,
    code: str | None = None,
    error: str | None = None,
    state: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    app_url = settings.APP_URL.rstrip("/")

    if error:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': error})}")

    if not code:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'missing_authorization_code'})}")

    state_data = _decode_oauth_state(state)
    if state_data is None:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'invalid_oauth_state'})}")

    age_confirmed = bool(state_data.get("age_confirmed", False))
    terms_and_ai_consent = bool(state_data.get("terms_and_ai_consent", False))
    consent_version = str(state_data.get("consent_version") or "v1.0")[:32]
    if not age_confirmed or not terms_and_ai_consent:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'consent_required'})}")

    cookie_nonce = request.cookies.get(_OAUTH_NONCE_COOKIE)
    state_nonce = state_data.get("nonce")
    if (
        not cookie_nonce
        or not isinstance(state_nonce, str)
        or not hmac.compare_digest(cookie_nonce, state_nonce)
    ):
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'invalid_oauth_state'})}")

    code_verifier = _consume_oauth_pkce(state_nonce)
    if not code_verifier:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'invalid_oauth_state'})}")

    birth_date: date | None = None
    raw_birth_year = state_data.get("birth_year")
    if isinstance(raw_birth_year, int) and 1900 <= raw_birth_year <= 2026:
        birth_date = date(raw_birth_year, 1, 1)

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            token_resp = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                    "grant_type": "authorization_code",
                    "code_verifier": code_verifier,
                },
            )
            if token_resp.status_code != 200:
                logger.warning(
                    "Google OAuth token exchange failed",
                    extra={"status_code": token_resp.status_code},
                )
                return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_token_exchange_failed'})}")

            token_data = token_resp.json()
            if not isinstance(token_data, dict):
                return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_invalid_response'})}")

            google_access_token = token_data.get("access_token")
            if not google_access_token:
                return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_missing_access_token'})}")

            userinfo_resp = await client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {google_access_token}"},
            )
            if userinfo_resp.status_code != 200:
                logger.warning(
                    "Google userinfo request failed",
                    extra={"status_code": userinfo_resp.status_code},
                )
                return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_userinfo_failed'})}")

            userinfo = userinfo_resp.json()
            if not isinstance(userinfo, dict):
                return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_invalid_response'})}")
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Google OAuth HTTP or JSON error", extra={"error_type": type(exc).__name__})
        error_code = "google_invalid_response" if isinstance(exc, ValueError) else "google_oauth_network_error"
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': error_code})}")

    sub = userinfo.get("sub")
    if not sub:
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': 'google_missing_sub'})}")

    client_ip = request.client.host if request.client else None
    svc = IdentityService(db)
    try:
        token_pair = await svc.login_with_google_userinfo(
            sub=str(sub),
            email=userinfo.get("email"),
            email_verified=bool(userinfo.get("email_verified", False)),
            full_name=userinfo.get("name") or userinfo.get("given_name") or "",
            birth_date=birth_date,
            device_name="Google OAuth Browser",
            ip_address=client_ip,
            user_agent=request.headers.get("user-agent"),
        )
        await svc.record_user_consent(
            user_id=token_pair.user.id,
            age_confirmed=age_confirmed,
            terms_and_ai_consent=terms_and_ai_consent,
            consent_version=consent_version,
            ip_address=client_ip,
        )
    except AppError as exc:
        await db.rollback()
        logger.warning("Google OAuth rejected", extra={"code": exc.code})
        return _oauth_redirect(f"{app_url}/auth?{urlencode({'error': exc.code.lower()})}")

    redirect_params = urlencode(
        {
            "access_token": token_pair.access_token,
            "refresh_token": token_pair.refresh_token,
            "provider": "google",
        }
    )
    return _oauth_redirect(f"{app_url}/auth?{redirect_params}")


@router.post("/auth/google", response_model=TokenPairResponse)
async def google_oauth_login(body: GoogleOAuthRequest, request: Request, db: AsyncSession = Depends(get_db)):
    svc = IdentityService(db)
    return await svc.login_with_google(
        id_token=body.id_token,
        birth_date=body.birth_date,
        device_name=body.device_name,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )


@router.post("/auth/telegram/init")
async def telegram_bot_login_init(body: TelegramInitRequest | None = Body(default=None)):
    settings = get_settings()
    birth_year = body.birth_year if body else None
    token, expires_in = create_telegram_login_session(birth_year=birth_year)
    bot_username = settings.TELEGRAM_BOT_USERNAME.lstrip("@")
    return {
        "login_token": token,
        "bot_username": bot_username,
        "bot_url": f"https://t.me/{bot_username}?start=login_{token}",
        "expires_in": expires_in,
    }


@router.get("/auth/telegram/status/{login_token}")
async def telegram_bot_login_status(login_token: str):
    return get_telegram_login_status(login_token)


@router.post("/auth/telegram/verify-code", response_model=TokenPairResponse)
async def telegram_bot_verify_code(
    body: TelegramVerifyCodeRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    if not body.age_confirmed or not body.terms_and_ai_consent:
        raise AppError(
            code="CONSENT_REQUIRED",
            message="Yosh tasdig'i va AI/ovoz qayta ishlash roziligi majburiy.",
            status_code=400,
        )

    client_ip = request.client.host if request.client else "unknown"
    session_key = body.login_token
    check_telegram_code_lockout(client_ip, session_key=session_key)

    entry = consume_telegram_login_code(body.code)
    if not entry:
        attempts = record_telegram_code_failure(client_ip, session_key=session_key)
        if attempts >= TELEGRAM_CODE_MAX_ATTEMPTS:
            raise AppError(
                code="TOO_MANY_ATTEMPTS",
                message="Juda ko'p noto'g'ri urinish. Iltimos, birozdan keyin qayta urinib ko'ring.",
                status_code=429,
            )
        raise AppError(
            code="INVALID_TELEGRAM_CODE",
            message="Kod noto'g'ri yoki muddati tugagan. Telegram botda /start bosib yangi kod oling.",
            status_code=400,
        )

    reset_telegram_code_failures(client_ip, session_key=session_key)

    birth_date: date | None = None
    if body.birth_year and 1900 <= body.birth_year <= 2026:
        birth_date = date(body.birth_year, 1, 1)

    svc = IdentityService(db)
    token_pair = await svc.login_with_telegram_bot_user(
        telegram_id=entry["telegram_id"],
        first_name=entry.get("first_name", ""),
        last_name=entry.get("last_name", ""),
        username=entry.get("username"),
        birth_date=birth_date,
        device_name="Telegram Bot Code",
        ip_address=client_ip,
        user_agent=request.headers.get("user-agent"),
    )
    await svc.record_user_consent(
        user_id=token_pair.user.id,
        age_confirmed=body.age_confirmed,
        terms_and_ai_consent=body.terms_and_ai_consent,
        consent_version=body.consent_version,
        ip_address=client_ip,
    )
    return token_pair


@router.post("/auth/telegram", response_model=TokenPairResponse)
async def telegram_bot_login(body: TelegramLoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    svc = IdentityService(db)
    return await svc.login_with_telegram(
        payload=body.model_dump(),
        birth_date=body.birth_date,
        device_name=body.device_name,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )


@router.post("/auth/telegram/miniapp", response_model=TokenPairResponse)
async def telegram_miniapp_login(
    body: TelegramMiniAppAuthRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Authenticate or link a user from verified Telegram Mini App `initData` (HMAC-SHA256)."""
    svc = IdentityService(db)
    return await svc.login_with_telegram_miniapp(
        init_data=body.init_data,
        link_code=body.link_code,
        device_name=body.device_name,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )


@router.post("/auth/telegram/link-code", response_model=TelegramLinkCodeResponse)
async def request_telegram_link_code(user: User = Depends(get_current_user)):
    """Generate a single-use 5-minute 6-digit code to safely link a Telegram account to this web user."""
    code, expires_in = create_telegram_link_code(user.id)
    return TelegramLinkCodeResponse(code=code, expires_in_seconds=expires_in)


@router.post("/auth/telegram/miniapp/link", response_model=UserPublic)
async def link_telegram_miniapp(
    body: TelegramMiniAppLinkRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Attach verified Telegram Mini App identity to the currently authenticated web account."""
    svc = IdentityService(db)
    updated = await svc.link_telegram_miniapp_to_user(current_user=user, init_data=body.init_data)
    return UserPublic.model_validate(updated)


@router.post("/auth/refresh", response_model=TokenPairResponse)
async def refresh_tokens(body: RefreshTokenRequest, db: AsyncSession = Depends(get_db)):
    svc = IdentityService(db)
    return await svc.rotate_refresh_token(body.refresh_token)


@router.get("/auth/me", response_model=UserPublic)
async def get_me(user: User = Depends(get_current_user)):
    return UserPublic.model_validate(user)


@router.patch("/auth/me", response_model=UserPublic)
async def update_me(
    body: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    schedule_before = (user.practice_days_per_week, user.daily_practice_minutes)
    updated = await svc.update_profile(
        user=user,
        full_name=body.full_name,
        birth_date=body.birth_date,
        preferred_locale=body.preferred_locale,
        target_cefr_level=body.target_cefr_level,
        target_exam_date=body.target_exam_date,
        practice_days_per_week=body.practice_days_per_week,
        daily_practice_minutes=body.daily_practice_minutes,
    )
    if (updated.practice_days_per_week, updated.daily_practice_minutes) != schedule_before:
        from app.modules.learning_plan.service import LearningPlanService

        await LearningPlanService(db).reschedule_current_week(updated.id, target_cefr=updated.target_cefr_level)
    return UserPublic.model_validate(updated)


@router.delete("/auth/me/audio")
async def delete_my_audio_recordings(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete all user audio recordings immediately (TZ 9.2 privacy control)."""
    from app.modules.practice.service import PracticeService

    practice_svc = PracticeService(db)
    deleted_count = await practice_svc.delete_user_audio_recordings(user.id)
    return {"deleted_count": deleted_count, "message": "Barcha audio yozuvlaringiz o'chirildi."}


@router.delete("/auth/me", status_code=204)
async def delete_my_account(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    await svc.delete_account(user)


@router.get("/auth/sessions", response_model=list[DeviceSessionOut])
async def list_device_sessions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    sessions = await svc.list_sessions(user.id)
    return [DeviceSessionOut.model_validate(s) for s in sessions]


@router.delete("/auth/sessions/{session_id}", status_code=204)
async def revoke_device_session(
    session_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    await svc.revoke_session(user.id, session_id)


@router.post("/auth/2fa/enable", response_model=Enable2FAResponse)
async def enable_two_factor(
    auth: AuthContext = Depends(get_auth_context),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    recovery_code = await svc.enable_2fa(auth.user, auth.session)
    return Enable2FAResponse(two_factor_enabled=True, recovery_code=recovery_code)


@router.post("/auth/2fa/verify")
async def verify_two_factor(
    body: Verify2FARequest,
    auth: AuthContext = Depends(get_auth_context),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    await svc.verify_2fa(auth.user, auth.session, body.code)
    return {"two_factor_verified": True}


def _admin_password_status(auth: AuthContext) -> AdminPasswordStatus:
    return AdminPasswordStatus(
        password_set=bool(auth.user.admin_password_hash),
        unlocked=is_admin_unlocked(auth.session),
        locked_until=AdminPasswordService.locked_until(auth.user),
    )


@router.get("/auth/admin-password", response_model=AdminPasswordStatus)
async def get_admin_password_status(auth: AuthContext = Depends(get_admin_role_context)):
    return _admin_password_status(auth)


@router.post("/auth/admin-password", response_model=AdminPasswordStatus)
async def set_admin_password(
    body: AdminPasswordSetRequest,
    auth: AuthContext = Depends(get_admin_role_context),
    db: AsyncSession = Depends(get_db),
):
    """Set the panel password on the first visit, or change it with the current one."""
    await AdminPasswordService(db).set_password(
        auth.user, auth.session, body.new_password, body.current_password
    )
    return _admin_password_status(auth)


@router.post("/auth/admin-password/verify", response_model=AdminPasswordStatus)
async def verify_admin_password(
    body: AdminPasswordVerifyRequest,
    auth: AuthContext = Depends(get_admin_role_context),
    db: AsyncSession = Depends(get_db),
):
    await AdminPasswordService(db).verify(auth.user, auth.session, body.password)
    return _admin_password_status(auth)


@router.post("/auth/parental-consent/request", response_model=ParentalConsentResponse, status_code=201)
async def request_parental_consent(
    body: ParentalConsentRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    consent, raw_token = await svc.request_parental_consent(
        child_user=user,
        parent_full_name=body.parent_full_name,
        parent_phone=body.parent_phone,
        parent_email=str(body.parent_email) if body.parent_email else None,
    )
    return ParentalConsentResponse(
        consent_id=consent.id,
        status=consent.status,
        consent_token=raw_token,
    )


@router.post("/auth/parental-consent/confirm")
async def confirm_parental_consent(
    body: ParentalConsentConfirmRequest,
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    consent = await svc.confirm_parental_consent(body.consent_token)
    return {"consent_id": str(consent.id), "status": consent.status, "granted_at": consent.granted_at}


@router.put("/users/{user_id}/roles", response_model=UserPublic)
async def assign_user_roles(
    user_id: uuid.UUID,
    body: AssignRolesRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = IdentityService(db)
    updated = await svc.assign_roles(user_id, body.roles)
    return UserPublic.model_validate(updated)
