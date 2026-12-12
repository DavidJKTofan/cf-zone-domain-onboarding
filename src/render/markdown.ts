// src/render/markdown.ts
// Renders guide data as Markdown for agents (Accept: text/markdown, *.md URLs, llms.txt, MCP).
// Output is plain CommonMark plus GitHub alert blocks (> [!NOTE] / > [!WARNING]).

import type { GuideStep, StepAlert, StepCommand } from '../types';
import type { GuideDefinition } from '../guides/types';
import { GUIDE_CATEGORIES, listPublicGuides } from '../guides/registry';
import { AGENT_GUIDANCE, MANAGEMENT_TOOLS } from '../management';

export const SITE_TITLE = 'Cloudflare Onboarding Guides';
/** Same disclaimer as the HTML footers; keep them in sync. */
export const DISCLAIMER_MD =
	'_**Disclaimer:** Unofficial guide, not associated with or endorsed by Cloudflare, Inc., provided as is for educational purposes. ' +
	'The information may be incomplete or out of date: verify each step against the official Cloudflare documentation ' +
	'(<https://developers.cloudflare.com>) and test in a non-production environment first. You are responsible for your own ' +
	'configuration changes and actions. The author accepts no liability for misconfigurations, outages, data loss or any other damage._';

export const SITE_DESCRIPTION =
	'Step-by-step checklists for onboarding to Cloudflare products: zero-downtime DNS migration, Cloudflare for SaaS custom hostnames, and more. Unofficial; not endorsed by Cloudflare.';

const yaml = (value: string | number) => (typeof value === 'number' ? String(value) : JSON.stringify(value));

export function guideUrls(origin: string, slug: string) {
	return {
		html: `${origin}/guide/${slug}`,
		markdown: `${origin}/guide/${slug}.md`,
		json: `${origin}/api/steps/${slug}`,
		metadata: `${origin}/api/guides/${slug}`,
	};
}

function abs(origin: string, path: string): string {
	return path.startsWith('http') ? path : `${origin}${path}`;
}

function fence(code: string, language: string): string {
	const marker = code.includes('```') ? '~~~' : '```';
	return `${marker}${language}\n${code}\n${marker}`;
}

function alertToMarkdown(alert: StepAlert): string {
	const kind = alert.type === 'warning' ? 'WARNING' : 'NOTE';
	const lines = `**${alert.title}:** ${alert.body}`.split('\n');
	return [`> [!${kind}]`, ...lines.map((l) => `> ${l}`)].join('\n');
}

function commandToMarkdown(command: StepCommand): string {
	const title = command.title ? `**${command.title}**\n\n` : '';
	return title + fence(command.code, command.language === 'bash' ? 'bash' : 'text');
}

/** One step as Markdown. `number` is 1-based. */
export function stepToMarkdown(guide: GuideDefinition, step: GuideStep, number: number, origin: string, level = 3): string {
	const h = '#'.repeat(level);
	const out: string[] = [`${h} Step ${number}: ${step.title}`];

	const meta: string[] = [];
	if (step.estimatedTime) meta.push(`**Estimated time:** ~${step.estimatedTime}`);
	meta.push(`**Phase ${step.phase}:** ${step.phaseTitle}`);
	if (step.dashboardLink) meta.push(`[Open in Cloudflare dashboard](${step.dashboardLink})`);
	out.push(meta.join(' · '));
	out.push(step.description);

	for (const alert of step.alerts ?? []) out.push(alertToMarkdown(alert));

	if (step.flow?.length) {
		out.push(
			'**Request flow:**\n\n' +
				step.flow.map((node, i) => `${i + 1}. \`${node.label}\`${node.note ? `: ${node.note}` : ''}`).join('\n'),
		);
	}

	for (const command of step.commands ?? []) out.push(commandToMarkdown(command));

	if (step.terraformFiles?.length) {
		out.push(
			'**Terraform templates (Cloudflare provider v5):**\n\n' +
				step.terraformFiles.map((f) => `- [${f.name}](${abs(origin, f.path)}): ${f.description}`).join('\n'),
		);
	}

	for (const image of step.images ?? []) out.push(`![${step.title}](${abs(origin, image)})`);

	out.push(
		'**Checkpoints:**\n\n' +
			step.checkpoints.map((c) => `- [ ] ${c.label}${c.optional ? ' _(optional)_' : ''}`).join('\n'),
	);

	if (step.documentation.length) {
		out.push('**Documentation:**\n\n' + step.documentation.map((url) => `- <${url}>`).join('\n'));
	}

	return out.join('\n\n');
}

