/**
 * Worker configuration for the Cloudflare CLI (`cf`).
 * Reference: https://developers.cloudflare.com/cf/projects/cloudflare-config/
 * Every key: https://developers.cloudflare.com/cf/projects/config-explorer/
 *
 * Build and dev-server settings (assets directory, port) live in wrangler.config.ts.
 */
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'cf-zone-domain-onboarding',
		entrypoint: 'src/index.ts',
		// Keep current: update periodically to pick up runtime fixes.
		compatibilityDate: '2026-12-11',
		compatibilityFlags: ['nodejs_compat'],
		// The Worker is the origin for this custom domain.
		domains: ['onboarding.automatic-demo.com'],
		assets: {
			// Every path the Worker answers must be listed here. With
			// notFoundHandling '404-page', a path that matches no file in ./public
			// gets 404.html from the assets layer and never reaches the Worker.
			// Paths that match a file are served directly without invoking the Worker.
			runWorkerFirst: [
				'/',
				'/index.md',
				'/guide',
				'/guide/*',
				'/api',
				'/api/*',
				'/mcp',
				'/mcp/*',
				'/.well-known/*',
				'/robots.txt',
				'/sitemap.xml',
				'/llms.txt',
				'/llms-full.txt',
			],
			htmlHandling: 'auto-trailing-slash',
			notFoundHandling: '404-page',
		},
		observability: {
			enabled: true,
			logs: { enabled: true, headSamplingRate: 1 },
			traces: { enabled: true, headSamplingRate: 0.01 },
		},
		env: {
			ASSETS: bindings.assets(),
		},
	},
});
