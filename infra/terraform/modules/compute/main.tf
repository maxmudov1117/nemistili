# =============================================================================
# Module: compute — Managed Kubernetes + HashiCorp Vault Secrets + WAF/CDN
# Dedicated node pools for Core API/Workers and Low-Latency Voice Gateway
# =============================================================================

resource "aws_iam_role" "eks_cluster" {
  name = "${var.name_prefix}-k8s-cluster-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "eks.amazonaws.com" }
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "eks_cluster_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
  role       = aws_iam_role.eks_cluster.name
}

resource "aws_iam_role" "eks_nodes" {
  name = "${var.name_prefix}-k8s-node-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "eks_worker_node_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy"
  role       = aws_iam_role.eks_nodes.name
}

resource "aws_iam_role_policy_attachment" "eks_cni_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy"
  role       = aws_iam_role.eks_nodes.name
}

resource "aws_vpc" "compute" {
  cidr_block           = "10.30.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags                 = merge(var.tags, { Name = "${var.name_prefix}-compute-vpc" })
}

resource "aws_subnet" "k8s_a" {
  vpc_id            = aws_vpc.compute.id
  cidr_block        = "10.30.1.0/24"
  availability_zone = "${var.compute_region}a"
  tags              = merge(var.tags, { Name = "${var.name_prefix}-k8s-a" })
}

resource "aws_subnet" "k8s_b" {
  vpc_id            = aws_vpc.compute.id
  cidr_block        = "10.30.2.0/24"
  availability_zone = "${var.compute_region}b"
  tags              = merge(var.tags, { Name = "${var.name_prefix}-k8s-b" })
}

resource "aws_eks_cluster" "main" {
  name     = "${var.name_prefix}-k8s"
  version  = var.kubernetes_version
  role_arn = aws_iam_role.eks_cluster.arn

  vpc_config {
    subnet_ids              = [aws_subnet.k8s_a.id, aws_subnet.k8s_b.id]
    endpoint_private_access = true
    endpoint_public_access  = var.environment != "prod"
  }

  enabled_cluster_log_types = ["api", "audit", "authenticator", "controllerManager", "scheduler"]
  tags                      = var.tags
}

# Node Group 1: Stateless Core API & Assessment Workers
resource "aws_eks_node_group" "api_workers" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${var.name_prefix}-api-workers"
  node_role_arn   = aws_iam_role.eks_nodes.arn
  subnet_ids      = [aws_subnet.k8s_a.id, aws_subnet.k8s_b.id]
  instance_types  = ["c6i.large"]

  scaling_config {
    desired_size = var.api_node_min
    min_size     = var.api_node_min
    max_size     = var.api_node_max
  }

  labels = {
    workload = "api-workers"
  }

  tags = var.tags
}

# Node Group 2: Low-Latency Voice Gateway (WebSocket + Streaming Audio)
resource "aws_eks_node_group" "voice_realtime" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${var.name_prefix}-voice-realtime"
  node_role_arn   = aws_iam_role.eks_nodes.arn
  subnet_ids      = [aws_subnet.k8s_a.id, aws_subnet.k8s_b.id]
  instance_types  = ["c6i.xlarge"]

  scaling_config {
    desired_size = var.voice_node_min
    min_size     = var.voice_node_min
    max_size     = var.voice_node_max
  }

  labels = {
    workload = "voice-low-latency"
  }

  tags = var.tags
}

# -----------------------------------------------------------------------------
# HashiCorp Vault — Least-Privilege KVv2 Policies & K8s Auth Roles (TZ 9.1)
# Secrets are injected at runtime via Vault Agent; NEVER stored in repo/env
# -----------------------------------------------------------------------------
resource "vault_mount" "kvv2" {
  path        = var.vault_mount_path
  type        = "kv"
  options     = { version = "2" }
  description = "Sprachwerk runtime secrets (DB, Gemini, OAuth, Payme/Click/Uzum)"
}

resource "vault_policy" "core_api" {
  name = "${var.name_prefix}-core-api-read"
  policy = <<-EOT
    path "${var.vault_mount_path}/data/sprachwerk/${var.environment}/core-api" {
      capabilities = ["read"]
    }
  EOT
}

resource "vault_policy" "voice_gateway" {
  name = "${var.name_prefix}-voice-gateway-read"
  policy = <<-EOT
    path "${var.vault_mount_path}/data/sprachwerk/${var.environment}/voice-gateway" {
      capabilities = ["read"]
    }
  EOT
}

resource "vault_policy" "celery_worker" {
  name = "${var.name_prefix}-worker-read"
  policy = <<-EOT
    path "${var.vault_mount_path}/data/sprachwerk/${var.environment}/worker" {
      capabilities = ["read"]
    }
  EOT
}

resource "vault_kubernetes_auth_backend_role" "core_api" {
  backend                          = "kubernetes"
  role_name                        = "sprachwerk-core-api"
  bound_service_account_names      = ["sprachwerk-core-api"]
  bound_service_account_namespaces = ["sprachwerk"]
  token_ttl                        = 3600
  token_policies                   = [vault_policy.core_api.name]
}

resource "vault_kubernetes_auth_backend_role" "voice_gateway" {
  backend                          = "kubernetes"
  role_name                        = "sprachwerk-voice-gateway"
  bound_service_account_names      = ["sprachwerk-voice-gateway"]
  bound_service_account_namespaces = ["sprachwerk"]
  token_ttl                        = 3600
  token_policies                   = [vault_policy.voice_gateway.name]
}
