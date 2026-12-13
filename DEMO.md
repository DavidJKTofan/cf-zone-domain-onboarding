# API Shield demo: Onboarding Guides API

The public, read-only JSON API at `https://onboarding.automatic-demo.com/api` runs behind [Cloudflare API Shield](https://developers.cloudflare.com/api-shield/) with a positive security model: only documented operations, documented methods and well-formed parameters reach the Worker. Use it to show customers what API Shield looks like in front of a real API. Everything is configured in Cloudflare on the `automatic-demo.com` zone; the application code is unchanged.

Unofficial demo; not endorsed by Cloudflare.

## Run the demo

The script needs only `bash` and `curl`. It sends legitimate and malicious requests and checks the status and JSON `code` of each.

```bash
npm run demo:api-shield
```

The same thing without npm:

```bash
scripts/api-shield-demo.sh
```

| Option | What it does |
| --- | --- |
| `--pause` | Waits for Enter between sections, for presenting live |
| `--verbose` | Prints each response body |
| `--enumeration` | Also triggers the slug-enumeration rate limit. Guide lookups from your IP are then blocked for 10 minutes, so run it last. |
| `--base URL` | Tests another origin (or set `BASE_URL`) |

Pass options through npm after `--`, for example `npm run demo:api-shield -- --pause`. The script exits with status 1 if any check fails, so it also works as a quick production check. Every check except `--enumeration` passed on 2026-12-13.

## What is configured

| Layer | What it does here | Cloudflare feature |
| --- | --- | --- |
| Schema | The live [OpenAPI document](https://onboarding.automatic-demo.com/api/openapi.json) (6 paths; `slug` must match `^[a-z0-9-]+$`), uploaded as-is | [Schema Validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) |
| Inventory | 11 saved operations: the 6 in the schema, 4 the Worker serves but the schema omits (`/api`, `/api/`, `/api/openapi.json`, `/api/steps`), and `POST /mcp` | [Endpoint Management](https://developers.cloudflare.com/api-shield/management-and-monitoring/endpoint-management/) |
| Labels | `app-onboarding` (owner), `public-unauthenticated` (accepted risk), `deprecated` (`/api/steps`); managed `cf-api-endpoint`, `cf-content`, `cf-mcp` | [Endpoint labels](https://developers.cloudflare.com/api-shield/management-and-monitoring/endpoint-labels/) |
| Custom rules | 5 rules named `[API:onboarding]`: undeclared query parameters (log), method not allowed (405), unknown endpoint (404), schema violation (400), attack score below 20 (403) | [WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/) with API Shield fields |
| Rate limiting | 120 requests per minute per IP + JA4 fingerprint; 20 not-found guide lookups per minute per IP | [Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/) |

Every block returns JSON with a stable `code` (`SCHEMA_VIOLATION`, `UNKNOWN_ENDPOINT`, `METHOD_NOT_ALLOWED`, `ATTACK_DETECTED`, `RATE_LIMITED`, `ENUMERATION_DETECTED`), so API clients and AI agents can handle it.

## How a request flows through the edge

```mermaid
flowchart TD
	R["Request to onboarding.automatic-demo.com/api/*"] --> A{"Account custom rules:<br/>sensitive file?"}
	A -- yes --> A1["Block, e.g. /api/.env"]
	A -- no --> Z1
	subgraph Z ["Zone custom rules [API:onboarding]"]
		Z1{"Query parameter not in the schema?"} -- yes --> L["Log, then continue"]
		L --> Z2
		Z1 -- no --> Z2{"Method other than GET, HEAD, OPTIONS?"}
		Z2 -- yes --> E405["405 METHOD_NOT_ALLOWED"]
		Z2 -- no --> Z3{"Path not a saved operation?"}
		Z3 -- yes --> E404["404 UNKNOWN_ENDPOINT"]
		Z3 -- no --> Z4{"Violates the uploaded OpenAPI schema?"}
		Z4 -- yes --> E400["400 SCHEMA_VIOLATION"]
		Z4 -- no --> Z5{"WAF attack score below 20?"}
		Z5 -- yes --> E403["403 ATTACK_DETECTED"]
	end
	Z5 -- no --> S["SKIP [APP:onboarding]: later zone rules skipped"]
	S --> RL1
	subgraph RL ["Rate limiting rules"]
		RL1{"Over 120 requests/min per IP + JA4?"} -- yes --> E429a["429 RATE_LIMITED"]
		RL1 -- no --> RL2{"Over 20 not-found lookups/min per IP?"}
		RL2 -- yes --> E429b["429 ENUMERATION_DETECTED"]
	end
	RL2 -- no --> M["Cloudflare managed rules"]
	M --> W(["Worker: 200, or 404 for an unknown slug"])
	W -. "404s counted" .-> RL2
```

The five API rules sit above the agent skip rule, which would otherwise exempt `/api/*` from the zone's later custom rules (see [AGENTS.md](AGENTS.md#edge-security-waf-for-agent-endpoints)). The enumeration limit counts the Worker's own 404 responses, so it catches well-formed slug guesses that the schema cannot reject.

## What each step shows

| Step | Request | Expected | Stopped by |
| --- | --- | --- | --- |
| 1 | `GET /api/guides`, `/api/steps/{slug}`, `/api/openapi.json`; `HEAD`; `OPTIONS` | 200 / 204 | nothing |
| 2 | `GET /api/guides/Zero-Downtime`, `/api/steps/foo_bar`, `/api/guides/..%2f..%2fetc%2fpasswd` | 400 `SCHEMA_VIOLATION` | Schema Validation |
| 3 | `GET /api/admin`, `/api/v2/guides` | 404 `UNKNOWN_ENDPOINT` | fallthrough rule |
| 4 | `POST`, `PUT`, `DELETE` on `/api/*` | 405 `METHOD_NOT_ALLOWED` | method rule |
| 5 | XSS or SQL injection in the query string | 403 `ATTACK_DETECTED` | WAF attack score |
| 6 | `GET /api/guides/zero-downtime-migration?utm_source=…` | 200, plus a Log event | undeclared query parameter rule |
| 7 | `GET /api/guides/does-not-exist` | 404 `Guide not found` | the Worker |
| 8 (`--enumeration`) | more than 20 unknown slugs in a minute | 429 `ENUMERATION_DETECTED` | rate limiting on 404 responses |

To show a single request by hand:

```bash
curl -s https://onboarding.automatic-demo.com/api/guides/Zero-Downtime
```

## Where to show it in the dashboard

Open the `automatic-demo.com` zone.

1. **Security > Web assets > Operations**: filter by host `onboarding.automatic-demo.com`. Show the 11 operations and their labels: `GET /api/steps` carries `deprecated`, and `POST /mcp` carries `cf-mcp`. Risk labels such as `cf-risk-missing-auth` appear after API Shield's daily scan.
2. **Security > Web assets > Schema validation**: the schema `onboarding-guides-api v1.0.0 (openapi.json)` is active next to the Petstore demo schema. Open an operation to show the `slug` pattern it enforces.
3. **Security > Security rules**: filter by `[API:onboarding]`. The five custom rules sit above `SKIP [APP:onboarding] …`; the two rate limiting rules show their characteristics (IP /64 + JA4, and counting on the response code).
4. **Security > Analytics > Events**: filter by host `onboarding.automatic-demo.com`. Each blocked request from the script appears with its rule, and step 6 appears as a Log event.
5. **Security > Settings > Labels**: the three user labels, with descriptions and metadata, record ownership and accepted risk.

## Talking points for customers

The OpenAPI file an API team already maintains becomes an enforced contract at the edge, with no code change and no new component in the request path.

| Layer | Customer value | Proof in this demo |
| --- | --- | --- |
| Schema Validation | Malformed input never reaches the origin, which removes a class of injection and parsing bugs. | Path traversal in `slug` gets 400 before the Worker runs. |
| Endpoint inventory and fallthrough | Only known operations are served; shadow and forgotten endpoints show up instead of hiding. | 4 endpoints the Worker served were missing from the OpenAPI file. They are now inventoried, and anything else gets 404 at the edge. |
| Labels and posture | Ownership, accepted risk and deprecation are recorded on each endpoint, next to Cloudflare's automatic risk labels. | `public-unauthenticated` explains `cf-risk-missing-auth`; `deprecated` on `/api/steps` will get `cf-risk-zombie` after 32 days without traffic. |
| Method enforcement | Write verbs on a read-only API are refused at the edge, which also saves origin compute. | `POST`, `PUT` and `DELETE` get 405 without invoking the Worker. |
| Attack score inside an allowlist | Exemptions for agents and integrations do not have to switch off attack detection. | The agent skip rule bypasses the zone's attack-score block for `/api/*`; the API rule restores it. |
| Fingerprint and response-aware rate limits | JA4 separates clients behind one NAT, and counting only 404s catches enumeration without throttling normal use. | 120 requests per minute per IP + JA4; 20 not-found lookups per minute per IP. |
| Machine-readable errors | Clients and AI agents branch on a stable `code` instead of parsing an HTML block page. | Every block returns JSON with a `code` and a link to the OpenAPI document. |

This API is public by design, so session identifiers, JWT validation, sequence mitigation and volumetric abuse detection, which need an authenticated client, are not part of this demo. The Petstore demo on the same zone covers them.

## Operating it

The edge now enforces the API contract, so an API change needs an edge change too. Otherwise a new path gets `404 UNKNOWN_ENDPOINT` before the Worker sees it. The steps, rule references and caveats are in [AGENTS.md, "API Shield for `/api`"](AGENTS.md#api-shield-for-api). In short:

1. Update `src/openapi.ts` and deploy with the `cf` CLI.
2. Upload the new document as a new schema with validation off, and save any new operations in Endpoint Management.
3. Wait about a minute, enable validation on the new schema, and delete the old one.
4. Run `npm run demo:api-shield` to confirm.

Two behaviours worth knowing:

- Newly saved operations take about a minute to reach the edge. Until then the fallthrough rule matches every request to them, so add operations first or roll the rule out in Log mode.
- `cf.schema_validation.uploaded.query.undeclared_parameters` is filled only on operations whose schema declares parameters. Here that is `/api/guides/{slug}` and `/api/steps/{slug}`, so step 6 uses one of them.
