import { describe, expect, it } from 'vitest';
import { allGuides } from '../src/guides';
import { openApiDocument } from '../src/openapi';
import { DISCOVERY_PATHS } from '../src/routes/discovery';
import { RUN_WORKER_FIRST } from '../src/routes/worker-first';
import { get } from './helpers';

// The request-level tests call the Worker's default export directly, which skips the static
// assets layer and therefore assets.runWorkerFirst. A route missing from that list would pass
// every other test but return 404.html in `cf dev` and in production. This file checks the
// list itself, using the same matching rules as the assets layer.
// https://developers.cloudflare.com/workers/static-assets/binding/#run_worker_first

/** `*` matches any characters (including `/`); `!` patterns exclude and take precedence. */
function runsWorkerFirst(path: string): boolean {
	const toRegex = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
	const include = RUN_WORKER_FIRST.filter((p) => !p.startsWith('!'));
	const exclude = RUN_WORKER_FIRST.filter((p) => p.startsWith('!')).map((p) => p.slice(1));
	return include.some((p) => toRegex(p).test(path)) && !exclude.some((p) => toRegex(p).test(path));
}

const slugs = allGuides().map((g) => g.slug);
const apiPaths = Object.keys(openApiDocument('').paths).flatMap((p) => (p.includes('{slug}') ? slugs.map((s) => p.replace('{slug}', s)) : [p]));

/** Every path the Worker answers itself. Add new route types from src/index.ts here. */
const WORKER_PATHS = [
	// src/routes/pages.ts
	'/',
	'/index.md',
	'/guide',
	'/guide/',
	...slugs.flatMap((s) => [`/guide/${s}`, `/guide/${s}/`, `/guide/${s}.md`]),
	'/guide/unknown-guide',
	'/docs/api',
	// src/routes/api.ts
	'/api',
	'/api/',
	'/api/openapi.json',
	'/api/steps',
	...apiPaths,
	// src/mcp.ts
	'/mcp',
	// src/routes/discovery.ts
	...DISCOVERY_PATHS,
];

/** Files in ./public that should be served by the assets layer without invoking the Worker. */
const STATIC_PATHS = ['/styles.css', '/js/guide.js', '/favicon.png', '/docs/api.html', '/terraform/application-services/main.tf', '/img/application-services/step-1-add-zone.png'];

describe('assets.runWorkerFirst', () => {
	it.each(WORKER_PATHS)('%s reaches the Worker', (path) => {
		expect(runsWorkerFirst(path)).toBe(true);
	});

	it.each(STATIC_PATHS)('%s is served as a static asset', (path) => {
		expect(runsWorkerFirst(path)).toBe(false);
	});

	it.each(DISCOVERY_PATHS)('discovery path %s is answered by the Worker', async (path) => {
		const res = await get(path);
		expect(res.status).toBe(200);
	});
});
