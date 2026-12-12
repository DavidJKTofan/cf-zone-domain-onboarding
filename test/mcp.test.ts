import { describe, expect, it } from 'vitest';
import { MCP_SERVER_INFO, MCP_TOOL_NAMES } from '../src/mcp';
import { get, mcp } from './helpers';

const text = (result: any): string => result.content.map((c: any) => c.text ?? '').join('\n');

describe('MCP server (/mcp)', () => {
	it('initialize reports the server info', async () => {
		const res = await mcp('initialize', {
			protocolVersion: '2025-06-18',
			capabilities: {},
			clientInfo: { name: 'vitest', version: '1.0.0' },
		});
		expect(res.result.serverInfo.name).toBe(MCP_SERVER_INFO.name);
		expect(res.result.capabilities).toHaveProperty('tools');
	});

	it('tools/list returns the read-only tools', async () => {
		const res = await mcp('tools/list');
		const tools = res.result.tools;
		expect(tools.map((t: any) => t.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());
		for (const t of tools) {
			expect(t.annotations?.readOnlyHint, t.name).toBe(true);
			expect(t.annotations?.destructiveHint, t.name).toBe(false);
		}
	});

	it('list_guides excludes drafts', async () => {
		const res = await mcp('tools/call', { name: 'list_guides', arguments: {} });
		const out = text(res.result);
		expect(out).toContain('zero-downtime-migration');
		expect(out).not.toContain('sase-onboarding');
	});

	it('get_step accepts a step number and a step id', async () => {
		const byNumber = await mcp('tools/call', { name: 'get_step', arguments: { slug: 'zero-downtime-migration', step: 1 } });
		expect(text(byNumber.result)).toContain('Migration Preparation');
		const byId = await mcp('tools/call', { name: 'get_step', arguments: { slug: 'zero-downtime-migration', step: 'preparation' } });
		expect(text(byId.result)).toContain('Migration Preparation');
	});

	it('get_guide returns Markdown by default', async () => {
		const res = await mcp('tools/call', { name: 'get_guide', arguments: { slug: 'cloudflare-for-saas' } });
		expect(text(res.result)).toMatch(/^---\n/);
	});

	it('search_guides finds steps by keyword', async () => {
		// Assert on a matching step, not on the query: the "no results" message repeats the query too.
		const res = await mcp('tools/call', { name: 'search_guides', arguments: { query: 'DNSSEC' } });
		const out = text(res.result);
		expect(out).toMatch(/^Steps matching "DNSSEC"/);
		expect(out).toContain('Handle DNSSEC Before Converting');
		expect(out).toContain('get_step slug="zero-downtime-migration"');
	});

	it('search_guides reports when nothing matches', async () => {
		const res = await mcp('tools/call', { name: 'search_guides', arguments: { query: 'zzqqxx' } });
		expect(text(res.result)).toMatch(/^No steps match "zzqqxx"/);
	});

	it('unknown slugs return a tool error, not a crash', async () => {
		const res = await mcp('tools/call', { name: 'get_guide', arguments: { slug: 'nope' } });
		expect(res.result.isError).toBe(true);
	});

	it('accepts web-based MCP clients that send a foreign Origin (e.g. Workers AI Playground)', async () => {
		const res = await get('/mcp', {
			method: 'POST',
			headers: {
				Origin: 'https://playground.ai.cloudflare.com',
				'Content-Type': 'application/json',
				Accept: 'application/json, text/event-stream',
				'MCP-Protocol-Version': '2025-06-18',
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
		});
		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
	});

	it('GET /mcp is not a page', async () => {
		const res = await get('/mcp');
		expect(res.status).toBeGreaterThanOrEqual(400);
	});
});
