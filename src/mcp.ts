// src/mcp.ts
// Public, read-only, stateless MCP server (Streamable HTTP) at /mcp.
// Stateless: every request gets a fresh McpServer from the factory, so no Durable Objects are needed.
// https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/
//
// Security: there is no authentication, so every tool must stay read-only and expose only
// public guide content. Add OAuth (workers-oauth-provider) before adding any tool with side effects.

import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { getGuideBySlug, listPublicGuides } from './guides/registry';
import type { GuideDefinition } from './guides/types';
import { guideToMarkdown, guideUrls, managementToMarkdown, stepToMarkdown } from './render/markdown';

export const MCP_SERVER_INFO = { name: 'cloudflare-onboarding-guides', title: 'Cloudflare Onboarding Guides', version: '1.0.0' };
export const MCP_TOOL_NAMES = ['list_guides', 'get_guide', 'get_step', 'search_guides', 'list_management_tools'] as const;

/** Appended to list_guides and get_step: these tools read guides, other tools change accounts. */
const APPLY_HINT =
	'These tools only read the guides. To make a change in a Cloudflare account, prefer the `cf` CLI (https://developers.cloudflare.com/cf/agents/) or the Cloudflare API MCP server (https://mcp.cloudflare.com/mcp), and confirm it with the user first. Call list_management_tools for every option.';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const textResult = (text: string) => ({ content: [{ type: 'text' as const, text }] });
const errorResult = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });

function unknownGuide(slug: string) {
	const slugs = listPublicGuides().map((g) => g.slug).join(', ');
	return errorResult(`Unknown guide "${slug}". Available guides: ${slugs}. Call list_guides for details.`);
}

function findGuide(slug: string): GuideDefinition | undefined {
	const guide = getGuideBySlug(slug);
	return guide && guide.status === 'available' ? guide : undefined;
}

