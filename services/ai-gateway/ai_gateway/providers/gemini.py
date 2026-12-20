"""Real async Gemini REST API client (streaming, JSON mode, audio second opinion)."""

from __future__ import annotations

import base64
import json
from collections.abc import AsyncIterator
from typing import Any

import httpx

from ai_gateway.config import Settings
from ai_gateway.providers.base import LLMProvider, ProviderError
from ai_gateway.schemas import LLMMessage, LLMResponse

# Approximate USD per 1M tokens for cost accounting (Gemini Flash class)
_INPUT_COST_PER_M = 0.10
_OUTPUT_COST_PER_M = 0.40


def _estimate_cost(input_tokens: int, output_tokens: int) -> float:
    return round(
        (input_tokens / 1_000_000.0) * _INPUT_COST_PER_M
        + (output_tokens / 1_000_000.0) * _OUTPUT_COST_PER_M,
        6,
    )


def _to_gemini_payload(
    messages: list[LLMMessage],
    *,
    temperature: float,
    max_tokens: int,
    json_mode: bool,
    response_schema: dict[str, Any] | None,
    cache_key: str | None,
) -> dict[str, Any]:
    system_parts: list[dict[str, str]] = []
    contents: list[dict[str, Any]] = []

    for msg in messages:
        if msg.role == "system":
            system_parts.append({"text": msg.content})
        else:
            gemini_role = "model" if msg.role == "assistant" else "user"
            contents.append({"role": gemini_role, "parts": [{"text": msg.content}]})

    if not contents:
        contents.append({"role": "user", "parts": [{"text": "Bitte fahren Sie fort."}]})

    generation_config: dict[str, Any] = {
        "temperature": temperature,
        "maxOutputTokens": max_tokens,
    }
    if json_mode:
        generation_config["responseMimeType"] = "application/json"
    if response_schema is not None:
        generation_config["responseSchema"] = response_schema

    payload: dict[str, Any] = {
        "contents": contents,
        "generationConfig": generation_config,
    }
    if system_parts:
        payload["systemInstruction"] = {"parts": system_parts}
    if cache_key and cache_key.startswith("cachedContents/"):
        payload["cachedContent"] = cache_key

    return payload


