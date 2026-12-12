// public/js/guide.js: interactive checklist for /guide/:slug.
// Renders from GET /api/steps/:slug (single source: src/guides/*.ts). No framework, no build step.
// Rules: escape every string from data (esc / inlineMd), no inline event handlers (CSP), keep focus stable.

// Saved progress is keyed by step/checkpoint position. When a guide's steps or checkpoints are
// reordered, bump its version here so old progress is not applied to the wrong checkboxes.
const STATE_VERSIONS = { 'zero-downtime-migration': 2, 'cloudflare-for-saas': 2 };

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (value) =>
	String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Same-origin paths or http(s) URLs only. */
function safeHref(url) {
	if (typeof url !== 'string') return '#';
	if (url.startsWith('/') && !url.startsWith('//')) return url;
	try {
		const u = new URL(url);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '#';
	} catch {
		return '#';
	}
}

const NEW_TAB = '<span class="sr-only"> (opens in a new tab)</span>';
const extLink = (href, html) => `<a href="${esc(safeHref(href))}" target="_blank" rel="noopener">${html}${NEW_TAB}</a>`;

/** Inline Markdown subset used in alert bodies: `code`, **bold**, *italic*, [text](https://...), newlines. */
function inlineMd(src) {
	return String(src ?? '')
		.split(/(`[^`]+`)/g)
		.map((part) => {
			if (part.length > 1 && part.startsWith('`') && part.endsWith('`')) return `<code>${esc(part.slice(1, -1))}</code>`;
			return esc(part)
				.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, text, href) => extLink(href.replace(/&amp;/g, '&'), text))
				.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
				.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
		})
		.join('')
		.replace(/\n/g, '<br>');
}

const svg = (paths, size = 18) =>
	`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
const ICON = {
	info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
	warning: svg('<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>'),
	external: svg('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>', 16),
	copy: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 14),
	download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', 16),
	eye: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>', 16),
	prev: svg('<path d="m15 18-6-6 6-6"/>', 16),
	next: svg('<path d="m9 18 6-6-6-6"/>', 16),
	check: svg('<path d="M20 6 9 17l-5-5"/>', 32),
};

class GuideApp {
	constructor() {
		const match = location.pathname.match(/^\/guide\/([a-z0-9-]+)/);
		this.slug = document.body.dataset.guide || (match ? match[1] : 'zero-downtime-migration');
		const v = STATE_VERSIONS[this.slug];
		this.storageKey = `cf-guide-state-${this.slug}${v ? `-v${v}` : ''}`;
		this.title = $('#guide-title')?.textContent?.trim() || 'this guide';
		this.steps = [];
		this.current = 0;
		this.container = $('#step-container');
		this.live = $('#live-region');
		this.navDetails = $('#step-nav');
		this.desktop = window.matchMedia('(min-width: 1024px)');
	}

	async init() {
		try {
			const res = await fetch(`/api/steps/${encodeURIComponent(this.slug)}`, { headers: { Accept: 'application/json' } });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			this.steps = (await res.json()).steps;
		} catch (error) {
			console.error('Failed to load steps', error);
			this.container.innerHTML = `<p class="notice">Could not load this guide. Reload the page, or read the <a href="/guide/${esc(this.slug)}.md">Markdown version</a>.</p>`;
			return;
		}

		const state = this.loadState();
		this.steps.forEach((step, si) =>
			step.checkpoints.forEach((cp, ci) => {
				cp.completed = Boolean(state.checkpoints?.[`${si}-${ci}`]);
			}),
		);
		this.current = this.indexFromHash() ?? Math.min(state.currentStep ?? 0, this.steps.length);

		this.syncNavOpen();
		this.desktop.addEventListener('change', () => this.syncNavOpen());
		this.bindEvents();
		this.render({ focus: false });
		window.onboardingGuide = this.publicApi();
		document.dispatchEvent(new CustomEvent('guide:ready'));
	}

	// ---------------------------------------------------------------- state
	loadState() {
		try {
			return JSON.parse(localStorage.getItem(this.storageKey)) ?? { currentStep: 0, checkpoints: {} };
		} catch {
			return { currentStep: 0, checkpoints: {} };
		}
	}

	saveState() {
		const checkpoints = {};
		this.steps.forEach((step, si) =>
			step.checkpoints.forEach((cp, ci) => {
				if (cp.completed) checkpoints[`${si}-${ci}`] = true;
			}),
		);
		try {
			localStorage.setItem(this.storageKey, JSON.stringify({ currentStep: this.current, checkpoints }));
		} catch {
			/* storage unavailable: progress lasts for this page view only */
		}
	}

	requiredLeft(index) {
		return this.steps[index].checkpoints.filter((cp) => !cp.optional && !cp.completed);
	}
	// A step is complete when its required checkpoints are checked. A step with only
	// optional checkpoints is complete once all of them are checked, so it is not
	// shown as done before the user has looked at it.
	isComplete(index) {
		const cps = this.steps[index].checkpoints;
		return cps.some((cp) => !cp.optional) ? this.requiredLeft(index).length === 0 : cps.length > 0 && cps.every((cp) => cp.completed);
	}

	// ----------------------------------------------------------- navigation
	indexFromHash() {
		if (location.hash === '#complete') return this.steps.length;
		const m = location.hash.match(/^#step-(\d+)$/);
		if (!m) return undefined;
		const n = Number(m[1]);
		return n >= 1 && n <= this.steps.length ? n - 1 : undefined;
	}

	goTo(index) {
		const hash = index >= this.steps.length ? '#complete' : `#step-${index + 1}`;
		if (location.hash === hash) this.show(index);
		else location.hash = hash; // hashchange -> show()
	}

	show(index, { focus = true } = {}) {
		this.current = Math.max(0, Math.min(index, this.steps.length));
		this.render({ focus });
		if (!this.desktop.matches) this.navDetails.open = false;
	}

	syncNavOpen() {
		this.navDetails.open = this.desktop.matches;
	}

	// -------------------------------------------------------------- render
	render({ focus }) {
		this.renderNav();
		this.renderStep();
		this.updateProgress();
		this.saveState();
		if (focus) {
			const heading = $('#step-title', this.container);
			heading?.focus({ preventScroll: true });
			this.container.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		}
	}

	renderNav() {
		const groups = [];
		this.steps.forEach((step, i) => {
			let g = groups[groups.length - 1];
			if (!g || g.phase !== step.phase) groups.push((g = { phase: step.phase, title: step.phaseTitle, items: [] }));
			g.items.push(i);
		});
		$('#step-nav-list').innerHTML = groups
			.map(
				(g) => `<li>
	<span class="phase-label">Phase ${esc(g.phase)} · ${esc(g.title)}</span>
	<ol class="phase-steps">${g.items
		.map((i) => {
			const done = this.isComplete(i);
			const current = i === this.current ? ' aria-current="step"' : '';
			return `<li><a class="step-link${done ? ' is-complete' : ''}" href="#step-${i + 1}"${current}><span class="step-num" aria-hidden="true">${i + 1}</span><span><span class="sr-only">Step ${i + 1}: </span>${esc(this.steps[i].title)}${done ? '<span class="sr-only"> (completed)</span>' : ''}</span></a></li>`;
		})
		.join('')}</ol>
</li>`,
			)
			.join('');
		const done = this.steps.filter((_, i) => this.isComplete(i)).length;
		$('#nav-count').textContent = `${done}/${this.steps.length} done`;
	}

	renderStep() {
		if (this.current >= this.steps.length) return this.renderCompletion();
		const i = this.current;
		const step = this.steps[i];

		const dashboard = step.dashboardLink
			? `<div class="step-header-actions"><a class="btn btn-secondary btn-sm" href="${esc(safeHref(step.dashboardLink))}" target="_blank" rel="noopener">Open in Cloudflare dashboard ${ICON.external}${NEW_TAB}</a></div>`
			: '';
		const time = step.estimatedTime ? `<ul class="meta-list" aria-label="Step details"><li>About ${esc(step.estimatedTime)}</li></ul>` : '';

		const alerts = step.alerts?.length
			? `<div class="alert-list">${step.alerts
					.map(
						(a) =>
							`<div class="alert alert-${a.type === 'warning' ? 'warning' : 'info'}" role="note">${a.type === 'warning' ? ICON.warning : ICON.info}<div><strong>${esc(a.title)}:</strong> ${inlineMd(a.body)}</div></div>`,
					)
					.join('')}</div>`
			: '';

		const flow = step.flow?.length
			? `<section class="flow" aria-label="Request flow">
	<h3 class="block-title">Request flow</h3>
	<div class="flow-chain">${step.flow.map((n) => `<span class="flow-node">${esc(n.label)}</span>`).join('<span class="flow-arrow" aria-hidden="true">→</span>')}</div>
	<ol class="flow-notes">${step.flow.filter((n) => n.note).map((n) => `<li><code>${esc(n.label)}</code>: ${esc(n.note)}</li>`).join('')}</ol>
</section>`
			: '';

		const commands = step.commands?.length
			? `<section aria-label="Commands"><h3 class="block-title">Commands</h3><div class="alert-list">${step.commands
					.map(
						(c) => `<div class="code-block">
	<div class="code-head"><span>${esc(c.title || c.language)}</span><button type="button" class="btn btn-ghost btn-sm" data-action="copy">${ICON.copy}<span>Copy</span></button></div>
	<pre tabindex="0"><code>${esc(c.code)}</code></pre>
</div>`,
					)
					.join('')}</div></section>`
			: '';

		const files = step.terraformFiles?.length
			? `<section aria-labelledby="tf-title">
	<h3 class="block-title" id="tf-title">Terraform templates (provider v5)</h3>
	<ul class="file-list">${step.terraformFiles
		.map(
			(f) => `<li class="file-item">
		<div class="file-item-text"><span class="file-item-name">${esc(f.name)}</span><span class="file-item-desc">${esc(f.description)}</span></div>
		<div class="file-item-actions">
			<button type="button" class="icon-btn" data-action="view-file" data-path="${esc(safeHref(f.path))}" data-name="${esc(f.name)}" aria-label="View ${esc(f.name)}">${ICON.eye}</button>
			<a class="icon-btn" href="${esc(safeHref(f.path))}" download="${esc(f.name)}" aria-label="Download ${esc(f.name)}">${ICON.download}</a>
		</div>
	</li>`,
		)
		.join('')}</ul>
	<div class="block-actions">
		<button type="button" class="btn btn-secondary btn-sm" data-action="download-all">${ICON.download} Download all files</button>
		${extLink('https://github.com/cloudflare/terraform-provider-cloudflare', 'Provider on GitHub')}
	</div>
</section>`
			: '';

		const images = step.images?.length
			? `<div class="figure-list">${step.images
					.map(
						(src, n) =>
							`<figure class="step-figure"><img src="${esc(safeHref(src))}" alt="Screenshot ${n + 1} for: ${esc(step.title)}" loading="lazy" decoding="async"><figcaption>Dashboard screenshot${step.images.length > 1 ? ` ${n + 1}` : ''}</figcaption></figure>`,
					)
					.join('')}</div>`
			: '';

		const checkpoints = `<section aria-labelledby="cp-title">
	<div class="checkpoints-head"><h3 class="block-title" id="cp-title">Checkpoints</h3><span class="checkpoint-summary" id="cp-summary"></span></div>
	<ul class="checkpoint-list">${step.checkpoints
		.map(
			(cp, ci) => `<li class="checkpoint${cp.completed ? ' is-done' : ''}">
		<input type="checkbox" id="cp-${i}-${ci}" data-checkpoint="${ci}"${cp.completed ? ' checked' : ''}${cp.optional ? '' : ' aria-describedby="cp-required-note"'}>
		<label for="cp-${i}-${ci}">${esc(cp.label)}</label>
		${cp.optional ? '<span class="badge">Optional</span>' : ''}
	</li>`,
		)
		.join('')}</ul>
	<p class="sr-only" id="cp-required-note">Required to continue</p>
</section>`;

		const docs = step.documentation?.length
			? `<aside class="step-resources" aria-labelledby="docs-title">
	<h3 class="block-title" id="docs-title">Official documentation</h3>
	<ul class="doc-links">${step.documentation.map((url) => `<li>${extLink(url, esc(this.docLabel(url)))}</li>`).join('')}</ul>
</aside>`
			: '';

		const last = i === this.steps.length - 1;
		this.container.innerHTML = `<header class="step-header">
	<p class="step-kicker">Step ${i + 1} of ${this.steps.length} · Phase ${esc(step.phase)}: ${esc(step.phaseTitle)}</p>
	<h2 class="step-title" id="step-title" tabindex="-1">${esc(step.title)}</h2>
	${time}
	${dashboard}
</header>
<p class="step-description">${esc(step.description)}</p>
<div class="step-body">
	<div class="step-primary">${alerts}${flow}${commands}${files}${images}${checkpoints}</div>
	${docs}
</div>
<nav class="step-actions" aria-label="Step navigation">
	<button type="button" class="btn btn-secondary" data-action="prev"${i === 0 ? ' disabled' : ''}>${ICON.prev} Previous</button>
	<div class="next-wrap">
		<span class="next-hint" id="next-hint"></span>
		<button type="button" class="btn btn-primary" data-action="next" aria-describedby="next-hint">${last ? 'Finish guide' : 'Next step'} ${ICON.next}</button>
	</div>
</nav>`;
		this.updateStepStatus();
	}

	renderCompletion() {
		this.container.innerHTML = `<div class="completion step-header">
	<div class="completion-icon">${ICON.check}</div>
	<h2 class="step-title" id="step-title" tabindex="-1">All steps complete</h2>
	<p>You worked through every required checkpoint of ${esc(this.title)}. Keep your rollback plan and monitoring in place until the change has been stable for a while.</p>
	<div class="block-actions">
		<button type="button" class="btn btn-secondary" data-action="goto" data-index="0">Review from step 1</button>
		<button type="button" class="btn btn-ghost" data-action="reset">Reset progress</button>
	</div>
</div>`;
	}

	/** Checkpoint summary + Next button state, updated in place (keeps keyboard focus). */
	updateStepStatus() {
		const step = this.steps[this.current];
		if (!step) return;
		const required = step.checkpoints.filter((cp) => !cp.optional);
		const left = this.requiredLeft(this.current).length;
		const summary = $('#cp-summary', this.container);
		if (summary) summary.textContent = required.length ? `${required.length - left} of ${required.length} required done` : 'All optional';
		const next = $('[data-action="next"]', this.container);
		const hint = $('#next-hint', this.container);
		if (next) next.setAttribute('aria-disabled', String(left > 0));
		if (hint) hint.textContent = left > 0 ? `${left} required checkpoint${left === 1 ? '' : 's'} left` : '';
	}

	updateProgress() {
		const counted = this.steps.map((s, i) => ({ s, i })).filter(({ s }) => s.countsTowardProgress !== false && s.checkpoints.some((cp) => !cp.optional));
		const done = counted.filter(({ i }) => this.isComplete(i)).length;
		const pct = counted.length ? Math.round((done / counted.length) * 100) : 0;
		const position = this.current >= this.steps.length ? 'Finished' : `Step ${this.current + 1} of ${this.steps.length}`;
		$('#progress-text').textContent = `${position} · ${done} of ${counted.length} required steps complete`;
		$('#progress-percentage').textContent = `${pct}%`;
		$('#progress-fill').style.width = `${pct}%`;
		const bar = $('#progress-bar');
		bar.setAttribute('aria-valuenow', String(pct));
		bar.setAttribute('aria-valuetext', `${pct}% complete`);
	}

	docLabel(url) {
		try {
			const u = new URL(url);
			const parts = u.pathname.split('/').filter(Boolean);
			const tail = parts.slice(-2).join(' / ') || u.hostname;
			return (u.hostname === 'developers.cloudflare.com' ? '' : `${u.hostname}: `) + tail.replace(/-/g, ' ') + (u.hash ? ` (${u.hash.slice(1).replace(/-/g, ' ')})` : '');
		} catch {
			return url;
		}
	}

	announce(message) {
		this.live.textContent = '';
		requestAnimationFrame(() => (this.live.textContent = message));
	}

	setCheckpoint(stepIndex, checkpointIndex, done) {
		const cp = this.steps[stepIndex]?.checkpoints[checkpointIndex];
		if (!cp) return false;
		cp.completed = Boolean(done);
		if (stepIndex === this.current) {
			const input = $(`#cp-${stepIndex}-${checkpointIndex}`, this.container);
			if (input) {
				input.checked = cp.completed;
				input.closest('.checkpoint')?.classList.toggle('is-done', cp.completed);
			}
			this.updateStepStatus();
		}
		this.renderNav();
		this.updateProgress();
		this.saveState();
		return true;
	}

	reset() {
		const any = this.steps.some((s) => s.checkpoints.some((cp) => cp.completed));
		if (any && !confirm('Reset all progress for this guide? This cannot be undone.')) return;
		this.steps.forEach((s) => s.checkpoints.forEach((cp) => (cp.completed = false)));
		try {
			localStorage.removeItem(this.storageKey);
		} catch {
			/* ignore */
		}
		history.replaceState(null, '', location.pathname);
		this.show(0);
		this.announce('Progress reset');
	}

	// -------------------------------------------------------------- events
	bindEvents() {
		window.addEventListener('hashchange', () => {
			const index = this.indexFromHash();
			if (index !== undefined) this.show(index);
		});

		this.container.addEventListener('change', (e) => {
			const input = e.target.closest('input[data-checkpoint]');
			if (input) this.setCheckpoint(this.current, Number(input.dataset.checkpoint), input.checked);
		});

		// Hide screenshots that fail to load (inline onerror is blocked by the CSP).
		this.container.addEventListener('error', (e) => e.target?.tagName === 'IMG' && e.target.closest('figure')?.remove(), true);

		document.addEventListener('click', (e) => {
			const el = e.target.closest('[data-action]');
			if (!el) return;
			const action = el.dataset.action;
			if (action === 'prev') this.goTo(this.current - 1);
			else if (action === 'next') this.onNext();
			else if (action === 'goto') this.goTo(Number(el.dataset.index));
			else if (action === 'reset') this.reset();
			else if (action === 'copy') this.copy(el.closest('.code-block')?.querySelector('code')?.textContent ?? '', el);
			else if (action === 'view-file') this.viewFile(el.dataset.path, el.dataset.name);
			else if (action === 'download-all') this.downloadAll();
			else if (action === 'dialog-copy') this.copy($('#file-dialog-code').textContent, el);
			else if (action === 'dialog-close') $('#file-dialog').close();
		});

		// Close the step list after choosing a step on small screens.
		$('#step-nav-list').addEventListener('click', (e) => {
			if (e.target.closest('a') && !this.desktop.matches) this.navDetails.open = false;
		});
	}

	onNext() {
		const left = this.requiredLeft(this.current);
		if (left.length) {
			const ci = this.steps[this.current].checkpoints.indexOf(left[0]);
			$(`#cp-${this.current}-${ci}`, this.container)?.focus();
			this.announce(`${left.length} required checkpoint${left.length === 1 ? '' : 's'} left before you can continue.`);
			return;
		}
		this.goTo(this.current + 1);
	}

	async copy(text, button) {
		try {
			await navigator.clipboard.writeText(text);
			const label = button.querySelector('span') ?? button;
			const original = label.textContent;
			label.textContent = 'Copied';
			this.announce('Copied to clipboard');
			setTimeout(() => (label.textContent = original), 2000);
		} catch {
			this.announce('Copy failed. Select the text and copy it manually.');
		}
	}

	async viewFile(path, name) {
		const dialog = $('#file-dialog');
		try {
			const res = await fetch(path);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			$('#file-dialog-code').textContent = await res.text();
		} catch {
			$('#file-dialog-code').textContent = `Could not load ${name}. Use the download link instead.`;
		}
		$('#file-dialog-title').textContent = name;
		const download = $('#file-dialog-download');
		download.href = path;
		download.setAttribute('download', name);
		dialog.showModal();
	}

	async downloadAll() {
		const files = this.steps[this.current]?.terraformFiles ?? [];
		for (const f of files) {
			const a = document.createElement('a');
			a.href = safeHref(f.path);
			a.download = f.name;
			document.body.append(a);
			a.click();
			a.remove();
			await new Promise((r) => setTimeout(r, 300));
		}
	}

	/** Minimal API for WebMCP tools (public/js/webmcp.js). */
	publicApi() {
		const app = this;
		const stepSummary = (i) => {
			const s = app.steps[i];
			return {
				number: i + 1,
				id: s.id,
				title: s.title,
				phase: `${s.phase}: ${s.phaseTitle}`,
				description: s.description,
				warnings: (s.alerts ?? []).map((a) => `${a.title}: ${a.body}`),
				checkpoints: s.checkpoints.map((cp) => ({ id: cp.id, label: cp.label, optional: cp.optional, done: cp.completed })),
				documentation: s.documentation,
			};
		};
		return {
			slug: app.slug,
			title: app.title,
			stepCount: () => app.steps.length,
			currentStep: () => (app.current < app.steps.length ? stepSummary(app.current) : { complete: true }),
			goTo: (number) => {
				if (!Number.isInteger(number) || number < 1 || number > app.steps.length) return false;
				app.goTo(number - 1);
				return true;
			},
			setCheckpoint: (number, checkpoint, done) => {
				const si = number - 1;
				const step = app.steps[si];
				if (!step) return false;
				const ci = typeof checkpoint === 'number' ? checkpoint - 1 : step.checkpoints.findIndex((cp) => cp.id === checkpoint);
				return app.setCheckpoint(si, ci, done);
			},
			progress: () => ({
				currentStep: Math.min(app.current + 1, app.steps.length),
				totalSteps: app.steps.length,
				completedSteps: app.steps.filter((_, i) => app.isComplete(i)).map((s, i) => s.id),
				percent: Number($('#progress-percentage').textContent.replace('%', '')),
			}),
		};
	}
}

new GuideApp().init();
