// src/guides/types.ts

import type { GuideStep } from '../types';

export type GuideStatus = 'available' | 'coming-soon' | 'beta';

export type ProductCategory = 'application-services' | 'cloudflare-one' | 'developer-platform';

export interface GuideMetadata {
	id: string;
	slug: string;
	title: string;
	shortTitle: string;
	/** One-sentence summary used in listings, sitemap-adjacent metadata and MCP results. */
	description: string;
	/** Second line under the page heading. */
	subtitle: string;
	/** Longer introduction shown on the guide page and at the top of the Markdown version. */
	intro: string;
	/** Browser tab title. */
	pageTitle: string;
	category: ProductCategory;
	status: GuideStatus;
	icon?: string;
	estimatedDuration?: string;
	tags?: string[];
	version?: string;
	lastUpdated?: string;
	/** When true, the guide is reachable by URL but hidden from listings, sitemap, llms.txt and MCP list_guides. */
	draft?: boolean;
}

/** Registry entry: metadata plus the steps it renders. */
export interface GuideDefinition extends GuideMetadata {
	steps: GuideStep[];
}

export interface GuideCategory {
	id: ProductCategory;
	title: string;
	description: string;
	icon: string;
	color: string;
	guides: GuideDefinition[];
}
