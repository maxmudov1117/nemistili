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
    def secret(self) -> str:
        """Shared webhook secret; blank when the provider is not configured."""

    def compute_signature(self, raw_body: bytes) -> str:
        """Compute expected HMAC-SHA256 webhook signature."""
        return hmac.new(self.secret().encode("utf-8"), raw_body, hashlib.sha256).hexdigest()

    def verify_signature(self, raw_body: bytes, provided_signature: str | None) -> None:
        if not self.secret().strip():
            # HMAC with an empty key can be computed by anyone.
            raise AppError(
                code="WEBHOOK_NOT_CONFIGURED",
                message=f"Webhook secret for {self.name} is not configured.",
                status_code=503,
            )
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

    def secret(self) -> str:
        return get_settings().PAYME_SECRET_KEY


class ClickProvider(PaymentProviderAdapter):
    name = "click"

    def secret(self) -> str:
        return get_settings().CLICK_SECRET_KEY


class UzumProvider(PaymentProviderAdapter):
    name = "uzum"

    def secret(self) -> str:
        return get_settings().UZUM_SECRET_KEY


class InternationalCardStubProvider(PaymentProviderAdapter):
    name = "card"

    def secret(self) -> str:
        return get_settings().JWT_SECRET_KEY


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
