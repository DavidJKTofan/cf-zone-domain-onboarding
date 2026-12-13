# Cloudflare Onboarding Guides

Step-by-step checklists for onboarding to Cloudflare products. Built for DNS and web administrators who want clear instructions: what to do, in what order, how to verify it, and which official doc backs each step.

**Live:** <https://onboarding.automatic-demo.com>

| Guide | Steps | Phases |
| --- | --- | --- |
| [Zero-Downtime Domain Migration](https://onboarding.automatic-demo.com/guide/zero-downtime-migration): Partial (CNAME) to Full Setup | 16 | Preparation · Partial Setup (testing) · Full Setup (live) · Proxy and automation |
| [Cloudflare for SaaS & Custom Hostnames](https://onboarding.automatic-demo.com/guide/cloudflare-for-saas) | 15 | Dashboard test · API/Terraform production · Verification |
| Cloudflare One SASE & Zero Trust (draft, not listed) | 20 | Preparation · Foundation · Connectivity · Gateway policies · Access · Advanced security · Rollout |

The checklists include:

- Required and optional checkpoints; progress is saved in your browser.
- Warnings for common pitfalls.
- Copy-paste commands: the `cf` CLI first, then curl and `dig`.
- Request-flow diagrams.
- Dashboard deep links and Terraform files (Cloudflare provider v5).
- Official documentation for every step.

## Use it from code or an AI agent

All content is public and read-only, and needs no key. The guides describe the changes; to make them in a Cloudflare account, use the [`cf` CLI](https://developers.cloudflare.com/cf/agents/) or the [Cloudflare API MCP server](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/) (preferred for AI agents), or the dashboard, [API](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/), [SDKs](https://developers.cloudflare.com/fundamentals/api/reference/sdks/) or [Terraform](https://developers.cloudflare.com/terraform/).

| Interface | How |
| --- | --- |
| **Markdown** | Append `.md` to a guide URL, or send `Accept: text/markdown`. [`/llms.txt`](https://onboarding.automatic-demo.com/llms.txt) indexes the guides, and [`/llms-full.txt`](https://onboarding.automatic-demo.com/llms-full.txt) has all of them in one file. |
| **JSON API** | `/api/guides`, `/api/guides/{slug}`, `/api/steps/{slug}`, `/api/management`, `/api/documentation`, `/api/health`. These are described in [`/api/openapi.json`](https://onboarding.automatic-demo.com/api/openapi.json). |
| **MCP server** | Streamable HTTP at `https://onboarding.automatic-demo.com/mcp`. Tools: `list_guides`, `get_guide`, `get_step`, `search_guides`, `list_management_tools`. |
| **Make the changes** | [`/api/management`](https://onboarding.automatic-demo.com/api/management) lists every way to apply the guides and the rules agents should follow. Each guide's Markdown starts with the same list, and steps include `cf` CLI commands. |
| **Discovery** | `/.well-known/api-catalog`, `/.well-known/mcp/server-card.json`, `/.well-known/agent-skills/index.json`, `/.well-known/ai-catalog.json`, `/sitemap.xml` |

Full reference: [/docs/api](https://onboarding.automatic-demo.com/docs/api).

Cloudflare API Shield checks `/api` requests against the OpenAPI document before they reach the Worker. A request it refuses gets a JSON body with a stable `code`, such as `SCHEMA_VIOLATION` (400), `UNKNOWN_ENDPOINT` (404), `METHOD_NOT_ALLOWED` (405), `ATTACK_DETECTED` (403) or `RATE_LIMITED` (429). [DEMO.md](DEMO.md) shows the setup and has a script that demonstrates each case.

```bash
# Add the MCP server to Claude Code
claude mcp add --transport http onboarding-guides https://onboarding.automatic-demo.com/mcp
```

```bash
# Read a guide as Markdown
curl https://onboarding.automatic-demo.com/guide/zero-downtime-migration.md
```

## Development

The project is a Cloudflare Worker with static assets. It is built and deployed with the [`cf` CLI](https://developers.cloudflare.com/cf/) and needs Node 26.12 or later.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` serves the site on http://localhost:8787. The Local Explorer is at http://localhost:8787/cdn-cgi/local/explorer.

```bash
npm run check
```

`npm run check` runs the type check, the tests (in workerd) and a deploy dry run.

```bash
npm run deploy
```

`npm run deploy` deploys to the custom domain set in `cloudflare.config.ts`. Deploys are manual: pushing to GitHub does not deploy. Never use `wrangler deploy`, which uploads only the static files and takes the API and guide pages offline.

```bash
npm run demo:api-shield
```

`npm run demo:api-shield` runs the API Shield demo against production and checks every response; see [DEMO.md](DEMO.md).

### Project structure

```
cloudflare.config.ts   Worker config: domain, assets routing, observability, bindings
wrangler.config.ts     Build/dev settings: assets directory, dev port
src/
  index.ts             Router
  guides/              All guide content (single source for every surface)
  routes/              pages (HTML/Markdown), api (JSON), discovery (/.well-known, sitemap, llms),
                       worker-first (paths the assets layer hands to the Worker)
  render/markdown.ts   Markdown rendering
  mcp.ts               Read-only MCP server
public/                HTML shells, styles.css, js/, img/, terraform/, _headers
test/                  Vitest tests (API, pages, discovery, MCP, routing, content checks)
scripts/               api-shield-demo.sh (API Shield demo and production check)
DEMO.md                API Shield demo: what is configured and how to show it
```

### Adding a guide

1. Create `src/guides/<category>/<slug>.ts` with the steps.
2. Register the guide in `src/guides/registry.ts`.

The UI, API, Markdown and MCP surfaces pick it up automatically. Field reference, content rules and conventions: **[AGENTS.md](AGENTS.md)**.

## Disclaimer

**This is an unofficial third-party tool and is NOT associated with or endorsed by Cloudflare, Inc.**

- **Provided as is**, for educational and informational purposes only, without warranty of any kind.
- **The information may be incomplete or out of date.** Cloudflare products, dashboards and APIs change. Always verify every step against the [official Cloudflare documentation](https://developers.cloudflare.com) before applying it, and test in a non-production environment first.
- **You are responsible for your own actions.** That includes every configuration change you make to your DNS, certificates, security settings and infrastructure.
- **The author accepts no liability** for misconfigurations, outages, downtime, data loss, security incidents or any other damage arising from the use of these guides, the API, the MCP server or the Terraform files.
