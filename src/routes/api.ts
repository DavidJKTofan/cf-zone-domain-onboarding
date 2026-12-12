// src/routes/api.ts
// Read-only JSON API. Documented in src/openapi.ts.

import type { MigrationStep } from '../types';
import { GUIDE_CATEGORIES, getGuideBySlug, toMetadata } from '../guides/registry';
import type { GuideDefinition } from '../guides/types';
import { json } from '../http';
import { AGENT_GUIDANCE, MANAGEMENT_TOOLS } from '../management';
import { openApiDocument } from '../openapi';
import { guideUrls } from '../render/markdown';

const DOCUMENTATION_LINKS = {
	general: [
		'https://developers.cloudflare.com/fundamentals/performance/minimize-downtime/',
		'https://developers.cloudflare.com/fundamentals/concepts/how-cloudflare-works/',
	],
	partial_setup: ['https://developers.cloudflare.com/dns/zone-setups/partial-setup/setup/'],
	full_setup: ['https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/'],
	conversion: ['https://developers.cloudflare.com/dns/zone-setups/conversions/convert-partial-to-full/'],
	ssl: [
		'https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/',
		'https://developers.cloudflare.com/ssl/edge-certificates/changing-dcv-method/methods/txt/',
	],
	dnssec: [
		'https://developers.cloudflare.com/dns/dnssec/dnssec-active-migration/',
		'https://developers.cloudflare.com/dns/dnssec/multi-signer-dnssec/',
	],
	proxy: ['https://developers.cloudflare.com/dns/proxy-status/'],
};

function guideMetadata(guide: GuideDefinition, origin: string) {
	const urls = guideUrls(origin, guide.slug);
	return { ...toMetadata(guide), links: { html: urls.html, markdown: urls.markdown, steps: urls.json } };
}

function stepsResponse(guide: GuideDefinition): Response {
	const steps: MigrationStep[] = guide.steps.map((step) => ({ ...step, status: 'pending' }));
	return json({ steps });
}

const notFound = (message: string) => json({ error: message }, { status: 404 });

export function handleApi(request: Request, url: URL): Response {
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		return json({ error: 'Method not allowed' }, { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } });
	}

	const path = url.pathname.replace(/\/$/, '');
	const origin = url.origin;

	switch (path) {
		case '/api':
			return json({
				name: 'Cloudflare Onboarding Guides API',
				openapi: `${origin}/api/openapi.json`,
				docs: `${origin}/docs/api`,
				endpoints: ['/api/guides', '/api/guides/{slug}', '/api/steps/{slug}', '/api/management', '/api/documentation', '/api/health'],
				mcp: `${origin}/mcp`,
				make_changes: `${origin}/api/management`,
			});
		case '/api/health':
			return json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
		case '/api/openapi.json':
			return new Response(JSON.stringify(openApiDocument(origin), null, 2), {
				headers: {
					'Content-Type': 'application/vnd.oai.openapi+json;version=3.1',
					'Access-Control-Allow-Origin': '*',
					'Cache-Control': 'public, max-age=300',
				},
			});
		case '/api/guides':
			return json({
				categories: GUIDE_CATEGORIES.map((c) => ({ ...c, guides: c.guides.map((g) => guideMetadata(g, origin)) })),
			});
		case '/api/documentation':
			return json(DOCUMENTATION_LINKS);
		case '/api/management':
			return json({
				description:
					'This API only describes the steps. Make the changes in a Cloudflare account with one of these tools; agents should prefer the ones marked agentPreferred.',
				agentGuidance: AGENT_GUIDANCE,
				tools: MANAGEMENT_TOOLS,
			});
		case '/api/steps': {
			// Backwards compatible default: the domain migration guide.
			return stepsResponse(getGuideBySlug('zero-downtime-migration')!);
		}
	}

	const guideMatch = path.match(/^\/api\/guides\/([a-z0-9-]+)$/);
	if (guideMatch) {
		const guide = getGuideBySlug(guideMatch[1]);
		return guide ? json(guideMetadata(guide, origin)) : notFound('Guide not found');
	}

	const stepsMatch = path.match(/^\/api\/steps\/([a-z0-9-]+)$/);
	if (stepsMatch) {
		const guide = getGuideBySlug(stepsMatch[1]);
		return guide ? stepsResponse(guide) : notFound('Guide steps not found');
	}

	return notFound('Not found');
}
