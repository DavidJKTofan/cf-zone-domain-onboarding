import { exports } from 'cloudflare:workers';

export const ORIGIN = 'https://onboarding.automatic-demo.com';

/** The Worker under test (its default export), as `cf dev` would run it. */
function worker() {
	const w = exports.default;
	if (!w) throw new Error('The Worker default export is not available in the test runtime.');
	return w;
}

/** Send a request through the Worker's default export (routing, assets and all). */
export function get(path: string, init: RequestInit = {}): Promise<Response> {
	return worker().fetch(new Request(`${ORIGIN}${path}`, init));
}

/** POST a JSON-RPC message to the MCP endpoint and return the first JSON-RPC response. */
export async function mcp(method: string, params?: unknown, id = 1): Promise<any> {
	const res = await worker().fetch(
		new Request(`${ORIGIN}/mcp`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: 'application/json, text/event-stream',
				'MCP-Protocol-Version': '2025-06-18',
			},
			body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
		}),
	);
	if (!res.ok) throw new Error(`MCP ${method} returned HTTP ${res.status}: ${await res.text()}`);
	const body = await res.text();
	if ((res.headers.get('Content-Type') ?? '').includes('text/event-stream')) {
		const line = body.split('\n').find((l) => l.startsWith('data:'));
		if (!line) throw new Error(`No SSE data in MCP response: ${body}`);
		return JSON.parse(line.slice(5).trim());
	}
	return JSON.parse(body);
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
