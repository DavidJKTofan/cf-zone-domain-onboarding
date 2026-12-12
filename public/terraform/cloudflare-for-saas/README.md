# Cloudflare for SaaS - Terraform Templates

Terraform configuration for managing Cloudflare for SaaS (Custom Hostnames), using the Cloudflare Terraform provider v5.

## Overview

This Terraform configuration automates the setup and management of:

- **Fallback Origin**: Where Cloudflare routes custom hostname traffic
- **CNAME Target**: Wildcard DNS record for customer delegation
- **Custom Hostnames**: Customer vanity domains with SSL/TLS certificates
- **Custom Metadata**: Per-hostname configuration for Workers/WAF rules

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Customer DNS                                    │
│    saas.customer.com  ──CNAME──►  customer1.customers.example.com           │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Cloudflare Edge                                    │
│    *.customers.example.com  ──matches──►  fallback.example.com              │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             Origin Server                                    │
│                           192.0.2.1 (your server)                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Prerequisites

1. **Cloudflare Account** with an active zone. Cloudflare for SaaS is available on all plans; custom metadata, certificate authority choice and wildcard certificates need Enterprise.
2. **API Token** with "SSL and Certificates Edit" and "DNS Edit" permissions on the zone, exported as `CLOUDFLARE_API_TOKEN`
3. **Terraform** >= 1.8 (needed for the `moved` blocks used when upgrading from v4)
4. **Cloudflare Provider** ~> 5.30

## Upgrading from the v4 templates

Earlier versions of these files used provider v4 (`cloudflare_record`, `ssl { ... }` blocks). To upgrade an existing workspace:

1. Replace your `.tf` files with these and run `terraform init -upgrade`.
2. Remove `cloudflare_api_token` and `tags` from your `terraform.tfvars`, and export `CLOUDFLARE_API_TOKEN` instead.
3. Run `terraform plan`. The `moved` blocks in `fallback-origin.tf` move the DNS records to `cloudflare_dns_record`, and the provider upgrades the state of the other resources automatically. Expect no replacements; if the plan shows any, stop and check the migration guide.

Full details: [Cloudflare provider v5 migration guide](https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration).

## Quick Start

```bash
# 1. Clone and navigate
cd terraform/cloudflare-for-saas

# 2. Copy example variables
cp terraform.tfvars.example terraform.tfvars

# 3. Edit with your values
# - Set your Zone ID
# - Configure fallback origin
# - Add custom hostnames
export CLOUDFLARE_API_TOKEN="your-api-token"

# 4. Initialize Terraform
terraform init

# 5. Preview changes
terraform plan

# 6. Apply configuration
terraform apply
```

## Files

| File | Description |
|------|-------------|
| `main.tf` | Provider configuration (v5) and zone data source |
| `variables.tf` | Input variable definitions |
| `outputs.tf` | Output values (IDs, validation records, instructions) |
| `fallback-origin.tf` | Fallback origin and CNAME target DNS records, `moved` blocks for v4 upgrades |
| `custom-hostnames.tf` | Custom hostname resources |
| `terraform.tfvars.example` | Example variable values |

## Configuration

### Required Variables

| Variable | Description |
|----------|-------------|
| `zone_id` | Cloudflare Zone ID |
| `fallback_origin_address` | IP or hostname of your origin server |

### Optional Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `fallback_subdomain` | `"fallback"` | Subdomain for fallback origin (`""` uses the zone apex) |
| `cname_target_subdomain` | `"customers"` | Subdomain for CNAME target |
| `default_ssl_method` | `"txt"` | Default certificate validation method |
| `default_certificate_authority` | `""` | Default CA (Enterprise only; empty lets Cloudflare choose) |
| `default_min_tls_version` | `"1.2"` | Default minimum TLS |
| `enable_cname_target_dns` | `true` | Create the CNAME target DNS records |

### Custom Hostnames

```hcl
custom_hostnames = {
  "customer-key" = {
    hostname              = "app.customer.com"
    ssl_method            = "txt"           # Certificate validation: txt, http, email
    min_tls_version       = "1.2"           # 1.0, 1.1, 1.2, 1.3
    custom_origin_server  = null            # Optional custom origin
    # Enterprise only:
    # certificate_authority = "google"      # google, lets_encrypt, ssl_com
    # wildcard              = false         # Add *.<hostname> to the certificate
    # custom_metadata = {
    #   customer_id = "cust_123"
    #   plan        = "enterprise"
    # }
  }
}
```

