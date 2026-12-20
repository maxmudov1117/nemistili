# =============================================================================
# Sprachwerk — Root Terraform Configuration (Data-Residency-Ready, TZ 5.3 & 8.3)
# Environments: dev | staging (prod-like anonymized) | prod
# Data Plane: Uzbekistan region (uz-tashkent-1) for PostgreSQL 15 + S3 Audio
# Compute Plane: Low-latency managed Kubernetes + HashiCorp Vault
# =============================================================================

terraform {
  required_version = ">= 1.7.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.31"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "~> 4.3"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  backend "s3" {
    bucket         = "sprachwerk-terraform-state-uz"
    key            = "platform/terraform.tfstate"
    region         = "uz-tashkent-1"
    encrypt        = true
    dynamodb_table = "sprachwerk-tf-locks"
  }
}

# Primary Uzbekistan-compatible S3/Cloud provider endpoint for Data Residency
provider "aws" {
  alias  = "uz_data"
  region = var.uz_region
}

# Compute region optimized for Tashkent <-> AI Provider latency
provider "aws" {
  alias  = "compute"
  region = var.compute_region
}

provider "vault" {
  address = var.vault_address
}

locals {
  name_prefix = "sprachwerk-${var.environment}"
  common_tags = {
    Project        = "Sprachwerk"
    Environment    = var.environment
    ManagedBy      = "Terraform"
    DataResidency  = "UZ"
    Compliance     = "UZ-Personal-Data-Law"
  }
}

# -----------------------------------------------------------------------------
# Uzbekistan Data Residency Module (PostgreSQL 15 + PITR + Replica + PgBouncer + S3 Audio)
# -----------------------------------------------------------------------------
module "data_uz" {
  source = "./modules/data_uz"
  providers = {
    aws = aws.uz_data
  }

  name_prefix            = local.name_prefix
  environment            = var.environment
  uz_region              = var.uz_region
  vpc_cidr               = var.data_vpc_cidr
  db_instance_class      = var.db_instance_class
  db_allocated_storage   = var.db_allocated_storage
  backup_retention_days  = var.environment == "prod" ? 35 : 7
  audio_retention_days   = var.audio_retention_days
  enable_read_replica    = var.environment != "dev"
  pitr_restore_enabled   = var.pitr_restore_enabled
  pitr_restore_timestamp = var.pitr_restore_timestamp
  tags                   = local.common_tags
}

# -----------------------------------------------------------------------------
# Managed Kubernetes + HashiCorp Vault + Redis + WAF/CDN Module
# -----------------------------------------------------------------------------
module "compute" {
  source = "./modules/compute"
  providers = {
    aws   = aws.compute
    vault = vault
  }

  name_prefix           = local.name_prefix
  environment           = var.environment
  compute_region        = var.compute_region
  kubernetes_version    = var.kubernetes_version
  api_node_min          = var.environment == "prod" ? 3 : 1
  api_node_max          = var.environment == "prod" ? 12 : 3
  voice_node_min        = var.environment == "prod" ? 3 : 1
  voice_node_max        = var.environment == "prod" ? 15 : 3
  vault_mount_path      = "secret"
  db_pgbouncer_endpoint = module.data_uz.pgbouncer_endpoint
  audio_bucket_name     = module.data_uz.audio_bucket_name
  tags                  = local.common_tags
}
