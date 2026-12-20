"""Payment provider abstraction: Payme, Click, Uzum, and International Card stub."""

from __future__ import annotations

import hashlib
import hmac
from abc import ABC, abstractmethod

from app.core.config import get_settings
from app.core.errors import AppError


class PaymentProviderAdapter(ABC):
    name: str

    @abstractmethod
    def compute_signature(self, raw_body: bytes) -> str:
        """Compute expected HMAC-SHA256 webhook signature."""

    def verify_signature(self, raw_body: bytes, provided_signature: str | None) -> None:
        if not provided_signature:
            raise AppError(
                code="WEBHOOK_SIGNATURE_MISSING",
                message=f"Missing webhook signature header for {self.name}.",
                status_code=401,
            )
        expected = self.compute_signature(raw_body)
        if not hmac.compare_digest(expected, provided_signature.strip()):
            raise AppError(
                code="WEBHOOK_SIGNATURE_INVALID",
                message=f"Invalid webhook signature for {self.name}.",
                status_code=401,
            )


class PaymeProvider(PaymentProviderAdapter):
    name = "payme"

    def compute_signature(self, raw_body: bytes) -> str:
        secret = get_settings().PAYME_SECRET_KEY.encode("utf-8")
        return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


class ClickProvider(PaymentProviderAdapter):
    name = "click"

    def compute_signature(self, raw_body: bytes) -> str:
        secret = get_settings().CLICK_SECRET_KEY.encode("utf-8")
        return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


class UzumProvider(PaymentProviderAdapter):
    name = "uzum"

    def compute_signature(self, raw_body: bytes) -> str:
        secret = get_settings().UZUM_SECRET_KEY.encode("utf-8")
        return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


class InternationalCardStubProvider(PaymentProviderAdapter):
    name = "card"

    def compute_signature(self, raw_body: bytes) -> str:
        secret = get_settings().JWT_SECRET_KEY.encode("utf-8")
        return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


PROVIDER_REGISTRY: dict[str, PaymentProviderAdapter] = {
    "payme": PaymeProvider(),
    "click": ClickProvider(),
    "uzum": UzumProvider(),
    "card": InternationalCardStubProvider(),
}


def get_payment_provider(name: str) -> PaymentProviderAdapter:
    adapter = PROVIDER_REGISTRY.get(name.lower())
    if not adapter:
        raise AppError(
            code="UNSUPPORTED_PAYMENT_PROVIDER",
            message=f"Unsupported payment provider '{name}'.",
            status_code=400,
        )
    return adapter
