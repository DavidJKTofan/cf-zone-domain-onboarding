// public/js/webmcp.js: expose page actions to in-browser AI agents via WebMCP.
// https://webmachinelearning.github.io/webmcp/
// Feature-detected: does nothing in browsers without document.modelContext / navigator.modelContext.

const modelContext = document.modelContext ?? navigator.modelContext;

const ok = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });
const fail = (message) => ({ content: [{ type: 'text', text: message }], isError: true });
const READ_ONLY = { readOnlyHint: true };

async function register(tools) {
	const controller = new AbortController();
	window.addEventListener('pagehide', () => controller.abort(), { once: true });
	for (const tool of tools) {
		try {
			await modelContext.registerTool(tool, { signal: controller.signal });
		} catch (error) {
			console.warn(`WebMCP: could not register ${tool.name}`, error);
		}
	}
}

const listGuidesTool = {
	name: 'list_guides',
	description: 'List the Cloudflare onboarding guides on this site with slug, title, summary, duration and step count.',
	inputSchema: { type: 'object', properties: {} },
	annotations: READ_ONLY,
	async execute() {
		const res = await fetch('/api/guides', { headers: { Accept: 'application/json' } });
		if (!res.ok) return fail(`Could not load guides (HTTP ${res.status}).`);
		const { categories } = await res.json();
		return ok(
			categories.flatMap((c) =>
				c.guides
					.filter((g) => g.status === 'available' && !g.draft)
					.map((g) => ({ slug: g.slug, title: g.title, category: c.title, description: g.description, duration: g.estimatedDuration, steps: g.stepCount, url: g.links?.html })),
			),
		);
	},
};

// The guides are read-only; this tells agents how to make the changes (src/management.ts).
const managementTool = {
	name: 'list_management_tools',
	description:
		'List the ways to make the guide\'s changes in a Cloudflare account (cf CLI, Cloudflare API MCP server, dashboard, API, SDKs, Terraform), which ones agents should prefer, and how to apply changes safely.',
	inputSchema: { type: 'object', properties: {} },
	annotations: READ_ONLY,
	async execute() {
		const res = await fetch('/api/management', { headers: { Accept: 'application/json' } });
		if (!res.ok) return fail(`Could not load management tools (HTTP ${res.status}).`);
		return ok(await res.json());
	},
};

const openGuideTool = {
	name: 'open_guide',
	description: 'Open a guide in this tab by its slug (from list_guides), optionally at a step number.',
	inputSchema: {
		type: 'object',
		properties: { slug: { type: 'string', pattern: '^[a-z0-9-]+$' }, step: { type: 'integer', minimum: 1 } },
		required: ['slug'],
	},
	async execute({ slug, step }) {
		if (!/^[a-z0-9-]+$/.test(slug ?? '')) return fail('Invalid slug.');
		location.assign(`/guide/${slug}${step ? `#step-${step}` : ''}`);
		return ok(`Opening /guide/${slug}`);
	},
};

function guideTools(guide) {
	return [
		{
			name: 'get_current_step',
			description: `Get the step currently shown in "${guide.title}": description, warnings, checkpoints (with done state) and documentation links.`,
			inputSchema: { type: 'object', properties: {} },
			annotations: READ_ONLY,
			async execute() {
				return ok(guide.currentStep());
			},
		},
		{
			name: 'go_to_step',
			description: `Show a step of "${guide.title}" by its 1-based number.`,
			inputSchema: { type: 'object', properties: { step: { type: 'integer', minimum: 1 } }, required: ['step'] },
			async execute({ step }) {
				return guide.goTo(step) ? ok(guide.currentStep()) : fail(`Step must be between 1 and ${guide.stepCount()}.`);
			},
		},
		{
			name: 'set_checkpoint',
			description:
				'Mark a checkpoint done or not done in the user’s local progress. Only do this after the user confirms the task is actually complete.',
			inputSchema: {
				type: 'object',
				properties: {
					step: { type: 'integer', minimum: 1, description: '1-based step number' },
					checkpoint: { type: ['string', 'integer'], description: 'Checkpoint id, or 1-based position within the step' },
					done: { type: 'boolean' },
				},
				required: ['step', 'checkpoint', 'done'],
			},
			async execute({ step, checkpoint, done }) {
				return guide.setCheckpoint(step, checkpoint, done) ? ok(guide.progress()) : fail('Unknown step or checkpoint.');
			},
		},
		{
			name: 'get_progress',
			description: `Get progress through "${guide.title}" (stored in this browser only).`,
			inputSchema: { type: 'object', properties: {} },
			annotations: READ_ONLY,
			async execute() {
				return ok(guide.progress());
			},
		},
	];
}

if (modelContext?.registerTool) {
	if (location.pathname.startsWith('/guide/')) {
		const start = () => register([listGuidesTool, openGuideTool, managementTool, ...guideTools(window.onboardingGuide)]);
		if (window.onboardingGuide) start();
		else document.addEventListener('guide:ready', start, { once: true });
	} else {
		register([listGuidesTool, openGuideTool, managementTool]);
	}
}
