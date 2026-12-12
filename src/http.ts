// src/http.ts
// Response helpers shared by every route. Keep headers consistent here rather than per route.

/** Applied to every HTML response the Worker builds. Static assets get the same set via public/_headers. */
export const SECURITY_HEADERS: Record<string, string> = {
	'Content-Security-Policy':
		"default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

/** Public, read-only data: any origin may read it. */
export const CORS_HEADERS: Record<string, string> = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
	'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

/** Content only changes on deploy; a short browser cache keeps repeat visits fast without serving stale guides for long. */
export const CACHE_SHORT = 'public, max-age=300';

/** Mirrors the zone's managed robots.txt policy (search allowed, AI training not allowed). */
export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=no';

type Init = { status?: number; headers?: Record<string, string> };

export function json(data: unknown, init: Init = {}): Response {
	return new Response(JSON.stringify(data, null, 2), {
		status: init.status ?? 200,
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': CACHE_SHORT, ...CORS_HEADERS, ...init.headers },
	});
}

export function text(body: string, contentType: string, init: Init = {}): Response {
	return new Response(body, {
		status: init.status ?? 200,
		headers: { 'Content-Type': contentType, 'Cache-Control': CACHE_SHORT, ...CORS_HEADERS, ...init.headers },
	});
}

/** Rough token count, the same estimate Cloudflare's Markdown for Agents reports (UTF-8 bytes / 4). */
export function estimateTokens(body: string): number {
	return Math.ceil(new TextEncoder().encode(body).byteLength / 4);
}

export function markdown(body: string, init: Init = {}): Response {
	return text(body, 'text/markdown; charset=utf-8', {
		status: init.status,
		headers: {
			Vary: 'Accept',
			'x-markdown-tokens': String(estimateTokens(body)),
			'Content-Signal': CONTENT_SIGNAL,
			...init.headers,
		},
	});
}

/**
 * Copy a response (for example from env.ASSETS) so its headers can be changed.
 * Drops ETag and Last-Modified: they describe the static shell, not the page the Worker
 * built from it, so every guide would otherwise share one validator that does not change
 * when the guide content does.
 */
export function withHeaders(response: Response, headers: Record<string, string>, status?: number): Response {
	const out = new Response(response.body, { status: status ?? response.status, statusText: response.statusText, headers: response.headers });
	out.headers.delete('ETag');
	out.headers.delete('Last-Modified');
	for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
	return out;
}

/** Parse an Accept header into media ranges with q-values. */
function acceptRanges(request: Request): { type: string; q: number }[] {
	const header = request.headers.get('Accept') ?? '';
	return header
		.split(',')
		.map((part) => {
			const [type, ...params] = part.trim().toLowerCase().split(';');
			const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
			return { type: type.trim(), q: q ? Number(q.slice(2)) || 0 : 1 };
		})
		.filter((r) => r.type);
}

/** True when the client explicitly asks for Markdown at least as strongly as for HTML. */
export function prefersMarkdown(request: Request): boolean {
	const ranges = acceptRanges(request);
	const md = ranges.find((r) => r.type === 'text/markdown' || r.type === 'text/x-markdown');
	if (!md || md.q <= 0) return false;
	const html = ranges.find((r) => r.type === 'text/html');
	return !html || md.q >= html.q;
}

/** True when the client asks for JSON rather than a page (API clients, fetch() calls). */
export function prefersJson(request: Request): boolean {
	const ranges = acceptRanges(request);
	const jsonRange = ranges.find((r) => r.type === 'application/json');
	if (!jsonRange) return false;
	const html = ranges.find((r) => r.type === 'text/html');
	return !html || jsonRange.q > html.q;
}

/** Escape text for safe interpolation into HTML (attribute values or element content). */
export function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