/**
 * The ways to make the changes, with guidance for agents (from src/management.ts).
 * `full` adds every tool's summary and setup; the compact form (used in each guide) gives setup
 * only for the tools agents should prefer.
 */
export function managementToMarkdown({ level = 2, full = true, title = 'Apply the steps' }: { level?: number; full?: boolean; title?: string } = {}): string {
	const h = '#'.repeat(level);
	const tools = MANAGEMENT_TOOLS.map((t) => {
		const tag = t.agentPreferredWhen ? ` (preferred for ${t.agentPreferredWhen})` : '';
		const text = full ? `${t.summary} ${t.start}` : t.agentPreferred ? t.start : t.summary;
		const links = [`<${t.url}>`, ...t.links.map((l) => `[${l.label}](${l.url})`)].join(' · ');
		return `- **${t.name}**${tag}: ${text} ${links}`;
	});
	return [
		`${h} ${title}`,
		'These guides describe what to do; they do not change any Cloudflare account. Make the changes with one of these tools. **AI agents: prefer the `cf` CLI or the Cloudflare API MCP server.**',
		tools.join('\n'),
		`**For AI agents:**\n\n${AGENT_GUIDANCE.map((g, i) => `${i + 1}. ${g}`).join('\n')}`,
	].join('\n\n');
}

export function guideToMarkdown(guide: GuideDefinition, origin: string): string {
	const urls = guideUrls(origin, guide.slug);
	const frontmatter = [
		'---',
		`title: ${yaml(guide.title)}`,
		`description: ${yaml(guide.description)}`,
		`url: ${yaml(urls.html)}`,
		`markdown_url: ${yaml(urls.markdown)}`,
		guide.version ? `version: ${yaml(guide.version)}` : '',
		guide.estimatedDuration ? `estimated_duration: ${yaml(guide.estimatedDuration)}` : '',
		`steps: ${guide.steps.length}`,
		guide.draft ? 'draft: true' : '',
		'---',
	].filter(Boolean);

	const phases = new Map<number, { title: string; steps: { step: GuideStep; number: number }[] }>();
	guide.steps.forEach((step, i) => {
		if (!phases.has(step.phase)) phases.set(step.phase, { title: step.phaseTitle, steps: [] });
		phases.get(step.phase)!.steps.push({ step, number: i + 1 });
	});

	const toc = [...phases.entries()]
		.map(([n, p]) => `- **Phase ${n}: ${p.title}**: ${p.steps.map((s) => `${s.number}. ${s.step.title}`).join('; ')}`)
		.join('\n');

	const body = [...phases.entries()].map(([n, p]) =>
		[`## Phase ${n}: ${p.title}`, ...p.steps.map(({ step, number }) => stepToMarkdown(guide, step, number, origin))].join('\n\n'),
	);

	return [
		frontmatter.join('\n'),
		`# ${guide.title}`,
		`> ${guide.subtitle}`,
		guide.intro,
		`**Estimated duration:** ${guide.estimatedDuration ?? 'varies'} · **Steps:** ${guide.steps.length} · **Interactive checklist:** <${urls.html}>`,
		'Complete every required checkpoint before moving to the next step. Optional checkpoints are recommended but not required.',
		managementToMarkdown({ full: false }),
		`## Contents\n\n${toc}`,
		...body,
		'---',
		DISCLAIMER_MD,
	].join('\n\n') + '\n';
}

