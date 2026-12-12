import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '../src/http';
import { get } from './helpers';

describe('HTML pages', () => {
	it('home page is server-rendered with the guide catalog and discovery Link header', async () => {
		const res = await get('/');
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('text/html');
		expect(res.headers.get('Vary')).toContain('Accept');
		const link = res.headers.get('Link') ?? '';
		for (const rel of ['api-catalog', 'service-desc', 'service-doc', 'alternate']) expect(link, rel).toContain(`rel="${rel}"`);
		const html = await res.text();
		expect(html).toContain('href="/guide/zero-downtime-migration"');
		// Drafts are not listed.
		expect(html).not.toContain('href="/guide/sase-onboarding"');
	});

	it('guide page has its title, description, canonical and Markdown alternate injected', async () => {
		const res = await get('/guide/zero-downtime-migration');
		expect(res.status).toBe(200);
		const html = await res.text();
		expect(html).toContain('<title>Cloudflare Zero-Downtime Migration Guide');
		expect(html).toContain('data-guide="zero-downtime-migration"');
		expect(html).toContain('rel="canonical"');
		expect(html).toMatch(/rel="alternate" type="text\/markdown" href="[^"]*\/guide\/zero-downtime-migration\.md"/);
		// The heading and intro are server-rendered (only the step list loads client-side).
		expect(html).toMatch(/<h1[^>]*id="guide-title"[^>]*>Zero-Downtime Domain Migration<\/h1>/);
		expect(html).toContain('href="/guide/zero-downtime-migration.md"');
	});

	it('HTML responses carry a strict CSP and security headers', async () => {
		const res = await get('/guide/cloudflare-for-saas');
		const csp = res.headers.get('Content-Security-Policy') ?? '';
		expect(csp).toContain("script-src 'self'");
		expect(csp).toContain("frame-ancestors 'none'");
		expect(csp).not.toContain('unsafe-inline');
		expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
	});

	it('every HTML page the Worker builds gets a fresh CSP nonce for Cloudflare-injected scripts', async () => {
		// Cloudflare copies the nonce onto the JavaScript Detections loader it injects; the
		// Web Analytics beacon is allowed by host. See contentSecurityPolicy() in src/http.ts.
		for (const path of ['/', '/guide/zero-downtime-migration', '/docs/api', '/guide/nope']) {
			const [a, b] = await Promise.all([get(path), get(path)]);
			const nonceA = a.headers.get('Content-Security-Policy')?.match(/'nonce-([A-Za-z0-9+/=]{22,})'/)?.[1];
			const nonceB = b.headers.get('Content-Security-Policy')?.match(/'nonce-([A-Za-z0-9+/=]{22,})'/)?.[1];
			expect(nonceA, path).toBeTruthy();
			expect(nonceA, path).not.toBe(nonceB);
			expect(a.headers.get('Content-Security-Policy'), path).toContain('https://static.cloudflareinsights.com');
			// Our own markup never uses the nonce: it is only for scripts Cloudflare adds.
			expect(await a.text(), path).not.toContain('nonce=');
		}
	});

	it('public/_headers uses the same CSP as the Worker, minus the nonce', async () => {
		const staticCsp = (await get('/styles.css')).headers.get('Content-Security-Policy');
		expect(staticCsp).toBe(contentSecurityPolicy());
	});

	it('pages built from a static shell carry no ETag from that shell', async () => {
		// Every guide page is rendered from public/guide.html; reusing its ETag would give all
		// guides one validator that does not change when guide content changes.
		for (const path of ['/', '/guide/zero-downtime-migration', '/guide/cloudflare-for-saas', '/guide/nope']) {
			const res = await get(path);
			expect(res.headers.get('ETag'), path).toBeNull();
			expect(res.headers.get('Last-Modified'), path).toBeNull();
		}
	});

	it('draft guides are reachable but marked noindex', async () => {
		const res = await get('/guide/sase-onboarding');
		expect(res.status).toBe(200);
		expect(await res.text()).toContain('name="robots" content="noindex"');
		const md = await get('/guide/sase-onboarding.md');
		expect(md.headers.get('X-Robots-Tag')).toContain('noindex');
	});

	it('/guide redirects to the catalog', async () => {
		const res = await get('/guide', { redirect: 'manual' });
		expect(res.status).toBe(302);
	});

	it('unknown guides return a 404 in the requested format', async () => {
		const html = await get('/guide/nope');
		expect(html.status).toBe(404);
		expect(html.headers.get('Content-Type')).toContain('text/html');
		expect(await html.text()).toContain('Page not found');

		const md = await get('/guide/nope', { headers: { Accept: 'text/markdown' } });
		expect(md.status).toBe(404);
		expect(md.headers.get('Content-Type')).toContain('text/markdown');

		const json = await get('/guide/nope', { headers: { Accept: 'application/json' } });
		expect(json.status).toBe(404);
		expect(json.headers.get('Content-Type')).toContain('application/json');
	});

	it('unknown static paths get the 404 page', async () => {
		const res = await get('/does-not-exist');
		expect(res.status).toBe(404);
	});

	it('every page opens third-party links in a new tab and carries the full disclaimer', async () => {
		for (const path of ['/', '/guide/zero-downtime-migration', '/docs/api', '/does-not-exist']) {
			const html = await (await get(path)).text();
			const external = [...html.matchAll(/<a\s[^>]*href="https?:\/\/(?!onboarding\.automatic-demo\.com)[^"]*"[^>]*>/g)].map((m) => m[0]);
			for (const tag of external) {
				expect(tag, `${path}: ${tag}`).toContain('target="_blank"');
				expect(tag, `${path}: ${tag}`).toContain('rel="noopener');
			}
			expect(html, path).toContain('may be incomplete or out of date');
			expect(html, path).toContain('responsible for your own');
			expect(html, path).toContain('src="/favicon.png"');
		}
		const md = await (await get('/guide/zero-downtime-migration.md')).text();
		expect(md).toContain('may be incomplete or out of date');
	});

	it('static API docs page is served', async () => {
		const res = await get('/docs/api');
		expect(res.status).toBe(200);
		expect(await res.text()).toContain('id="mcp"');
	});
});

describe('Markdown for agents', () => {
	it('Accept: text/markdown on a guide returns Markdown with token estimate', async () => {
		const res = await get('/guide/zero-downtime-migration', { headers: { Accept: 'text/markdown' } });
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('text/markdown');
		expect(res.headers.get('Vary')).toContain('Accept');
		expect(Number(res.headers.get('x-markdown-tokens'))).toBeGreaterThan(100);
		expect(res.headers.get('Content-Signal')).toContain('ai-train=no');
		const md = await res.text();
		expect(md.startsWith('---\n')).toBe(true);
		expect(md).toContain('# Zero-Downtime Domain Migration');
		expect(md).toMatch(/^## Phase \d/m);
		expect(md).toContain('- [ ] ');
		expect(md).toMatch(/> \[!(WARNING|NOTE)\]/);
	});

	it('the .md suffix always returns Markdown', async () => {
		const res = await get('/guide/cloudflare-for-saas.md');
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('text/markdown');
	});

	it('home page negotiates Markdown too', async () => {
		const res = await get('/', { headers: { Accept: 'text/markdown, text/html;q=0.5' } });
		expect(res.headers.get('Content-Type')).toContain('text/markdown');
		expect(await res.text()).toContain('/guide/zero-downtime-migration');
		const idx = await get('/index.md');
		expect(idx.headers.get('Content-Type')).toContain('text/markdown');
	});

	it('browsers that list Markdown with a lower q-value still get HTML', async () => {
		const res = await get('/', { headers: { Accept: 'text/html, text/markdown;q=0.1' } });
		expect(res.headers.get('Content-Type')).toContain('text/html');
	});
});
