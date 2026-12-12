import { describe, expect, it } from 'vitest';
import { listPublicGuides } from '../src/guides';
import { get } from './helpers';

describe('JSON API', () => {
	it('GET /api/health returns ok and is not cached', async () => {
		const res = await get('/api/health');
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('no-store');
		expect(await res.json()).toMatchObject({ status: 'ok' });
	});

	it('GET /api/guides lists categories with metadata but no steps', async () => {
		const res = await get('/api/guides');
		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
		const body: any = await res.json();
		const guides = body.categories.flatMap((c: any) => c.guides);
		expect(guides.length).toBeGreaterThan(0);
		for (const g of guides) {
			expect(g.slug).toBeTypeOf('string');
			expect(g.stepCount).toBeGreaterThan(0);
			expect(g).not.toHaveProperty('steps');
		}
	});

	it('GET /api/steps/:slug returns steps with status, alerts and commands', async () => {
		const res = await get('/api/steps/zero-downtime-migration');
		expect(res.status).toBe(200);
		const { steps }: any = await res.json();
		expect(steps.length).toBeGreaterThan(5);
		expect(steps.every((s: any) => s.status === 'pending')).toBe(true);
		expect(steps.some((s: any) => s.alerts?.length)).toBe(true);
		expect(steps.some((s: any) => s.commands?.length)).toBe(true);
	});

	it('GET /api/steps defaults to the migration guide', async () => {
		const a: any = await (await get('/api/steps')).json();
		const b: any = await (await get('/api/steps/zero-downtime-migration')).json();
		expect(a.steps.map((s: any) => s.id)).toEqual(b.steps.map((s: any) => s.id));
	});

	it('GET /api/guides/:slug returns one guide', async () => {
		const res = await get('/api/guides/cloudflare-for-saas');
		expect(res.status).toBe(200);
		expect(JSON.stringify(await res.json())).toContain('cloudflare-for-saas');
	});

	it('unknown slugs and routes return JSON 404s', async () => {
		for (const path of ['/api/steps/nope', '/api/guides/nope', '/api/nope']) {
			const res = await get(path);
			expect(res.status, path).toBe(404);
			expect(res.headers.get('Content-Type'), path).toContain('application/json');
		}
	});

	it('write methods return 405 with Allow', async () => {
		const res = await get('/api/guides', { method: 'POST' });
		expect(res.status).toBe(405);
		expect(res.headers.get('Allow')).toContain('GET');
	});

	it('CORS preflight is answered', async () => {
		const res = await get('/api/guides', { method: 'OPTIONS' });
		expect(res.status).toBe(204);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
	});

	it('GET /api/openapi.json is an OpenAPI 3.1 document covering the routes', async () => {
		const res = await get('/api/openapi.json');
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('application/vnd.oai.openapi+json');
		const doc: any = await res.json();
		expect(doc.openapi).toMatch(/^3\.1/);
		for (const p of ['/api/guides', '/api/guides/{slug}', '/api/steps/{slug}', '/api/management', '/api/health']) {
			expect(doc.paths, p).toHaveProperty([p]);
		}
	});

	it('every public guide has steps via the API', async () => {
		for (const g of listPublicGuides()) {
			const res = await get(`/api/steps/${g.slug}`);
			expect(res.status, g.slug).toBe(200);
		}
	});
});
