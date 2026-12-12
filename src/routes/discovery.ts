// src/routes/discovery.ts
// Machine-readable discovery documents for agents and crawlers:
// robots.txt, sitemap.xml, llms.txt, RFC 9727 API catalog, MCP Server Card,
// Agent Skills index, and ARD ai-catalog. All are generated from the guide registry.

import { listPublicGuides } from '../guides/registry';
import { json, text, markdown, escapeHtml } from '../http';
import { llmsFullTxt, llmsTxt, SITE_DESCRIPTION, SITE_TITLE } from '../render/markdown';
import { SKILL_DESCRIPTION, SKILL_NAME, skillMarkdown } from '../agent-skill';
import { MCP_SERVER_INFO, MCP_TOOL_NAMES } from '../mcp';

const SKILL_PATH = `/.well-known/agent-skills/${SKILL_NAME}/SKILL.md`;

function robotsTxt(origin: string): string {
	// Cloudflare's managed robots.txt (zone setting) adds its Content-Signal policy on top of this.
	return `User-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/openapi.json\n\nSitemap: ${origin}/sitemap.xml\n`;
}

function sitemapXml(origin: string): string {
	const urls = [`${origin}/`, ...listPublicGuides().map((g) => `${origin}/guide/${g.slug}`), `${origin}/docs/api`];
	const body = urls.map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`).join('\n');
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** RFC 9727 API catalog, as an RFC 9264 linkset. */
function apiCatalog(origin: string) {
	return {
		linkset: [
			{
				anchor: `${origin}/api/`,
				'service-desc': [{ href: `${origin}/api/openapi.json`, type: 'application/vnd.oai.openapi+json;version=3.1' }],
				'service-doc': [{ href: `${origin}/docs/api`, type: 'text/html' }],
				status: [{ href: `${origin}/api/health`, type: 'application/json' }],
			},
			{
				anchor: `${origin}/mcp`,
				'service-desc': [{ href: `${origin}/.well-known/mcp/server-card.json`, type: 'application/json' }],
				'service-doc': [{ href: `${origin}/docs/api#mcp`, type: 'text/html' }],
			},
		],
	};
}

/**
 * MCP Server Card. Top-level fields follow the final SEP-2127 schema
 * (name / version / description / remotes); `serverInfo`, `endpoint` and `capabilities`
 * are what current discovery checkers (for example isitagentready.com) look for.
 */
export function mcpServerCard(origin: string) {
	return {
		$schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
		name: 'com.automatic-demo.onboarding/cloudflare-onboarding-guides',
		title: MCP_SERVER_INFO.title,
		version: MCP_SERVER_INFO.version,
		description: 'Read-only Cloudflare onboarding checklists: list, read and search guides and steps.',
		websiteUrl: `${origin}/`,
		repository: { url: 'https://github.com/DavidJKTofan/cf-zone-domain-onboarding', source: 'github' },
		remotes: [{ type: 'streamable-http', url: `${origin}/mcp` }],
		serverInfo: { name: MCP_SERVER_INFO.name, title: MCP_SERVER_INFO.title, version: MCP_SERVER_INFO.version },
		endpoint: `${origin}/mcp`,
		transport: { type: 'streamable-http', endpoint: `${origin}/mcp` },
		capabilities: { tools: { listChanged: false } },
		tools: MCP_TOOL_NAMES,
		authentication: { required: false },
		documentationUrl: `${origin}/docs/api#mcp`,
	};
}

async function agentSkillsIndex(origin: string) {
	// The digest must match the exact bytes served at SKILL_PATH for this origin, so compute it
	// from the same function. Hashing ~2 KB per request is negligible.
	const body = skillMarkdown(origin);
	const hex = await crypto.subtle
		.digest('SHA-256', new TextEncoder().encode(body))
		.then((buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''));
	return {
		$schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
		skills: [{ name: SKILL_NAME, type: 'skill-md', description: SKILL_DESCRIPTION, url: SKILL_PATH, digest: `sha256:${hex}` }],
	};
}

