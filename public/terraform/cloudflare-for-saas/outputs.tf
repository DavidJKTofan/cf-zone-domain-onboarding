# Cloudflare for SaaS - Outputs (Provider v5)
# https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/

# =============================================================================
# Zone Information
# =============================================================================

output "zone_name" {
  description = "The zone name (domain) for the SaaS configuration"
  value       = local.zone_name
}

output "zone_id" {
  description = "The Cloudflare Zone ID"
  value       = var.zone_id
}

# =============================================================================
# Fallback Origin
# =============================================================================

output "fallback_origin_hostname" {
  description = "The fully qualified hostname of the fallback origin"
  value       = local.fallback_hostname
}

output "fallback_origin_status" {
  description = "Status of the fallback origin designation (active when Cloudflare is ready to send traffic to it)"
  value       = cloudflare_custom_hostname_fallback_origin.fallback.status
}

# =============================================================================
# CNAME Target
# =============================================================================

output "cname_target_hostname" {
  description = "The CNAME target hostname for customers to point their DNS to"
  value       = local.cname_target_hostname
}

output "cname_target_wildcard" {
  description = "The wildcard CNAME target (e.g., *.customers.example.com)"
  value       = var.enable_cname_target_dns ? "*.${local.cname_target_hostname}" : null
}

output "customer_dns_instructions" {
  description = "Instructions to provide customers for DNS configuration"
  value       = <<-EOT
    Customer DNS Configuration Instructions:
    =========================================

    Two validations are needed, each with its own token:
    hostname validation (proves you own the hostname) and
    certificate validation (lets the certificate authority issue the certificate).

    1. Hostname pre-validation (optional; activates the hostname before step 3):

       Type:  TXT
       Name:  _cf-custom-hostname.<your-hostname>
       Value: <ownership_verification value, see output custom_hostname_validation_records>

    2. Certificate validation, one of:

       a) TXT (method "txt"): add each record from ssl.validation_records
          Type:  TXT
          Name:  _acme-challenge.<your-hostname>
          Value: <txt_value from the API, see output helpful_commands>

       b) Delegated DCV (recommended for automatic renewals):
          Type:  CNAME
          Name:  _acme-challenge.<your-hostname>
          Value: <your-hostname>.<hostname shown under "DCV Delegation for Custom Hostnames"
                 on the Custom Hostnames page of ${local.zone_name}>

    3. Route traffic (after both statuses are Active, if you pre-validated):

       Type:  CNAME
       Name:  <your-subdomain> (e.g., app, www, api)
       Value: <customer-id>.${local.cname_target_hostname}

       Example: app.customer.com -> customer123.${local.cname_target_hostname}
  EOT
}

# =============================================================================
# Custom Hostnames
# =============================================================================

output "custom_hostnames" {
  description = "Map of created custom hostnames with their IDs, hostname status and SSL settings"
  value = {
    for key, hostname in cloudflare_custom_hostname.hostnames : key => {
      id                  = hostname.id
      hostname            = hostname.hostname
      status              = hostname.status
      verification_errors = hostname.verification_errors
      ssl = {
        method                = hostname.ssl.method
        type                  = hostname.ssl.type
        certificate_authority = hostname.ssl.certificate_authority
      }
      custom_origin_server = hostname.custom_origin_server
      custom_metadata      = hostname.custom_metadata
    }
  }
}

output "custom_hostname_ids" {
  description = "Map of hostname keys to their Cloudflare IDs (for use in other resources)"
  value = {
    for key, hostname in cloudflare_custom_hostname.hostnames : key => hostname.id
  }
}

output "custom_hostname_validation_records" {
  description = "Hostname validation records for each custom hostname (share with customers). Certificate validation records are only in the API: see helpful_commands."
  value = {
    for key, hostname in cloudflare_custom_hostname.hostnames : key => {
      hostname        = hostname.hostname
      hostname_status = hostname.status
      # TXT record: name and value to add at the customer's DNS
      txt = hostname.ownership_verification
      # Alternative: serve http_body at http_url on the customer's current origin
      http = hostname.ownership_verification_http
    }
  }
}

# =============================================================================
# Useful Commands
# =============================================================================

output "helpful_commands" {
  description = "Useful commands for managing custom hostnames"
  value       = <<-EOT
    Useful Commands:
    ================

    # List all custom hostnames
    curl -X GET "https://api.cloudflare.com/client/v4/zones/${var.zone_id}/custom_hostnames" \
      -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"

    # Hostname status, certificate status and both sets of validation records
    # (replace saas.customer.com)
    curl -s "https://api.cloudflare.com/client/v4/zones/${var.zone_id}/custom_hostnames?hostname=saas.customer.com" \
      -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
      | jq '.result[0] | {status, ownership_verification, ssl_status: .ssl.status, validation_records: .ssl.validation_records}'

    # Check fallback origin status
    curl -X GET "https://api.cloudflare.com/client/v4/zones/${var.zone_id}/custom_hostnames/fallback_origin" \
      -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"

    # Verify customer DNS (replace with actual hostname)
    dig +short saas.customer.com CNAME
    curl -sI https://saas.customer.com | grep -i cf-ray
  EOT
}
