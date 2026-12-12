// src/agent-skill.ts
// SKILL.md published at /.well-known/agent-skills/<SKILL_NAME>/SKILL.md and listed in
// /.well-known/agent-skills/index.json (its sha256 digest is computed at request time).

import { managementToMarkdown } from './render/markdown';

export const SKILL_NAME = 'cloudflare-onboarding-guides';
export const SKILL_DESCRIPTION =
	'Look up step-by-step Cloudflare onboarding checklists (zero-downtime DNS migration, Cloudflare for SaaS custom hostnames) via Markdown, JSON or MCP, then apply them with the cf CLI or the Cloudflare API MCP server.';

export function skillMarkdown(origin: string): string {
	return `---
name: ${SKILL_NAME}
description: ${SKILL_DESCRIPTION}
---

# Cloudflare onboarding guides

Use this skill when a user is onboarding a domain or product to Cloudflare and needs an ordered,
verifiable checklist: for example migrating a zone without downtime (Partial/CNAME setup to Full
setup, DNSSEC, TTLs, nameserver change, enabling the proxy) or setting up Cloudflare for SaaS custom
hostnames (fallback origin, CNAME target, hostname validation, API automation).

The guides are unofficial and not endorsed by Cloudflare. Always tell the user to review changes and
test in a non-production environment first, and link to the official documentation each step cites.

## Find a guide

- \`GET ${origin}/api/guides\` returns categories and guide metadata (slug, title, duration, step count).
- Or read \`${origin}/llms.txt\` for a short Markdown index.

## Read a guide

Pick whichever format suits you; all three carry the same content.

- Markdown: \`GET ${origin}/guide/{slug}.md\`, or \`GET ${origin}/guide/{slug}\` with \`Accept: text/markdown\`.
- JSON: \`GET ${origin}/api/steps/{slug}\`. Each step has \`checkpoints\` (with \`optional\`), \`alerts\`
  (warnings to surface before acting), \`commands\` (copy-paste examples), \`documentation\` links and
  sometimes \`dashboardLink\` and \`terraformFiles\`.
- MCP (Streamable HTTP, read-only, no auth): \`${origin}/mcp\` with tools \`list_guides\`, \`get_guide\`,
  \`get_step\`, \`search_guides\` and \`list_management_tools\`.

## How to guide a user

1. Work through steps in order. Do not skip required checkpoints; optional ones are recommendations.
2. Show every \`warning\` alert for a step before the user acts on that step.
3. Replace placeholders such as \`yourdomain.com\`, \`saas.customer.com\` and \`$CLOUDFLARE_ZONE_ID\`
   with the user's values before suggesting a command.
4. Link the user to the interactive checklist at \`${origin}/guide/{slug}\` to track progress.
5. Make the changes with the tools below, never by guessing: run each step's \`cf\` command, or
   find the right one with \`cf cli search\`, and preview it with \`--dry-run\`.

${managementToMarkdown({ title: 'Make the changes' })}

API reference: ${origin}/docs/api. OpenAPI: ${origin}/api/openapi.json.
`;
}
