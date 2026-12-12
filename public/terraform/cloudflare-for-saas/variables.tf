# Cloudflare for SaaS - Input Variables (Provider v5)
# https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/
#
# Authentication is not a variable: export CLOUDFLARE_API_TOKEN before running Terraform.
# The token needs SSL and Certificates Edit and DNS Edit on the SaaS zone.

# =============================================================================
# Zone Configuration
# =============================================================================

variable "zone_id" {
  description = "Cloudflare Zone ID for your SaaS domain"
  type        = string
}

variable "fallback_subdomain" {
  description = "Subdomain for the fallback origin (e.g., 'fallback' for fallback.example.com). Leave empty to use the zone apex."
  type        = string
  default     = "fallback"
}

variable "fallback_origin_address" {
  description = "IPv4 address, IPv6 address, or hostname of your origin server"
  type        = string
}

variable "cname_target_subdomain" {
  description = "Subdomain for the CNAME target (e.g., 'customers' for *.customers.example.com)"
  type        = string
  default     = "customers"
}

# =============================================================================
# Custom Hostnames
# =============================================================================

variable "custom_hostnames" {
  description = "Map of custom hostnames to create. Key is a unique identifier."
  type = map(object({
    hostname = string # Customer's vanity domain (e.g., saas.customer.com)

    # SSL/TLS Configuration
    ssl_method            = optional(string)               # Certificate validation (DCV) method: txt, http, email. Defaults to default_ssl_method
    ssl_type              = optional(string, "dv")         # Certificate type: dv (domain validated) is the only option
    certificate_authority = optional(string)               # Enterprise only: google, lets_encrypt, ssl_com. Null lets Cloudflare choose
    min_tls_version       = optional(string)               # Minimum TLS: 1.0, 1.1, 1.2, 1.3. Defaults to default_min_tls_version
    wildcard              = optional(bool, false)          # Enterprise only: add *.<hostname> to the certificate (needs TXT or Delegated DCV)
    bundle_method         = optional(string, "ubiquitous") # Bundle method: ubiquitous, optimal, force

    # Custom Origin (optional - overrides fallback origin)
    custom_origin_server = optional(string) # Hostname with a proxied record in your zone
    custom_origin_sni    = optional(string) # SNI sent to the custom origin

    # Custom Metadata (optional, paid Enterprise add-on - accessible in Workers and rule expressions)
    # Terraform supports string keys and values only
    custom_metadata = optional(map(string), {})
  }))
  default = {}
}

# =============================================================================
# Default SSL Settings
# =============================================================================

variable "default_ssl_method" {
  description = "Default certificate validation (DCV) method for custom hostnames. txt issues the certificate before the customer changes DNS; http only after."
  type        = string
  default     = "txt"

  validation {
    condition     = contains(["txt", "http", "email"], var.default_ssl_method)
    error_message = "SSL method must be one of: txt, http, email"
  }
}

variable "default_certificate_authority" {
  description = "Default certificate authority (Enterprise only): google, lets_encrypt, ssl_com, or empty to let Cloudflare choose"
  type        = string
  default     = ""

  validation {
    condition     = contains(["", "google", "lets_encrypt", "ssl_com"], var.default_certificate_authority)
    error_message = "Certificate authority must be: google, lets_encrypt, ssl_com, or an empty string"
  }
}

variable "default_min_tls_version" {
  description = "Default minimum TLS version for custom hostnames"
  type        = string
  default     = "1.2"

  validation {
    condition     = contains(["1.0", "1.1", "1.2", "1.3"], var.default_min_tls_version)
    error_message = "Minimum TLS version must be one of: 1.0, 1.1, 1.2, 1.3"
  }
}

# =============================================================================
# Advanced Settings
# =============================================================================

variable "enable_cname_target_dns" {
  description = "Create the wildcard and base DNS records for the CNAME target"
  type        = bool
  default     = true
}
