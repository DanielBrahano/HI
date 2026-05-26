/** Cloudflare bindings available to the Worker. */
export interface Env {
	MCP_OBJECT: DurableObjectNamespace;
	/** Static bearer token the MCP client must send. */
	MCP_AUTH_TOKEN: string;
}

/** Per-request props passed through to the MCP Durable Object. */
export type Props = {
	authenticated: boolean;
	baseUrl?: string;
};

/** Hono context variables. */
export interface Variables {
	props?: Props;
}
