# =============================================================================
# Sprachwerk — Terraform Input Variables
# =============================================================================

variable "environment" {
  description = "Deployment environment (dev, staging, prod)"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "uz_region" {
  description = "Uzbekistan data-residency region identifier (PostgreSQL + S3 Audio)"
  type        = string
  default     = "uz-tashkent-1"
}

variable "compute_region" {
  description = "Region for stateless K8s compute / Voice Gateway optimizing Tashkent <-> AI latency"
  type        = string
  default     = "uz-tashkent-1"
}

variable "data_vpc_cidr" {
  description = "CIDR block for Uzbekistan data plane VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "db_instance_class" {
  description = "PostgreSQL 15 instance sizing"
  type        = string
  default     = "db.m6g.large"
}

variable "db_allocated_storage" {
  description = "Initial PostgreSQL storage in GB (auto-scales up to 2x)"
  type        = number
  default     = 100
}

variable "audio_retention_days" {
  description = "S3 lifecycle expiration for learner audio recordings (TZ 8.1: 30 days)"
  type        = number
  default     = 30
}

variable "kubernetes_version" {
  description = "Managed Kubernetes control plane version"
  type        = string
  default     = "1.30"
}

variable "vault_address" {
  description = "HashiCorp Vault server URL (secrets never stored in repo or plain env files)"
  type        = string
  default     = "https://vault.internal.sprachwerk.uz:8200"
}

variable "pitr_restore_enabled" {
  description = "Toggle for quarterly PITR restore drill (RPO <= 15m / RTO <= 4h)"
  type        = bool
  default     = false
}

variable "pitr_restore_timestamp" {
  description = "ISO-8601 UTC timestamp for PITR restore drill"
  type        = string
  default     = ""
}
