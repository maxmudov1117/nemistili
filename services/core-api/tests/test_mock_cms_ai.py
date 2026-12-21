"""Tests for AI Mock Generator, published mock-items feed with 7-day YANGI badge, and 1-click Telegram announce."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import User, UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_ai_mock_generator_publish_feed_and_announce(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    admin_str, admin_token = await create_user_and_token(
        db_session,
        phone="+998909991100",
        full_name="CMS Admin",
        roles=[UserRole.SUPER_ADMIN],
    )
    learner_str, _learner_token = await create_user_and_token(
        db_session,
        phone="+998909991101",
        full_name="TG Learner",
    )
    learner = (
        await db_session.execute(select(User).where(User.id == uuid.UUID(learner_str)))
    ).scalar_one()
    learner.telegram_id = "987654321"
    await db_session.commit()

    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Mock Telegram delivery so tests never hit external Telegram APIs
    sent_messages: list[tuple[str, str]] = []

    async def _fake_tg(chat_id: str, text: str) -> bool:
        sent_messages.append((chat_id, text))
        return True

    monkeypatch.setattr("app.modules.admin_cms.service.send_telegram_text", _fake_tg)

    # Also force deterministic fallback by clearing GEMINI_API_KEY inside test
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "")

    # 1. Generate Lesen B1 draft via AI endpoint
    gen_lesen = await client.post(
        "/v1/admin/tests/generate-ai",
        json={"module_code": "lesen", "cefr_code": "B1", "topic": "Ausbildung in Deutschland"},
        headers=admin_headers,
    )
    assert gen_lesen.status_code == 200
    draft = gen_lesen.json()
    assert draft["prompt_json"]["mock_pack"] is True
    assert len(draft["prompt_json"]["questions"]) == 3

    # 2. Generate Hören B2 draft via AI endpoint
    gen_hoeren = await client.post(
        "/v1/admin/tests/generate-ai",
        json={"module_code": "hoeren", "cefr_code": "B2", "topic": "Homeoffice im Mittelstand"},
        headers=admin_headers,
    )
    assert gen_hoeren.status_code == 200
    assert gen_hoeren.json()["prompt_json"]["mock_pack"] is True
    assert "audioScriptDe" in gen_hoeren.json()["prompt_json"]

    # 3. Publish generated Lesen mock via CMS endpoint
    created = await client.post(
        "/v1/admin/tests",
        json={
            "module_code": "lesen",
            "cefr_code": "B1",
            "title": draft["title"],
            "prompt_json": draft["prompt_json"],
            "status": "published",
        },
        headers=admin_headers,
    )
    assert created.status_code == 201
    task_id = created.json()["id"]

    # 4. Public /v1/catalog/mock-items returns it with is_new=True
    feed = await client.get("/v1/catalog/mock-items?module_code=lesen&cefr_code=B1")
    assert feed.status_code == 200
    items = feed.json()
    match = next((it for it in items if it["id"] == task_id), None)
    assert match is not None
    assert match["is_new"] is True
    assert match["prompt_json"]["mock_pack"] is True

    # 5. Announce published mock via 1-click Telegram broadcast
    ann = await client.post(f"/v1/admin/tests/{task_id}/announce", headers=admin_headers)
    assert ann.status_code == 200
    assert ann.json()["sent"] >= 1
    assert any("987654321" == cid for cid, _ in sent_messages)
