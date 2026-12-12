import { describe, expect, it } from 'vitest';
import { AGENT_GUIDANCE, MANAGEMENT_TOOLS } from '../src/management';
import { get, mcp } from './helpers';

// The guides are read-only. Every agent-facing surface must also say how to make the changes,
// and point agents to the cf CLI or the Cloudflare API MCP server first.
const CF_AGENTS = 'https://developers.cloudflare.com/cf/agents/';
const API_MCP = 'https://mcp.cloudflare.com/mcp';

const text = (result: any): string => result.content.map((c: any) => c.text ?? '').join('\n');

describe('management tools (src/management.ts)', () => {
	it('prefers the cf CLI and the Cloudflare API MCP server for agents', () => {
		const preferred = MANAGEMENT_TOOLS.filter((t) => t.agentPreferred);
		expect(preferred.map((t) => t.id)).toEqual(['cf-cli', 'cloudflare-api-mcp']);
		for (const t of preferred) expect(t.agentPreferredWhen, t.id).toBeTruthy();
		expect(MANAGEMENT_TOOLS.map((t) => t.id)).toEqual(expect.arrayContaining(['dashboard', 'api', 'sdks', 'terraform']));
	});

	it('uses https links and no HTML-like tags outside code spans', () => {
		const strings = [...AGENT_GUIDANCE, ...MANAGEMENT_TOOLS.flatMap((t) => [t.name, t.summary, t.start, t.agentPreferredWhen ?? ''])];
		for (const s of strings) expect(s.replace(/`[^`]*`/g, ''), s).not.toMatch(/<[a-z/][^>]*>/i);
		for (const t of MANAGEMENT_TOOLS) for (const url of [t.url, ...t.links.map((l) => l.url)]) expect(url, t.id).toMatch(/^https:\/\//);
	});
});

describe('every agent surface points to the cf CLI and the Cloudflare API MCP server', () => {
	it.each([
		['guide Markdown', '/guide/zero-downtime-migration.md'],
		['home Markdown', '/index.md'],
		['llms.txt', '/llms.txt'],
		['SKILL.md', '/.well-known/agent-skills/cloudflare-onboarding-guides/SKILL.md'],
		['API docs page', '/docs/api'],
		['home page', '/'],
	])('%s', async (_name, path) => {
		const body = await (await get(path)).text();
		expect(body).toContain(CF_AGENTS);
		expect(body).toContain(API_MCP);
	});

	it('guide Markdown puts "Apply the steps" before the step list', async () => {
		const md = await (await get('/guide/cloudflare-for-saas.md')).text();
		expect(md.indexOf('## Apply the steps')).toBeGreaterThan(0);
		expect(md.indexOf('## Apply the steps')).toBeLessThan(md.indexOf('## Contents'));
		expect(md).toContain('**For AI agents:**');
	});

	it('llms.txt has a Manage Cloudflare section linking every tool', async () => {
		const txt = await (await get('/llms.txt')).text();
		const section = txt.slice(txt.indexOf('## Manage Cloudflare'));
		expect(section.startsWith('## Manage Cloudflare')).toBe(true);
		for (const t of MANAGEMENT_TOOLS) expect(section, t.id).toContain(`](${t.url})`);
	});

	it('GET /api/management returns the tools and the agent guidance', async () => {
		const res = await get('/api/management');
		expect(res.status).toBe(200);
		const body: any = await res.json();
		expect(body.agentGuidance).toEqual(AGENT_GUIDANCE);
		expect(body.tools.filter((t: any) => t.agentPreferred).map((t: any) => t.id)).toEqual(['cf-cli', 'cloudflare-api-mcp']);
	});

	it('the guide page links every tool in its header', async () => {
		const html = await (await get('/guide/zero-downtime-migration')).text();
		const line = html.match(/<p class="guide-tools" id="guide-tools">([\s\S]*?)<\/p>/)?.[1] ?? '';
		for (const t of MANAGEMENT_TOOLS) expect(line, t.id).toContain(`href="${t.url}"`);
	});

	it('the home page renders a card per tool, preferred ones first', async () => {
		const html = await (await get('/')).text();
		const cards = [...html.matchAll(/<li class="tool-card( is-preferred)?">/g)];
		expect(cards).toHaveLength(MANAGEMENT_TOOLS.length);
		expect(cards.slice(0, 2).every((m) => m[1])).toBe(true);
	});
});

describe('MCP server tells agents how to make the changes', () => {
	it('initialize instructions name both preferred tools', async () => {
		const res = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vitest', version: '1.0.0' } });
		expect(res.result.instructions).toContain(CF_AGENTS);
		expect(res.result.instructions).toContain(API_MCP);
	});

	it('list_management_tools returns every tool and the guidance', async () => {
		const res = await mcp('tools/call', { name: 'list_management_tools', arguments: {} });
		const out = text(res.result);
		for (const t of MANAGEMENT_TOOLS) expect(out, t.id).toContain(t.name);
		expect(out).toContain('**For AI agents:**');
	});

	it('get_step reminds agents that these tools only read', async () => {
		const res = await mcp('tools/call', { name: 'get_step', arguments: { slug: 'zero-downtime-migration', step: 'add-zone' } });
		const out = text(res.result);
		expect(out).toContain('cf zones create');
		expect(out).toContain('list_management_tools');
	});
});
