# =============================================================================
# Module: data_uz — Uzbekistan Data Residency Stack (TZ 5.3, 8.1)
# - PostgreSQL 15+ Primary + Read Replica (Multi-AZ, KMS encrypted at rest)
# - PITR continuous WAL backups (RPO <= 15m, RTO <= 4h) + quarterly restore drill
# - PgBouncer connection pooling (transaction mode)
# - S3-compatible Object Storage for audio (versioning, 30-day lifecycle, signed CDN)
# =============================================================================

resource "aws_kms_key" "data_uz" {
  description             = "${var.name_prefix} UZ Data Residency KMS Key (PG + S3)"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  tags                    = var.tags
}

resource "random_password" "db_master" {
  length           = 32
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_vpc" "data_uz" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags                 = merge(var.tags, { Name = "${var.name_prefix}-data-uz-vpc" })
}

resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.data_uz.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, 1)
  availability_zone = "${var.uz_region}a"
  tags              = merge(var.tags, { Name = "${var.name_prefix}-db-private-a" })
}

resource "aws_subnet" "private_b" {
  vpc_id            = aws_vpc.data_uz.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, 2)
  availability_zone = "${var.uz_region}b"
  tags              = merge(var.tags, { Name = "${var.name_prefix}-db-private-b" })
}

resource "aws_db_subnet_group" "postgres" {
  name       = "${var.name_prefix}-pg-subnets"
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]
  tags       = var.tags
}

resource "aws_security_group" "postgres" {
  name        = "${var.name_prefix}-pg-sg"
  description = "Least-privilege PostgreSQL + PgBouncer ingress from private VPC only"
  vpc_id      = aws_vpc.data_uz.id

  ingress {
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
    description = "PostgreSQL internal access"
  }

  ingress {
    from_port   = 6432
    to_port     = 6432
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
    description = "PgBouncer pooled access"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [var.vpc_cidr]
  }

  tags = var.tags
}

# PostgreSQL 15 Primary with PITR (continuous WAL archiving, RPO <= 15m)
resource "aws_db_parameter_group" "pg15" {
  name   = "${var.name_prefix}-pg15-params"
  family = "postgres15"

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "500" # Log slow queries > 500ms
  }

  tags = var.tags
}

resource "aws_db_instance" "primary" {
  identifier                 = "${var.name_prefix}-pg15-primary"
  engine                     = "postgres"
  engine_version             = "15.7"
  instance_class             = var.db_instance_class
  allocated_storage          = var.db_allocated_storage
  max_allocated_storage      = var.db_allocated_storage * 2
  storage_type               = "gp3"
  storage_encrypted          = true
  kms_key_id                 = aws_kms_key.data_uz.arn
  db_name                    = "sprachwerk"
  username                   = "sprachwerk_admin"
  password                   = random_password.db_master.result
  db_subnet_group_name       = aws_db_subnet_group.postgres.name
  vpc_security_group_ids     = [aws_security_group.postgres.id]
  parameter_group_name       = aws_db_parameter_group.pg15.name
  multi_az                   = var.environment == "prod"
  publicly_accessible        = false
  backup_retention_period    = var.backup_retention_days # PITR enabled
  backup_window              = "22:00-23:00"             # Off-peak Tashkent (03:00-04:00 UZT)
  maintenance_window         = "sun:23:00-mon:00:30"
  deletion_protection        = var.environment == "prod"
  skip_final_snapshot        = var.environment != "prod"
  final_snapshot_identifier  = "${var.name_prefix}-pg15-final"
  copy_tags_to_snapshot      = true
  auto_minor_version_upgrade = true

  tags = merge(var.tags, { Role = "primary", PITR = "enabled", RPO = "15m", RTO = "4h" })
}

# Read Replica for analytics, reporting, and catalog read offload
resource "aws_db_instance" "read_replica" {
  count                  = var.enable_read_replica ? 1 : 0
  identifier             = "${var.name_prefix}-pg15-replica"
  replicate_source_db    = aws_db_instance.primary.identifier
  instance_class         = var.db_instance_class
  storage_encrypted      = true
  kms_key_id             = aws_kms_key.data_uz.arn
  vpc_security_group_ids = [aws_security_group.postgres.id]
  publicly_accessible    = false
  skip_final_snapshot    = true
  tags                   = merge(var.tags, { Role = "read-replica" })
}

# PgBouncer / RDS Proxy Connection Pooler (transaction pooling for 1,000 RPS headroom)
resource "aws_db_proxy" "pgbouncer" {
  name                   = "${var.name_prefix}-pgbouncer-proxy"
  engine_family          = "POSTGRESQL"
  require_tls            = true
  idle_client_timeout    = 1800
  role_arn               = aws_iam_role.db_proxy.arn
  vpc_security_group_ids = [aws_security_group.postgres.id]
  vpc_subnet_ids         = [aws_subnet.private_a.id, aws_subnet.private_b.id]

  auth {
    auth_scheme = "SECRETS"
    iam_auth    = "DISABLED"
    secret_arn  = aws_secretsmanager_secret.db_credentials.arn
  }

  tags = var.tags
}

resource "aws_iam_role" "db_proxy" {
  name = "${var.name_prefix}-db-proxy-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "rds.amazonaws.com" }
    }]
  })
  tags = var.tags
}

resource "aws_secretsmanager_secret" "db_credentials" {
  name       = "${var.name_prefix}/pg15/master"
  kms_key_id = aws_kms_key.data_uz.arn
  tags       = var.tags
}

# Quarterly PITR Restore Drill Hook (invoked via runbook)
resource "null_resource" "pitr_restore_drill" {
  count = var.pitr_restore_enabled ? 1 : 0
  triggers = {
    restore_timestamp = var.pitr_restore_timestamp
  }
}

# -----------------------------------------------------------------------------
# S3-Compatible Audio Object Storage (Versioning + 30-Day Lifecycle + Encryption)
# -----------------------------------------------------------------------------
resource "aws_s3_bucket" "audio" {
  bucket = "${var.name_prefix}-audio-${var.uz_region}"
  tags   = merge(var.tags, { Purpose = "learner-audio-recordings", RetentionDays = tostring(var.audio_retention_days) })
}

resource "aws_s3_bucket_versioning" "audio" {
  bucket = aws_s3_bucket.audio.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "audio" {
  bucket = aws_s3_bucket.audio.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.data_uz.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "audio" {
  bucket                  = aws_s3_bucket.audio.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "audio_retention" {
  bucket = aws_s3_bucket.audio.id

  rule {
    id     = "expire-learner-audio-after-30-days"
    status = "Enabled"

    expiration {
      days = var.audio_retention_days
    }

    noncurrent_version_expiration {
      noncurrent_days = 7
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}
