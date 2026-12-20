output "cluster_name" {
  value = aws_eks_cluster.main.name
}

output "cluster_endpoint" {
  value = aws_eks_cluster.main.endpoint
}

output "vault_secrets_path" {
  value = "${var.vault_mount_path}/data/sprachwerk/${var.environment}"
}
