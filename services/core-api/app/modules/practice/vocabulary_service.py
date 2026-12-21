"""Vocabulary & mistake flashcards service with auto-sync from Daily Speaking."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.practice.models import (
    DailySpeakingSession,
    DailySpeakingTurn,
    VocabularyCard,
)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _serialize_card(card: VocabularyCard) -> dict[str, Any]:
    return {
        "id": str(card.id),
        "card_type": card.card_type,
        "source_session_id": str(card.source_session_id) if card.source_session_id else None,
        "front_de": card.front_de,
        "back_de": card.back_de,
        "explanation_uz": card.explanation_uz,
        "issue_tag": card.issue_tag,
        "cefr_level": card.cefr_level,
        "mastered": card.mastered,
        "review_count": card.review_count,
        "next_review_at": card.next_review_at.isoformat() if card.next_review_at else None,
        "created_at": card.created_at.isoformat() if card.created_at else None,
    }


async def sync_and_list_vocabulary(db: AsyncSession, user_id: uuid.UUID) -> dict[str, Any]:
    existing_stmt = (
        select(VocabularyCard)
        .where(VocabularyCard.user_id == user_id, VocabularyCard.deleted_at.is_(None))
        .order_by(VocabularyCard.created_at.desc())
    )
    existing = list((await db.execute(existing_stmt)).scalars().all())
    seen_fronts = {c.front_de.strip().lower() for c in existing if c.front_de}

    # Include soft-deleted cards' keys so deleted mistakes don't re-appear
    deleted_stmt = select(VocabularyCard.front_de).where(
        VocabularyCard.user_id == user_id,
        VocabularyCard.deleted_at.is_not(None),
    )
    for (df,) in (await db.execute(deleted_stmt)).all():
        if df:
            seen_fronts.add(df.strip().lower())

    new_cards: list[VocabularyCard] = []

    # 1. Auto-sync Daily Speaking mistakes (is_natural == False)
    turns_stmt = (
        select(DailySpeakingTurn)
        .where(
            DailySpeakingTurn.user_id == user_id,
            DailySpeakingTurn.is_natural.is_(False),
            DailySpeakingTurn.deleted_at.is_(None),
        )
        .order_by(DailySpeakingTurn.created_at.desc())
        .limit(80)
    )
    turns = list((await db.execute(turns_stmt)).scalars().all())
    for turn in turns:
        front = (turn.learner_text_de or "").strip()
        back = (turn.corrected_de or "").strip()
        if not front or not back or front.lower() == back.lower():
            continue
        key = front.lower()
        if key in seen_fronts:
            continue
        seen_fronts.add(key)
        card = VocabularyCard(
            user_id=user_id,
            card_type="mistake",
            source_session_id=turn.session_id,
            front_de=front,
            back_de=back,
            explanation_uz=(turn.explanation_text or "").strip(),
            issue_tag=turn.issue_tag,
            cefr_level="B1",
            mastered=False,
            review_count=0,
            next_review_at=utcnow(),
        )
        db.add(card)
        new_cards.append(card)

    # 2. Auto-sync saved phrases from Daily Speaking sessions
    sess_stmt = (
        select(DailySpeakingSession)
        .where(
            DailySpeakingSession.user_id == user_id,
            DailySpeakingSession.deleted_at.is_(None),
        )
        .order_by(DailySpeakingSession.started_at.desc())
        .limit(50)
    )
    sessions = list((await db.execute(sess_stmt)).scalars().all())
    for sess in sessions:
        phrases = sess.saved_phrases_json or []
        if not isinstance(phrases, list):
            continue
        for p in phrases:
            if not isinstance(p, dict):
                continue
            de = str(p.get("de") or p.get("phrase") or p.get("text") or "").strip()
            uz = str(p.get("uz") or p.get("translation") or p.get("meaning") or "").strip()
            if not de:
                continue
            key = de.lower()
            if key in seen_fronts:
                continue
            seen_fronts.add(key)
            card = VocabularyCard(
                user_id=user_id,
                card_type="phrase",
                source_session_id=sess.id,
                front_de=de,
                back_de=uz or de,
                explanation_uz=uz,
                cefr_level=sess.learner_level or sess.cefr_level or "B1",
                mastered=False,
                review_count=0,
                next_review_at=utcnow(),
            )
            db.add(card)
            new_cards.append(card)

    if new_cards:
        await db.flush()
        all_cards = list(reversed(new_cards)) + existing
    else:
        all_cards = existing

    now_utc = _as_utc(utcnow()) or utcnow()
    mistakes_count = sum(1 for c in all_cards if c.card_type == "mistake")
    phrases_count = sum(1 for c in all_cards if c.card_type == "phrase")
    custom_count = sum(1 for c in all_cards if c.card_type == "custom")
    mastered_count = sum(1 for c in all_cards if c.mastered)
    due_count = sum(
        1
        for c in all_cards
        if not c.mastered and (c.next_review_at is None or (_as_utc(c.next_review_at) or now_utc) <= now_utc)
    )

    return {
        "cards": [_serialize_card(c) for c in all_cards],
        "stats": {
            "total": len(all_cards),
            "mistakes_count": mistakes_count,
            "phrases_count": phrases_count,
            "custom_count": custom_count,
            "mastered_count": mastered_count,
            "due_count": due_count,
        },
    }


async def create_custom_card(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    front_de: str,
    back_de: str,
    explanation_uz: str = "",
    cefr_level: str = "B1",
) -> dict[str, Any]:
    clean_front = front_de.strip()
    clean_back = back_de.strip()
    if not clean_front or not clean_back:
        raise AppError(
            code="INVALID_VOCAB_CARD",
            message="Nemischa so‘z/ibora va tarjima bo‘sh bo‘lmasligi kerak.",
            status_code=400,
        )
    card = VocabularyCard(
        user_id=user_id,
        card_type="custom",
        front_de=clean_front,
        back_de=clean_back,
        explanation_uz=explanation_uz.strip(),
        cefr_level=(cefr_level or "B1").upper()[:8],
        mastered=False,
        review_count=0,
        next_review_at=utcnow(),
    )
    db.add(card)
    await db.flush()
    return _serialize_card(card)


async def review_card(
    db: AsyncSession,
    user_id: uuid.UUID,
    card_id: uuid.UUID,
    *,
    known: bool,
) -> dict[str, Any]:
    stmt = select(VocabularyCard).where(
        VocabularyCard.id == card_id,
        VocabularyCard.user_id == user_id,
        VocabularyCard.deleted_at.is_(None),
    )
    card = (await db.execute(stmt)).scalar_one_or_none()
    if card is None:
        raise AppError(code="VOCAB_CARD_NOT_FOUND", message="Kartochka topilmadi.", status_code=404)

    now = utcnow()
    if known:
        next_count = int(card.review_count or 0) + 1
        card.review_count = next_count
        if next_count == 1:
            card.mastered = False
            card.next_review_at = now + timedelta(days=1)
        elif next_count == 2:
            card.mastered = False
            card.next_review_at = now + timedelta(days=3)
        elif next_count == 3:
            card.mastered = False
            card.next_review_at = now + timedelta(days=7)
        elif next_count == 4:
            card.mastered = True
            card.next_review_at = now + timedelta(days=14)
        else:
            card.mastered = True
            card.next_review_at = now + timedelta(days=30)
    else:
        card.review_count = 0
        card.mastered = False
        card.next_review_at = now
    await db.flush()
    return _serialize_card(card)


async def delete_card(
    db: AsyncSession,
    user_id: uuid.UUID,
    card_id: uuid.UUID,
) -> None:
    stmt = select(VocabularyCard).where(
        VocabularyCard.id == card_id,
        VocabularyCard.user_id == user_id,
        VocabularyCard.deleted_at.is_(None),
    )
    card = (await db.execute(stmt)).scalar_one_or_none()
    if card is None:
        raise AppError(code="VOCAB_CARD_NOT_FOUND", message="Kartochka topilmadi.", status_code=404)
    card.deleted_at = utcnow()
    await db.flush()
