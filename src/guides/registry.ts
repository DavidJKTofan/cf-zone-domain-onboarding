// src/guides/registry.ts
//
// The single list of guides. Every surface (landing page, guide pages, JSON API,
// Markdown, llms.txt, sitemap, MCP) reads from here. To add a guide: create its
// steps file, then add one entry below. See AGENTS.md.

import type { GuideStep } from '../types';
import type { GuideCategory, GuideDefinition, GuideMetadata, ProductCategory } from './types';
import { ZERO_DOWNTIME_MIGRATION_STEPS } from './application-services/zero-downtime-migration';
import { CLOUDFLARE_FOR_SAAS_STEPS } from './application-services/cloudflare-for-saas';
import { SASE_ONBOARDING_STEPS } from './cloudflare-one/sase-onboarding';

export const GUIDE_CATEGORIES: GuideCategory[] = [
	{
		id: 'application-services',
		title: 'Application Services',
		description: 'CDN, DNS, SSL/TLS, WAF, DDoS protection, and performance optimization for web applications.',
		icon: 'globe',
		color: '#f6821f',
		guides: [
			{
				id: 'zero-downtime-migration',
				slug: 'zero-downtime-migration',
				title: 'Zero-Downtime Domain Migration',
				shortTitle: 'Domain Migration',
				description: 'Migrate your domain to Cloudflare with zero downtime using Partial (CNAME) Setup transitioning to Full Setup.',
				subtitle: 'Domain migration checklist with Partial (CNAME) Setup to Full Setup',
				intro:
					'This interactive guide helps you safely migrate your domain to Cloudflare with zero downtime. Test configurations before making DNS changes, then transition to full Cloudflare management with confidence.',
				pageTitle: 'Cloudflare Zero-Downtime Migration Guide',
				category: 'application-services',
				status: 'available',
				icon: 'arrow-right-circle',
				estimatedDuration: '4-10 hours (over 1-3 days)',
				tags: ['dns', 'migration', 'ssl', 'proxy'],
				version: '2026.2',
				steps: ZERO_DOWNTIME_MIGRATION_STEPS,
			},
			{
				id: 'cloudflare-for-saas',
				slug: 'cloudflare-for-saas',
				title: 'Cloudflare for SaaS & Custom Hostnames',
				shortTitle: 'Custom Hostnames',
				description: 'Extend security and performance benefits to your customers via their own custom or vanity domains.',
				subtitle: 'Extend security and performance benefits to your customers via custom domains',
				intro:
					"This interactive guide helps you onboard Cloudflare for SaaS, enabling you to extend Cloudflare's security and performance benefits to your customers via their own custom or vanity domains.",
				pageTitle: 'Cloudflare for SaaS & Custom Hostnames Onboarding Guide',
				category: 'application-services',
				status: 'available',
				icon: 'users',
				estimatedDuration: '2-4 hours',
				tags: ['saas', 'custom-hostnames', 'ssl', 'vanity-domains'],
				version: '2026.12',
				steps: CLOUDFLARE_FOR_SAAS_STEPS,
			},
		],
	},
	{
		id: 'cloudflare-one',
		title: 'Cloudflare One',
		description: 'SASE platform combining Zero Trust security with network connectivity services including Access, Gateway, and Tunnel.',
		icon: 'shield',
		color: '#6366f1',
		guides: [
			{
				id: 'sase-onboarding',
				slug: 'sase-onboarding',
				title: 'SASE & Zero Trust Onboarding',
				shortTitle: 'SASE Onboarding',
				description: 'Deploy Cloudflare One SASE platform with Zero Trust security for your organization.',
				subtitle: 'Deploy Zero Trust security with ZTNA, SWG, and network connectivity',
				intro:
					'This interactive guide helps you deploy Cloudflare One SASE platform for your organization. Connect users and networks, configure security policies, and enable Zero Trust access controls.',
				pageTitle: 'Cloudflare One SASE & Zero Trust Onboarding Guide',
				category: 'cloudflare-one',
				status: 'available',
				icon: 'shield-check',
				estimatedDuration: '2-4 weeks',
				tags: ['sase', 'zero-trust', 'ztna', 'swg', 'vpn-replacement'],
				version: '2026.2',
				draft: true,
				steps: SASE_ONBOARDING_STEPS,
			},
		],
	},
	{
		id: 'developer-platform',
		title: 'Developer Platform',
		description: 'Build and deploy serverless applications with Workers, Pages, R2, D1, Durable Objects, and more.',
		icon: 'code',
		color: '#10b981',
		guides: [],
	},
];

/** Metadata only (no steps), as returned by the API. */
export function toMetadata(guide: GuideDefinition): GuideMetadata & { stepCount: number } {
	const { steps, ...meta } = guide;
	return { ...meta, stepCount: steps.length };
}

export function allGuides(): GuideDefinition[] {
	return GUIDE_CATEGORIES.flatMap((c) => c.guides);
}

/** Guides that can be opened (any status 'available', drafts included). */
export function getGuideBySlug(slug: string): GuideDefinition | undefined {
	return allGuides().find((g) => g.slug === slug);
}

/** Guides to list publicly: available and not drafts. */
export function listPublicGuides(): GuideDefinition[] {
	return allGuides().filter((g) => g.status === 'available' && !g.draft);
}

export function getGuideSteps(slug: string): GuideStep[] | undefined {
	return getGuideBySlug(slug)?.steps;
}

export function getGuidesByCategory(categoryId: ProductCategory): GuideDefinition[] {
	return GUIDE_CATEGORIES.find((c) => c.id === categoryId)?.guides ?? [];
}

export function getCategoryById(categoryId: ProductCategory): GuideCategory | undefined {
	return GUIDE_CATEGORIES.find((c) => c.id === categoryId);
}