class GeminiLLMProvider(LLMProvider):
    """Async Gemini REST API provider with graceful ProviderError reporting."""

    name = "gemini"

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._client = http_client

    def _require_api_key(self) -> str:
        api_key = self._settings.gemini_api_key.get_secret_value().strip()
        if not api_key:
            raise ProviderError(
                "GEMINI_API_KEY is missing or empty",
                provider=self.name,
                error_code="MISSING_API_KEY",
                retryable=False,
            )
        return api_key

    def _build_url(self, model: str, action: str) -> str:
        base = self._settings.gemini_base_url.rstrip("/")
        return f"{base}/models/{model}:{action}"

    async def _post_json(
        self,
        url: str,
        payload: dict[str, Any],
        api_key: str,
    ) -> dict[str, Any]:
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=self._settings.ai_timeout_seconds)
        try:
            resp = await client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise ProviderError(
                f"Gemini request timed out: {exc}",
                provider=self.name,
                error_code="TIMEOUT",
                retryable=True,
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(
                f"Gemini network error: {exc}",
                provider=self.name,
                error_code="NETWORK_ERROR",
                retryable=True,
            ) from exc
        finally:
            if owns_client:
                await client.aclose()

        if resp.status_code >= 400:
            retryable = resp.status_code in {408, 429, 500, 502, 503, 504}
            raise ProviderError(
                f"Gemini HTTP {resp.status_code}: {resp.text[:256]}",
                provider=self.name,
                error_code=f"HTTP_{resp.status_code}",
                retryable=retryable,
                status_code=resp.status_code,
            )

        try:
            data: dict[str, Any] = resp.json()
        except ValueError as exc:
            raise ProviderError(
                "Gemini returned non-JSON response",
                provider=self.name,
                error_code="INVALID_JSON",
                retryable=True,
            ) from exc
        return data

    @staticmethod
    def _extract_text(data: dict[str, Any]) -> str:
        candidates = data.get("candidates") or []
        if not candidates:
            return ""
        parts = candidates[0].get("content", {}).get("parts") or []
        return "".join(part.get("text", "") for part in parts if isinstance(part, dict))

    async def generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        json_mode: bool = False,
        response_schema: dict[str, Any] | None = None,
        cache_key: str | None = None,
    ) -> LLMResponse:
        api_key = self._require_api_key()
        target_model = model or (
            self._settings.gemini_assessment_model
            if json_mode
            else self._settings.gemini_llm_model
        )
        payload = _to_gemini_payload(
            messages,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=json_mode,
            response_schema=response_schema,
            cache_key=cache_key,
        )
        url = self._build_url(target_model, "generateContent")
        data = await self._post_json(url, payload, api_key)

        text = self._extract_text(data)
        usage = data.get("usageMetadata") or {}
        input_tokens = int(usage.get("promptTokenCount", 0))
        output_tokens = int(usage.get("candidatesTokenCount", 0))

        return LLMResponse(
            text=text,
            provider=self.name,
            model=target_model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=_estimate_cost(input_tokens, output_tokens),
            cached=bool(usage.get("cachedContentTokenCount", 0) > 0),
            raw=data,
        )

    async def stream_generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        cache_key: str | None = None,
    ) -> AsyncIterator[str]:
        api_key = self._require_api_key()
        target_model = model or self._settings.gemini_llm_model
        payload = _to_gemini_payload(
            messages,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=False,
            response_schema=None,
            cache_key=cache_key,
        )
        url = f"{self._build_url(target_model, 'streamGenerateContent')}?alt=sse"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }

        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=self._settings.ai_timeout_seconds)
        try:
            async with client.stream("POST", url, json=payload, headers=headers) as resp:
                if resp.status_code >= 400:
                    body = (await resp.aread()).decode("utf-8", errors="replace")
                    retryable = resp.status_code in {408, 429, 500, 502, 503, 504}
                    raise ProviderError(
                        f"Gemini stream HTTP {resp.status_code}: {body[:256]}",
                        provider=self.name,
                        error_code=f"HTTP_{resp.status_code}",
                        retryable=retryable,
                        status_code=resp.status_code,
                    )
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    chunk_str = line[5:].strip()
                    if not chunk_str or chunk_str == "[DONE]":
                        continue
                    try:
                        chunk_data = json.loads(chunk_str)
                    except json.JSONDecodeError:
                        continue
                    piece = self._extract_text(chunk_data)
                    if piece:
                        yield piece
        except httpx.TimeoutException as exc:
            raise ProviderError(
                f"Gemini stream timed out: {exc}",
                provider=self.name,
                error_code="TIMEOUT",
                retryable=True,
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(
                f"Gemini stream network error: {exc}",
                provider=self.name,
                error_code="NETWORK_ERROR",
                retryable=True,
            ) from exc
        finally:
            if owns_client:
                await client.aclose()

    async def assess_audio(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/wav",
        prompt: str,
        model: str | None = None,
        temperature: float = 0.1,
    ) -> LLMResponse:
        """Native audio-capable Gemini second opinion (TZ 4.3)."""
        api_key = self._require_api_key()
        target_model = model or self._settings.gemini_audio_model
        audio_b64 = base64.b64encode(audio_bytes).decode("ascii")

        payload: dict[str, Any] = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": prompt},
                        {"inlineData": {"mimeType": mime_type, "data": audio_b64}},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": 1024,
                "responseMimeType": "application/json",
            },
        }
        url = self._build_url(target_model, "generateContent")
        data = await self._post_json(url, payload, api_key)

        text = self._extract_text(data)
        usage = data.get("usageMetadata") or {}
        input_tokens = int(usage.get("promptTokenCount", 0))
        output_tokens = int(usage.get("candidatesTokenCount", 0))

        return LLMResponse(
            text=text,
            provider=self.name,
            model=target_model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=_estimate_cost(input_tokens, output_tokens),
            cached=False,
            raw=data,
        )
