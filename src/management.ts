// src/management.ts
// The ways to make the changes these guides describe, and how AI agents should choose between
// them. One source for every surface: guide Markdown, /index.md, llms.txt, SKILL.md, the MCP
// server, the JSON API (/api/management) and the HTML pages. Text may use `inline code` in
// backticks and nothing else (no other Markdown, no HTML): renderers turn the backticks into code.

export interface ManagementLink {
	label: string;
	url: string;
}

export interface ManagementTool {
	id: 'cf-cli' | 'cloudflare-api-mcp' | 'dashboard' | 'api' | 'sdks' | 'terraform';
	name: string;
	/** One of the two paths agents should use first. */
	agentPreferred: boolean;
	/** For preferred tools: which agents should pick it, completing "Preferred for ...". */
	agentPreferredWhen?: string;
	/** What it is and who it suits. */
	summary: string;
	/** How to get started. */
	start: string;
	/** Main documentation page. */
	url: string;
	links: ManagementLink[];
}

export const MANAGEMENT_TOOLS: ManagementTool[] = [
	{
		id: 'cf-cli',
		name: 'cf CLI',
		agentPreferred: true,
		agentPreferredWhen: 'agents that can run shell commands',
		summary:
			'One command-line interface for the whole public Cloudflare API, with more than 2,900 commands. Results are JSON, and every command can preview its request.',
		start:
			'Install with `npm install --global cf`, then sign in with `cf auth login` (or set `CLOUDFLARE_API_TOKEN`). Find a command with `cf cli search "<task>"`, inspect it with `cf schema <command>`, and preview it with `--dry-run`.',
		url: 'https://developers.cloudflare.com/cf/',
		links: [
			{ label: 'Use cf with coding agents', url: 'https://developers.cloudflare.com/cf/agents/' },
			{ label: 'Manage resources from the command line', url: 'https://developers.cloudflare.com/cf/get-started/resources/' },
		],
	},
	{
		id: 'cloudflare-api-mcp',
		name: 'Cloudflare API MCP server',
		agentPreferred: true,
		agentPreferredWhen: 'agents that connect through MCP rather than a shell',
		summary: 'Remote MCP server at `https://mcp.cloudflare.com/mcp` that covers the entire Cloudflare API and the developer documentation.',
		start:
			'Add `https://mcp.cloudflare.com/mcp` to your MCP client and authorize with OAuth, or send an API token as a bearer token for automation. Use `search` to find an endpoint, `execute` to call it, and `docs` to search the documentation.',
		url: 'https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/',
		links: [{ label: 'Cloudflare MCP repository', url: 'https://github.com/cloudflare/mcp' }],
	},
	{
		id: 'dashboard',
		name: 'Cloudflare dashboard',
		agentPreferred: false,
		summary: 'The web interface. Steps that have a dashboard page link straight to it.',
		start: 'Sign in and follow the dashboard link in each step.',
		url: 'https://dash.cloudflare.com/',
		links: [],
	},
	{
		id: 'api',
		name: 'Cloudflare API',
		agentPreferred: false,
		summary: 'The REST API behind every other tool. Call it with curl from scripts; the guides include curl examples.',
		start: 'Create an API token with only the permissions you need, and send it as `Authorization: Bearer <token>` to `https://api.cloudflare.com/client/v4`.',
		url: 'https://developers.cloudflare.com/api/',
		links: [{ label: 'Create an API token', url: 'https://developers.cloudflare.com/fundamentals/api/get-started/create-token/' }],
	},
	{
		id: 'sdks',
		name: 'SDKs (TypeScript, Python, Go)',
		agentPreferred: false,
		summary: 'Official libraries for calling the API from your own applications and automation.',
		start: 'Install the `cloudflare` package (npm or pip) or the `cloudflare-go` module, and read the API token from `CLOUDFLARE_API_TOKEN`.',
		url: 'https://developers.cloudflare.com/fundamentals/api/reference/sdks/',
		links: [],
	},
	{
		id: 'terraform',
		name: 'Terraform',
		agentPreferred: false,
		summary: 'Infrastructure as code with the Cloudflare provider (v5): version, review and roll back configuration. The guides include starter templates.',
		start: 'Use the `cloudflare/cloudflare` provider (`~> 5.30`) with `CLOUDFLARE_API_TOKEN` set.',
		url: 'https://developers.cloudflare.com/terraform/',
		links: [{ label: 'Provider documentation', url: 'https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs' }],
	},
];

/** How an AI agent should apply the guides. Ordered by importance. */
export const AGENT_GUIDANCE: string[] = [
	"This site only describes the steps: its pages, JSON API, Markdown and MCP server are read-only. Make the changes in the user's Cloudflare account with the `cf` CLI if you can run shell commands, or with the Cloudflare API MCP server if you connect through MCP. Use the API, an SDK or Terraform when the user's project already does.",
	'Confirm each change with the user before you make it, especially nameserver, DNSSEC, proxy status and delete operations. Preview `cf` commands with `--dry-run` first.',
	'Use the narrowest credentials: `cf auth login` or OAuth when a person is present, a scoped API token in `CLOUDFLARE_API_TOKEN` for unattended runs. Never ask the user to paste a token into the conversation.',
	'Keep `cf cli search` and `cf docs search` queries generic: describe the task, without domains, account IDs, email addresses or tokens.',
	"Some steps happen outside Cloudflare, such as changing nameservers at a third-party registrar or adding records at the current DNS provider. Ask the user to do those, then verify the result with the step's commands.",
];

export const PREFERRED_AGENT_TOOLS = MANAGEMENT_TOOLS.filter((t) => t.agentPreferred);
