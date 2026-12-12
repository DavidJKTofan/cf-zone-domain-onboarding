// src/guides/application-services/zero-downtime-migration.ts

import type { GuideStep } from '../../types';

/**
 * Migration steps for zero-downtime Cloudflare domain migration
 * using Partial (CNAME) Setup transitioning to Full Setup.
 *
 * Everything about a step (alerts, commands, images, Terraform files) lives here and
 * feeds the HTML UI, JSON API, Markdown and MCP server. See AGENTS.md.
 * Saved browser progress is keyed by array position: if you reorder steps or
 * checkpoints, bump this guide's entry in STATE_VERSIONS in public/js/guide.js.
 */
export const ZERO_DOWNTIME_MIGRATION_STEPS: GuideStep[] = [
    {
        id: 'preparation',
        title: 'Migration Preparation & Rollback Strategy',
        description:
            'Before starting the migration, prepare your rollback strategy, back up your DNS records, plan monitoring, and communicate with stakeholders. Keep your current DNS provider and its zone intact for 7-14 days after cutover, so you can roll back by restoring the original nameservers at your registrar. For multi-zone migrations, use a crawl/walk/run approach: start with test domains, then low-risk domains, then critical domains.',
        estimatedTime: '30 minutes - 2 hours',
        checkpoints: [
            { id: 'zone-inventory', label: 'Zone inventory documented (owner, registrar, expiry, criticality, migration status)', completed: false, optional: true },
            { id: 'dns-backup-created', label: 'All DNS records exported and backed up from current provider (BIND format)', completed: false, optional: false },
            { id: 'rollback-plan', label: 'Rollback procedure documented (revert nameservers to original)', completed: false, optional: false },
            { id: 'grace-period-planned', label: 'Grace period scheduled (keep legacy DNS active 7-14 days post-migration)', completed: false, optional: false },
            { id: 'monitoring-strategy', label: 'Monitoring strategy defined (uptime, DNS, SSL, application health)', completed: false, optional: false },
            { id: 'cf-notifications-planned', label: 'Cloudflare notifications planned (Origin Error Rate, Passive Origin Monitoring) and Health Checks considered', completed: false, optional: true },
            { id: 'stakeholders-notified', label: 'Stakeholders notified of migration timeline and maintenance window', completed: false, optional: false },
            { id: 'decommission-plan', label: 'Legacy DNS decommission plan created (timeline, backup retention)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/performance/minimize-downtime/',
            'https://developers.cloudflare.com/notifications/get-started/',
            'https://developers.cloudflare.com/health-checks/',
            'https://developers.cloudflare.com/terraform/tutorial/revert-configuration/',
            'https://developers.cloudflare.com/cf/get-started/resources/',
        ],
        phase: 0,
        phaseTitle: 'Preparation',
        commands: [
            {
                title: 'Optional: set up the cf CLI',
                language: 'bash',
                code: `# Manage Cloudflare from the command line (AI agents can run the same commands)
npm install --global cf
cf auth login        # opens a browser; for scripts and CI, export CLOUDFLARE_API_TOKEN instead
cf zones list        # confirm access

# Find the command for any task, and inspect it before running it
cf cli search "export DNS records"
cf schema dns records export`,
            },
        ],
    },
    {
        id: 'add-zone',
        title: 'Add Zone to Cloudflare',
        description:
            'Add your domain to Cloudflare and select a Business or Enterprise plan, which Partial (CNAME) Setup requires. Partial Setup lets you configure and test Cloudflare while your current DNS provider stays authoritative. It is not available for domains registered with Cloudflare Registrar. Until the zone is activated it shows as Pending: a pending zone on a paid plan stays pending until you activate or remove it (Free-plan pending zones, and zones left without a plan, are deleted after 28 days). Do not send production traffic through a pending zone.',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'zone-added', label: 'Domain added to Cloudflare account', completed: false, optional: false },
            { id: 'plan-selected', label: 'Business or Enterprise plan selected (required for Partial Setup)', completed: false, optional: false },
            { id: 'registrar-checked', label: 'Domain is not registered with Cloudflare Registrar (Partial Setup is not supported there)', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/account/create-account/',
            'https://developers.cloudflare.com/fundamentals/manage-domains/add-site/',
            'https://developers.cloudflare.com/dns/zone-setups/partial-setup/',
            'https://developers.cloudflare.com/dns/zone-setups/reference/domain-status/',
        ],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Add the zone to your account, then select the Business or Enterprise plan in the dashboard
cf zones create --name yourdomain.com --account-id <ACCOUNT_ID>

# Check its status, setup type and plan
cf zones list --name yourdomain.com | jq '.[0] | {id, status, type, plan: .plan.name}'`,
            },
        ],
        images: ['/img/application-services/step-1-add-zone.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/add-site',
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
    },
    {
        id: 'convert-partial',
        title: 'Convert to Partial (CNAME) Setup',
        description:
            'On the zone Overview page, select Convert to CNAME DNS Setup. This lets you test before changing nameservers: live traffic keeps flowing through your current DNS provider. Save the Verification TXT Record that Cloudflare shows (you can find it again on the DNS Records page). If you create zones through the API, you can create the zone with type "partial" directly instead of converting it.',
        estimatedTime: '5 minutes',
        checkpoints: [
            { id: 'zone-converted', label: 'Zone converted to Partial Setup', completed: false, optional: false },
            { id: 'txt-record-noted', label: 'Verification TXT record details saved', completed: false, optional: false },
        ],
        documentation: ['https://developers.cloudflare.com/dns/zone-setups/partial-setup/setup/#1-convert-your-zone-and-review-dns-records'],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Changing the zone type through the API needs Enterprise, or must be enabled on the zone
cf zones edit --zone yourdomain.com --type partial

# The response includes verification_key: the value of the cloudflare-verify TXT record`,
            },
        ],
        images: ['/img/application-services/step-2-convert-partial.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone',
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
        alerts: [
            {
                type: 'info',
                title: 'Zero Downtime',
                body: 'Converting to Partial (CNAME) Setup does **not** affect your live traffic. Your domain keeps resolving through your current DNS provider while you configure and test Cloudflare. Traffic only reaches Cloudflare for hostnames you explicitly point at it: your own hosts-file overrides during testing, and later the nameserver change.',
            },
        ],
    },
    {
        id: 'verify-ownership',
        title: 'Verify Domain Ownership',
        description:
            'Add the Verification TXT Record (cloudflare-verify) at your authoritative DNS provider to prove domain ownership. If your provider appends the domain name automatically, enter only cloudflare-verify as the record name. Cloudflare checks the record, activates the zone, and sends a confirmation email; this can take a few hours. Keep the record in place for as long as the zone uses Partial Setup.',
        estimatedTime: '5-10 minutes (verification can take a few hours)',
        checkpoints: [
            { id: 'txt-added', label: 'Verification TXT record added at authoritative DNS', completed: false, optional: false },
            { id: 'verification-confirmed', label: 'Zone status is Active (confirmation email received)', completed: false, optional: false },
            { id: 'zone-hold-enabled', label: 'Zone hold enabled so no other Cloudflare account can add this domain (Enterprise, on by default)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/zone-setups/partial-setup/setup/#2-verify-ownership-for-your-domain',
            'https://developers.cloudflare.com/dns/zone-setups/reference/domain-status/',
            'https://developers.cloudflare.com/fundamentals/account/account-security/zone-holds/',
        ],
        images: ['/img/application-services/step-3-verify-ownership.png'],
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
        commands: [
            {
                language: 'bash',
                code: `# Verify the TXT record is served by your authoritative DNS provider
dig TXT +short cloudflare-verify.yourdomain.com

# Expected output: the verification token provided by Cloudflare
# Example: "723047471-2..."`,
            },
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Zone status: "active" once Cloudflare has verified the TXT record
cf zones list --name yourdomain.com | jq -r '.[0].status'`,
            },
        ],
    },
    {
        id: 'configure-ssl',
        title: 'Prepare SSL/TLS Certificates',
        description:
            "Get an edge certificate Active for every hostname before you proxy it. Plan ahead for the conversion to Full Setup, which replaces a Partial zone's per-hostname Universal SSL certificates with one wildcard Universal certificate. To avoid a certificate gap, Cloudflare recommends an Advanced Certificate (Advanced Certificate Manager add-on, ideally with Delegated DCV; TXT DCV also works) or an uploaded custom certificate (Business and Enterprise). Universal SSL alone also works, with three limits: you must update nameservers within 72 hours of converting, the new certificate takes 15 minutes to 24 hours to issue, and it then only covers the apex and first-level subdomains. For the connection to your origin, use Full (strict), or Automatic SSL/TLS where available.",
        estimatedTime: '10-15 minutes',
        checkpoints: [
            { id: 'ssl-mode-selected', label: 'SSL/TLS encryption mode set to Full (strict), or Automatic SSL/TLS', completed: false, optional: false },
            { id: 'cert-ordered', label: 'Edge certificate chosen: Advanced or custom certificate (recommended), or Universal SSL with the 72-hour limit accepted', completed: false, optional: false },
            { id: 'txt-validation-added', label: 'DCV records (Delegated DCV CNAME or TXT) added at authoritative DNS (not needed for uploaded custom certificates)', completed: false, optional: false },
            { id: 'deep-subdomains-covered', label: 'Hostnames deeper than one level (e.g., a.b.example.com) covered by an Advanced or custom certificate', completed: false, optional: true },
            { id: 'cert-active', label: 'Certificate status is Active', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/zone-setups/conversions/convert-partial-to-full/#1-prepare-cloudflare-ssltls',
            'https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/manage-certificates/',
            'https://developers.cloudflare.com/ssl/edge-certificates/changing-dcv-method/methods/delegated-dcv/',
            'https://developers.cloudflare.com/ssl/edge-certificates/changing-dcv-method/methods/txt/',
            'https://developers.cloudflare.com/ssl/edge-certificates/custom-certificates/uploading/',
            'https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/enable-universal-ssl/',
            'https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/',
            'https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/',
        ],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# SSL/TLS encryption mode: Full (strict)
cf zones settings edit ssl --zone yourdomain.com --body '{"value":"strict"}'

# Order an advanced certificate (Advanced Certificate Manager); hosts must include the apex
cf ssl certificate-packs create --zone yourdomain.com --type advanced \\
    --hosts yourdomain.com --hosts www.yourdomain.com \\
    --validation-method txt --validity-days 90 --certificate-authority google

# Certificate status: wait for "active"
cf ssl certificate-packs list --zone yourdomain.com | jq '.[] | {hosts, status}'`,
            },
        ],
        images: ['/img/application-services/step-4-configure-ssl.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/ssl-tls/edge-certificates',
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
    },
    {
        id: 'configure-dns',
        title: 'Create DNS Records and Configuration',
        description:
            'Create the DNS records you want to test, set to Proxied so you can test them through Cloudflare. In the dashboard, a Partial Setup zone only accepts A, AAAA, and CNAME records (the types that can be proxied). Other record types (MX, TXT for SPF/DKIM/DMARC, SRV, CAA, and others) are added when you convert to Full Setup, or you can create them now through the API or Terraform to shorten that step. Then apply your configuration (WAF, Rules, caching) to these hostnames. Leave the records at your current DNS provider unchanged: visitors keep reaching your origin directly.',
        estimatedTime: '20-60 minutes',
        checkpoints: [
            { id: 'dns-imported', label: 'DNS records created in Cloudflare', completed: false, optional: false },
            { id: 'other-records-staged', label: 'MX, TXT, SRV, and other records pre-created through the API or Terraform', completed: false, optional: true },
            { id: 'waf-configured', label: 'WAF rules configured', completed: false, optional: true },
            { id: 'rules-configured', label: 'Rules configured', completed: false, optional: true },
            { id: 'cache-configured', label: 'Cache configuration reviewed', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/',
            'https://developers.cloudflare.com/dns/manage-dns-records/how-to/import-and-export/',
            'https://developers.cloudflare.com/dns/zone-setups/partial-setup/setup/#other-record-types',
            'https://developers.cloudflare.com/dns/proxy-status/',
            'https://developers.cloudflare.com/waf/',
            'https://developers.cloudflare.com/cache/',
            'https://developers.cloudflare.com/rules/',
        ],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Preview the request (a dry run needs the zone ID and no credentials), then create the record
cf dns records create --zone <ZONE_ID> --body '{"type":"A","name":"www","content":"192.0.2.1","proxied":true}' --dry-run
cf dns records create --zone yourdomain.com --body '{"type":"A","name":"www","content":"192.0.2.1","proxied":true}'

# Review what the zone contains
cf dns records list --zone yourdomain.com`,
            },
        ],
        images: ['/img/application-services/step-5-configure-dns.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/dns/records',
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
    },
    {
        id: 'protect-origin',
        title: 'Protect Your Origin Server',
        description:
            'Make sure your origin accepts traffic from Cloudflare, then plan to lock it down so it only accepts traffic that passed through your zone. Allowing Cloudflare IP ranges is necessary but not sufficient: the ranges are shared by all Cloudflare customers, so anyone who learns your origin IP can reach it through their own Cloudflare zone with no WAF in the way. Add origin authentication: zone-level or per-hostname Authenticated Origin Pulls with your own client certificate (the global AOP certificate is shared across accounts), or Cloudflare Tunnel, which needs no inbound ports at all. Roll out AOP with optional client-certificate verification first, then require it.',
        estimatedTime: '10-15 minutes',
        checkpoints: [
            { id: 'cf-ips-allowlisted', label: 'Cloudflare IP ranges allowed at the origin firewall (not blocked or rate-limited)', completed: false, optional: false },
            { id: 'authenticated-origin-pulls', label: 'Origin authentication planned: zone-level or per-hostname AOP with your own certificate (not global AOP)', completed: false, optional: true },
            { id: 'cloudflare-tunnel', label: 'Cloudflare Tunnel evaluated (outbound-only, no public origin IP)', completed: false, optional: true },
            { id: 'origin-leaks-audited', label: 'Origin IP exposure reviewed (DNS-only records, MX/SPF, mail on the same server, hosting provider default hostname, IPv6)', completed: false, optional: true },
            { id: 'origin-host-validation', label: 'Origin rejects requests with an unknown Host header or SNI', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/',
            'https://developers.cloudflare.com/fundamentals/concepts/cloudflare-ip-addresses/',
            'https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/',
            'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/',
            'https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/',
        ],
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
    },
    {
        id: 'local-testing',
        title: 'Test via /etc/hosts Override',
        description:
            'Test your Cloudflare configuration from your own machine before any public DNS change. Look up the Cloudflare anycast IPs for a proxied hostname (for example, www.example.com.cdn.cloudflare.net), then point the hostname at them in your hosts file, or use curl --resolve for a single request. This only works once the zone is Active (TXT verification completed) and the record is proxied in Cloudflare.',
        estimatedTime: '15-30 minutes',
        checkpoints: [
            { id: 'zone-active-verified', label: 'Zone status is Active (TXT verification completed)', completed: false, optional: false },
            { id: 'cf-ips-retrieved', label: 'Cloudflare anycast IPs retrieved (dig +short www.example.com.cdn.cloudflare.net)', completed: false, optional: false },
            { id: 'hosts-updated', label: '/etc/hosts updated with Cloudflare IPs (or curl --resolve used)', completed: false, optional: false },
            { id: 'ssl-validated', label: 'SSL/TLS certificate validated locally (check certificate chain)', completed: false, optional: false },
            { id: 'cache-tested', label: 'Cache behavior tested (cf-cache-status header)', completed: false, optional: true },
            { id: 'rules-tested', label: 'WAF, Rules, and redirects validated', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/concepts/how-cloudflare-works/',
            'https://developers.cloudflare.com/cache/concepts/cache-responses/',
            'https://developers.cloudflare.com/ssl/reference/certificate-statuses/',
            'https://developers.cloudflare.com/dns/zone-setups/reference/domain-status/',
        ],
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
        alerts: [
            {
                type: 'warning',
                title: 'Prerequisites',
                body: 'The zone must be Active (TXT verification from *Verify Domain Ownership* completed) and the record must be proxied (orange cloud) in Cloudflare. Otherwise the `.cdn.cloudflare.net` lookup will not return Cloudflare anycast IPs.',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Important: the DNS record must exist in your Cloudflare zone for this to work
# Retrieve Cloudflare anycast IPs for your proxied hostname
dig +short www.yourdomain.com.cdn.cloudflare.net

# The .cdn.cloudflare.net name only returns IPs if:
# 1. Zone is Active (TXT verification completed)
# 2. DNS record exists in Cloudflare
# 3. Record has proxy enabled (orange cloud)

# Option A: test a single request without editing any files
curl -svo /dev/null --resolve www.yourdomain.com:443:104.21.XX.XXX https://www.yourdomain.com/
# Check the certificate issuer and the cf-ray / cf-cache-status headers in the output

# Option B: add to /etc/hosts (macOS/Linux) to test in a browser
104.21.XX.XXX yourdomain.com
104.21.XX.XXX www.yourdomain.com

# Windows: C:\\Windows\\System32\\drivers\\etc\\hosts`,
            },
        ],
    },
    {
        id: 'iterate-config',
        title: 'Iterate Configuration Until Satisfied',
        description:
            'Refine DNS records, SSL settings, WAF rules, caching policies, and other configurations based on local testing results. Repeat testing until ready. When you are done, remove the test entries from your hosts file so your machine sees real DNS during the cutover.',
        estimatedTime: '30 minutes - 2 hours',
        checkpoints: [
            { id: 'config-refined', label: 'Configuration adjusted based on test results', completed: false, optional: false },
            { id: 'all-tests-passed', label: 'All functionality validated in test environment', completed: false, optional: false },
            { id: 'hosts-cleanup', label: '/etc/hosts test entries removed', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/fundamentals/performance/minimize-downtime/',
            'https://developers.cloudflare.com/resources/?filter-pcx_content_type=learning-path&filter-pcx_content_type=tutorial&filter-pcx_content_type=video',
        ],
        images: ['/img/application-services/step-8-iterate-config.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/security/settings',
        phase: 1,
        phaseTitle: 'Partial Setup (Testing)',
    },
    {
        id: 'handle-dnssec',
        title: 'Handle DNSSEC Before Converting',
        description:
            'Check whether DNSSEC is active for your domain (a DS record at your registrar). If it is, handle it before converting: Cloudflare recommends turning DNSSEC off at least 24 hours before converting to Full Setup. Remove the DS record at your registrar first, wait until it has expired from resolver caches (at least its TTL, often 24-48 hours), then turn off signing at your current DNS provider. Advanced alternative with no DNSSEC gap: multi-signer DNSSEC, which requires your current provider to support DNSKEY records at the zone apex and is set up after converting, before updating nameservers. If DNSSEC is not active, continue to the next step.',
        estimatedTime: '5 minutes (or 24-48 hours if waiting for DS TTL)',
        checkpoints: [
            { id: 'dnssec-status-checked', label: 'DNSSEC status checked (DS record at registrar)', completed: false, optional: false },
            { id: 'dnssec-disabled', label: 'DS record removed at registrar (if not using multi-signer)', completed: false, optional: true },
            { id: 'ds-ttl-expired', label: 'Waited for the old DS record TTL to expire (typically 24-48h) before converting', completed: false, optional: true },
            { id: 'old-signing-disabled', label: 'Signing turned off at current DNS provider, only after the DS TTL expired', completed: false, optional: true },
            { id: 'multisigner-setup', label: 'Multi-signer DNSSEC chosen instead (set up after converting, before the nameserver change)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/zone-setups/conversions/convert-partial-to-full/#2-update-settings-in-authoritative-dns',
            'https://developers.cloudflare.com/dns/dnssec/',
            'https://developers.cloudflare.com/dns/dnssec/dnssec-active-migration/',
            'https://developers.cloudflare.com/dns/dnssec/multi-signer-dnssec/',
        ],
        phase: 2,
        phaseTitle: 'Full Setup Migration (Live)',
        alerts: [
            {
                type: 'warning',
                title: 'DNSSEC Warning',
                body: 'If a DS record for your domain is published at your registrar, handle DNSSEC **before converting**. Remove the DS record at the registrar first and wait at least 24 hours (or the DS record\'s TTL, if longer) before converting. Only then turn off signing at your current provider: turning off signing while the DS record is still published makes validating resolvers return SERVFAIL for your domain. To keep DNSSEC active throughout, use [multi-signer DNSSEC](https://developers.cloudflare.com/dns/dnssec/dnssec-active-migration/) instead (advanced).',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Is DNSSEC active? Look for a DS record in the parent zone
dig DS yourdomain.com +noall +answer

# No output     = no DS record, DNSSEC is not active (continue to the next step)
# DS record(s)  = DNSSEC is active; the second column is the TTL in seconds
# After removing the DS at your registrar, wait at least that TTL (and 24 hours)
# before converting, then re-run this command to confirm it is gone`,
            },
        ],
    },
    {
        id: 'lower-ttl',
        title: 'Lower TTL at Current DNS Provider',
        description:
            'Lower the TTL of your DNS records at your current provider (including the NS records at your zone apex, if your provider allows it), then wait for the previous TTL to pass. Shorter TTLs make resolvers pick up the new answers sooner after cutover. You can do this while you wait for the DNSSEC change. The NS records in the parent zone (for example, .com) that delegate your domain have a TTL set by the registry (often 24-48 hours) that you cannot change, so some resolvers will keep using your old nameservers for a while after the switch.',
        estimatedTime: '5-10 minutes + wait time for TTL to expire',
        checkpoints: [
            { id: 'ttl-lowered', label: 'TTL values reduced at current provider (for example, 150-300 seconds)', completed: false, optional: false },
            { id: 'ttl-propagated', label: 'Waited for previous TTL period to expire', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/',
            'https://www.cloudflare.com/learning/cdn/glossary/time-to-live-ttl/',
        ],
        phase: 2,
        phaseTitle: 'Full Setup Migration (Live)',
    },
    {
        id: 'convert-full',
        title: 'Convert to Full Setup',
        description:
            'On the DNS Settings page, select Convert to Primary DNS. Converting does not change who answers DNS for your domain: your current provider stays authoritative until you update nameservers in the next step, and hostnames that are already proxied keep working. Then add the record types that were not available during Partial Setup (MX, TXT for SPF/DKIM/DMARC and domain verification, SRV, CAA, and others) and compare everything against your DNS backup. If you chose multi-signer DNSSEC, set it up now, before updating nameservers.',
        estimatedTime: '10-30 minutes',
        checkpoints: [
            { id: 'zone-converted-full', label: 'Zone converted to Full Setup (Convert to Primary DNS)', completed: false, optional: false },
            { id: 'nameservers-noted', label: 'Assigned Cloudflare nameservers noted (two NS records)', completed: false, optional: false },
            { id: 'remaining-records-added', label: 'MX, TXT, SRV, CAA, and other records added and checked against your DNS backup', completed: false, optional: false },
            { id: 'no-cdn-cname-imported', label: 'No CNAME records pointing to *.cdn.cloudflare.net imported', completed: false, optional: true },
            { id: 'records-unproxied', label: 'DNS records set to DNS-only (gray cloud) for the cutover (recommended)', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/zone-setups/conversions/convert-partial-to-full/',
            'https://developers.cloudflare.com/dns/zone-setups/full-setup/',
            'https://developers.cloudflare.com/fundamentals/performance/minimize-downtime/',
            'https://developers.cloudflare.com/dns/proxy-status/',
        ],
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Changing the zone type through the API needs Enterprise, or must be enabled on the zone
cf zones edit --zone yourdomain.com --type full

# The two nameservers assigned to the zone
cf zones list --name yourdomain.com | jq -r '.[0].name_servers[]'

# Export Cloudflare's records (BIND format) to compare with your backup
cf dns records export --zone yourdomain.com > cloudflare-records.txt`,
            },
        ],
        images: ['/img/application-services/step-10-convert-full.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/dns/settings',
        phase: 2,
        phaseTitle: 'Full Setup Migration (Live)',
        alerts: [
            {
                type: 'warning',
                title: 'Timing',
                body: 'Converting replaces the per-hostname Universal SSL certificates with a single wildcard Universal certificate. If no Advanced or custom certificate covers your hostnames, update nameservers **within 72 hours** of converting. Finish the DNSSEC and TTL waits before you convert, not after.',
            },
            {
                type: 'info',
                title: 'Best Practice',
                body: 'Set your DNS records to **DNS-only (gray cloud)** for the cutover, so the domain keeps working exactly as before while DNS moves to Cloudflare. Enable the proxy in *Enable Proxied (Orange Cloud) Status* once the zone and your edge certificate are Active. If you import your old provider\'s zone file, skip any CNAME records that point to `*.cdn.cloudflare.net`.',
            },
        ],
    },
    {
        id: 'change-nameservers',
        title: 'Update Nameservers at Registrar',
        description:
            "At your registrar, replace the existing nameservers with the two Cloudflare nameservers assigned to your zone, copied exactly. Remove the old ones: if another provider's nameserver is still listed, the zone will not activate (unless you use multi-provider DNS). The registrar update can take up to 24 hours, and some resolvers keep using the old nameservers until the parent zone's NS TTL expires; because both providers serve the same records, visitors are not affected. When Cloudflare detects the change, the zone becomes Active and you receive an email.",
        estimatedTime: '5-10 minutes + propagation time (up to 24-48 hours)',
        checkpoints: [
            { id: 'dns-records-verified', label: 'All DNS records verified and in place', completed: false, optional: false },
            { id: 'nameservers-updated', label: 'Existing nameservers replaced with the two Cloudflare nameservers at the registrar (copied exactly)', completed: false, optional: false },
            { id: 'dns-cache-flushed', label: 'DNS cache flushed (dns.google/cache, one.one.one.one/purge-cache)', completed: false, optional: true },
            { id: 'dns-propagated', label: 'Delegation confirmed (dig ns, dig +trace)', completed: false, optional: false },
            { id: 'zone-active', label: 'Zone status is Active in Cloudflare (activation email received)', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/nameservers/update-nameservers/',
            'https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/',
            'https://developers.cloudflare.com/dns/zone-setups/reference/domain-status/',
        ],
        phase: 2,
        phaseTitle: 'Full Setup Migration (Live)',
        alerts: [
            {
                type: 'warning',
                title: 'Traffic Impact',
                body: 'Changing nameservers at your registrar moves DNS for your **whole domain** to Cloudflare, so check every record first. **Replace** the old nameservers; do not add Cloudflare\'s next to them. If you prepared properly (DNSSEC handled, TTLs lowered, all records in place), resolvers move over as their cached delegation expires and both providers return working answers in the meantime. While records remain DNS-only (gray cloud), Cloudflare does not present its edge certificate: your origin serves its own TLS certificate.',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Confirm the delegation now lists only the Cloudflare nameservers
dig NS yourdomain.com @1.1.1.1 +short
dig NS yourdomain.com @8.8.8.8 +short

# Follow the delegation from the root (shows what the parent zone publishes)
dig yourdomain.com +trace

# Registrar view of the nameservers
whois yourdomain.com | grep -i "name server"`,
            },
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Ask Cloudflare to check the nameservers again now (rate-limited), then watch the status
cf zones activation-check activate --zone yourdomain.com
cf zones list --name yourdomain.com | jq -r '.[0].status'`,
            },
        ],
    },
    {
        id: 'enable-proxy',
        title: 'Enable Proxied (Orange Cloud) Status',
        description:
            'Once the zone is Active and your edge certificate is Active, switch your web records to Proxied (orange cloud) to route traffic through Cloudflare. This applies CDN, WAF, DDoS protection, and the rest of your configuration to those hostnames. Make sure your origin allows Cloudflare IP ranges first. Keep mail and other non-HTTP records DNS-only.',
        estimatedTime: '10-20 minutes',
        checkpoints: [
            { id: 'cert-revalidated', label: 'SSL/TLS certificate is Active for all hostnames', completed: false, optional: false },
            { id: 'origin-ips-allowed', label: 'Cloudflare IP ranges allowed at the origin firewall', completed: false, optional: true },
            { id: 'proxy-enabled', label: 'Proxy status enabled (orange cloud) on web DNS records', completed: false, optional: false },
            { id: 'traffic-flowing', label: 'Traffic flowing through Cloudflare (cf-ray header present)', completed: false, optional: false },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/proxy-status/',
            'https://developers.cloudflare.com/fundamentals/concepts/cloudflare-ip-addresses/',
            'https://developers.cloudflare.com/fundamentals/performance/minimize-downtime/',
            'https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-ray',
        ],
        images: ['/img/application-services/step-13-enable-proxy.png'],
        dashboardLink: 'https://dash.cloudflare.com/?to=/:account/:zone/dns',
        phase: 3,
        phaseTitle: 'Enable Proxy & Automation',
        alerts: [
            {
                type: 'warning',
                title: 'Critical',
                body: 'Before enabling the proxy, make sure your origin firewall allows [Cloudflare IP ranges](https://developers.cloudflare.com/fundamentals/concepts/cloudflare-ip-addresses/). Blocking them causes 521/522 errors as soon as you switch to orange cloud. An IP allowlist only proves that traffic came from Cloudflare, not from *your* zone: add origin authentication (Cloudflare Tunnel, or Authenticated Origin Pulls with your own certificate) to stop bypass through other Cloudflare accounts.',
            },
        ],
        commands: [
            {
                language: 'bash',
                code: `# Proxied hostnames should resolve to Cloudflare IPs, not your origin
dig +short yourdomain.com

# Confirm requests pass through Cloudflare
curl -sI https://yourdomain.com | grep -i "cf-ray"
# Expected output: cf-ray: xxxxxxxx-XXX (shows Cloudflare PoP)`,
            },
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Find the record ID, then turn on the proxy for that record
cf dns records list --zone yourdomain.com --name www.yourdomain.com | jq -r '.[0].id'
cf dns records edit <RECORD_ID> --zone yourdomain.com --body '{"proxied":true}'`,
            },
        ],
    },
    {
        id: 'security-cleanup',
        title: 'Post-Migration Security Cleanup & Hardening',
        description:
            'Once traffic flows through Cloudflare, close the remaining gaps. Remove leftover migration records and audit TXT records, which can expose SaaS integrations, verification tokens, and your technology stack to attackers. Enable DNSSEC. Lock the origin to your zone, and rotate the origin IP if it was public before the migration (historical DNS data still shows it). Audit WAF exceptions such as IP Access allow rules, broad Skip rules, and rules that turn off security features: each one lets matching traffic bypass the WAF. If you deployed managed rules in Log mode, switch them to blocking once Security Events look clean.',
        estimatedTime: '30 minutes - 1 hour',
        checkpoints: [
            { id: 'verification-txt-removed', label: 'cloudflare-verify TXT record removed (at the old provider, and in Cloudflare DNS if it was imported)', completed: false, optional: false },
            { id: 'txt-records-audited', label: 'All DNS TXT records audited for obsolete verification tokens (Google, Microsoft, Salesforce, etc.)', completed: false, optional: true },
            { id: 'dangling-cnames-checked', label: 'Checked for dangling CNAME records that could lead to subdomain takeover', completed: false, optional: true },
            { id: 'dnssec-enabled', label: 'DNSSEC enabled in Cloudflare and DS record added at the registrar', completed: false, optional: true },
            { id: 'origin-security-reviewed', label: 'Origin locked to your zone (Tunnel, or AOP with your own certificate, plus a Cloudflare-only firewall)', completed: false, optional: false },
            { id: 'origin-ip-rotated', label: 'Origin IP rotated if it was publicly exposed before the migration', completed: false, optional: true },
            { id: 'ssl-hardened', label: 'Minimum TLS version set (custom cipher suites require Advanced Certificate Manager)', completed: false, optional: true },
            { id: 'hsts-enabled', label: 'HSTS enabled once HTTPS works on every hostname (includeSubDomains and preload are hard to undo)', completed: false, optional: true },
            { id: 'security-headers-configured', label: 'Security headers added (Add security headers managed transform; CSP through response header Transform Rules)', completed: false, optional: true },
            { id: 'waf-rules-reviewed', label: 'WAF managed rules blocking, and exceptions audited (IP Access allow rules, Skip rules)', completed: false, optional: true },
            { id: 'api-tokens-audited', label: 'API tokens and access permissions audited', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/dns/dnssec/',
            'https://developers.cloudflare.com/security/security-insights/',
            'https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/',
            'https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/',
            'https://developers.cloudflare.com/ssl/edge-certificates/additional-options/minimum-tls/',
            'https://developers.cloudflare.com/ssl/edge-certificates/additional-options/cipher-suites/',
            'https://developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/',
            'https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-security-headers',
            'https://developers.cloudflare.com/waf/managed-rules/',
            'https://developers.cloudflare.com/waf/tools/ip-access-rules/',
            'https://developers.cloudflare.com/fundamentals/api/get-started/create-token/',
            'https://developers.cloudflare.com/fundamentals/manage-members/dashboard-sso/',
        ],
        phase: 3,
        phaseTitle: 'Enable Proxy & Automation',
        commands: [
            {
                title: 'With the cf CLI',
                language: 'bash',
                code: `# Leftover verification and other TXT records to audit (ID, name, content)
cf dns records list --zone yourdomain.com --type TXT | jq -r '.[] | [.id, .name, .content] | @tsv'

# Turn on DNSSEC, then add the DS record it returns at your registrar
cf dns dnssec edit --zone yourdomain.com --status active
cf dns dnssec get --zone yourdomain.com | jq -r '.ds'`,
            },
        ],
    },
    {
        id: 'iac-cicd',
        title: 'Infrastructure as Code & CI/CD Pipelines',
        description:
            'Automate your Cloudflare configuration. Terraform (Infrastructure as Code) keeps it versioned and reviewable: ready-to-use templates for provider v5 are below, and cf-terraforming exports existing configuration. For scripts, CI jobs and AI agents, the cf CLI runs any Cloudflare API operation with an API token and prints JSON; the SDKs (TypeScript, Python, Go) suit your own applications. After 7-14 days of stable operation, decommission legacy DNS infrastructure.',
        estimatedTime: '1-2 hours',
        checkpoints: [
            { id: 'terraform-reviewed', label: 'Cloudflare Terraform provider v5 documentation reviewed', completed: false, optional: true },
            { id: 'terraform-templates-downloaded', label: 'Terraform starter templates downloaded', completed: false, optional: true },
            { id: 'cf-terraforming-used', label: 'cf-terraforming used to export current configuration', completed: false, optional: true },
            { id: 'terraform-config-created', label: 'Terraform configuration files customized for your environment', completed: false, optional: true },
            { id: 'terraform-restapi-provider', label: 'terraform-provider-restapi evaluated for non-native Cloudflare API resources', completed: false, optional: true },
            { id: 'cicd-pipeline-setup', label: 'CI/CD pipeline configured for automated deployments', completed: false, optional: true },
            { id: 'legacy-dns-decommissioned', label: 'Legacy DNS infrastructure decommissioned after grace period', completed: false, optional: true },
        ],
        documentation: [
            'https://developers.cloudflare.com/terraform/',
            'https://developers.cloudflare.com/terraform/tutorial/',
            'https://developers.cloudflare.com/terraform/advanced-topics/best-practices/',
            'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs',
            'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/guides/version-5-migration',
            'https://github.com/cloudflare/cf-terraforming',
            'https://github.com/Mastercard/terraform-provider-restapi',
            'https://developers.cloudflare.com/cf/ci/',
            'https://developers.cloudflare.com/fundamentals/api/reference/sdks/',
        ],
        commands: [
            {
                title: 'Scripts and CI with the cf CLI',
                language: 'bash',
                code: `# cf reads a scoped API token from the environment (store it in your CI secret store)
export CLOUDFLARE_API_TOKEN="..."

# Example: keep a daily BIND export of the zone as a backup
cf dns records export --zone yourdomain.com > "yourdomain.com-$(date +%F).zone"`,
            },
        ],
        terraformFiles: [
            { name: 'main.tf', description: 'Provider config, zone data source, zone settings', path: '/terraform/application-services/main.tf' },
            { name: 'variables.tf', description: 'Input variables with defaults and validation', path: '/terraform/application-services/variables.tf' },
            { name: 'outputs.tf', description: 'Output values for zone info and resources', path: '/terraform/application-services/outputs.tf' },
            { name: 'dns.tf', description: 'DNS records (A, AAAA, CNAME, MX, TXT)', path: '/terraform/application-services/dns.tf' },
            { name: 'ssl.tf', description: 'SSL/TLS certificates and settings', path: '/terraform/application-services/ssl.tf' },
            { name: 'waf.tf', description: 'WAF managed rules, OWASP, custom rules', path: '/terraform/application-services/waf.tf' },
            { name: 'rules.tf', description: 'Redirects, rewrites, header modifications', path: '/terraform/application-services/rules.tf' },
            { name: 'cache.tf', description: 'Cache rules and tiered cache', path: '/terraform/application-services/cache.tf' },
            { name: 'security.tf', description: 'Managed transforms and security headers', path: '/terraform/application-services/security.tf' },
            { name: 'terraform.tfvars.example', description: 'Example variables file with documentation', path: '/terraform/application-services/terraform.tfvars.example' },
        ],
        phase: 3,
        phaseTitle: 'Enable Proxy & Automation',
        countsTowardProgress: false,
    },
];