function createServer(origin: string): McpServer {
	const server = new McpServer(MCP_SERVER_INFO, {
		instructions:
			'Unofficial step-by-step Cloudflare onboarding checklists. Call list_guides first, then get_guide or get_step. ' +
			'Walk users through steps in order, surface every warning before they act, and remind them to test outside production. ' +
			'This server is read-only: to make the changes in a Cloudflare account, use the cf CLI if you can run shell commands ' +
			'(https://developers.cloudflare.com/cf/agents/), or the Cloudflare API MCP server (https://mcp.cloudflare.com/mcp) if you connect through MCP. ' +
			'Confirm each change with the user before making it. Call list_management_tools for all options and guidance.',
	});

	server.registerTool(
		'list_guides',
		{
			title: 'List onboarding guides',
			description: 'List the available Cloudflare onboarding guides with slug, summary, estimated duration, step count and URLs.',
			inputSchema: z.object({}),
			annotations: READ_ONLY,
		},
		async () => {
			const lines = listPublicGuides().map((g) => {
				const u = guideUrls(origin, g.slug);
				return `- **${g.title}** (slug: \`${g.slug}\`): ${g.description} Duration: ${g.estimatedDuration ?? 'varies'}. Steps: ${g.steps.length}. Markdown: ${u.markdown} · Interactive: ${u.html}`;
			});
			return textResult(`# Cloudflare onboarding guides\n\n${lines.join('\n')}\n\n${APPLY_HINT}`);
		},
	);

	server.registerTool(
		'get_guide',
		{
			title: 'Get a full guide',
			description: 'Return a whole guide: every phase and step with checkpoints, warnings, commands and documentation links.',
			inputSchema: z.object({
				slug: z.string().describe('Guide slug from list_guides, for example "zero-downtime-migration"'),
				format: z.enum(['markdown', 'json']).default('markdown').describe('markdown (default) or json'),
			}),
			annotations: READ_ONLY,
		},
		async ({ slug, format }) => {
			const guide = findGuide(slug);
			if (!guide) return unknownGuide(slug);
			if (format === 'json') {
				const { steps, ...meta } = guide;
				return textResult(JSON.stringify({ ...meta, links: guideUrls(origin, slug), steps }, null, 2));
			}
			return textResult(guideToMarkdown(guide, origin));
		},
	);

	server.registerTool(
		'get_step',
		{
			title: 'Get one step of a guide',
			description: 'Return a single step by its 1-based number or its id, including checkpoints, warnings and commands.',
			inputSchema: z.object({
				slug: z.string().describe('Guide slug from list_guides'),
				step: z.union([z.number().int().min(1), z.string()]).describe('1-based step number, or step id such as "change-nameservers"'),
			}),
			annotations: READ_ONLY,
		},
		async ({ slug, step }) => {
			const guide = findGuide(slug);
			if (!guide) return unknownGuide(slug);
			const asNumber = typeof step === 'number' ? step : /^\d+$/.test(step) ? Number(step) : undefined;
			const index = asNumber !== undefined ? asNumber - 1 : guide.steps.findIndex((s) => s.id === step);
			const found = guide.steps[index];
			if (!found) {
				return errorResult(`No step "${step}" in ${slug}. It has ${guide.steps.length} steps: ${guide.steps.map((s, i) => `${i + 1}=${s.id}`).join(', ')}.`);
			}
			const nav = [
				index > 0 ? `Previous: step ${index} (${guide.steps[index - 1].id})` : '',
				index < guide.steps.length - 1 ? `Next: step ${index + 2} (${guide.steps[index + 1].id})` : 'This is the last step.',
				`Interactive: ${guideUrls(origin, slug).html}#step-${index + 1}`,
			].filter(Boolean);
			return textResult(`# ${guide.title}\n\n${stepToMarkdown(guide, found, index + 1, origin, 2)}\n\n${nav.join(' · ')}\n\n${APPLY_HINT}`);
		},
	);

	server.registerTool(
		'search_guides',
		{
			title: 'Search guides',
			description: 'Keyword search across step titles, descriptions, checkpoints and warnings in all guides. Returns matching steps with links.',
			inputSchema: z.object({
				query: z.string().min(2).describe('Keywords, for example "DNSSEC" or "fallback origin"'),
				limit: z.number().int().min(1).max(20).default(8),
			}),
			annotations: READ_ONLY,
		},
		async ({ query, limit }) => {
			const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
			const hits: { score: number; line: string }[] = [];
			for (const guide of listPublicGuides()) {
				guide.steps.forEach((s, i) => {
					const title = s.title.toLowerCase();
					const body = [s.description, ...s.checkpoints.map((c) => c.label), ...(s.alerts ?? []).map((a) => `${a.title} ${a.body}`)]
						.join(' ')
						.toLowerCase();
					if (!terms.every((t) => title.includes(t) || body.includes(t))) return;
					const score = terms.reduce((n, t) => n + (title.includes(t) ? 3 : 0) + (body.split(t).length - 1), 0);
					hits.push({
						score,
						line: `- **${guide.title}**, step ${i + 1}: ${s.title} (get_step slug="${guide.slug}" step=${i + 1}) ${guideUrls(origin, guide.slug).html}#step-${i + 1}`,
					});
				});
			}
			if (!hits.length) return textResult(`No steps match "${query}". Try fewer or broader keywords, or call list_guides.`);
			hits.sort((a, b) => b.score - a.score);
			return textResult(`Steps matching "${query}":\n\n${hits.slice(0, limit).map((h) => h.line).join('\n')}`);
		},
	);

	server.registerTool(
		'list_management_tools',
		{
			title: 'List ways to make the changes',
			description:
				'List the ways to apply the guides in a Cloudflare account (cf CLI, Cloudflare API MCP server, dashboard, API, SDKs, Terraform), which ones agents should prefer, and how to apply changes safely.',
			inputSchema: z.object({}),
			annotations: READ_ONLY,
		},
		async () => textResult(managementToMarkdown({ level: 1, title: 'Make the changes in Cloudflare' })),
	);

	return server;
}

const DEFAULT_ORIGIN = 'https://onboarding.automatic-demo.com';

/** Handles only the exact /mcp route. The factory runs per request, so links use the request's origin. */
export const mcpHandler = createMcpHandler(
	({ requestInfo }) => createServer(requestInfo ? new URL(requestInfo.url).origin : DEFAULT_ORIGIN),
	{
		route: '/mcp',
		// Accept any Origin. By default the wrapper rejects Origins other than localhost and
		// workers.dev with HTTP 403, which blocks web-based MCP clients such as the Workers AI
		// Playground. That check defends against DNS rebinding and cross-site use of credentials;
		// neither applies here: the server is public, read-only and unauthenticated, uses no cookies,
		// and is served from a fixed custom domain. If tools that write data or use private data are
		// ever added, add authentication and remove this line.
		allowedOriginHostnames: '*',
	},
);
