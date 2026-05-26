import { Hono } from "hono";
import type { Env, Variables } from "../types.js";
import { FoodsDictionaryClient } from "../lib/client.js";

const utilityRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();

// Health check — reports whether the MCP token is configured and (optionally)
// whether a live FoodsDictionary lookup succeeds when ?verify=1 is passed.
utilityRoutes.get("/health", async (c) => {
	const tokenConfigured = !!c.env.MCP_AUTH_TOKEN;
	let lookupOk: boolean | undefined;
	let lookupError: string | undefined;

	if (c.req.query("verify") === "1") {
		try {
			const client = new FoodsDictionaryClient();
			const food = await client.getNutritionByName("בננה");
			lookupOk = !!food && food.caloriesPer100g > 0;
		} catch (error) {
			lookupOk = false;
			lookupError = error instanceof Error ? error.message : "Unknown error";
		}
	}

	return c.json({
		status: "healthy",
		transport: "streamable-http",
		version: "1.0.0",
		auth: "static-bearer",
		token_configured: tokenConfigured,
		...(lookupOk !== undefined ? { lookup_ok: lookupOk } : {}),
		...(lookupError ? { lookup_error: lookupError } : {}),
	});
});

const PAGE_STYLE = `
	* { margin: 0; padding: 0; box-sizing: border-box; }
	body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
		line-height: 1.6; color: #1e293b; background: #f1f5f9; padding: 2rem; }
	.container { max-width: 720px; margin: 0 auto; background: #fff; border-radius: 14px;
		box-shadow: 0 10px 30px rgba(0,0,0,0.12); overflow: hidden; }
	.header { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #fff;
		padding: 2rem; }
	.header h1 { font-size: 1.8rem; }
	.body { padding: 2rem; }
	code { background: #f1f5f9; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.85rem; }
	pre { background: #0f172a; color: #e2e8f0; padding: 1rem; border-radius: 8px; overflow-x: auto;
		font-size: 0.82rem; margin: 0.6rem 0; }
	ol { margin: 0.5rem 0 0 1.2rem; } ol li { margin-bottom: 0.4rem; }
	.note { background: #dbeafe; border: 1px solid #93c5fd; border-radius: 8px; padding: 0.8rem 1rem;
		margin-top: 1rem; font-size: 0.9rem; }
	a { color: #2563eb; }
`;

// Home page
utilityRoutes.get("/", (c) => {
	return c.html(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>FoodsDictionary MCP Server</title><style>${PAGE_STYLE}</style></head>
<body><div class="container">
	<div class="header"><h1>FoodsDictionary MCP Server</h1>
		<p>Hebrew/Israeli food nutrition lookup, for use alongside the Cronometer MCP.</p></div>
	<div class="body">
		<p>This is a personal, single-user MCP server. It reads the public
			<a href="https://www.foodsdictionary.co.il">FoodsDictionary.co.il</a> site
			(no account needed) and returns per-100g nutrition for generic Hebrew foods.</p>
		<ol>
			<li>Set the bearer token Claude must send:
				<pre>wrangler secret put MCP_AUTH_TOKEN</pre></li>
			<li>Verify it works: <a href="/health?verify=1">/health?verify=1</a></li>
			<li>Add this server to Claude with your bearer token (see README).</li>
		</ol>
		<div class="note">Tool: <code>search_food_hebrew</code> — searches a Hebrew food
			name and returns calories, protein, carbs, fat (plus sugar/fiber/sodium)
			per 100g, with name suggestions. Pair with Cronometer's
			<code>create_custom_food</code> + <code>log_food</code> to log it.</div>
		<p style="margin-top:1rem"><a href="/health">Health check</a></p>
	</div>
</div></body></html>`);
});

export default utilityRoutes;