/** Agentic Resource Discovery (ARD) catalog. */
function aiCatalog(origin: string) {
	const host = new URL(origin).hostname;
	const urn = (ns: string, name: string) => `urn:air:${host}:${ns}:${name}`;
	return {
		specVersion: '1.0',
		host: { displayName: SITE_TITLE, identifier: `did:web:${host}`, url: `${origin}/`, description: SITE_DESCRIPTION },
		entries: [
			{
				identifier: urn('mcp', 'onboarding-guides'),
				displayName: 'Onboarding guides MCP server',
				description: 'Read-only MCP server (Streamable HTTP) to list, read and search Cloudflare onboarding checklists.',
				type: 'application/json',
				url: `${origin}/.well-known/mcp/server-card.json`,
				representativeQueries: [
					'How do I migrate my domain to Cloudflare without downtime?',
					'Steps to set up Cloudflare for SaaS custom hostnames',
					'What do I check before changing nameservers to Cloudflare?',
				],
			},
			{
				identifier: urn('api', 'onboarding-guides'),
				displayName: 'Onboarding guides REST API',
				description: 'JSON API returning guide metadata and ordered steps with checkpoints, warnings and commands.',
				type: 'application/vnd.oai.openapi+json;version=3.1',
				url: `${origin}/api/openapi.json`,
				representativeQueries: ['List Cloudflare onboarding guides', 'Get the steps of the zero-downtime migration guide'],
			},
			{
				identifier: urn('skills', 'onboarding-guides'),
				displayName: 'Onboarding guides agent skill',
				description: 'Agent Skill explaining how to fetch and walk a user through the guides.',
				type: 'application/json',
				url: `${origin}/.well-known/agent-skills/index.json`,
				representativeQueries: ['Agent skill for Cloudflare DNS migration', 'Cloudflare onboarding checklist for agents'],
			},
		],
	};
}

const DISCOVERY_CORS = { 'Access-Control-Allow-Origin': '*' };

const serverCard = (origin: string) => json(mcpServerCard(origin), { headers: DISCOVERY_CORS });

/** Every discovery document, by exact path. */
const ROUTES: Record<string, (origin: string) => Response | Promise<Response>> = {
	'/robots.txt': (origin) => text(robotsTxt(origin), 'text/plain; charset=utf-8'),
	'/sitemap.xml': (origin) => text(sitemapXml(origin), 'application/xml; charset=utf-8'),
	'/llms.txt': (origin) => markdown(llmsTxt(origin), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }),
	'/llms-full.txt': (origin) => markdown(llmsFullTxt(origin), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }),
	'/.well-known/api-catalog': (origin) =>
		text(JSON.stringify(apiCatalog(origin), null, 2), 'application/linkset+json; charset=utf-8', {
			headers: { Link: `<${origin}/.well-known/api-catalog>; rel="api-catalog"` },
		}),
	'/.well-known/mcp/server-card.json': serverCard,
	'/.well-known/mcp-server-card': serverCard,
	'/mcp/server-card': serverCard,
	'/.well-known/agent-skills/index.json': async (origin) => json(await agentSkillsIndex(origin), { headers: DISCOVERY_CORS }),
	[SKILL_PATH]: (origin) => markdown(skillMarkdown(origin)),
	'/.well-known/ai-catalog.json': (origin) => json(aiCatalog(origin), { headers: DISCOVERY_CORS }),
};

/** Paths answered by handleDiscovery (test/routing.test.ts checks each against runWorkerFirst). */
export const DISCOVERY_PATHS = Object.keys(ROUTES);

/** Returns a response for discovery paths, or undefined if the path is not one of them. */
export async function handleDiscovery(url: URL): Promise<Response | undefined> {
	const route = Object.hasOwn(ROUTES, url.pathname) ? ROUTES[url.pathname] : undefined;
	return route ? route(url.origin) : undefined;
}
