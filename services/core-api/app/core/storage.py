"""MinIO / S3 object storage helper with local filesystem fallback for unit tests."""

from __future__ import annotations

from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("sprachwerk.core.storage")

LOCAL_FALLBACK_ROOT = Path("/tmp/sprachwerk_uploads")


class StorageService:
    """S3-compatible object storage service backed by MinIO with graceful local fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.default_bucket = self.settings.S3_BUCKET_AUDIO
        self._client = boto3.client(
            "s3",
            endpoint_url=self.settings.S3_ENDPOINT_URL,
            aws_access_key_id=self.settings.S3_ACCESS_KEY,
            aws_secret_access_key=self.settings.S3_SECRET_KEY,
            region_name="us-east-1",
            config=Config(
                connect_timeout=2,
                read_timeout=5,
                retries={"max_attempts": 1},
                s3={"addressing_style": "path"},
            ),
        )

    def _local_path(self, key: str) -> Path:
        safe_key = key.lstrip("/")
        return LOCAL_FALLBACK_ROOT / safe_key

    def upload_bytes(
        self,
        key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
        bucket: str | None = None,
    ) -> str:
        """Upload bytes to S3/MinIO; falls back to /tmp/sprachwerk_uploads/ if unreachable."""
        target_bucket = bucket or self.default_bucket
        if self.settings.APP_ENV != "test":
            try:
                self._client.put_object(
                    Bucket=target_bucket,
                    Key=key,
                    Body=data,
                    ContentType=content_type,
                )
                return key
            except (BotoCoreError, ClientError, Exception) as exc:
                logger.warning(
                    "S3 upload unavailable, falling back to local storage",
                    extra={"key": key, "error": str(exc)},
                )

        local_file = self._local_path(key)
        local_file.parent.mkdir(parents=True, exist_ok=True)
        local_file.write_bytes(data)
        return key

    def get_bytes(self, key: str, bucket: str | None = None) -> bytes | None:
        """Retrieve cached object bytes from local storage or S3/MinIO; returns None on cache miss."""
        local_file = self._local_path(key)
        if local_file.exists():
            try:
                return local_file.read_bytes()
            except OSError:
                pass

        if self.settings.APP_ENV != "test":
            target_bucket = bucket or self.default_bucket
            try:
                resp = self._client.get_object(Bucket=target_bucket, Key=key)
                body = resp.get("Body")
                if body is not None:
                    return body.read()
            except Exception:
                return None
        return None

    def get_presigned_url(
        self,
        key: str,
        expires_in: int = 3600,
        bucket: str | None = None,
    ) -> str:
        """Generate a presigned GET URL for an object key."""
        target_bucket = bucket or self.default_bucket
        try:
            return self._client.generate_presigned_url(
                "get_object",
                Params={"Bucket": target_bucket, "Key": key},
                ExpiresIn=expires_in,
            )
        except Exception as exc:
            logger.warning(
                "Failed to generate presigned URL, using fallback path",
                extra={"key": key, "error": str(exc)},
            )
            return f"{self.settings.S3_ENDPOINT_URL.rstrip('/')}/{target_bucket}/{key.lstrip('/')}"

    def delete_object(self, key: str, bucket: str | None = None) -> bool:
        """Delete an object from S3/MinIO and/or local fallback storage."""
        target_bucket = bucket or self.default_bucket
        deleted = False
        if self.settings.APP_ENV != "test":
            try:
                self._client.delete_object(Bucket=target_bucket, Key=key)
                deleted = True
            except Exception as exc:
                logger.warning("S3 delete failed", extra={"key": key, "error": str(exc)})

        local_file = self._local_path(key)
        if local_file.exists():
            try:
                local_file.unlink()
                deleted = True
            except OSError:
                pass
        return deleted

    def ensure_bucket_and_lifecycle(self, bucket: str | None = None) -> bool:
        """Create the bucket if missing and apply 30-day lifecycle expiration on audio/ prefix."""
        target_bucket = bucket or self.default_bucket
        try:
            try:
                self._client.head_bucket(Bucket=target_bucket)
            except ClientError:
                self._client.create_bucket(Bucket=target_bucket)

            self._client.put_bucket_lifecycle_configuration(
                Bucket=target_bucket,
                LifecycleConfiguration={
                    "Rules": [
                        {
                            "ID": "expire-audio-after-retention-days",
                            "Filter": {"Prefix": "audio/"},
                            "Status": "Enabled",
                            "Expiration": {"Days": int(self.settings.AUDIO_RETENTION_DAYS)},
                        }
                    ]
                },
            )
            logger.info(
                "S3 bucket and audio lifecycle policy verified",
                extra={"bucket": target_bucket, "retention_days": self.settings.AUDIO_RETENTION_DAYS},
            )
            return True
        except Exception as exc:
            logger.warning(
                "S3 bucket/lifecycle initialization skipped (MinIO unreachable)",
                extra={"bucket": target_bucket, "error": str(exc)},
            )
            return False
