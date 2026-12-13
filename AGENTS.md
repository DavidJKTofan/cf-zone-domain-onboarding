# AGENTS.md

Guidance for AI coding agents and people working on this repository. Read this before changing code.

## What this is

**Cloudflare Onboarding Guides**: step-by-step checklists for onboarding to Cloudflare. The current guides are zero-downtime DNS migration, Cloudflare for SaaS custom hostnames, and SASE (a draft). Production: <https://onboarding.automatic-demo.com>. Unofficial; not endorsed by Cloudflare.

**Audience:** DNS and web administrators who are short on time. Keep copy direct: what to do, in what order, how to verify it, and which official doc backs each step.

**Stack:** one Cloudflare Worker (TypeScript) plus static assets, with no framework and no frontend build step. It is built and deployed with the **`cf` CLI**, not Wrangler.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Local dev (port 8787) | `npm run dev` (`cf dev`) |
| Regenerate binding types | `npm run types` (`cf workers types` writes `.cloudflare/types/index.d.ts`) |
| Type check | `npm run typecheck` |
| Tests (run inside workerd) | `npm test` |
| Everything before a deploy | `npm run check` (typecheck, tests, and `cf deploy --dry-run`) |
| API Shield demo and production check | `npm run demo:api-shield` (`scripts/api-shield-demo.sh`; see [DEMO.md](DEMO.md)). Sends about 25 requests to production and exits 1 if any edge rule or Worker route answers differently than expected. |
| Deploy | `CLOUDFLARE_ACCOUNT_ID=<ENT account ID> npx cf deploy`; ask the maintainer first. Deploys are manual only: pushing to GitHub deploys nothing. Production lives in the account that owns the `automatic-demo.com` zone. The maintainer's checkout is bound to the `onboarding-ent` sign-in profile (`cf auth activate`), but that profile reaches several accounts, so always set `CLOUDFLARE_ACCOUNT_ID`. Without it, the deploy can upload to the wrong account and then fail to attach the domain. |

- **Node:** `cf` needs Node 26.12 or later.
- **Wrangler:** it stays a devDependency because `cf` uses it as the bundler (4.163 or later required). Never deploy with `wrangler deploy`: this project has no `wrangler.jsonc`, so Wrangler uploads `./public` as an assets-only Worker with no script and no `runWorkerFirst`, and every Worker route (`/api/*`, `/guide/*`, `/mcp`, discovery files) returns an empty 404.
- **What happened:** a Workers Builds trigger ("Deploy default branch", left over from before the move to `cf`) ran `npx wrangler deploy` on every push to `main`. It took production down twice on 2026-12-12: at 10:09 UTC (version `8dea154d`) and at 23:01 UTC (`375121c1`).
- **What changed:** the trigger was deleted on 2026-12-13. Do not re-create a Workers Builds trigger with `wrangler deploy`.
- **To recover:** redeploy with `cf`, or roll back by deploying the last good version at 100% (`POST /accounts/{account_id}/workers/scripts/cf-zone-domain-onboarding/deployments`). Then run `npm run demo:api-shield` to confirm.
- **Install scripts:** npm blocks the install scripts of `workerd`, `esbuild` and similar packages; `cf dev` and the tests work without them.

## Configuration

| File | Holds |
| --- | --- |
| `cloudflare.config.ts` | The Worker: name, entrypoint, compatibility date and flags, custom domain, assets routing, observability, bindings (`env.ASSETS`). Uses camelCase keys. Imports `runWorkerFirst` from `src/routes/worker-first.ts` (the `.ts` extension is required: Node loads this file natively). |
| `wrangler.config.ts` | Build and dev settings for the bundler: `assetsDirectory: ./public`, `uploadSourceMaps`, `dev.port`. |
| `vitest.config.ts` | `cloudflareTest({ config: true })`, which reads `cloudflare.config.ts`. It also sets `miniflare.assets.directory`, because the plugin does not read `wrangler.config.ts` and would otherwise drop the `ASSETS` binding. |
| `public/_headers` | Security headers, the CSP and caching rules for static files served without the Worker. |

