# Cloudflare Application Services - SSL/TLS Configuration (Provider v5)
# Certificate and encryption settings
#
# Note: Core SSL/TLS settings are in main.tf via cloudflare_zone_setting resources

# =============================================================================
# SSL/TLS NOTES
# =============================================================================
#
# SSL Modes:
# - off: No encryption (NOT RECOMMENDED)
# - flexible: Browser-to-Cloudflare only (NOT RECOMMENDED)
# - full: End-to-end, but doesn't validate origin cert
# - strict: End-to-end with origin cert validation (RECOMMENDED)
#
# For "strict" mode, origin needs either:
# 1. Valid public certificate (Let's Encrypt, etc.)
# 2. Cloudflare Origin CA certificate
#
# Minimum TLS Version:
# - 1.2: Good security + compatibility (RECOMMENDED)
# - 1.3: Maximum security, modern browsers

# =============================================================================
# ADVANCED CERTIFICATE (Optional)
# Uncomment to order an Advanced Certificate
# Note: v5 changes include nested attribute syntax changes
# =============================================================================

# resource "cloudflare_certificate_pack" "advanced" {
#   zone_id               = local.zone_id
#   type                  = "advanced"
#   hosts                 = [var.domain, "*.${var.domain}"]
#   validation_method     = "txt"
#   validity_days         = 90
#   certificate_authority = "lets_encrypt"
# }

# =============================================================================
# ORIGIN CA CERTIFICATE (Optional)
# Uncomment to create an Origin CA certificate for your origin server.
# v5: `csr` is required. This example generates the key and CSR with the
# hashicorp/tls provider; the private key then lives in Terraform state, so
# protect the state (or create the CSR outside Terraform and use file("origin.csr")).
# =============================================================================

# resource "tls_private_key" "origin" {
#   algorithm = "RSA"
#   rsa_bits  = 2048
# }
#
# resource "tls_cert_request" "origin" {
#   private_key_pem = tls_private_key.origin.private_key_pem
#   subject {
#     common_name = var.domain
#   }
#   dns_names = [var.domain, "*.${var.domain}"]
# }
#
# resource "cloudflare_origin_ca_certificate" "main" {
#   csr                = tls_cert_request.origin.cert_request_pem
#   hostnames          = [var.domain, "*.${var.domain}"]
#   request_type       = "origin-rsa"
#   requested_validity = 5475 # 15 years
# }

# =============================================================================
# AUTHENTICATED ORIGIN PULLS (mTLS)
# Uncomment to enable zone-level mTLS between Cloudflare and your origin.
# v5: zone-level on/off is cloudflare_authenticated_origin_pulls_settings;
# cloudflare_authenticated_origin_pulls now configures per-hostname AOP.
# Upload your own client certificate (cloudflare_authenticated_origin_pulls_certificate)
# first: the default Cloudflare certificate is shared by all Cloudflare customers, so it
# only proves the request came from Cloudflare, not from your zone.
# Roll out with optional client-certificate verification at the origin, then require it.
# =============================================================================

# resource "cloudflare_authenticated_origin_pulls_settings" "main" {
#   zone_id = local.zone_id
#   enabled = true
# }

# =============================================================================
# HOSTNAME TLS SETTING (Per-hostname settings)
# v5: 'setting' is now 'setting_id'
# =============================================================================

# resource "cloudflare_hostname_tls_setting" "example" {
#   zone_id    = local.zone_id
#   hostname   = "secure.${var.domain}"
#   setting_id = "min_tls_version"  # v5: renamed from 'setting'
#   value      = "1.3"
# }
