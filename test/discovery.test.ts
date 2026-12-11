import { describe, expect, it } from 'vitest';
import { listPublicGuides } from '../src/guides';
import { get, sha256Hex } from './helpers';

describe('agent discovery documents', () => {
	it('robots.txt allows crawling and points to the sitemap', async () => {
		const res = await get('/robots.txt');
		expect(res.headers.get('Content-Type')).toContain('text/plain');
		const body = await res.text();
		expect(body).toContain('Sitemap: https://onboarding.automatic-demo.com/sitemap.xml');
		expect(body).toContain('Allow: /');
	});

	it('sitemap lists public guides and excludes drafts', async () => {
		const res = await get('/sitemap.xml');
		expect(res.headers.get('Content-Type')).toContain('xml');
		const xml = await res.text();
		for (const g of listPublicGuides()) expect(xml).toContain(`/guide/${g.slug}</loc>`);
		expect(xml).not.toContain('sase-onboarding');
		expect(xml).toContain('/docs/api</loc>');
	});

	it('llms.txt and llms-full.txt are served as text', async () => {
		const index = await get('/llms.txt');
		expect(index.headers.get('Content-Type')).toContain('text/plain');
		const text = await index.text();
		expect(text.startsWith('# ')).toBe(true);
		expect(text).toContain('/guide/zero-downtime-migration.md');
		const full = await (await get('/llms-full.txt')).text();
		expect(full.length).toBeGreaterThan(text.length);
	});

	it('API catalog is an RFC 9727 linkset', async () => {
		const res = await get('/.well-known/api-catalog');
		expect(res.headers.get('Content-Type')).toContain('application/linkset+json');
		const doc: any = await res.json();
		expect(Array.isArray(doc.linkset)).toBe(true);
		const api = doc.linkset.find((l: any) => l.anchor.endsWith('/api/'));
		expect(api['service-desc'][0].href).toContain('/api/openapi.json');
		expect(api['service-doc'][0].href).toContain('/docs/api');
	});

	it('MCP server card is served at every well-known path with the required fields', async () => {
		for (const path of ['/.well-known/mcp/server-card.json', '/.well-known/mcp-server-card', '/mcp/server-card']) {
			const res = await get(path);
			expect(res.status, path).toBe(200);
			expect(res.headers.get('Access-Control-Allow-Origin'), path).toBe('*');
			const card: any = await res.json();
			expect(card.name).toMatch(/^[a-z0-9.-]+\/[a-z0-9._-]+$/);
			expect(card.version).toBeTypeOf('string');
			expect(card.description.length).toBeLessThanOrEqual(100);
			expect(card.remotes[0]).toMatchObject({ type: 'streamable-http' });
			expect(card.remotes[0].url).toMatch(/\/mcp$/);
		}
	});

	it('Agent Skills index digest matches the served SKILL.md bytes', async () => {
		const res = await get('/.well-known/agent-skills/index.json');
		const index: any = await res.json();
		expect(index.$schema).toContain('agentskills.io/discovery/0.2.0');
		const skill = index.skills[0];
		expect(skill.type).toBe('skill-md');
		const md = await get(skill.url);
		expect(md.status).toBe(200);
		expect(md.headers.get('Content-Type')).toContain('text/markdown');
		const bytes = await md.arrayBuffer();
		expect(skill.digest).toBe(`sha256:${await sha256Hex(bytes)}`);
		const text = new TextDecoder().decode(bytes);
		expect(text).toMatch(new RegExp(`^---\\nname: ${skill.name}\\n`));
	});

	it('ARD ai-catalog lists the MCP server, OpenAPI and skills', async () => {
		const res = await get('/.well-known/ai-catalog.json');
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
		const doc: any = await res.json();
		expect(doc.specVersion).toBeTypeOf('string');
		expect(doc.entries).toHaveLength(3);
		for (const e of doc.entries) {
			expect(e.identifier).toMatch(/^urn:air:/);
			expect(e.representativeQueries.length).toBeGreaterThanOrEqual(2);
		}
	});
});