## Outputs

After `terraform apply`, you'll receive:

- **Fallback origin hostname and status**
- **CNAME target for customer DNS**
- **Custom hostname IDs and hostname status**
- **Hostname validation records** (`ownership_verification`) per custom hostname
- **Customer DNS instructions**
- **Helpful CLI commands**, including the API call that returns certificate status and certificate validation records: provider v5 does not expose those

## Customer Onboarding Workflow

### 1. Add Customer to Terraform

```hcl
# In terraform.tfvars
custom_hostnames = {
  "new-customer" = {
    hostname = "app.newcustomer.com"
    # ... configuration
  }
}
```

### 2. Apply Changes

```bash
terraform plan
terraform apply
```

### 3. Share Validation Records

Each custom hostname needs two validations, with separate tokens:

- **Hostname validation** (`ownership_verification`): sets the hostname status.
- **Certificate validation** (`ssl.validation_records`): lets the certificate authority issue the certificate.

```bash
# Hostname validation records
terraform output custom_hostname_validation_records

# Certificate status and certificate validation records (not exposed by provider v5)
curl -s "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/custom_hostnames?hostname=app.newcustomer.com" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  | jq '.result[0] | {status, ownership_verification, ssl_status: .ssl.status, validation_records: .ssl.validation_records}'
```

### 4. Customer Adds DNS Records

Customer adds:
1. **Hostname pre-validation (TXT)**: `_cf-custom-hostname.app.newcustomer.com` with the `ownership_verification` value
2. **Certificate validation**, either TXT records at `_acme-challenge.app.newcustomer.com` with the `ssl.validation_records` values, or **Delegated DCV**: a CNAME from `_acme-challenge.app.newcustomer.com` to `app.newcustomer.com.<hostname from "DCV Delegation for Custom Hostnames" on the Custom Hostnames page>`
3. **CNAME record** for traffic, once both statuses are Active: `app.newcustomer.com → newcustomer.customers.example.com`

Pre-validation does not work when the customer's own zone is on Cloudflare (O2O); those hostnames validate after step 3.

### 5. Verify Status

```bash
# Check hostname status
curl -X GET "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/custom_hostnames?hostname=app.newcustomer.com" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
```

## Custom Metadata

Custom metadata is a paid Enterprise add-on. It is accessible in:

- **Workers**: `request.cf.hostMetadata`
- **Rule expressions**: `lookup_json_string(cf.hostname.metadata, "key")`

Example Worker usage:

```javascript
export default {
  async fetch(request) {
    const metadata = request.cf?.hostMetadata;
    
    if (metadata?.plan === "enterprise") {
      // Enterprise-specific logic
    }
    
    return fetch(request);
  }
}
```

## Troubleshooting

### Hostname stuck in "Pending"

1. Hostname status pending: verify the `_cf-custom-hostname` TXT record or HTTP token (or that the customer's CNAME points to you, for real-time validation)
2. Certificate status pending: verify the `_acme-challenge` records or the Delegated DCV CNAME, and check for CAA records blocking the certificate authority
3. Use API to check validation errors:

```bash
curl -X GET "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/custom_hostnames/$HOSTNAME_ID" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" | jq '.result.ssl.validation_errors'
```

### Fallback origin not active

1. Ensure DNS record is proxied (orange cloud)
2. Ensure the record is an A, AAAA, or CNAME record in the SaaS zone

### Customer getting SSL errors

1. Verify both Certificate Status and Hostname Status are "Active"
2. Check minimum TLS version compatibility
3. Ensure customer CNAME is pointing to your CNAME target

## Documentation

- [Cloudflare for SaaS Overview](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/)
- [Custom Hostnames API](https://developers.cloudflare.com/api/custom-hostnames/)
- [Hostname validation](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/)
- [Terraform Provider](https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs)
- [Provider v5 migration guide](https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration)
- [Certificate Validation](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/issue-and-validate/validate-certificates/)

## Security Notes

- Pass the API token through the `CLOUDFLARE_API_TOKEN` environment variable, never in `.tf` or `.tfvars` files
- Add `terraform.tfvars` to `.gitignore`
- Use environment variables for sensitive values in CI/CD
- Consider using Terraform Cloud or Vault for secrets management
