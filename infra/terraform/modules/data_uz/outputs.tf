output "postgres_primary_endpoint" {
  value = aws_db_instance.primary.endpoint
}

output "postgres_replica_endpoint" {
  value = var.enable_read_replica ? aws_db_instance.read_replica[0].endpoint : aws_db_instance.primary.endpoint
}

output "pgbouncer_endpoint" {
  value = aws_db_proxy.pgbouncer.endpoint
}

output "audio_bucket_name" {
  value = aws_s3_bucket.audio.bucket
}

output "audio_bucket_arn" {
  value = aws_s3_bucket.audio.arn
}
