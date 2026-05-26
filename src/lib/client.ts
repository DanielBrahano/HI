/**
 * FoodsDictionary.co.il client.
 *
 * FoodsDictionary has no public API. This client uses two reachable endpoints
 * of the public site:
 *   - GET /services/c/getSuggestions.php?q=…   → JSON autocomplete name list
 *   - GET /Products/1/{name}                    → generic-food nutrition page
 *
 * The product search results page is rendered fully client-side (webpack) with
 * no discoverable data API, so branded items under a specific manufacturer id
 * can't be resolved programmatically. The /Products/1/{name} path resolves the
 * generic ("מילון המזון") foods — fruit, veg, meat, grains, dairy staples —
 * which is exactly the long tail a US-centric tracker handles worst.
 *
 * All pages are Hebrew windows-1255; bodies are read as ArrayBuffer and decoded
 * with the right encoding by the transforms layer.
 */

import {
	type FoodNutrition,
	decodeWin1255,
	parseProductNutrition,
	parseSuggestions,
} from "./transforms.js";

const DEFAULT_BASE_URL = "https://www.foodsdictionary.co.il";

// A realistic desktop UA — the site serves a stripped page to unknown agents.
const USER_AGENT =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

export class FoodsDictionaryError extends Error {
	status: number;
	data?: unknown;

	constructor(message: string, status: number, data?: unknown) {
		super(message);
		this.name = "FoodsDictionaryError";
		this.status = status;
		this.data = data;
	}
}

export interface FoodsDictionaryClientConfig {
	baseUrl?: string;
}

export class FoodsDictionaryClient {
	private baseUrl: string;

	constructor(config: FoodsDictionaryClientConfig = {}) {
		this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
	}

	private headers(): Record<string, string> {
		return {
			"User-Agent": USER_AGENT,
			"Accept-Language": "he-IL,he;q=0.9,en;q=0.8",
		};
	}

	/** Autocomplete: matching Hebrew food-name suggestions for a query. */
	async getSuggestions(query: string): Promise<string[]> {
		const url = `${this.baseUrl}/services/c/getSuggestions.php?q=${encodeURIComponent(query)}`;
		const res = await fetch(url, { headers: this.headers() });
		if (!res.ok) {
			throw new FoodsDictionaryError(
				`Suggestions request failed: ${res.status} ${res.statusText}`,
				res.status,
			);
		}
		// Suggestions endpoint returns UTF-8 JSON.
		const text = await res.text();
		return parseSuggestions(text);
	}

	/**
	 * Fetch per-100g nutrition for a generic food by its (Hebrew) name.
	 * Returns null if no matching generic-food page exists.
	 */
	async getNutritionByName(name: string): Promise<FoodNutrition | null> {
		const path = `/Products/1/${encodeURIComponent(name.trim())}`;
		const url = `${this.baseUrl}${path}`;
		const res = await fetch(url, { headers: this.headers() });

		if (res.status === 404) {
			return null;
		}
		if (!res.ok) {
			throw new FoodsDictionaryError(
				`Product request failed: ${res.status} ${res.statusText}`,
				res.status,
			);
		}

		const buf = await res.arrayBuffer();
		const html = decodeWin1255(buf);
		return parseProductNutrition(html, url);
	}

	/**
	 * Search: get name suggestions for the query, then resolve each (plus the
	 * raw query) to per-100g nutrition where a generic-food page exists.
	 * Returns the resolved foods (deduped by name) and the full suggestion list.
	 */
	async search(
		query: string,
		maxResults = 5,
	): Promise<{ foods: FoodNutrition[]; suggestions: string[] }> {
		const suggestions = await this.getSuggestions(query).catch(() => []);

		// Try the raw query first, then suggestions, capped to keep it snappy.
		const candidates = [query, ...suggestions];
		const seen = new Set<string>();
		const unique = candidates.filter((c) => {
			const k = c.trim();
			if (!k || seen.has(k)) {
				return false;
			}
			seen.add(k);
			return true;
		});

		const lookups = await Promise.all(
			unique.slice(0, Math.max(maxResults * 2, 8)).map((name) =>
				this.getNutritionByName(name).catch(() => null),
			),
		);

		const foods: FoodNutrition[] = [];
		const byName = new Set<string>();
		for (const f of lookups) {
			if (f && !byName.has(f.name)) {
				byName.add(f.name);
				foods.push(f);
				if (foods.length >= maxResults) {
					break;
				}
			}
		}

		return { foods, suggestions };
	}
}
