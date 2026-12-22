"""Identity module service interface (the ONLY entry point for other modules)."""

from __future__ import annotations

import secrets
import time
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.core.logging import get_logger
from app.core.security import (
    create_access_token,
    create_voice_session_token,
    decode_token,
    generate_opaque_token,
    hash_secret,
)
from app.modules.identity.models import (
    ADMIN_2FA_REQUIRED_ROLES,
    DeviceSession,
    OTPChallenge,
    ParentalConsent,
    User,
    UserConsent,
    UserRole,
    VoiceSessionToken,
)
from app.modules.identity.providers import (
    sms_adapter,
    verify_google_id_token,
    verify_telegram_login_hash,
    verify_telegram_webapp_init_data,
)
from app.modules.identity.schemas import (
    OTPRequestResponse,
    TokenPairResponse,
    UserPublic,
    VoiceTokenResponse,
)

logger = get_logger("sprachwerk.identity.service")

TELEGRAM_LINK_CODE_TTL_SECONDS = 300
_telegram_link_codes: dict[str, dict] = {}


def _purge_expired_link_codes() -> None:
    now = time.monotonic()
    expired = [k for k, v in _telegram_link_codes.items() if now > v["expires_at"]]
    for k in expired:
        _telegram_link_codes.pop(k, None)


def create_telegram_link_code(user_id: uuid.UUID) -> tuple[str, int]:
    """Generate a single-use 6-digit code valid for 5 minutes to bind a Telegram account."""
    _purge_expired_link_codes()
    code = f"{secrets.randbelow(900000) + 100000}"
    _telegram_link_codes[code] = {
        "user_id": user_id,
        "expires_at": time.monotonic() + TELEGRAM_LINK_CODE_TTL_SECONDS,
    }
    return code, TELEGRAM_LINK_CODE_TTL_SECONDS


def consume_telegram_link_code(code: str) -> uuid.UUID | None:
    """Validate and immediately consume a single-use Telegram account-linking code."""
    _purge_expired_link_codes()
    cleaned = (code or "").strip()
    if not cleaned:
        return None
    entry = _telegram_link_codes.pop(cleaned, None)
    if not entry or time.monotonic() > entry["expires_at"]:
        return None
    return entry["user_id"]


def _calculate_age(birth_date: date, today: date | None = None) -> int:
    ref = today or datetime.now(timezone.utc).date()
    return ref.year - birth_date.year - ((ref.month, ref.day) < (birth_date.month, birth_date.day))


