// src/openapi.ts
// OpenAPI 3.1 description of the public JSON API. Keep in sync with src/routes/api.ts
// (test/api.test.ts checks that every documented path answers).

export function openApiDocument(origin: string) {
	const slugParam = {
		name: 'slug',
		in: 'path',
		required: true,
		description: 'Guide slug, for example `zero-downtime-migration`. List slugs with GET /api/guides.',
		schema: { type: 'string', pattern: '^[a-z0-9-]+$' },
	};
	const notFound = { description: 'Unknown guide', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };

	return {
		openapi: '3.1.0',
		info: {
			title: 'Cloudflare Onboarding Guides API',
			version: '1.0.0',
			description:
				'Read-only JSON API for the onboarding guides. The same content is available as Markdown (send `Accept: text/markdown` to a guide page, or append `.md`) and through the MCP server at `/mcp`. Unofficial; not endorsed by Cloudflare.',
			license: { name: 'See repository', url: 'https://github.com/DavidJKTofan/cf-zone-domain-onboarding' },
		},
		servers: [{ url: origin }],
		externalDocs: { description: 'API documentation', url: `${origin}/docs/api` },
		paths: {
			'/api/guides': {
				get: {
					operationId: 'listGuides',
					summary: 'List guide categories and guide metadata',
					responses: {
						'200': {
							description: 'Categories with their guides (metadata only, no steps)',
							content: {
								'application/json': {
									schema: {
										type: 'object',
										properties: { categories: { type: 'array', items: { $ref: '#/components/schemas/Category' } } },
									},
								},
							},
						},
					},
				},
			},
			'/api/guides/{slug}': {
				get: {
					operationId: 'getGuide',
					summary: 'Get metadata for one guide',
					parameters: [slugParam],
					responses: {
						'200': { description: 'Guide metadata', content: { 'application/json': { schema: { $ref: '#/components/schemas/Guide' } } } },
						'404': notFound,
					},
				},
			},
			'/api/steps/{slug}': {
				get: {
					operationId: 'getGuideSteps',
					summary: 'Get all steps of a guide',
					parameters: [slugParam],
					responses: {
						'200': {
							description: 'Ordered steps',
							content: {
								'application/json': {
									schema: { type: 'object', properties: { steps: { type: 'array', items: { $ref: '#/components/schemas/Step' } } } },
								},
							},
						},
						'404': notFound,
					},
				},
			},
			'/api/management': {
				get: {
					operationId: 'listManagementTools',
					summary: 'Ways to make the changes in a Cloudflare account, with guidance for AI agents',
					description:
						'This API is read-only. To apply a guide, use one of these tools: agents should prefer the cf CLI or the Cloudflare API MCP server (agentPreferred: true).',
					responses: {
						'200': {
							description: 'Tools and agent guidance',
							content: {
								'application/json': {
									schema: {
										type: 'object',
										required: ['agentGuidance', 'tools'],
										properties: {
											description: { type: 'string' },
											agentGuidance: { type: 'array', items: { type: 'string' } },
											tools: { type: 'array', items: { $ref: '#/components/schemas/ManagementTool' } },
										},
									},
								},
							},
						},
					},
				},
			},
			'/api/documentation': {
				get: {
					operationId: 'getDocumentationLinks',
					summary: 'Cloudflare documentation links for the domain migration guide, grouped by topic',
					responses: { '200': { description: 'Map of topic to documentation URLs', content: { 'application/json': { schema: { type: 'object' } } } } },
				},
			},
			'/api/health': {
				get: {
					operationId: 'health',
					summary: 'Health check',
					responses: { '200': { description: 'Service is up', content: { 'application/json': { schema: { type: 'object', properties: { status: { const: 'ok' } } } } } } },
				},
			},
		},
		components: {
			schemas: {
				Error: { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] },
				ManagementTool: {
					type: 'object',
					required: ['id', 'name', 'agentPreferred', 'summary', 'start', 'url', 'links'],
					properties: {
						id: { type: 'string', enum: ['cf-cli', 'cloudflare-api-mcp', 'dashboard', 'api', 'sdks', 'terraform'] },
						name: { type: 'string' },
						agentPreferred: { type: 'boolean', description: 'One of the paths AI agents should use first' },
						agentPreferredWhen: { type: 'string', description: 'Which agents should pick this tool' },
						summary: { type: 'string', description: 'Text with `inline code` in backticks' },
						start: { type: 'string', description: 'How to get started. Text with `inline code` in backticks' },
						url: { type: 'string', format: 'uri' },
						links: {
							type: 'array',
							items: { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string', format: 'uri' } } },
						},
					},
				},
				Category: {
					type: 'object',
					properties: {
						id: { type: 'string' },
						title: { type: 'string' },
						description: { type: 'string' },
						guides: { type: 'array', items: { $ref: '#/components/schemas/Guide' } },
					},
				},
				Guide: {
					type: 'object',
					required: ['id', 'slug', 'title', 'description', 'category', 'status'],
					properties: {
						id: { type: 'string' },
						slug: { type: 'string' },
						title: { type: 'string' },
						shortTitle: { type: 'string' },
						description: { type: 'string' },
						subtitle: { type: 'string' },
						intro: { type: 'string' },
						category: { type: 'string', enum: ['application-services', 'cloudflare-one', 'developer-platform'] },
						status: { type: 'string', enum: ['available', 'coming-soon', 'beta'] },
						estimatedDuration: { type: 'string' },
						tags: { type: 'array', items: { type: 'string' } },
						version: { type: 'string' },
						draft: { type: 'boolean', description: 'Work in progress: hidden from public listings' },
						stepCount: { type: 'integer' },
						links: {
							type: 'object',
							properties: { html: { type: 'string', format: 'uri' }, markdown: { type: 'string', format: 'uri' }, steps: { type: 'string', format: 'uri' } },
						},
					},
				},
				Step: {
					type: 'object',
					required: ['id', 'title', 'description', 'checkpoints', 'documentation', 'phase', 'phaseTitle'],
					properties: {
						id: { type: 'string' },
						title: { type: 'string' },
						description: { type: 'string' },
						status: { type: 'string' },
						estimatedTime: { type: 'string' },
						phase: { type: 'integer' },
						phaseTitle: { type: 'string' },
						dashboardLink: { type: 'string', format: 'uri' },
						countsTowardProgress: { type: 'boolean' },
						checkpoints: {
							type: 'array',
							items: {
								type: 'object',
								properties: { id: { type: 'string' }, label: { type: 'string' }, optional: { type: 'boolean' }, completed: { type: 'boolean' } },
							},
						},
						documentation: { type: 'array', items: { type: 'string', format: 'uri' } },
						images: { type: 'array', items: { type: 'string' } },
						alerts: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									type: { type: 'string', enum: ['info', 'warning'] },
									title: { type: 'string' },
									body: { type: 'string', description: 'Inline Markdown: **bold**, *italic*, `code`, [text](https://...), line breaks' },
								},
							},
						},
						commands: {
							type: 'array',
							items: {
								type: 'object',
								properties: { title: { type: 'string' }, language: { type: 'string', enum: ['bash', 'text'] }, code: { type: 'string' } },
							},
						},
						flow: {
							type: 'array',
							items: { type: 'object', properties: { label: { type: 'string' }, role: { type: 'string' }, note: { type: 'string' } } },
						},
						terraformFiles: {
							type: 'array',
							items: { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' }, path: { type: 'string' } } },
						},
					},
				},
			},
		},
	};
}
