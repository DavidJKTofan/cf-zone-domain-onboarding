// src/routes/worker-first.ts
// Paths the Worker must see before the static assets layer. Read by cloudflare.config.ts
// (assets.runWorkerFirst) and by test/routing.test.ts, which checks that every route the
// Worker answers is covered.
//
// With notFoundHandling '404-page', a path that matches no file in ./public gets 404.html
// from the assets layer and never reaches the Worker. Paths that match a file are served
// directly without invoking the Worker. So every path the Worker answers must match a
// pattern here. `*` matches any characters, including `/`.
// https://developers.cloudflare.com/workers/static-assets/routing/worker-script/

export const RUN_WORKER_FIRST = [
	'/',
	'/index.md',
	'/guide',
	'/guide/*',
	'/docs/api',
	'/api',
	'/api/*',
	'/mcp',
	'/mcp/*',
	'/.well-known/*',
	'/robots.txt',
	'/sitemap.xml',
	'/llms.txt',
	'/llms-full.txt',
];
