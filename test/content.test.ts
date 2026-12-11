import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { allGuides } from '../src/guides';

/** Checks on the guide data itself, so content edits can't silently break any surface. */
describe('guide content', () => {
	const guides = allGuides();

	it.each(guides.map((g) => [g.slug, g] as const))('%s: step and checkpoint ids are unique', (_slug, guide) => {
		const stepIds = guide.steps.map((s) => s.id);
		expect(new Set(stepIds).size).toBe(stepIds.length);
		for (const step of guide.steps) {
			const ids = step.checkpoints.map((c) => c.id);
			expect(new Set(ids).size, step.id).toBe(ids.length);
			expect(step.checkpoints.length, `${step.id} has no checkpoints`).toBeGreaterThan(0);
		}
	});

	it.each(guides.map((g) => [g.slug, g] as const))('%s: links are https and alert bodies contain no HTML', (_slug, guide) => {
		for (const step of guide.steps) {
			for (const url of step.documentation) expect(url, step.id).toMatch(/^https:\/\//);
			if (step.dashboardLink) expect(step.dashboardLink, step.id).toMatch(/^https:\/\//);
			for (const alert of step.alerts ?? []) {
				// Placeholders such as `<hostname>` are fine inside code spans; raw tags outside them are not.
				const prose = alert.body.replace(/`[^`]*`/g, '');
				expect(prose, `${step.id}: ${alert.title}`).not.toMatch(/<[a-z/][^>]*>/i);
				for (const [, href] of alert.body.matchAll(/\]\(([^)]+)\)/g)) expect(href, `${step.id}: ${alert.title}`).toMatch(/^https:\/\//);
			}
		}
	});

	it.each(guides.map((g) => [g.slug, g] as const))('%s: phases are in order', (_slug, guide) => {
		const phases = guide.steps.map((s) => s.phase);
		expect(phases).toEqual([...phases].sort((a, b) => a - b));
	});

	it('every referenced image and Terraform file exists in ./public', async () => {
		const paths = guides.flatMap((g) => g.steps.flatMap((s) => [...(s.images ?? []), ...(s.terraformFiles ?? []).map((f) => f.path)]));
		expect(paths.length).toBeGreaterThan(0);
		for (const path of paths) {
			const res = await env.ASSETS.fetch(new Request(`https://assets.local${path}`));
			expect(res.status, path).toBe(200);
		}
	});
});