There is no `wrangler.jsonc` any more. Look up keys in the [Config Explorer](https://developers.cloudflare.com/cf/projects/config-explorer/).

### Routing rule that is easy to break

`assets.notFoundHandling: '404-page'` means that any path with no matching file in `./public` gets `404.html` from the assets layer. **The Worker never sees that request** unless the path is listed in `assets.runWorkerFirst`.

**When you add a route to `src/index.ts`, add its pattern to `RUN_WORKER_FIRST` in `src/routes/worker-first.ts`**; otherwise it works in no environment and returns the 404 page.

The request-level tests call the Worker directly and skip the assets layer, so they cannot catch a missing pattern. `test/routing.test.ts` checks the list instead: every path the Worker answers must match a pattern, and static files must not. Discovery paths come from `DISCOVERY_PATHS` and API paths from the OpenAPI document automatically; a new kind of route needs adding to `WORKER_PATHS` in that test.

## Architecture

```
src/
  index.ts              Thin router; try/catch with a structured JSON error log
  http.ts               Shared headers (CSP, CORS, Content-Signal), json(), markdown(), withHeaders() (drops the shell's ETag), Accept parsing, escapeHtml()
  types.ts              Content model: MigrationStep, Checkpoint, StepAlert, StepCommand, FlowNode
  guides/
    registry.ts         GUIDE_CATEGORIES (metadata plus steps), listPublicGuides(), getGuideBySlug()
    types.ts            GuideMetadata, GuideDefinition
    <category>/<slug>.ts  Step data, one file per guide
  render/markdown.ts    Guide, index, llms.txt and llms-full.txt as Markdown
  routes/
    pages.ts            "/" and "/guide/:slug": the HTML shell plus HTMLRewriter, or Markdown; 404s
    api.ts              /api/* JSON (GET and HEAD only)
    discovery.ts        robots, sitemap, llms, and the /.well-known/* agent documents (route table; exports DISCOVERY_PATHS)
    worker-first.ts     RUN_WORKER_FIRST: paths the assets layer hands to the Worker
  mcp.ts                Stateless read-only MCP server (createMcpHandler + McpServer)
  management.ts         Ways to make the changes (cf CLI, Cloudflare API MCP server, dashboard, API, SDKs, Terraform) and agent guidance
  openapi.ts            Hand-written OpenAPI 3.1 document
  agent-skill.ts        SKILL.md text
public/
  index.html, guide.html, 404.html, docs/api.html   Static HTML shells
  styles.css            The only stylesheet
  js/theme.js           Synchronous theme init and toggle (loaded in <head>)
  js/guide.js           Guide UI (ES module): renders steps from /api/steps/:slug
  js/webmcp.js          WebMCP tools, registered only when the browser supports them
  img/, terraform/      Step screenshots and downloadable Terraform files
test/                   Vitest in workerd: API, pages, discovery, MCP, routing (runWorkerFirst), management, content checks
scripts/api-shield-demo.sh   Live API Shield demo against production (bash + curl); doubles as a production check
DEMO.md                 The API Shield demo: what is configured, how to run and present it
```

Request order in `src/index.ts`:

1. `/mcp`
2. CORS preflight
3. `/api/*`
4. 405 for any method other than GET or HEAD
5. Discovery documents
6. `/` and `/index.md`
7. `/docs/api` (the static page, served through the Worker for its CSP nonce)
8. `/guide/:slug[.md]`
9. Everything else goes to `env.ASSETS`

## Content model: one source, four surfaces

`src/guides/**` is the **only** place guide content lives. Four surfaces read from it:

- the HTML UI
- the JSON API
- Markdown (`.md` URLs, `Accept: text/markdown`, `llms-full.txt`)
- the MCP tools

Never hard-code guide text in `public/`.

### Making the changes: `cf` CLI first

The guides are read-only: they describe the steps and never change an account. `src/management.ts` lists the ways to make the changes and the rules agents should follow. AI agents should use the **`cf` CLI** (if they can run shell commands) or the **Cloudflare API MCP server** at `https://mcp.cloudflare.com/mcp` (if they connect through MCP); the dashboard, API, SDKs and Terraform follow. Every surface renders this one list:

- guide Markdown ("Apply the steps", before the contents), `/index.md`, `llms.txt` ("Manage Cloudflare") and `SKILL.md`
- the MCP server: `initialize` instructions, the `list_management_tools` tool, and a reminder after `list_guides` and `get_step`
- `GET /api/management` (and the WebMCP `list_management_tools` tool that reads it)
- the home page ("Make the changes" cards) and the "Make the changes with" line on each guide page

`public/docs/api.html` is static and repeats the two preferred tools by hand; the tests check it links both. Text in `management.ts` may only use `` `inline code` ``.

When a step changes something in Cloudflare, give it a command titled `With the cf CLI`. Verify each command before publishing it: `npx cf cli search "<task>"` finds it, `npx cf schema <command>` shows the API request it sends, and `--dry-run` with a placeholder zone ID previews the request. All three run locally without credentials. Do not publish a `cf` command you have not run this way.

### Adding a guide (two edits)

1. Create `src/guides/<category>/<slug>.ts` exporting a `GuideStep[]`.
2. Add a `GuideDefinition` to `GUIDE_CATEGORIES` in `src/guides/registry.ts`:
   - `slug`, `title`, `subtitle`, `intro`, `pageTitle`, `description`
   - `estimatedDuration`, `version`, `tags`
   - `status: 'available'` and `steps`

Every surface picks the guide up automatically. Add `draft: true` to keep it reachable by URL while leaving it out of the sitemap, `llms.txt`, the landing page and MCP `list_guides`. Drafts are sent with `noindex`.

### Step fields

| Field | Notes |
| --- | --- |
| `id` | Unique within the guide; the tests enforce this. |
| `checkpoints[]` | Each needs `id`, `label`, `optional` and `completed: false`. Every step needs at least one checkpoint. Required checkpoints gate the Next button, so only mark a checkpoint required if every reader can complete it (not plan-specific features). |
| `alerts[]` | `{ type: 'info' \| 'warning', title, body }`. `body` uses an inline-Markdown subset only: `**bold**`, `*italic*`, `` `code` ``, `[text](https://…)` and line breaks. **No raw HTML.** Placeholders like `<hostname>` must sit inside code spans. Links must be https (the tests enforce this). |
| `commands[]` | `{ title?, language: 'bash' \| 'text', code }`. `code` is plain text and is escaped on output. Title `cf` blocks `With the cf CLI` and put them before curl blocks (`With curl`); see [Making the changes](#making-the-changes-cf-cli-first). |
| `flow[]` | Request-flow chips: `{ label, role, note? }`. |
| `description`, checkpoint `label` | Plain text. Both go into the Markdown output as-is, so write placeholders as `{hostname}`, never `<hostname>` (the tests enforce this). |
| `documentation[]` | Official https doc URLs. Use the current URL, not one that redirects. |
| `dashboardLink`, `images[]`, `terraformFiles[]` | Image and Terraform paths must exist under `public/` (the tests check this). Terraform templates use the Cloudflare provider v5 (`~> 5.30`); the UI and Markdown label them as v5. |
| `countsTowardProgress: false` | For wholly optional steps. A step with this flag, or with "(Optional" in its title, may have no required checkpoints (the tests enforce this). |

### Progress and saved state

Progress is stored in each visitor's browser (`localStorage`) under `cf-guide-state-<slug>`, and checkpoints are keyed by position (`stepIndex-checkpointIndex`). If you reorder, insert or remove steps or checkpoints in a published guide, bump that guide's entry in `STATE_VERSIONS` in `public/js/guide.js`, so returning visitors start fresh instead of seeing the wrong boxes checked.

## Surfaces and endpoints

| Path | What |
| --- | --- |
| `/`, `/guide/:slug` | HTML. `Accept: text/markdown` returns Markdown instead. The response carries `Vary: Accept` and a `Link` header pointing to the discovery documents. |
| `/guide/:slug.md`, `/index.md` | Always Markdown. Sends `x-markdown-tokens` and `Content-Signal: search=yes, ai-input=yes, ai-train=no`. |
| `/api/guides`, `/api/guides/:slug`, `/api/steps/:slug`, `/api/management`, `/api/documentation`, `/api/health` | JSON with CORS `*`. `/api/openapi.json` describes them. |
| `/mcp` | Stateless MCP over Streamable HTTP (POST). Tools: `list_guides`, `get_guide`, `get_step`, `search_guides`, `list_management_tools`. |
| `/docs/api` | Human-readable reference: `public/docs/api.html`, served through the Worker so it gets a CSP nonce. |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt` | Generated by the Worker. |
| `/.well-known/api-catalog` | RFC 9727 linkset (`application/linkset+json`). |
| `/.well-known/mcp/server-card.json` (also `/.well-known/mcp-server-card`, `/mcp/server-card`) | MCP Server Card. |
| `/.well-known/agent-skills/index.json` and `…/cloudflare-onboarding-guides/SKILL.md` | Agent Skills discovery. The digest is computed at runtime from the served bytes. |
| `/.well-known/ai-catalog.json` | Agentic Resource Discovery (ARD) catalog. |

## Local development and troubleshooting

- `npm run dev` serves on <http://localhost:8787>. In Claude Code's desktop app, the `cf-dev` preview in `.claude/launch.json` (local file) runs the same command in the browser pane.
- **Local Explorer:** <http://localhost:8787/cdn-cgi/local/explorer> inspects local bindings and resources. See the [Local Explorer docs](https://developers.cloudflare.com/workers/local-development/local-explorer/).
- **Dev host quirk:** in `cf dev`, `request.url` uses the custom domain over http (`http://onboarding.automatic-demo.com`). Absolute URLs in Markdown, the sitemap and the discovery documents therefore show that origin locally. Production serves https. Don't "fix" this in code.
- **Stale assets in the browser:** ES modules and CSS can stay cached across in-page navigations. After editing `public/`, reload the page (not only change the hash) before judging a change.
- **Test the MCP server:** `npx @modelcontextprotocol/inspector@latest`, then connect to `http://localhost:8787/mcp` (Streamable HTTP). Or use curl:
  ```bash
  curl -s localhost:8787/mcp -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
  ```
- **Production logs:** observability is on (logs 100%, traces 1%). Use the Workers dashboard or `cf` to tail logs.

## Rules for changes

**Security**
- **Strict CSP:** no inline `<script>`, `<style>`, `style="…"` attributes or `on*=` handlers, anywhere. Add CSS to `styles.css` and JS to `public/js/*.js`; use `data-action` attributes and event delegation. Setting `element.style.x` from JS is fine.
- **CSP nonce and edge scripts:** `contentSecurityPolicy()` in `src/http.ts` is the one policy. Every HTML page the Worker builds (`/`, guides, `/docs/api`, Worker 404s) gets a fresh nonce from `securityHeaders()`. The nonce exists only for scripts Cloudflare's edge injects: Cloudflare reads it from the header and adds it to the JavaScript Detections loader, which Bot Management rules depend on (`cf.bot_management.js_detection.passed`). The Web Analytics beacon is allowed by host (`https://static.cloudflareinsights.com`) and reports to `'self'`. Never put the nonce on scripts of our own. `public/_headers` repeats the policy without a nonce for static files (the tests keep them equal), so JavaScript Detections still cannot run on the static 404 page.
- **Escape everything you render.** Server side: `escapeHtml()` in `src/http.ts`, and HTMLRewriter `setInnerContent()` (which escapes by default). Client side: `esc()` and `safeHref()` in `guide.js`, and `inlineMd()` for alert bodies. Never feed API data to `innerHTML` unescaped.
- **MCP stays read-only and unauthenticated.** It sets `allowedOriginHostnames: '*'`, so web-based clients such as the Workers AI Playground can connect; the wrapper's default rejects their `Origin` with 403. That is safe only because there is no auth, no cookies and no private data. If a tool that writes data or uses private data is ever added, add authentication first ([Remote MCP authorization](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/)) and remove that option.
- **Dependencies:** keep runtime dependencies minimal: `agents`, `@modelcontextprotocol/server` and `zod`. Pin `@modelcontextprotocol/server` to the exact version that the installed `agents` release lists as its peer (currently `2.4.0`). Run `npm audit` after upgrades.
- **Secrets:** none are needed today. If one is, use `cf` secrets and never commit `.dev.vars` or `.env`.

**Correctness**
- **Routes:** a new Worker route needs an entry in `RUN_WORKER_FIRST` and, if `test/routing.test.ts` cannot derive it, in that test's `WORKER_PATHS`; see [the routing rule](#routing-rule-that-is-easy-to-break).
- **New or changed `/api` paths:** these also need a change at the edge. Otherwise the API Shield fallthrough rule answers them with `404 UNKNOWN_ENDPOINT` before the Worker sees them. Document the path in `src/openapi.ts`, deploy, re-upload the schema, and save the operation in Endpoint Management; see [API Shield for `/api`](#api-shield-for-api).
- **Compatibility date:** bump it periodically in `cloudflare.config.ts` and run `npm run check`.
- **Generated types:** after changing bindings, run `npm run types`. `.cloudflare/` is gitignored.
- **Tests:** add one when you add a route, a discovery document or a content rule.

**Content and markup**
- **Third-party links open in a new tab.** Static HTML uses `target="_blank" rel="noopener"` plus `<span class="sr-only"> (opens in a new tab)</span>` inside the link. In `guide.js`, use `extLink()`, which does the same. Links within this site open in the same tab.
- **The disclaimer appears in five places; keep them in sync:**
  - the footers of `index.html`, `guide.html`, `docs/api.html` and `404.html`
  - `DISCLAIMER_MD` in `src/render/markdown.ts`, which ends every guide's Markdown and the Markdown home page
  - the Disclaimer section of `README.md`

  It must say that the guides are unofficial, may be out of date, and must be verified against the official docs, and that users are responsible for their own changes.

### Workers best practices applied

Reference: [Workers best practices](https://developers.cloudflare.com/workers/best-practices/).

- [x] Current compatibility date and `nodejs_compat`
- [x] Static assets served without invoking the Worker; Worker-first only for listed routes
- [x] No global mutable request state (the MCP server is built per request)
- [x] Structured JSON error logging, observability enabled, source maps uploaded
- [x] Bindings typed from generated types, not hand-written interfaces
- [x] Tests run in workerd with the real config (`@cloudflare/vitest-plugin`)
- [x] Security headers on every HTML response; CORS only on API and discovery responses

## Frontend design system

- **Tokens:** `public/styles.css` uses `@layer reset, tokens, base, layout, components, utilities`. Colors are `light-dark()` tokens. `[data-theme="light"|"dark"]` overrides the system preference, cycled by the header toggle and stored in `localStorage.theme`.
- **Accent:** Cloudflare orange `#f6821f`. Use it for filled buttons, with `--on-accent` (near-black) text. For links and orange text, use `--accent-text`, never `--accent`: plain `--accent` on white fails contrast.
- **Contrast:** every text/background token pair is at least 4.5:1 in both themes (most are 7:1 or higher). Re-check with a contrast tool if you change tokens.
- **Breakpoints:**
  - below 640px: phone
  - 1024px and up: sidebar with the step nav, plus the content column
  - 1600px and up: docs move to a right rail
  - 1920px and 2560px: the root font size scales to 112.5% and 125%
- **Overflow:** single-column grids use `grid-template-columns: minmax(0, 1fr)` so long code scrolls inside its box instead of widening the page. Keep that when adding grids.
- **Accessibility:**
  - one `<h1>` per page, a skip link and landmarks
  - real `<button>`, `<a>` and `<input type="checkbox">` with `<label>`
  - native `<dialog>` with `showModal()`
  - focus moves to the step heading on navigation
  - visible `:focus-visible` rings
  - a polite live region for progress and copy feedback
  - honors `prefers-reduced-motion`
  - targets at least 24px
- **Check before shipping:** test at 375, 768, 1440 and 2560 widths in light and dark, keyboard only, with zero console errors.

## Agent readiness

The scanner is [isitagentready.com](https://isitagentready.com/). Re-run it after deploys:

```bash
curl -s -X POST https://isitagentready.com/api/scan -H 'Content-Type: application/json' -d '{"url":"https://onboarding.automatic-demo.com/guide/zero-downtime-migration"}'
```

| Check | How it's met |
| --- | --- |
| robots.txt and sitemap | `/robots.txt` and `/sitemap.xml`. The zone's managed robots.txt adds the Content-Signal policy at the edge. |
| Link headers (RFC 8288) | `Link` header on `/` and the guide pages |
| Markdown negotiation | `Accept: text/markdown` and `.md` URLs |
| API catalog (RFC 9727) | `/.well-known/api-catalog` |
| MCP Server Card | `/.well-known/mcp/server-card.json` |
| Agent Skills | `/.well-known/agent-skills/index.json` |
| WebMCP | `public/js/webmcp.js` |
| ARD | `/.well-known/ai-catalog.json` |
| DNS-AID | **Manual; see below** |

### Edge security (WAF) for agent endpoints

These rules live in Cloudflare, not in this repo. The account and the `automatic-demo.com` zone run WAF rules built for browsers, which would otherwise block legitimate agents:
- **Unauthorized Workers:** blocks requests from Workers on other zones, which covers agents hosted on Workers, such as the Workers AI Playground.
- **Unwanted user agents:** blocks user agents such as `python` and `go-http-client`.
- **Managed header anomalies:** block requests with a missing User-Agent, Referer or Accept header. A plain `fetch()` from a Worker sends no User-Agent.

Four skip rules exempt the onboarding agent endpoints. All four share the same expression:

| Where | Rule | Skips |
| --- | --- | --- |
| Account custom rules (RECOMMENDED Custom Rules) | `ACCOUNT-LEVEL SKIP [APP:onboarding] Public MCP Server (/mcp) & AI Agent Discovery Endpoints (read-only)` | The rest of that ruleset (Worker and user-agent blocks, log rules). The botnet/malware IP, port and sensitive-file blocks run before it. |
| Zone custom rules | `SKIP [APP:onboarding] Public MCP Server (/mcp) & AI Agent Discovery Endpoints (read-only)` | The rest of the zone custom rules (attack-score block and others). It sits **after** AI Crawl Control, so the AI-training crawler block still applies, and after the five `[API:onboarding]` rules (see [API Shield for `/api`](#api-shield-for-api)), so they still apply. |
| Account managed-rules exceptions | `ACCOUNT-LEVEL SKIP [EXCEPTION] [APP:onboarding] … Header Anomalies (User-Agent, Referer, Accept)` | Only four Cloudflare Managed Ruleset rules: User-Agent missing, User-Agent empty, User-Agent/Referer missing or empty, Accept missing or empty. |
| Zone managed-rules exceptions | `SKIP [EXCEPTION] [APP:onboarding] … Header Anomalies (User-Agent, Referer, Accept)` | The same four managed rules. |

The shared scope covers only `onboarding.automatic-demo.com` over HTTPS:
- `POST` and `OPTIONS` on `/mcp`
- `GET` and `HEAD` on:
  - `/.well-known/*`, `/api`, `/api/*`, `/terraform/*`
  - `/llms.txt`, `/llms-full.txt`, `/index.md`
  - `/mcp/server-card`, `/robots.txt`, `/sitemap.xml`
  - `/guide/*.md`
  - `/` and `/guide/*` when the request asks for `text/markdown`

HTML pages are not exempt.

The skip rules only skip later rules in their own phase. Rate limiting runs in a later phase, so one zone rate limiting rule also excludes the same expression:

| Where | Rule | Change |
| --- | --- | --- |
| Zone rate limiting rules | `CHALLENGE [BOTS] HTML Scraping > 20 Pages/min without JS Detection` | Its expression ends with `and not (<the shared scope>)`. Without it, a client that reads more than 20 HTML pages a minute had every GET challenged for 60 seconds, including `/api/*`, `/.well-known/*` and `llms.txt`; agents cannot solve challenges. |

**When you add an agent-facing endpoint, update the expression in all five rules.** Validate each change with `?dry_run=true` on the Rulesets API before you apply it. See [Validate rule changes](https://developers.cloudflare.com/ruleset-engine/rulesets-api/dry-run/). To check a change, look in Security Events for the `[APP:onboarding]` skip entries. A request that is still blocked shows the rule that blocked it there.

### API Shield for `/api`

API Shield protects the JSON API on the zone. This config lives in Cloudflare, not in this repo; it was set up on 2026-12-12 through the Cloudflare API MCP server. Rule names use `[API:onboarding]` and refs start with `onboarding_api_`. [DEMO.md](DEMO.md) explains it for a customer demo, and `npm run demo:api-shield` checks every rule against production.

**Schema validation.** The live `/api/openapi.json` is uploaded as schema `0a6b9dcd-46a1-4bc7-8672-4aceaf4b94cb` (`onboarding-guides-api v1.0.0 (openapi.json)`) with validation enabled. API Shield reads the 3.1.0 document as OpenAPI 3.0, which works because it uses no 3.1-only request features. It validates the `slug` path parameter against `^[a-z0-9-]+$`. Like the Petstore schema on the same zone, it does not mitigate anything by itself: the custom rules below act on its fields.

**Endpoint Management** has 11 operations on `onboarding.automatic-demo.com`:
- the 6 paths in the schema
- 4 paths the Worker serves but the schema does not list: `GET /api`, `GET /api/` (the api-catalog anchor), `GET /api/openapi.json`, `GET /api/steps`
- `POST /mcp`

**Labels:**
- `app-onboarding` (ownership) and `public-unauthenticated` (no session identifier by design, so `cf-risk-missing-auth` is an accepted risk): all 11 operations
- managed `cf-api-endpoint`: the 10 `/api` operations
- managed `cf-content`: `/api/guides/{slug}` and `/api/steps/{slug}`
- managed `cf-mcp`: `POST /mcp`
- `deprecated`: `GET /api/steps`

**Zone custom rules** sit directly **before** the `onboarding_mcp_agent_endpoints_skip` rule, because that rule skips the rest of the zone custom rules for GET and HEAD on `/api/*`. Blocks return JSON with a stable `code`:

| Ref | Action | Matches |
| --- | --- | --- |
| `onboarding_api_undeclared_query` | Log | a query parameter the schema does not declare (`cf.schema_validation.uploaded.query.undeclared_parameters`). Tested on 2026-12-12: the field is filled only on operations whose schema declares parameters (`/api/guides/{slug}`, `/api/steps/{slug}`), not on parameter-less ones such as `/api/guides`. |
| `onboarding_api_method_not_allowed` | Block, 405 `METHOD_NOT_ALLOWED` | any method other than GET, HEAD or OPTIONS on `/api` and `/api/*` |
| `onboarding_api_unknown_endpoint` | Block, 404 `UNKNOWN_ENDPOINT` | GET on `/api` and `/api/*` that matches no saved operation (`cf.api_gateway.fallthrough_detected`) |
| `onboarding_api_schema_violation` | Block, 400 `SCHEMA_VIOLATION` | `cf.schema_validation.uploaded.violated` on this host |
| `onboarding_api_attack_score` | Block, 403 `ATTACK_DETECTED` | `cf.waf.score lt 20` on `/api` and `/api/*`. This restores the zone-wide attack-score block, which the skip rule bypasses for these paths. |

**Zone rate limiting rules:**

| Ref | Counts | Limit |
| --- | --- | --- |
| `onboarding_api_rate_limit_ip_ja4` | every request to `/api` and `/api/*`, per `cidr6(ip.src, 64)` + `cf.bot_management.ja4` + `cf.colo.id` | 120 per minute, then 429 `RATE_LIMITED` for 60 s |
| `onboarding_api_slug_enumeration` | only `404` responses from `/api/guides/*` and `/api/steps/*`, per `cidr6(ip.src, 64)` + `cf.colo.id` | 20 per minute, then 429 `ENUMERATION_DETECTED` on those paths for 10 min |

The two rate limiting rules work in layers. Schema validation stops malformed slugs at the edge, and the Worker never sees them. The enumeration rule catches well-formed guesses, which only the Worker can answer with 404.

**When the API changes:**
1. Update `src/openapi.ts`, deploy, then upload the new document as a new schema with validation off.
2. Add any new operations: `POST /zones/{zone_id}/api_gateway/operations`.
3. Enable validation on the new schema, and delete the old one.
4. Run `npm run demo:api-shield`, and add a check to `scripts/api-shield-demo.sh` for the new path.

Saved operations take about a minute to reach the edge. Until then the fallthrough rule matches every request to them. So add operations first and wait a minute before you test, or switch `onboarding_api_unknown_endpoint` to Log while you roll out.

**Server Card schema note:** the final SEP-2127 schema (`$schema`, a reverse-DNS `name`, `version`, a `description` of at most 100 characters, `remotes[]`) and what the scanner reads (`serverInfo`, `endpoint`, `capabilities`) currently differ. The card carries both sets of fields. When the spec or scanner settles, drop the extra set.

### DNS-AID records (add by hand; not managed by this repo)

DNS-AID publishes SVCB records under an `_agents` label so agents can find services through DNS. DNSSEC is already active on `automatic-demo.com`, which DNS-AID expects.

The draft is still changing. The scanner's skill gives `_index._agents` and `_a2a._agents` as example names, and this format:

```
_a2a._agents.example.com. 3600 IN SVCB 1 agent.example.com. alpn="a2a" port=443 mandatory=alpn,port
```

A starting point for this site follows. It is unverified: check the record names and whether they belong at the zone apex or under the `onboarding` label against the [current draft](https://datatracker.ietf.org/doc/draft-mozleywilliams-dnsop-dnsaid/) and the [scanner skill](https://isitagentready.com/.well-known/agent-skills/dns-aid/SKILL.md), then confirm with the scan above.

```
_index._agents.automatic-demo.com. 3600 IN SVCB 1 onboarding.automatic-demo.com. alpn="h2,h3" port=443
_mcp._agents.automatic-demo.com.   3600 IN SVCB 1 onboarding.automatic-demo.com. alpn="h2" port=443
```

**Adding them in Cloudflare:** go to **DNS** → **Records** → **Add record**, choose type **SVCB**, and enter the name, priority `1`, the target and the parameters. These are new names that carry no proxied records, so Cloudflare serves them as entered. See [SVCB and HTTPS records](https://developers.cloudflare.com/dns/manage-dns-records/reference/dns-record-types/#svcb-and-https). Use experimental `keyNNNNN` parameters only if the draft requires them.

## References

**Cloudflare docs**
- `cf` CLI:
  - [Migrate from Wrangler](https://developers.cloudflare.com/cf/wrangler/migrate/)
  - [Wrangler reference](https://developers.cloudflare.com/cf/wrangler/reference/)
  - [Projects](https://developers.cloudflare.com/cf/projects/)
  - [cloudflare.config.ts](https://developers.cloudflare.com/cf/projects/cloudflare-config/)
  - [Config Explorer](https://developers.cloudflare.com/cf/projects/config-explorer/)
  - [`cf` for agents](https://developers.cloudflare.com/cf/agents/)
- Workers:
  - [Best practices](https://developers.cloudflare.com/workers/best-practices/)
  - [Static assets](https://developers.cloudflare.com/workers/static-assets/)
  - [Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
  - [Custom 404 pages](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)
  - [`_headers`](https://developers.cloudflare.com/workers/static-assets/headers/)
  - [HTMLRewriter](https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/)
  - [Compatibility dates](https://developers.cloudflare.com/workers/configuration/compatibility-dates/)
  - [Observability](https://developers.cloudflare.com/workers/observability/)
  - [Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/)
  - [Local Explorer](https://developers.cloudflare.com/workers/local-development/local-explorer/)
- MCP and agents:
  - [Remote MCP server guide](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/)
  - [`createMcpHandler` API](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)
  - [Migrate to MCP SDK v2](https://developers.cloudflare.com/agents/model-context-protocol/guides/migrate-to-mcp-sdk-v2/)
  - [Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/)
- DNS: [SVCB and HTTPS records](https://developers.cloudflare.com/dns/manage-dns-records/reference/dns-record-types/#svcb-and-https)

**Specs**
- RFCs:
  - [RFC 8288 Web Linking](https://www.rfc-editor.org/rfc/rfc8288)
  - [RFC 9727 api-catalog](https://www.rfc-editor.org/rfc/rfc9727)
  - [RFC 9264 Linkset](https://www.rfc-editor.org/rfc/rfc9264)
  - [RFC 9460 SVCB/HTTPS](https://www.rfc-editor.org/rfc/rfc9460)
- Discovery and agent formats:
  - [Sitemaps protocol](https://www.sitemaps.org/protocol.html)
  - [Agent Skills](https://agentskills.io/)
  - [Agent Skills discovery RFC](https://github.com/cloudflare/agent-skills-discovery-rfc)
  - [MCP Server Card (PR #2127)](https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2127)
  - [WebMCP](https://webmachinelearning.github.io/webmcp/)
  - [ARD](https://agenticresourcediscovery.org/)
  - [DNS-AID draft](https://datatracker.ietf.org/doc/draft-mozleywilliams-dnsop-dnsaid/)
- Accessibility: [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
