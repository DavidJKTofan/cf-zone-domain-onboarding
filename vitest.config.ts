/**
 * Tests run inside workerd through the Workers Vitest integration, using the same
 * Worker settings as `cf dev` and `cf deploy` (read from cloudflare.config.ts).
 * Docs: https://developers.cloudflare.com/workers/testing/vitest-integration/
 */
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		cloudflareTest({
			config: true,
			// The assets directory is a build setting in wrangler.config.ts, which this
			// plugin doesn't read. Without it the ASSETS binding is dropped in tests.
			miniflare: { assets: { directory: './public' } },
		}),
	],
	test: {
		include: ['test/**/*.test.ts'],
	},
});
