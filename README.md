# FoodsDictionary MCP Server

A personal [Model Context Protocol](https://modelcontextprotocol.io) server that
looks up Hebrew/Israeli food nutrition from the public
[FoodsDictionary.co.il](https://www.foodsdictionary.co.il) database. Built to be
used **alongside the [Cronometer MCP server](https://github.com/DanielBrahano/cronometer-mcp-server)**:
search Israeli foods here to get accurate per-100g nutrition, then log them to
Cronometer via `create_custom_food` + `log_food`.

Same architecture as the Cronometer and Hevy MCP servers — a Cloudflare Worker
(Hono + the `agents` SDK / Durable Objects) speaking streamable-HTTP MCP.

## Tool

### `search_food_hebrew`
Search a Hebrew food name and get per-100g nutrition.

| Argument | Type | Notes |
|---|---|---|
| `query` | string (required) | Hebrew food name, e.g. `בננה`, `חזה עוף`, `שמן זית`. Hebrew works far better than English. |
| `max_results` | number (optional) | Max foods to return (default 5, max 10). |

Returns calories, protein, carbs, fat (plus sugar / fiber / sodium where
available) per 100g, and a list of name suggestions to refine the query.

**Example:** `חזה עוף` → resolves both *fresh* (120 kcal, 22.5g protein) and
*cooked* (151 kcal, 28.98g protein) chicken breast.

## How it works

FoodsDictionary has no public API. This server uses two reachable parts of the
public site:

- `GET /services/c/getSuggestions.php?q=…` — autocomplete name suggestions.
- `GET /Products/1/{name}` — the generic-food ("מילון המזון") nutrition page.
  Nutrition lives in a fixed-order table (`data-start` attributes); pages are
  Hebrew **windows-1255**, decoded server-side.

The product *search results* page is rendered fully client-side with no
discoverable data API, so **branded** products under a specific manufacturer id
can't be resolved programmatically — only the generic foods (fruit, veg, meat,
grains, dairy staples), which is exactly the long tail a US-centric tracker
handles worst. For unresolved queries the tool still returns name suggestions.

## Setup

```bash
npm install

# Bearer token Claude must send (generate one):
wrangler secret put MCP_AUTH_TOKEN   # paste: openssl rand -hex 32

npm run deploy
```

Verify: open `/health?verify=1` — expect `"lookup_ok": true`.

## Connect from Claude

**Claude Desktop** (`claude_desktop_config.json`), via `mcp-remote` with the
token in the URL (no header flag needed):

```json
{
  "mcpServers": {
    "foodsdictionary": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://foodsdictionary-mcp-server.<subdomain>.workers.dev/mcp?token=YOUR_TOKEN"
      ]
    }
  }
}
```

**Claude Code CLI:**

```bash
claude mcp add --transport http foodsdictionary \
  https://foodsdictionary-mcp-server.<subdomain>.workers.dev/mcp \
  --header "Authorization: Bearer YOUR_TOKEN"
```

## Notes

- Single-user, personal use. Reads a public site; stores no credentials.
- Be considerate with request volume — it scrapes a live website.
