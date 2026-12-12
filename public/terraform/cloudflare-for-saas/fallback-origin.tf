# Cloudflare for SaaS - Fallback Origin Configuration (Provider v5)
# https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/#1-create-fallback-origin
#
# The fallback origin is where Cloudflare routes traffic sent to custom hostnames.
# Requirements:
# - Must be a proxied (orange cloud) A, AAAA, or CNAME record in the SaaS zone
# - Any such hostname works, including the zone apex (set fallback_subdomain = "")
#
# v5 notes:
# - cloudflare_record is now cloudflare_dns_record, and 'value' is now 'content'
# - 'name' is the full hostname, and 'ttl' is required (1 = automatic)

locals {
  # A for IPv4, AAAA for IPv6, CNAME for a hostname
  fallback_record_type = (
    strcontains(var.fallback_origin_address, ":") ? "AAAA" :
    can(regex("^\\d{1,3}(\\.\\d{1,3}){3}$", var.fallback_origin_address)) ? "A" : "CNAME"
  )
}

# =============================================================================
# Fallback Origin DNS Record
# =============================================================================

# Create the DNS record for the fallback origin
# This record points to your actual origin server
resource "cloudflare_dns_record" "fallback_origin" {
  zone_id = var.zone_id
  name    = local.fallback_hostname
  type    = local.fallback_record_type
  content = var.fallback_origin_address
  proxied = true # Must be proxied for custom hostnames
  ttl     = 1    # Automatic TTL (required for proxied records)
  comment = "Fallback origin for Cloudflare for SaaS custom hostnames"
}

# =============================================================================
# Fallback Origin Designation
# =============================================================================

# Designate the DNS record as the fallback origin for custom hostnames
# API: PUT /zones/{zone_id}/custom_hostnames/fallback_origin
resource "cloudflare_custom_hostname_fallback_origin" "fallback" {
  zone_id = var.zone_id
  origin  = local.fallback_hostname

  depends_on = [cloudflare_dns_record.fallback_origin]
}

# =============================================================================
# CNAME Target (Optional but Recommended)
# =============================================================================

# Create a wildcard CNAME record for the CNAME target
# This allows customers to point to: customer1.customers.example.com
# Which matches: *.customers.example.com -> fallback.example.com
resource "cloudflare_dns_record" "cname_target" {
  count = var.enable_cname_target_dns ? 1 : 0

  zone_id = var.zone_id
  name    = "*.${local.cname_target_hostname}"
  type    = "CNAME"
  content = local.fallback_hostname
  proxied = true
  ttl     = 1
  comment = "Wildcard CNAME target for customer DNS delegation"

  depends_on = [cloudflare_dns_record.fallback_origin]
}

# Also create the non-wildcard version for direct access
resource "cloudflare_dns_record" "cname_target_base" {
  count = var.enable_cname_target_dns ? 1 : 0

  zone_id = var.zone_id
  name    = local.cname_target_hostname
  type    = "CNAME"
  content = local.fallback_hostname
  proxied = true
  ttl     = 1
  comment = "Base CNAME target record"

  depends_on = [cloudflare_dns_record.fallback_origin]
}

# =============================================================================
# Upgrading from the v4 version of these templates
# =============================================================================

# These blocks move existing state from the v4 resource type (cloudflare_record) to
# cloudflare_dns_record without recreating the records. They do nothing on a fresh
# install. Remove them once every workspace has applied once with provider v5.
# https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration

moved {
  from = cloudflare_record.fallback_origin
  to   = cloudflare_dns_record.fallback_origin
}

moved {
  from = cloudflare_record.cname_target
  to   = cloudflare_dns_record.cname_target
}

moved {
  from = cloudflare_record.cname_target_base
  to   = cloudflare_dns_record.cname_target_base
}
