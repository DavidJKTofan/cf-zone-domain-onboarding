# Cloudflare for SaaS - Custom Hostnames Configuration (Provider v5)
# https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/create-custom-hostnames/
#
# Custom hostnames allow your customers to use their own vanity domains
# while benefiting from Cloudflare's security and performance features.
#
# Traffic flow:
# saas.customer.com -> customer1.customers.example.com -> fallback.example.com -> Origin
#
# Validation: each custom hostname needs two validations, with separate tokens.
# - Hostname validation (ownership_verification): TXT at _cf-custom-hostname.<hostname>,
#   or an HTTP token. Sets the hostname `status`. Available as an output.
# - Certificate validation (ssl.validation_records): TXT at _acme-challenge.<hostname>,
#   HTTP, or Delegated DCV. The v5 provider does not expose these records or the
#   certificate status; read them from the API (see outputs.tf, helpful_commands).
#
# v5 notes: `ssl { ... }` and `settings { ... }` blocks are now nested attributes
# (`ssl = { ... }`), and the v4-only wait_for_ssl_pending_validation argument is gone.

# =============================================================================
# Custom Hostnames
# =============================================================================

resource "cloudflare_custom_hostname" "hostnames" {
  for_each = var.custom_hostnames

  zone_id  = var.zone_id
  hostname = each.value.hostname

  ssl = {
    # Certificate validation (DCV) method: txt, http or email
    method = coalesce(each.value.ssl_method, var.default_ssl_method)
    type   = each.value.ssl_type
    # Choosing the CA is an Enterprise option; null lets Cloudflare choose.
    certificate_authority = try(coalesce(each.value.certificate_authority, var.default_certificate_authority), null)
    wildcard              = each.value.wildcard
    bundle_method         = each.value.bundle_method

    settings = {
      min_tls_version = coalesce(each.value.min_tls_version, var.default_min_tls_version)
    }
  }

  # Custom Origin Server (optional)
  # Overrides the fallback origin for this hostname. Must be a hostname with a
  # proxied A, AAAA, or CNAME record in your zone (not an IP address).
  custom_origin_server = each.value.custom_origin_server
  custom_origin_sni    = each.value.custom_origin_sni

  # Custom Metadata (optional, paid Enterprise add-on)
  # Accessible via:
  # - Workers: request.cf.hostMetadata
  # - Rule expressions: cf.hostname.metadata
  # Terraform supports string keys and values only.
  custom_metadata = length(each.value.custom_metadata) > 0 ? each.value.custom_metadata : null

  # Ensure fallback origin is created first
  depends_on = [cloudflare_custom_hostname_fallback_origin.fallback]

  lifecycle {
    # Prevent accidental deletion of production hostnames
    prevent_destroy = false # Set to true in production
  }
}

# =============================================================================
# Example: Custom Hostnames with Custom Origins
# =============================================================================

# Uncomment and modify to create hostnames with dedicated origins
# This routes premium customers to dedicated infrastructure

# resource "cloudflare_dns_record" "premium_origin" {
#   zone_id = var.zone_id
#   name    = "premium-origin.${local.zone_name}"
#   type    = "A"
#   content = "203.0.113.50" # Premium tier origin IP
#   proxied = true
#   ttl     = 1
#   comment = "Dedicated origin for premium customers"
# }

# resource "cloudflare_custom_hostname" "premium_customer" {
#   zone_id  = var.zone_id
#   hostname = "app.premium-customer.com"
#
#   ssl = {
#     method = "txt"
#     type   = "dv"
#     settings = {
#       min_tls_version = "1.2"
#     }
#   }
#
#   custom_origin_server = cloudflare_dns_record.premium_origin.name
#
#   custom_metadata = {
#     tier           = "premium"
#     customer_id    = "cust_12345"
#     security_level = "high"
#   }
#
#   depends_on = [cloudflare_custom_hostname_fallback_origin.fallback]
# }
