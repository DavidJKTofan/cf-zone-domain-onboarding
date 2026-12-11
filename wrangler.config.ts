/**
 * Build and dev-server settings used when `cf` runs Wrangler as the bundler.
 * Worker settings (bindings, routes, assets routing) live in cloudflare.config.ts.
 */
import { defineWranglerConfig } from 'wrangler/experimental-config';

export default defineWranglerConfig({
	assetsDirectory: './public',
	uploadSourceMaps: true,
	dev: {
		port: 8787,
	},
});