class IdentityService:
    """Declared internal service interface for the `identity` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    # ── Internal cross-module interface ──────────────────────────────────

    async def get_user_by_id(self, user_id: uuid.UUID) -> User | None:
        stmt = select(User).where(User.id == user_id, User.deleted_at.is_(None))
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def get_users_by_ids(self, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, User]:
        if not user_ids:
            return {}
        stmt = select(User).where(User.id.in_(user_ids), User.deleted_at.is_(None))
        result = await self.db.execute(stmt)
        return {u.id: u for u in result.scalars().all()}

    async def get_active_session(self, session_id: uuid.UUID) -> DeviceSession | None:
        stmt = select(DeviceSession).where(
            DeviceSession.id == session_id,
            DeviceSession.revoked_at.is_(None),
            DeviceSession.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def issue_voice_session_token(
        self,
        user_id: uuid.UUID,
        attempt_id: str,
        task_id: str,
    ) -> VoiceTokenResponse:
        token, jti, expires_in = create_voice_session_token(
            subject=str(user_id),
            attempt_id=attempt_id,
            task_id=task_id,
        )
        record = VoiceSessionToken(
            user_id=user_id,
            jti=jti,
            attempt_id=attempt_id,
            task_id=task_id,
            expires_at=utcnow() + timedelta(seconds=expires_in),
        )
        self.db.add(record)
        await self.db.flush()
        return VoiceTokenResponse(
            voice_token=token,
            expires_in=expires_in,
            jti=jti,
            attempt_id=attempt_id,
            task_id=task_id,
        )

    async def redeem_voice_session_token(self, voice_token: str) -> dict:
        payload = decode_token(voice_token, expected_type="voice_gateway")
        jti = payload["jti"]
        stmt = select(VoiceSessionToken).where(VoiceSessionToken.jti == jti)
        result = await self.db.execute(stmt)
        record = result.scalar_one_or_none()
        if not record:
            raise AppError(code="VOICE_TOKEN_UNKNOWN", message="Voice token not found.", status_code=401)
        if record.consumed_at is not None:
            raise AppError(
                code="VOICE_TOKEN_ALREADY_USED",
                message="One-time voice token has already been redeemed.",
                status_code=401,
            )
        record.consumed_at = utcnow()
        await self.db.flush()
        return payload

    def _is_super_admin_email(self, email: str | None, email_verified: bool = False) -> bool:
        if not email or email_verified is not True:
            return False
        return email.strip().lower() in self.settings.super_admin_email_set

    def _ensure_super_admin_role(self, user: User, email_verified: bool = False) -> None:
        if self._is_super_admin_email(user.email, email_verified=email_verified):
            current = set(user.roles or [UserRole.LEARNER.value])
            if UserRole.SUPER_ADMIN.value not in current:
                current.add(UserRole.SUPER_ADMIN.value)
                user.roles = sorted(current)

    async def get_user_by_telegram_id(self, telegram_id: str) -> User | None:
        stmt = select(User).where(User.telegram_id == str(telegram_id), User.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def record_user_consent(
        self,
        *,
        user_id: uuid.UUID,
        age_confirmed: bool,
        terms_and_ai_consent: bool,
        consent_version: str = "v1.0",
        ip_address: str | None = None,
    ) -> UserConsent:
        safe_ip = ip_address[:64] if ip_address else None
        consent = UserConsent(
            user_id=user_id,
            age_confirmed=age_confirmed,
            terms_and_ai_consent=terms_and_ai_consent,
            consent_version=consent_version[:32],
            ip_address=safe_ip,
        )
        self.db.add(consent)
        await self.db.flush()
        return consent

    async def list_users_paginated(
        self,
        q: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[User], int]:
        base = select(User).where(User.deleted_at.is_(None))
        if q and q.strip():
            pattern = f"%{q.strip()}%"
            base = base.where(
                or_(
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern),
                    User.phone.ilike(pattern),
                    User.telegram_username.ilike(pattern),
                )
            )
        total_stmt = select(func.count()).select_from(base.subquery())
        total = int((await self.db.execute(total_stmt)).scalar_one() or 0)
        items_stmt = base.order_by(User.created_at.desc()).limit(limit).offset(offset)
        items = list((await self.db.execute(items_stmt)).scalars().all())
        return items, total

    async def get_user_stats(self) -> dict[str, object]:
        now = utcnow()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now - timedelta(days=30)
        total_users = int(
            (await self.db.execute(select(func.count(User.id)).where(User.deleted_at.is_(None)))).scalar_one() or 0
        )
        new_today = int(
            (
                await self.db.execute(
                    select(func.count(User.id)).where(User.deleted_at.is_(None), User.created_at >= today_start)
                )
            ).scalar_one()
            or 0
        )
        new_month = int(
            (
                await self.db.execute(
                    select(func.count(User.id)).where(User.deleted_at.is_(None), User.created_at >= month_start)
                )
            ).scalar_one()
            or 0
        )
        dau = int(
            (
                await self.db.execute(
                    select(func.count(func.distinct(DeviceSession.user_id))).where(
                        DeviceSession.deleted_at.is_(None),
                        DeviceSession.last_active_at >= today_start,
                    )
                )
            ).scalar_one()
            or 0
        )
        mau = int(
            (
                await self.db.execute(
                    select(func.count(func.distinct(DeviceSession.user_id))).where(
                        DeviceSession.deleted_at.is_(None),
                        DeviceSession.last_active_at >= month_start,
                    )
                )
            ).scalar_one()
            or 0
        )
        # Daily signup counts for last 14 days
        fourteen_days_ago = today_start - timedelta(days=13)
        recent_users = list(
            (
                await self.db.execute(
                    select(User.created_at).where(User.deleted_at.is_(None), User.created_at >= fourteen_days_ago)
                )
            )
            .scalars()
            .all()
        )
        daily_signups: dict[str, int] = {}
        for ts in recent_users:
            day_key = ts.date().isoformat()
            daily_signups[day_key] = daily_signups.get(day_key, 0) + 1

        return {
            "total_users": total_users,
            "new_users_today": new_today,
            "new_users_month": new_month,
            "dau": dau,
            "mau": mau,
            "daily_signups": daily_signups,
        }

    async def list_users_with_telegram(self, cefr_level: str | None = None) -> list[User]:
        stmt = select(User).where(
            User.deleted_at.is_(None),
            User.is_active.is_(True),
            User.telegram_id.is_not(None),
        )
        if cefr_level:
            stmt = stmt.where(func.upper(User.target_cefr_level) == cefr_level.upper())
        return list((await self.db.execute(stmt)).scalars().all())

    async def list_users_with_upcoming_exam_and_telegram(self, today: date) -> list[User]:
        stmt = select(User).where(
            User.deleted_at.is_(None),
            User.is_active.is_(True),
            User.telegram_id.is_not(None),
            User.target_exam_date.is_not(None),
            User.target_exam_date >= today,
        )
        return list((await self.db.execute(stmt)).scalars().all())

    # ── Auth Flows ───────────────────────────────────────────────────────

    def _apply_minor_policy(self, user: User, birth_date: date | None) -> None:
        if birth_date is not None:
            user.birth_date = birth_date
            age = _calculate_age(birth_date)
            if age < self.settings.PARENTAL_CONSENT_AGE_THRESHOLD:
                user.requires_parental_consent = True
            else:
                user.requires_parental_consent = False

    async def _create_session_and_tokens(
        self,
        user: User,
        device_name: str,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        if not user.is_active or user.is_deleted:
            raise AppError(code="ACCOUNT_DISABLED", message="User account is disabled.", status_code=403)

        raw_refresh = generate_opaque_token(48)
        now = utcnow()
        safe_ip = ip_address[:64] if ip_address else None
        safe_ua = user_agent[:512] if user_agent else None
        safe_device = (device_name or "Unknown Device")[:255]
        session = DeviceSession(
            user_id=user.id,
            device_name=safe_device,
            ip_address=safe_ip,
            user_agent=safe_ua,
            refresh_token_hash=hash_secret(raw_refresh),
            refresh_token_expires_at=now + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS),
            last_active_at=now,
            two_factor_verified=not user.two_factor_enabled,
        )
        self.db.add(session)
        await self.db.flush()

        access_token, expires_in = create_access_token(
            subject=str(user.id),
            roles=list(user.roles),
            session_id=str(session.id),
            extra_claims={"2fa_verified": session.two_factor_verified},
        )
        return TokenPairResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in=expires_in,
            session_id=session.id,
            user=UserPublic.model_validate(user),
        )

    async def request_otp(self, phone: str) -> OTPRequestResponse:
        normalized = phone.strip()
        code = f"{secrets.randbelow(900000) + 100000}"
        challenge = OTPChallenge(
            phone=normalized,
            code_hash=hash_secret(code),
            expires_at=utcnow() + timedelta(seconds=self.settings.OTP_EXPIRE_SECONDS),
        )
        self.db.add(challenge)
        await self.db.flush()
        await sms_adapter.send_otp(normalized, code)
        return OTPRequestResponse(
            message="Verification code sent.",
            expires_in=self.settings.OTP_EXPIRE_SECONDS,
            debug_code=code if self.settings.OTP_MOCK_MODE else None,
        )

    async def verify_otp(
        self,
        phone: str,
        code: str,
        full_name: str | None = None,
        birth_date: date | None = None,
        device_name: str = "Web Browser",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        normalized = phone.strip()
        stmt = (
            select(OTPChallenge)
            .where(
                OTPChallenge.phone == normalized,
                OTPChallenge.consumed_at.is_(None),
            )
            .order_by(OTPChallenge.created_at.desc())
            .limit(1)
        )
        result = await self.db.execute(stmt)
        challenge = result.scalar_one_or_none()
        if not challenge:
            raise AppError(code="OTP_NOT_FOUND", message="No active OTP challenge found.", status_code=400)

        now = utcnow()
        exp = challenge.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now > exp:
            raise AppError(code="OTP_EXPIRED", message="OTP code has expired.", status_code=400)

        if challenge.attempts >= 5:
            raise AppError(code="OTP_MAX_ATTEMPTS", message="Too many failed OTP attempts.", status_code=429)

        if challenge.code_hash != hash_secret(code):
            challenge.attempts += 1
            # The raised error rolls the request back, so the counter must be committed first.
            await self.db.commit()
            raise AppError(code="OTP_INVALID", message="Invalid verification code.", status_code=400)

        challenge.consumed_at = now

        user_stmt = select(User).where(User.phone == normalized, User.deleted_at.is_(None))
        user = (await self.db.execute(user_stmt)).scalar_one_or_none()
        if not user:
            user = User(
                phone=normalized,
                full_name=full_name or "",
                roles=[UserRole.LEARNER.value],
                data_region=self.settings.DATA_RESIDENCY_REGION,
            )
            self._apply_minor_policy(user, birth_date)
            self.db.add(user)
            await self.db.flush()
        elif birth_date is not None:
            self._apply_minor_policy(user, birth_date)

        return await self._create_session_and_tokens(
            user=user,
            device_name=device_name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    async def login_with_google(
        self,
        id_token: str,
        birth_date: date | None = None,
        device_name: str = "Web Browser",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        claims = await verify_google_id_token(id_token)
        return await self.login_with_google_userinfo(
            sub=claims["sub"],
            email=claims.get("email"),
            email_verified=bool(claims.get("email_verified", False)),
            full_name=claims.get("name", ""),
            birth_date=birth_date,
            device_name=device_name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    async def login_with_google_userinfo(
        self,
        sub: str,
        email: str | None = None,
        email_verified: bool = False,
        full_name: str = "",
        birth_date: date | None = None,
        device_name: str = "Web Browser",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        normalized_email = (email or "").strip().lower() or None
        verified_email = normalized_email if email_verified is True else None
        normalized_name = (full_name or "").strip()[:255]
        safe_ip = ip_address[:64] if ip_address else None
        safe_ua = user_agent[:512] if user_agent else None

        stmt = select(User).where(User.google_sub == sub, User.deleted_at.is_(None))
        user = (await self.db.execute(stmt)).scalar_one_or_none()
        if not user and normalized_email:
            email_stmt = select(User).where(
                func.lower(User.email) == normalized_email,
                User.deleted_at.is_(None),
            )
            existing = (await self.db.execute(email_stmt)).scalar_one_or_none()
            if existing is not None:
                if email_verified is True:
                    if existing.google_sub is None or existing.google_sub == sub:
                        existing.google_sub = sub
                        user = existing
                    else:
                        raise AppError(
                            code="GOOGLE_ACCOUNT_CONFLICT",
                            message="Bu email boshqa Google hisobiga ulangan.",
                            status_code=409,
                        )
                else:
                    raise AppError(
                        code="GOOGLE_EMAIL_NOT_VERIFIED",
                        message="Google email tasdiqlanmagan.",
                        status_code=400,
                    )

        if not user:
            initial_roles = [UserRole.LEARNER.value]
            if self._is_super_admin_email(verified_email, email_verified=email_verified):
                initial_roles = sorted({UserRole.LEARNER.value, UserRole.SUPER_ADMIN.value})
            default_name = (normalized_name or (verified_email.split("@")[0] if verified_email else ""))[:255]
            user = User(
                google_sub=sub,
                email=verified_email,
                full_name=default_name,
                roles=initial_roles,
                data_region=self.settings.DATA_RESIDENCY_REGION,
            )
            self._apply_minor_policy(user, birth_date)
            self.db.add(user)
            await self.db.flush()
        else:
            if normalized_name and not user.full_name:
                user.full_name = normalized_name
            if verified_email and not user.email:
                other_stmt = select(User.id).where(
                    func.lower(User.email) == verified_email,
                    User.id != user.id,
                    User.deleted_at.is_(None),
                )
                if (await self.db.execute(other_stmt)).scalar_one_or_none() is None:
                    user.email = verified_email
            if birth_date is not None:
                self._apply_minor_policy(user, birth_date)
            self._ensure_super_admin_role(user, email_verified=email_verified)
            await self.db.flush()

        return await self._create_session_and_tokens(
            user=user,
            device_name=device_name[:255],
            ip_address=safe_ip,
            user_agent=safe_ua,
        )

    async def login_with_telegram(
        self,
        payload: dict,
        birth_date: date | None = None,
        device_name: str = "Telegram Client",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        tg_data = verify_telegram_login_hash(payload)
        return await self.login_with_telegram_bot_user(
            telegram_id=tg_data["telegram_id"],
            first_name=tg_data["first_name"],
            last_name=tg_data["last_name"],
            username=tg_data.get("username"),
            birth_date=birth_date,
            device_name=device_name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    async def login_with_telegram_miniapp(
        self,
        init_data: str,
        link_code: str | None = None,
        device_name: str = "Telegram Mini App",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        tg_data = verify_telegram_webapp_init_data(init_data)
        tg_id = tg_data["telegram_id"]
        username = tg_data.get("username")

        if link_code:
            target_user_id = consume_telegram_link_code(link_code)
            if not target_user_id:
                raise AppError(
                    code="INVALID_LINK_CODE",
                    message="Bog'lash kodi noto'g'ri yoki muddati tugagan.",
                    status_code=400,
                )
            target_user = await self.get_user_by_id(target_user_id)
            if not target_user or target_user.is_deleted or not target_user.is_active:
                raise AppError(code="USER_NOT_FOUND", message="Foydalanuvchi topilmadi.", status_code=404)

            conflict_stmt = select(User).where(
                User.telegram_id == tg_id,
                User.id != target_user.id,
                User.deleted_at.is_(None),
            )
            if (await self.db.execute(conflict_stmt)).scalar_one_or_none() is not None:
                raise AppError(
                    code="TELEGRAM_ALREADY_LINKED",
                    message="Bu Telegram akkaunti boshqa doycha hisobiga allaqachon ulangan.",
                    status_code=409,
                )
            target_user.telegram_id = tg_id
            if username:
                target_user.telegram_username = username
            await self.db.flush()
            return await self._create_session_and_tokens(
                user=target_user,
                device_name=device_name,
                ip_address=ip_address,
                user_agent=user_agent,
            )

        return await self.login_with_telegram_bot_user(
            telegram_id=tg_id,
            first_name=tg_data["first_name"],
            last_name=tg_data["last_name"],
            username=username,
            device_name=device_name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    async def link_telegram_miniapp_to_user(
        self,
        current_user: User,
        init_data: str,
    ) -> User:
        tg_data = verify_telegram_webapp_init_data(init_data)
        tg_id = tg_data["telegram_id"]
        username = tg_data.get("username")

        if current_user.telegram_id == tg_id:
            if username and current_user.telegram_username != username:
                current_user.telegram_username = username
                await self.db.flush()
            return current_user

        conflict_stmt = select(User).where(
            User.telegram_id == tg_id,
            User.id != current_user.id,
            User.deleted_at.is_(None),
        )
        if (await self.db.execute(conflict_stmt)).scalar_one_or_none() is not None:
            raise AppError(
                code="TELEGRAM_ALREADY_LINKED",
                message="Bu Telegram akkaunti boshqa doycha hisobiga allaqachon ulangan.",
                status_code=409,
            )

        current_user.telegram_id = tg_id
        if username:
            current_user.telegram_username = username
        await self.db.flush()
        return current_user

    async def login_with_telegram_bot_user(
        self,
        telegram_id: str,
        first_name: str = "",
        last_name: str = "",
        username: str | None = None,
        birth_date: date | None = None,
        device_name: str = "Telegram Bot",
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenPairResponse:
        stmt = select(User).where(User.telegram_id == str(telegram_id), User.deleted_at.is_(None))
        user = (await self.db.execute(stmt)).scalar_one_or_none()
        full_name = f"{first_name} {last_name}".strip()

        if not user:
            user = User(
                telegram_id=str(telegram_id),
                telegram_username=username,
                full_name=full_name or (f"@{username}" if username else f"Telegram {telegram_id}"),
                roles=[UserRole.LEARNER.value],
                data_region=self.settings.DATA_RESIDENCY_REGION,
            )
            self._apply_minor_policy(user, birth_date)
            self.db.add(user)
            await self.db.flush()
        else:
            if username is not None:
                user.telegram_username = username
            if full_name and not user.full_name:
                user.full_name = full_name
            if birth_date is not None:
                self._apply_minor_policy(user, birth_date)

        return await self._create_session_and_tokens(
            user=user,
            device_name=device_name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    async def rotate_refresh_token(self, refresh_token: str) -> TokenPairResponse:
        token_hash = hash_secret(refresh_token)
        stmt = select(DeviceSession).where(DeviceSession.refresh_token_hash == token_hash)
        session = (await self.db.execute(stmt)).scalar_one_or_none()
        if not session or session.revoked_at is not None or session.is_deleted:
            raise AppError(code="INVALID_REFRESH_TOKEN", message="Refresh token is invalid or revoked.", status_code=401)

        now = utcnow()
        exp = session.refresh_token_expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now > exp:
            session.revoked_at = now
            raise AppError(code="REFRESH_TOKEN_EXPIRED", message="Refresh token has expired.", status_code=401)

        user = await self.get_user_by_id(session.user_id)
        if not user or not user.is_active:
            raise AppError(code="ACCOUNT_DISABLED", message="User account is disabled.", status_code=403)

        # Rotate refresh token (old token is immediately invalidated)
        new_raw_refresh = generate_opaque_token(48)
        session.refresh_token_hash = hash_secret(new_raw_refresh)
        session.refresh_token_expires_at = now + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS)
        session.last_active_at = now
        await self.db.flush()

        access_token, expires_in = create_access_token(
            subject=str(user.id),
            roles=list(user.roles),
            session_id=str(session.id),
            extra_claims={"2fa_verified": session.two_factor_verified},
        )
        return TokenPairResponse(
            access_token=access_token,
            refresh_token=new_raw_refresh,
            expires_in=expires_in,
            session_id=session.id,
            user=UserPublic.model_validate(user),
        )

    # ── Sessions & 2FA ───────────────────────────────────────────────────

    async def list_sessions(self, user_id: uuid.UUID) -> list[DeviceSession]:
        stmt = (
            select(DeviceSession)
            .where(DeviceSession.user_id == user_id, DeviceSession.deleted_at.is_(None))
            .order_by(DeviceSession.last_active_at.desc())
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def revoke_session(self, user_id: uuid.UUID, session_id: uuid.UUID) -> None:
        stmt = select(DeviceSession).where(
            DeviceSession.id == session_id,
            DeviceSession.user_id == user_id,
        )
        session = (await self.db.execute(stmt)).scalar_one_or_none()
        if not session:
            raise AppError(code="SESSION_NOT_FOUND", message="Device session not found.", status_code=404)
        session.revoked_at = utcnow()
        await self.db.flush()

    async def enable_2fa(self, user: User, session: DeviceSession) -> str:
        # Replacing an existing secret requires a session that already passed 2FA.
        if user.two_factor_enabled and user.two_factor_secret_hash and not session.two_factor_verified:
            raise AppError(
                code="TWO_FA_REQUIRED",
                message="Two-factor authentication verification is required to change the 2FA code.",
                status_code=403,
            )
        recovery_code = f"SW-{secrets.token_hex(4).upper()}"
        user.two_factor_enabled = True
        user.two_factor_secret_hash = hash_secret(recovery_code)
        await self.db.flush()
        return recovery_code

    async def verify_2fa(self, user: User, session: DeviceSession, code: str) -> None:
        if not user.two_factor_enabled or not user.two_factor_secret_hash:
            raise AppError(code="TWO_FA_NOT_ENABLED", message="2FA is not enabled for this user.", status_code=400)
        if user.two_factor_secret_hash != hash_secret(code):
            raise AppError(code="TWO_FA_INVALID", message="Invalid 2FA verification code.", status_code=401)
        session.two_factor_verified = True
        await self.db.flush()

    # ── Parental Consent (<16) ───────────────────────────────────────────

    async def request_parental_consent(
        self,
        child_user: User,
        parent_full_name: str,
        parent_phone: str | None = None,
        parent_email: str | None = None,
    ) -> tuple[ParentalConsent, str]:
        if not parent_phone and not parent_email:
            raise AppError(
                code="PARENT_CONTACT_REQUIRED",
                message="Either parent_phone or parent_email is required.",
                status_code=400,
            )
        raw_token = generate_opaque_token(24)
        consent = ParentalConsent(
            child_user_id=child_user.id,
            parent_full_name=parent_full_name,
            parent_phone=parent_phone,
            parent_email=parent_email,
            consent_token_hash=hash_secret(raw_token),
            status="pending",
        )
        self.db.add(consent)
        await self.db.flush()
        logger.info("Parental consent requested", extra={"child_user_id": str(child_user.id)})
        return consent, raw_token

    async def confirm_parental_consent(self, consent_token: str) -> ParentalConsent:
        stmt = select(ParentalConsent).where(
            ParentalConsent.consent_token_hash == hash_secret(consent_token),
            ParentalConsent.status == "pending",
        )
        consent = (await self.db.execute(stmt)).scalar_one_or_none()
        if not consent:
            raise AppError(
                code="PARENTAL_CONSENT_INVALID",
                message="Invalid or already processed parental consent token.",
                status_code=400,
            )
        consent.status = "granted"
        consent.granted_at = utcnow()
        child = await self.get_user_by_id(consent.child_user_id)
        if child:
            child.parental_consent_granted = True
        await self.db.flush()
        return consent

    # ── Profile, RBAC & Account Deletion ─────────────────────────────────

    async def update_profile(
        self,
        user: User,
        full_name: str | None = None,
        birth_date: date | None = None,
        preferred_locale: str | None = None,
        target_cefr_level: str | None = None,
        target_exam_date: date | None = None,
        practice_days_per_week: int | None = None,
        daily_practice_minutes: int | None = None,
    ) -> User:
        if full_name is not None:
            user.full_name = full_name
        if birth_date is not None:
            self._apply_minor_policy(user, birth_date)
        if preferred_locale is not None:
            user.preferred_locale = preferred_locale
        if target_cefr_level is not None:
            user.target_cefr_level = target_cefr_level
        if target_exam_date is not None:
            user.target_exam_date = target_exam_date
        if practice_days_per_week is not None:
            user.practice_days_per_week = practice_days_per_week
        if daily_practice_minutes is not None:
            user.daily_practice_minutes = daily_practice_minutes
        await self.db.flush()
        return user

    async def assign_roles(self, target_user_id: uuid.UUID, roles: list[UserRole]) -> User:
        user = await self.get_user_by_id(target_user_id)
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="User not found.", status_code=404)
        role_values = sorted({r.value for r in roles})
        user.roles = role_values
        if any(r in ADMIN_2FA_REQUIRED_ROLES for r in role_values):
            user.two_factor_enabled = True
        await self.db.flush()
        return user

    async def delete_account(self, user: User) -> None:
        """Full account deletion & PII anonymization flow (TZ 9.2)."""
        now = utcnow()
        anon_suffix = uuid.uuid4().hex[:10]
        user.phone = None
        user.email = None
        user.google_sub = None
        user.telegram_id = None
        user.telegram_username = None
        user.admin_password_hash = None
        user.full_name = f"deleted_{anon_suffix}"
        user.is_active = False
        user.soft_delete()

        sessions = await self.list_sessions(user.id)
        for sess in sessions:
            sess.revoked_at = now
        await self.db.flush()
