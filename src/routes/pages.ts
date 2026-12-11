// src/routes/pages.ts
// HTML pages with content negotiation. Browsers get HTML (static shells from ./public,
// filled in with HTMLRewriter from the guide registry). Agents that send
// `Accept: text/markdown`, or request a `.md` URL, get the same content as Markdown.

import { GUIDE_CATEGORIES, getGuideBySlug } from '../guides/registry';
import type { GuideCategory, GuideDefinition } from '../guides/types';
import { escapeHtml, json, markdown, prefersJson, prefersMarkdown, SECURITY_HEADERS, withHeaders, CACHE_SHORT } from '../http';
import { guideToMarkdown, guideUrls, indexToMarkdown } from '../render/markdown';

/** RFC 8288 Link header advertising machine-readable resources (checked by agent-readiness scanners). */
export function discoveryLinkHeader(origin: string, markdownPath: string): string {
	return [
		`<${origin}/.well-known/api-catalog>; rel="api-catalog"`,
		`<${origin}/api/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"`,
		`<${origin}/docs/api>; rel="service-doc"; type="text/html"`,
		`<${origin}/llms.txt>; rel="describedby"; type="text/plain"`,
		`<${origin}${markdownPath}>; rel="alternate"; type="text/markdown"`,
		`<${origin}/.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/json"`,
	].join(', ');
}

const ICONS: Record<string, string> = {
	globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
	shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
	code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
};

function icon(name: string): string {
	return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] ?? ICONS.globe}</svg>`;
}

function guideCard(guide: GuideDefinition): string {
	const u = guideUrls('', guide.slug);
	const e = escapeHtml;
	return `<li class="guide-card">
	<h4 class="guide-card-title"><a class="guide-card-link" href="${e(u.html)}">${e(guide.title)}</a></h4>
	<p class="guide-card-desc">${e(guide.description)}</p>
	<ul class="meta-list" aria-label="Guide details">
		<li>${e(guide.estimatedDuration ?? 'Duration varies')}</li>
		<li>${guide.steps.length} steps</li>
		${guide.version ? `<li>v${e(guide.version)}</li>` : ''}
	</ul>
	<p class="guide-card-alt">Also as <a href="${e(u.markdown)}">Markdown</a> · <a href="${e(u.json)}">JSON</a></p>
</li>`;
}

function categorySection(category: GuideCategory): string {
	const e = escapeHtml;
	const guides = category.guides.filter((g) => g.status === 'available' && !g.draft);
	const id = `cat-${e(category.id)}`;
	const body = guides.length
		? `<ul class="guide-list">${guides.map(guideCard).join('')}</ul>`
		: `<p class="category-empty">Guides coming soon.</p>`;
	return `<section class="category" aria-labelledby="${id}" data-category="${e(category.id)}">
	<div class="category-head">
		<span class="category-icon">${icon(category.icon)}</span>
		<div>
			<h3 id="${id}">${e(category.title)}</h3>
			<p>${e(category.description)}</p>
		</div>
	</div>
	${body}
</section>`;
}

function htmlHeaders(origin: string, markdownPath: string, extra: Record<string, string> = {}): Record<string, string> {
	return {
		...SECURITY_HEADERS,
		'Cache-Control': CACHE_SHORT,
		Vary: 'Accept',
		Link: discoveryLinkHeader(origin, markdownPath),
		...extra,
	};
}

/** Fetch a static shell from the assets binding (bypasses run_worker_first). */
function asset(env: Env, url: URL, path: string): Promise<Response> {
	return env.ASSETS.fetch(new Request(new URL(path, url), { headers: { Accept: 'text/html' } }));
}

export async function handleHome(request: Request, env: Env, url: URL): Promise<Response> {
	if (url.pathname === '/index.md' || prefersMarkdown(request)) {
		return markdown(indexToMarkdown(url.origin), { headers: { Link: discoveryLinkHeader(url.origin, '/index.md') } });
	}
	const shell = await asset(env, url, '/');
	const catalog = GUIDE_CATEGORIES.map(categorySection).join('\n');
	const rewritten = new HTMLRewriter()
		.on('#guide-catalog-list', { element: (el) => void el.setInnerContent(catalog, { html: true }) })
		.transform(shell);
	return withHeaders(rewritten, htmlHeaders(url.origin, '/index.md'));
}

export async function handleGuide(request: Request, env: Env, url: URL, slug: string, forceMarkdown: boolean): Promise<Response> {
	const guide = getGuideBySlug(slug);
	if (!guide || guide.status !== 'available') return notFound(request, env, url, `Guide "${slug}" not found`);

	const urls = guideUrls(url.origin, guide.slug);
	const robots: Record<string, string> = guide.draft ? { 'X-Robots-Tag': 'noindex' } : {};
	const mdPath = `/guide/${guide.slug}.md`;

	if (forceMarkdown || prefersMarkdown(request)) {
		return markdown(guideToMarkdown(guide, url.origin), {
			headers: { ...robots, Link: `<${urls.html}>; rel="canonical", <${url.origin}/.well-known/api-catalog>; rel="api-catalog"` },
		});
	}

	const e = escapeHtml;
	const head = [
		`<link rel="canonical" href="${e(urls.html)}">`,
		`<link rel="alternate" type="text/markdown" href="${e(mdPath)}" title="Markdown version">`,
		guide.draft ? '<meta name="robots" content="noindex">' : '',
	].join('');
	const meta = [guide.estimatedDuration ?? 'Duration varies', `${guide.steps.length} steps`, guide.version ? `v${guide.version}` : '']
		.filter(Boolean)
		.map((m) => `<li>${e(m)}</li>`)
		.join('');

	const shell = await asset(env, url, '/guide');
	const rewritten = new HTMLRewriter()
		.on('title', { element: (el) => void el.setInnerContent(guide.pageTitle) })
		.on('meta[name="description"]', { element: (el) => void el.setAttribute('content', guide.description) })
		.on('head', { element: (el) => void el.append(head, { html: true }) })
		.on('body', { element: (el) => void el.setAttribute('data-guide', guide.slug) })
		.on('#guide-title', { element: (el) => void el.setInnerContent(guide.title) })
		.on('#guide-subtitle', { element: (el) => void el.setInnerContent(guide.subtitle) })
		.on('#guide-intro', { element: (el) => void el.setInnerContent(guide.intro) })
		.on('#guide-meta', { element: (el) => void el.setInnerContent(meta, { html: true }) })
		.on('#guide-md-link', { element: (el) => void el.setAttribute('href', mdPath) })
		.on('#guide-json-link', { element: (el) => void el.setAttribute('href', `/api/steps/${guide.slug}`) })
		.on('#guide-noscript-md', { element: (el) => void el.setAttribute('href', mdPath) })
		.transform(shell);
	return withHeaders(rewritten, htmlHeaders(url.origin, mdPath, robots));
}

/** 404 in the format the client asked for. */
export async function notFound(request: Request, env: Env, url: URL, message = 'Not found'): Promise<Response> {
	if (prefersMarkdown(request) || url.pathname.endsWith('.md')) {
		return markdown(`# Not found\n\n${message}. See <${url.origin}/llms.txt> for available guides.\n`, { status: 404 });
	}
	if (prefersJson(request)) return json({ error: message }, { status: 404 });
	const page = await asset(env, url, '/404');
	return withHeaders(page, { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' }, 404);
}