/** Markdown version of the landing page. */
export function indexToMarkdown(origin: string): string {
	const categories = GUIDE_CATEGORIES.map((category) => {
		const guides = category.guides.filter((g) => g.status === 'available' && !g.draft);
		const list = guides.length
			? guides
					.map((g) => {
						const u = guideUrls(origin, g.slug);
						return `- [${g.title}](${u.markdown}): ${g.description} (${g.estimatedDuration ?? 'varies'}, ${g.steps.length} steps; [interactive](${u.html}), [JSON](${u.json}))`;
					})
					.join('\n')
			: '- Guides coming soon.';
		return `## ${category.title}\n\n${category.description}\n\n${list}`;
	});

	return [
		'---',
		`title: ${yaml(SITE_TITLE)}`,
		`description: ${yaml(SITE_DESCRIPTION)}`,
		`url: ${yaml(origin + '/')}`,
		'---',
		`# ${SITE_TITLE}`,
		SITE_DESCRIPTION,
		...categories,
		managementToMarkdown({ title: 'Make the changes in Cloudflare' }),
		agentAccessSection(origin),
		'---',
		DISCLAIMER_MD,
	].join('\n\n') + '\n';
}

function agentAccessSection(origin: string): string {
	return [
		'## For agents and automation',
		[
			`- Markdown: send \`Accept: text/markdown\` to any page, or append \`.md\` to a guide URL (for example <${origin}/guide/zero-downtime-migration.md>).`,
			`- JSON API: <${origin}/api/guides>, <${origin}/api/steps/{slug}>; OpenAPI at <${origin}/api/openapi.json>; docs at <${origin}/docs/api>.`,
			`- MCP server (Streamable HTTP, read-only, no auth): <${origin}/mcp>. It reads guides; to change an account, use the \`cf\` CLI or the Cloudflare API MCP server above.`,
			`- Ways to make the changes, as JSON: <${origin}/api/management>.`,
			`- Index for LLMs: <${origin}/llms.txt>, full text: <${origin}/llms-full.txt>.`,
			`- Discovery: <${origin}/.well-known/api-catalog>, <${origin}/.well-known/mcp/server-card.json>, <${origin}/.well-known/agent-skills/index.json>, <${origin}/.well-known/ai-catalog.json>.`,
		].join('\n'),
	].join('\n\n');
}

/** https://llmstxt.org/ format: H1, blockquote summary, then link lists. */
export function llmsTxt(origin: string): string {
	const guides = listPublicGuides()
		.map((g) => `- [${g.title}](${guideUrls(origin, g.slug).markdown}): ${g.description}`)
		.join('\n');
	return [
		`# ${SITE_TITLE}`,
		`> ${SITE_DESCRIPTION}`,
		'Each guide is an ordered checklist grouped into phases. Every step has a description, required and optional checkpoints, warnings, copy-paste commands, and links to the official Cloudflare documentation.',
		`## Guides\n\n${guides}`,
		[
			'## API',
			'',
			`- [OpenAPI description](${origin}/api/openapi.json): REST endpoints for guides and steps (JSON).`,
			`- [API documentation](${origin}/docs/api): human-readable reference for REST, Markdown and MCP access.`,
			`- [MCP server](${origin}/mcp): Streamable HTTP, read-only tools list_guides, get_guide, get_step, search_guides, list_management_tools.`,
		].join('\n'),
		[
			'## Manage Cloudflare',
			'',
			'These guides only describe the steps. To make the changes, AI agents should prefer the `cf` CLI or the Cloudflare API MCP server.',
			'',
			...MANAGEMENT_TOOLS.map((t) => `- [${t.name}](${t.url}): ${t.agentPreferredWhen ? `Preferred for ${t.agentPreferredWhen}. ` : ''}${t.summary}`),
			...MANAGEMENT_TOOLS.flatMap((t) => t.links).map((l) => `- [${l.label}](${l.url})`),
			`- [Ways to make the changes, as JSON](${origin}/api/management): every tool above, plus guidance for agents.`,
		].join('\n'),
		[`## Optional`, '', `- [All guides in one file](${origin}/llms-full.txt): every public guide as Markdown.`].join('\n'),
	].join('\n\n') + '\n';
}

export function llmsFullTxt(origin: string): string {
	return [llmsTxt(origin).trim(), ...listPublicGuides().map((g) => guideToMarkdown(g, origin).trim())].join('\n\n---\n\n') + '\n';
}
