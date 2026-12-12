# Cloudflare for SaaS - Terraform Configuration (Provider v5)
# https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/
#
# This Terraform configuration manages:
# - Fallback origin for custom hostnames
# - CNAME target DNS records
# - Custom hostnames with SSL/TLS settings
# - Custom metadata for per-hostname configuration (Enterprise add-on)
#
# Terminology:
# - Custom Hostname: Customer's vanity domain (e.g., saas.customer.com)
# - CNAME Target: Wildcard DNS record customers point to (e.g., *.customers.example.com)
# - Fallback Origin: Where Cloudflare routes traffic (e.g., fallback.example.com)
#
# Provider version:
# - Uses Cloudflare Terraform Provider v5 (nested attributes: ssl = { ... }).
# - Upgrading from the earlier v4 version of these templates? Follow the v5 migration guide:
#   https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration
#   The `moved` blocks in fallback-origin.tf carry existing DNS records over to
#   cloudflare_dns_record; the provider upgrades the other resources' state on the next plan.
#
# Usage:
#   1. export CLOUDFLARE_API_TOKEN="..."   (SSL and Certificates Edit + DNS Edit on the zone)
#   2. cp terraform.tfvars.example terraform.tfvars and fill in your values
#   3. terraform init && terraform plan && terraform apply

terraform {
  # 1.8+ is needed for `moved` blocks between resource types (v4 -> v5 upgrades).
  required_version = ">= 1.8"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }
}

# Authentication: the provider reads the CLOUDFLARE_API_TOKEN environment variable.
# Do not put API tokens in .tf or .tfvars files.
provider "cloudflare" {}

# Data source to fetch zone details
data "cloudflare_zone" "saas_zone" {
  zone_id = var.zone_id
}

# Locals for computed values
locals {
  zone_name = data.cloudflare_zone.saas_zone.name

  # Full hostnames. An empty fallback_subdomain uses the zone apex as the fallback origin.
  fallback_hostname     = var.fallback_subdomain == "" ? local.zone_name : "${var.fallback_subdomain}.${local.zone_name}"
  cname_target_hostname = "${var.cname_target_subdomain}.${local.zone_name}"
}
