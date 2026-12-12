/**
 * Worker configuration for the Cloudflare CLI (`cf`).
 * Reference: https://developers.cloudflare.com/cf/projects/cloudflare-config/
 * Every key: https://developers.cloudflare.com/cf/projects/config-explorer/
 *
 * Build and dev-server settings (assets directory, port) live in wrangler.config.ts.
 */
import { bindings, defineConfig } from 'cf/config';
import { RUN_WORKER_FIRST } from './src/routes/worker-first.ts';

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
			// Every path the Worker answers must match one of these patterns, or the
			// assets layer serves 404.html instead. The list lives in
			// src/routes/worker-first.ts so test/routing.test.ts can check it.
			runWorkerFirst: RUN_WORKER_FIRST,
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
