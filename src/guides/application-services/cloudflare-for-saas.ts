// src/guides/application-services/cloudflare-for-saas.ts

import type { GuideStep } from '../../types';

/**
 * Onboarding steps for Cloudflare for SaaS and Custom Hostnames
 * Extend security and performance benefits to customers via their own custom or vanity domains
 *
 * Saved browser progress is keyed by array position: if you reorder, add or remove steps or
 * checkpoints, bump this guide's entry in STATE_VERSIONS in public/js/guide.js.
 */
export const CLOUDFLARE_FOR_SAAS_STEPS: GuideStep[] = [
    // Phase 1: Test with Dashboard UI
    {
        id: 'enable-saas',
        title: 'Enable Cloudflare for SaaS',
        description:
            'Cloudflare for SaaS lets your customers point their own domains (custom hostnames) at your zone, so your Cloudflare configuration applies to their traffic. It is available on all plans: Free, Pro, and Business include 100 custom hostnames, and Enterprise adds it as an add-on. This guide uses these example hostnames: saas.customer.com (custom hostname), *.customers.example.com (CNAME target wildcard), and fallback.example.com (fallback origin).',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'zone-exists', label: 'Active Cloudflare zone exists for your SaaS domain (e.g., example.com)', completed: false, optional: false },
            { id: 'saas-enabled', label: 'Cloudflare for SaaS available (SSL/TLS > Custom Hostnames)', completed: false, optional: false },
            { id: 'hostname-priority-reviewed', label: 'Hostname prioritization guidelines reviewed (wildcard vs exact match)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/',
            'https://developers.cloudflare.com/ssl/reference/certificate-and-hostname-priority/#hostname-priority',
        ],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/ssl-tls/custom-hostnames',
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        alerts: [
            {
                type: 'info',
                title: 'Guide Terminology',
                body: `Throughout this guide, we use the following example hostnames:
\`saas.customer.com\` = **Custom Hostname** (your customer's vanity domain pointing to your SaaS platform)
\`*.customers.example.com\` = **CNAME Target** (wildcard DNS record; customers point to e.g., \`customer1.customers.example.com\`)
\`fallback.example.com\` = **Fallback Origin** (where Cloudflare routes custom hostname traffic by default)`,
            },
        ],
    },
    {
        id: 'create-fallback-origin',
        title: 'Create Fallback Origin',
        description:
            'The fallback origin is where Cloudflare sends traffic for your custom hostnames by default. Create a proxied A, AAAA, or CNAME record that points to your origin server, designate it as the fallback origin on the Custom Hostnames page, and wait for its status to show Active. Active only means Cloudflare is ready to send traffic to that record, so check that the record points to the right origin. You can also use a Cloudflare Worker as the fallback origin with an originless DNS record. Changing the fallback origin later does not interrupt custom hostname traffic.',
        estimatedTime: '10 minutes',
        checkpoints: [
            { id: 'dns-record-created', label: 'Proxied DNS record created for fallback origin (e.g., fallback.example.com)', completed: false, optional: false },
            { id: 'record-proxied', label: 'DNS record is proxied (orange cloud enabled)', completed: false, optional: false },
            { id: 'fallback-configured', label: 'Fallback origin designated in Custom Hostnames settings', completed: false, optional: false },
            { id: 'fallback-active', label: 'Fallback origin status shows Active', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/#1-create-fallback-origin',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/',
            'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/',
            'https://developers.cloudflare.com/dns/proxy-status/',
        ],
        images: ['/img/application-services/cloudflare-for-saas/step-2-fallback-origin.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/ssl-tls/custom-hostnames',
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        alerts: [
            {
                type: 'warning',
                title: 'Proxied Record Required',
                body: 'The fallback origin must be a **proxied** (orange cloud) A, AAAA, or CNAME record in your SaaS zone. Any such hostname works, including the zone apex; this guide uses a dedicated subdomain, `fallback.example.com`.',
            },
            {
                type: 'info',
                title: 'Workers as Fallback Origin',
                body: 'You can use a Cloudflare Worker as your fallback origin instead of a traditional server. Create an originless DNS record (e.g., `AAAA 100::`), then configure a Worker route (`*/*`) to capture all traffic including custom hostname requests. The Worker can read the custom hostname with `request.headers.get(\'host\')`. A matching Worker route takes precedence over any per-hostname custom origin. [Learn more](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/)',
            },
        ],
    },
    {
        id: 'create-cname-target',
        title: 'Create CNAME Target (Optional)',
        description:
            'The CNAME target gives your customers a stable, friendly DNS name to point their CNAME records to (e.g., customers.example.com), so you can change your fallback origin without asking every customer to update DNS. It is optional but recommended. Create a proxied CNAME record pointing to your fallback origin. A wildcard (*.customers.example.com) lets you give each customer their own target name.',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'cname-target-created', label: 'Proxied CNAME record created pointing to fallback origin (e.g., customers.example.com → fallback.example.com)', completed: false, optional: true },
            { id: 'cname-target-documented', label: 'CNAME target hostname documented for customer communications', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/#2-optional-create-cname-target',
            'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/',
            'https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/',
        ],
        images: ['/img/application-services/cloudflare-for-saas/step-3-fallback-cname-target.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/dns/records',
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        countsTowardProgress: false,
    },
    {
        id: 'create-test-hostname',
        title: 'Create a Test Custom Hostname',
        description:
            'Create your first custom hostname (your customer\'s vanity domain) to test the setup. First decide how it will be validated (next step): a custom hostname only works once both its hostname and its certificate are validated, either before your customer changes DNS (pre-validation) or after (real-time). Then set the certificate validation method and the minimum TLS version. Enterprise customers can also choose the certificate authority, upload a custom certificate, or enable a wildcard. Do not create a custom hostname that matches your SaaS zone name.',
        estimatedTime: '10 minutes',
        checkpoints: [
            { id: 'hostname-created', label: 'Custom hostname created (e.g., saas.customer.com), not matching your SaaS zone name', completed: false, optional: false },
            { id: 'validation-planned', label: 'Validation timing chosen: pre-validation before the customer changes DNS, or real-time validation after', completed: false, optional: false },
            { id: 'validation-method-selected', label: 'Certificate validation method selected (TXT or Delegated DCV to issue before the DNS change; HTTP to issue after)', completed: false, optional: false },
            { id: 'min-tls-configured', label: 'Minimum TLS version configured (1.2 recommended)', completed: false, optional: false },
            { id: 'enterprise-options', label: 'Enterprise options chosen if needed: certificate authority, custom certificate, or wildcard', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/#1-plan-for-validation',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/create-custom-hostnames/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/',
            'https://developers.cloudflare.com/ssl/reference/certificate-authorities/',
        ],
        images: ['/img/application-services/cloudflare-for-saas/step-4-create-custom-hostname.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/ssl-tls/custom-hostnames',
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        alerts: [
            {
                type: 'info',
                title: 'Orange-to-Orange (O2O)',
                body: 'If your customer also uses Cloudflare for their zone, they can create a **proxied CNAME record** pointing to your CNAME target, enabling O2O. Traffic flows through both zones: customer zone settings apply first, then your SaaS zone settings. O2O requires: (1) zones in different Cloudflare accounts, (2) CNAME-based setup (not apex A records), and (3) an active custom hostname. Pre-validation does not work for O2O hostnames: use real-time validation for them. [Learn more about O2O](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/saas-customers/how-it-works/)',
            },
        ],
    },
    {
        id: 'complete-validation',
        title: 'Complete Hostname and Certificate Validation',
        description:
            'Cloudflare validates two things, each with its own token and its own status. Hostname validation proves your customer owns the hostname and sets Hostname status (API fields ownership_verification and ownership_verification_http). Certificate validation (DCV) lets the certificate authority issue the edge certificate and sets Certificate status (API field ssl.validation_records). For zero downtime, complete both before your customer changes DNS: pre-validate the hostname with a TXT record at _cf-custom-hostname.{hostname} or an HTTP token, and validate the certificate with TXT records at _acme-challenge.{hostname} or with Delegated DCV. Real-time hostname validation and automatic HTTP certificate validation need no extra records, but they only complete after the customer\'s CNAME points to you, which can cause a short outage.',
        estimatedTime: '15-30 minutes',
        checkpoints: [
            { id: 'validation-records-shared', label: 'Validation records sent to the customer (hostname and certificate tokens, as your methods require)', completed: false, optional: false },
            { id: 'hostname-prevalidated', label: 'Hostname pre-validation in place: TXT at _cf-custom-hostname.{hostname}, or HTTP token under /.well-known/cf-custom-hostname-challenge/', completed: false, optional: true },
            { id: 'certificate-txt-added', label: 'Certificate validation in place: TXT records at _acme-challenge.{hostname} (two for wildcard hostnames)', completed: false, optional: true },
            { id: 'delegated-dcv-setup', label: 'Delegated DCV: CNAME _acme-challenge.{hostname} to {hostname}.{value from DCV Delegation for Custom Hostnames}, with no leftover _acme-challenge TXT records', completed: false, optional: true },
            { id: 'statuses-checked', label: 'Hostname status and Certificate status checked: both Active if you pre-validated, otherwise Pending until the DNS change', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/pre-validation/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/realtime-validation/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/issue-and-validate/validate-certificates/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/issue-and-validate/validate-certificates/txt/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/issue-and-validate/validate-certificates/delegated-dcv/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/zero-downtime-migration/',
        ],
        images: ['/img/application-services/cloudflare-for-saas/step-5-custom-hostname-validation-records.png'],
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        alerts: [
            {
                type: 'info',
                title: 'Two Validations, Two Tokens',
                body: 'Hostname validation (`ownership_verification`) and certificate validation (`ssl.validation_records`) use different tokens, and completing one does not complete the other. Wildcard custom hostnames need TXT or Delegated DCV for their certificate: HTTP validation does not work for them.',
            },
            {
                type: 'info',
                title: 'Delegated DCV',
                body: 'Recommended for renewals: your customer adds one CNAME and Cloudflare places the TXT records for every future certificate. Copy the delegation hostname from **DCV Delegation for Custom Hostnames** on the Custom Hostnames page. It is specific to your SaaS zone and changes if you move the zone to another account. Existing `_acme-challenge` TXT records at the customer\'s DNS stop it from working, so remove them first.',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Hostname pre-validation (TXT): should return the ownership_verification value
dig TXT +short _cf-custom-hostname.saas.customer.com

# Certificate validation (TXT): should return the ssl.validation_records values
dig TXT +short _acme-challenge.saas.customer.com

# Delegated DCV: should return the delegation hostname
dig CNAME +short _acme-challenge.saas.customer.com`,
            },
        ],
    },
    {
        id: 'customer-dns-config',
        title: 'Customer DNS Configuration',
        description:
            'Your customer creates a CNAME record at their authoritative DNS that points to your CNAME target (e.g., saas.customer.com → customer1.customers.example.com), or to your fallback origin if you skipped the CNAME target. If you pre-validated, wait until Hostname status and Certificate status are both Active first: traffic then moves without errors. With real-time hostname validation or automatic HTTP certificate validation, validation starts once this record exists, so expect a short window of errors until both statuses are Active. A customer whose DNS provider does not allow a CNAME at the zone apex needs apex proxying (an Enterprise add-on). Traffic then flows: saas.customer.com → customer1.customers.example.com (matches *.customers.example.com) → fallback.example.com → origin server.',
        estimatedTime: '10-15 minutes',
        checkpoints: [
            { id: 'statuses-verified', label: 'Hostname status and Certificate status Active before the DNS change (pre-validation)', completed: false, optional: true },
            { id: 'customer-cname-created', label: 'Customer created a CNAME record to your CNAME target (saas.customer.com → customer1.customers.example.com)', completed: false, optional: false },
            { id: 'statuses-active', label: 'Hostname status and Certificate status are both Active', completed: false, optional: false },
            { id: 'traffic-verified', label: 'HTTPS request to the custom hostname succeeds with a valid certificate', completed: false, optional: false },
            { id: 'cf-ray-header', label: 'Cloudflare cf-ray header present in response', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/#3-have-customer-create-cname-record',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/reference/status-codes/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/apex-proxying/',
            'https://developers.cloudflare.com/fundamentals/reference/http-headers/',
        ],
        phase: 1,
        phaseTitle: 'Test with Dashboard UI',
        alerts: [
            {
                type: 'warning',
                title: 'Timing',
                body: 'If you pre-validated, wait until **Hostname status** and **Certificate status** both show **Active** before your customer changes DNS. Without pre-validation, validation only completes after the change, and visitors can see TLS errors until the certificate is **Active**.',
            },
        ],
        flow: [
            { label: 'Visitor', role: 'visitor' },
            { label: 'saas.customer.com', role: 'custom-hostname', note: "Custom Hostname (customer's vanity domain), CNAME to" },
            { label: 'customer1.customers.example.com', role: 'cname-target', note: 'CNAME Target (matches *.customers.example.com wildcard), resolves to' },
            { label: 'fallback.example.com', role: 'fallback-origin', note: 'Fallback Origin (your proxied DNS record), routes to' },
            { label: 'Origin Server', role: 'origin', note: 'Origin Server (your backend infrastructure)' },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Verify customer CNAME is pointing to your CNAME target (wildcard subdomain)
dig +short CNAME saas.customer.com
# Expected output: customer1.customers.example.com.

# Verify the CNAME target resolves correctly (matches *.customers.example.com)
dig +short customer1.customers.example.com
# Expected output: Cloudflare IP addresses (e.g., 104.21.x.x)

# Check if traffic is flowing through Cloudflare
curl -sI https://saas.customer.com | grep -i "cf-ray"
# Expected output: cf-ray: xxxxxxxx-XXX (shows Cloudflare PoP)

# Check the certificate Cloudflare presents for the custom hostname
echo | openssl s_client -connect saas.customer.com:443 -servername saas.customer.com 2>/dev/null | openssl x509 -noout -subject -issuer -dates
# Expected output: subject CN=saas.customer.com, a public CA issuer, and valid dates`,
            },
        ],
    },

    // Phase 2: Production with CLI, API or Terraform
    {
        id: 'api-authentication',
        title: 'Set Up CLI and API Access',
        description:
            'Set up programmatic access for managing custom hostnames: the cf CLI (preferred for scripts and AI agents), the API with curl or an SDK, or Terraform. Create an API token scoped to your SaaS zone and note your Zone ID. The cf CLI can also sign in through the browser instead of using a token.',
        estimatedTime: '10 minutes',
        checkpoints: [
            { id: 'api-token-created', label: 'Access set up: cf signed in with cf auth login, or an API token with SSL and Certificates Edit (add DNS Edit if Terraform also manages the DNS records)', completed: false, optional: false },
            { id: 'zone-id-noted', label: 'Zone ID retrieved from dashboard overview', completed: false, optional: false },
            { id: 'env-vars-set', label: 'Environment variables set for scripts (CLOUDFLARE_ZONE_ID, plus CLOUDFLARE_API_TOKEN when using a token)', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/api/get-started/create-token/',
            'https://developers.cloudflare.com/fundamentals/api/reference/permissions/',
            'https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/common-api-calls/',
            'https://developers.cloudflare.com/cf/get-started/resources/',
            'https://developers.cloudflare.com/fundamentals/api/reference/sdks/',
        ],
        dashboardLink: 'https://dash.cloudflare.com/profile/api-tokens',
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Install cf and sign in through the browser (or set CLOUDFLARE_API_TOKEN, below)
npm install --global cf
cf auth login

# cf uses CLOUDFLARE_ZONE_ID as the default zone; --zone overrides it (zone ID or domain)
cf custom-hostnames list --zone example.com`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Set up environment variables for API access
export CLOUDFLARE_API_TOKEN="your-api-token-here"
export CLOUDFLARE_ZONE_ID="your-zone-id-here"

# Verify API token permissions
curl -X GET "https://api.cloudflare.com/client/v4/user/tokens/verify" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
    -H "Content-Type: application/json"`,
            },
        ],
    },
    {
        id: 'api-fallback-origin',
        title: 'Create Fallback Origin via API',
        description:
            'Set up the fallback origin programmatically using the Cloudflare API or Terraform. This is the foundation for all custom hostname traffic routing.',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'fallback-api-created', label: 'Fallback origin created via API (PUT /zones/{zone_id}/custom_hostnames/fallback_origin)', completed: false, optional: false },
            { id: 'fallback-terraform-created', label: 'Fallback origin managed with Terraform (cloudflare_custom_hostname_fallback_origin)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/api/custom-hostnames/fallback-origin/methods/update/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/common-api-calls/',
            'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/resources/custom_hostname_fallback_origin',
        ],
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `cf custom-hostnames fallback-origin update --zone example.com --origin fallback.example.com
cf custom-hostnames fallback-origin get --zone example.com`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Set fallback origin via API
curl -X PUT "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames/fallback_origin" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
    -H "Content-Type: application/json" \\
    --data '{"origin":"fallback.example.com"}'

# Get current fallback origin
curl -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames/fallback_origin" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"`,
            },
        ],
    },
    {
        id: 'api-custom-hostnames',
        title: 'Create Custom Hostnames via API',
        description:
            'Create custom hostnames programmatically when customers onboard. The request sets the hostname, the certificate validation method (ssl.method: http, txt, or email), the certificate type, TLS settings such as the minimum version and cipher suites, and optionally a custom origin and custom metadata.',
        estimatedTime: '10-15 minutes',
        checkpoints: [
            { id: 'create-endpoint-tested', label: 'Create custom hostname endpoint tested (POST /zones/{zone_id}/custom_hostnames)', completed: false, optional: false },
            { id: 'list-endpoint-tested', label: 'List custom hostnames endpoint tested (GET /zones/{zone_id}/custom_hostnames)', completed: false, optional: false },
            { id: 'get-endpoint-tested', label: 'Get custom hostname details endpoint tested (GET /zones/{zone_id}/custom_hostnames/{id})', completed: false, optional: false },
            { id: 'delete-endpoint-tested', label: 'Delete custom hostname endpoint tested (DELETE /zones/{zone_id}/custom_hostnames/{id})', completed: false, optional: false },
            { id: 'terraform-resource-tested', label: 'Terraform cloudflare_custom_hostname resource tested', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/api/custom-hostnames/methods/create/',
            'https://developers.cloudflare.com/api/custom-hostnames/methods/list/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/common-api-calls/',
            'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/resources/custom_hostname',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/enforce-mtls/#cipher-suites',
        ],
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Add --dry-run to any command to preview its request without sending it
cf custom-hostnames create --zone example.com --hostname saas.customer.com \\
    --ssl-method txt --ssl-type dv --ssl-settings-min-tls-version 1.2

cf custom-hostnames list --zone example.com
cf custom-hostnames get <HOSTNAME_ID> --zone example.com
cf custom-hostnames delete <HOSTNAME_ID> --zone example.com   # asks for confirmation`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Create a custom hostname
# ssl.method is the certificate validation method (http, txt or email).
# Hostname validation tokens come back separately, in ownership_verification.
curl -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
    -H "Content-Type: application/json" \\
    --data '{
        "hostname": "saas.customer.com",
        "ssl": {
            "method": "txt",
            "type": "dv",
            "settings": {
                "min_tls_version": "1.2"
            }
        }
    }'

# List all custom hostnames
curl -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"

# Get specific custom hostname details
curl -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames/{hostname_id}" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"`,
            },
        ],
    },
    {
        id: 'retrieve-validation',
        title: 'Retrieve Validation Records',
        description:
            'The create response, and any later GET request, returns both sets of validation records to send to your customer: ownership_verification (TXT record) and ownership_verification_http (HTTP token) for hostname validation, and ssl.validation_records for certificate validation. Certificate tokens expire and can change between certificate orders, so fetch fresh ones if your customer takes a while, and before each renewal unless you use Delegated DCV.',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'validation-records-retrieved', label: 'Hostname validation records retrieved (ownership_verification, ownership_verification_http)', completed: false, optional: false },
            { id: 'dcv-records-retrieved', label: 'Certificate validation records retrieved (ssl.validation_records)', completed: false, optional: false },
            { id: 'customer-notification-automated', label: 'Customer notification process automated with validation details', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/hostname-validation/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/issue-and-validate/validate-certificates/txt/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/reference/token-validity-periods/',
            'https://developers.cloudflare.com/api/custom-hostnames/methods/get/',
        ],
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `cf custom-hostnames list --zone example.com --hostname saas.customer.com \\
  | jq '.[0] | {
      hostname_status: .status,
      ownership_verification,
      ownership_verification_http,
      certificate_status: .ssl.status,
      certificate_validation_records: .ssl.validation_records
    }'`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Both statuses and both sets of validation records for one hostname
curl -s "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames?hostname=saas.customer.com" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
  | jq '.result[0] | {
      hostname_status: .status,
      ownership_verification,
      ownership_verification_http,
      certificate_status: .ssl.status,
      certificate_validation_records: .ssl.validation_records
    }'`,
            },
        ],
    },
    {
        id: 'custom-origins',
        title: 'Configure Custom Origins (Optional)',
        description:
            'Route specific custom hostnames to a different origin than the fallback origin, for example premium customers to dedicated infrastructure. Each custom origin must be a hostname with a proxied A, AAAA, or CNAME record in your zone: IP addresses and wildcard records are not supported. Custom origins are available on all plans. A Worker route that matches the request takes precedence over the custom origin.',
        estimatedTime: '10 minutes',
        checkpoints: [
            { id: 'custom-origin-dns-created', label: 'Proxied DNS record created for custom origin (e.g., premium-origin.example.com)', completed: false, optional: true },
            { id: 'custom-origin-assigned', label: 'Custom origin assigned to hostname via API (custom_origin_server field)', completed: false, optional: true },
            { id: 'traffic-routing-verified', label: 'Traffic routing to custom origin verified', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/custom-origin/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/reference/connection-details/',
        ],
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        countsTowardProgress: false,
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `cf custom-hostnames create --zone example.com --hostname premium.customer.com \\
    --ssl-method txt --ssl-type dv --custom-origin-server premium-origin.example.com`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Create custom hostname with custom origin
curl -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
    -H "Content-Type: application/json" \\
    --data '{
        "hostname": "premium.customer.com",
        "ssl": {
            "method": "txt",
            "type": "dv"
        },
        "custom_origin_server": "premium-origin.example.com"
    }'`,
            },
        ],
    },
    {
        id: 'custom-metadata',
        title: 'Configure Custom Metadata (Optional, Enterprise)',
        description:
            'Custom metadata is per-hostname JSON that Cloudflare Workers read as request.cf.hostMetadata and rule expressions read as cf.hostname.metadata. Use it for per-customer URL rewriting, custom headers, or security tiers. It is a paid Enterprise add-on that your account team enables; skip this step if you do not have it.',
        estimatedTime: '15-30 minutes',
        checkpoints: [
            { id: 'metadata-schema-designed', label: 'Custom metadata JSON schema designed (use flat structure, snake_case keys)', completed: false, optional: true },
            { id: 'metadata-added-via-api', label: 'Custom metadata added to hostname via PATCH API (custom_metadata field)', completed: false, optional: true },
            { id: 'worker-or-rules-configured', label: 'Cloudflare Worker or WAF rules configured to use metadata', completed: false, optional: true },
            { id: 'security-tags-implemented', label: 'Security tagging system implemented (e.g., low/medium/high for WAF rules)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/custom-metadata/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/waf-for-saas/',
            'https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/cf.hostname.metadata/',
            'https://developers.cloudflare.com/api/custom-hostnames/methods/edit/',
        ],
        phase: 2,
        phaseTitle: 'Production with CLI, API or Terraform',
        countsTowardProgress: false,
        alerts: [
            {
                type: 'info',
                title: 'Custom Metadata Best Practices',
                body: 'Use a flat JSON structure with snake_case keys. Keep schema consistent across all hostnames. Define fallback behavior in Workers for missing metadata. Changes propagate within 30 seconds.',
            },
        ],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `cf custom-hostnames edit <HOSTNAME_ID> --zone example.com \\
    --body '{"custom_metadata":{"customer_id":"12345","security_tag":"high"}}'`,
            },
            {
                title: 'With curl',
                language: 'bash',
                code: `# Add custom metadata to an existing custom hostname
curl -X PATCH "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames/$CUSTOM_HOSTNAME_ID" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
    -H "Content-Type: application/json" \\
    --data '{
        "custom_metadata": {
            "customer_id": "12345",
            "plan_tier": "premium",
            "security_tag": "high",
            "redirect_to_https": true
        }
    }'

# Access metadata in Cloudflare Workers:
# const customerId = request.cf.hostMetadata.customer_id;

# Access metadata in WAF rule expressions:
# lookup_json_string(cf.hostname.metadata, "security_tag") eq "high"`,
            },
        ],
    },

    // Phase 3: Verification & Production Readiness
    {
        id: 'verify-hostnames',
        title: 'Verify Custom Hostname Status',
        description:
            'Confirm your custom hostnames are active and serving traffic correctly. Verify via dashboard, API, and actual traffic tests.',
        estimatedTime: '15 minutes',
        checkpoints: [
            { id: 'dashboard-status-active', label: 'Hostname status shows Active in dashboard', completed: false, optional: false },
            { id: 'ssl-status-active', label: 'Certificate status shows Active', completed: false, optional: false },
            { id: 'api-status-verified', label: 'Status verified via API (GET /zones/{zone_id}/custom_hostnames?hostname=...)', completed: false, optional: false },
            { id: 'https-test-passed', label: 'HTTPS connectivity test passed (curl -I https://saas.customer.com)', completed: false, optional: false },
            { id: 'cf-ray-present', label: 'Cloudflare headers present (cf-ray header in response)', completed: false, optional: false },
            { id: 'ssl-cert-verified', label: 'SSL certificate chain verified (openssl s_client test)', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/reference/status-codes/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/reference/troubleshooting/',
        ],
        phase: 3,
        phaseTitle: 'Verification & Production Readiness',
        alerts: [
            {
                type: 'info',
                title: 'Verification',
                body: 'A successful custom hostname setup will show the `cf-ray` header in HTTP responses. Use `curl -I https://saas.customer.com` to verify traffic is flowing through Cloudflare.',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Verify custom hostname is working
curl -I https://saas.customer.com

# Check for cf-ray header (confirms traffic through Cloudflare)
curl -sI https://saas.customer.com | grep -i "cf-ray"

# Verify SSL certificate
echo | openssl s_client -connect saas.customer.com:443 -servername saas.customer.com 2>/dev/null | openssl x509 -noout -issuer -dates

# Check hostname status via API
curl -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/custom_hostnames?hostname=saas.customer.com" \\
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"`,
            },
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Hostname status and certificate status
cf custom-hostnames list --zone example.com --hostname saas.customer.com \\
  | jq '.[0] | {status, ssl_status: .ssl.status}'`,
            },
        ],
    },
    {
        id: 'production-automation',
        title: 'Production Automation & Monitoring',
        description:
            'Set up production automation for custom hostname lifecycle management. Implement monitoring for hostname status, certificate expiration, and traffic patterns. The Terraform templates below use Cloudflare provider v5.',
        estimatedTime: '1-2 hours',
        checkpoints: [
            { id: 'onboarding-automated', label: 'Customer onboarding workflow automated (create hostname, send validation)', completed: false, optional: false },
            { id: 'offboarding-automated', label: 'Customer offboarding workflow automated (delete hostname)', completed: false, optional: false },
            { id: 'status-monitoring', label: 'Hostname status monitoring implemented', completed: false, optional: true },
            { id: 'cert-expiry-alerts', label: 'Certificate expiration alerts configured', completed: false, optional: true },
            { id: 'analytics-integrated', label: 'Per-hostname analytics integrated (GraphQL API clientRequestHTTPHost)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/hostname-analytics/',
            'https://developers.cloudflare.com/analytics/graphql-api/tutorials/end-customer-analytics/',
            'https://developers.cloudflare.com/terraform/',
            'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration',
            'https://developers.cloudflare.com/logs/logpush/',
        ],
        terraformFiles: [
            { name: 'main.tf', description: 'Provider config (v5) and zone data source', path: '/terraform/cloudflare-for-saas/main.tf' },
            { name: 'variables.tf', description: 'Input variables for zone, fallback origin, hostnames', path: '/terraform/cloudflare-for-saas/variables.tf' },
            { name: 'outputs.tf', description: 'Hostname IDs, statuses and both sets of validation records', path: '/terraform/cloudflare-for-saas/outputs.tf' },
            { name: 'fallback-origin.tf', description: 'Fallback origin and CNAME target DNS records', path: '/terraform/cloudflare-for-saas/fallback-origin.tf' },
            { name: 'custom-hostnames.tf', description: 'Custom hostname resources with SSL settings', path: '/terraform/cloudflare-for-saas/custom-hostnames.tf' },
            { name: 'terraform.tfvars.example', description: 'Example variables file', path: '/terraform/cloudflare-for-saas/terraform.tfvars.example' },
        ],
        phase: 3,
        phaseTitle: 'Verification & Production Readiness',
    },
    {
        id: 'security-features',
        title: 'Enable Additional Features',
        description:
            "Apply additional security to your custom hostnames. On every plan, custom hostname traffic goes through your SaaS zone's WAF and rate limiting rules. WAF for SaaS, which applies different rulesets to different hostnames through custom metadata, needs an Enterprise plan.",
        estimatedTime: '30 minutes - 1 hour',
        checkpoints: [
            { id: 'waf-configured', label: 'WAF rules reviewed for custom hostname traffic (per-hostname rulesets with WAF for SaaS on Enterprise)', completed: false, optional: true },
            { id: 'rate-limiting-configured', label: 'Rate limiting rules applied', completed: false, optional: true },
            { id: 'custom-metadata-configured', label: 'Custom metadata configured for per-hostname settings (Enterprise)', completed: false, optional: true },
            { id: 'access-policies-configured', label: 'Cloudflare Access policies configured (if applicable)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/waf-for-saas/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/domain-support/custom-metadata/',
            'https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/security/secure-with-access/',
        ],
        phase: 3,
        phaseTitle: 'Verification & Production Readiness',
    },
];
