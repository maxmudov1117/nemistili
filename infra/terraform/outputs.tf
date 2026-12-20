# =============================================================================
# Sprachwerk — Terraform Outputs
# =============================================================================

output "postgres_primary_endpoint" {
  description = "Uzbekistan-hosted PostgreSQL 15 primary endpoint"
  value       = module.data_uz.postgres_primary_endpoint
}

output "postgres_replica_endpoint" {
  description = "Uzbekistan-hosted PostgreSQL 15 read replica endpoint"
  value       = module.data_uz.postgres_replica_endpoint
}

output "pgbouncer_endpoint" {
  description = "PgBouncer connection pooler endpoint (transaction pooling)"
  value       = module.data_uz.pgbouncer_endpoint
}

output "audio_bucket_name" {
  description = "S3-compatible audio bucket with versioning & 30-day retention"
  value       = module.data_uz.audio_bucket_name
}

output "audio_bucket_arn" {
  description = "ARN of the S3-compatible audio bucket"
  value       = module.data_uz.audio_bucket_arn
}

output "kubernetes_cluster_name" {
  description = "Managed Kubernetes cluster name"
  value       = module.compute.cluster_name
}

output "kubernetes_cluster_endpoint" {
  description = "Managed Kubernetes API server endpoint"
  value       = module.compute.cluster_endpoint
}

output "vault_secrets_path" {
  description = "HashiCorp Vault KVv2 path for Sprachwerk runtime secrets"
  value       = module.compute.vault_secrets_path
}
