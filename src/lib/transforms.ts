/**
 * Parsing helpers for FoodsDictionary.co.il.
 *
 * Pages are served as Hebrew windows-1255, so response bytes must be decoded
 * with that encoding (not UTF-8). Product nutrition lives in a fixed-order
 * table where each value carries an `id="currentValueN" data-start="..."`
 * attribute; the index N maps deterministically to a nutrient (see NUTRIENT_INDEX).
 */

export class ValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ValidationError";
	}
}

/** Per-100g nutrition for a single food. */
export interface FoodNutrition {
	name: string;
	caloriesPer100g: number;
	proteinPer100g: number;
	carbsPer100g: number;
	fatPer100g: number;
	sugarPer100g?: number;
	fiberPer100g?: number;
	sodiumMgPer100g?: number;
	servingSize?: string;
	sourceUrl: string;
}

/**
 * Fixed column index → nutrient mapping in the FoodsDictionary nutrition table
 * (standard Israeli food-label order). Verified across multiple products.
 *   0 קלוריות (calories)        1 חלבונים (protein)      2 פחמימות (carbs)
 *   3 מתוכן סוכרים (sugars)     4 שומנים (fat)           5 שומן רווי (sat fat)
 *   8 נתרן (sodium, mg)         9 סיבים תזונתיים (fiber)
 */
const NUTRIENT_INDEX = {
	calories: 0,
	protein: 1,
	carbs: 2,
	sugar: 3,
	fat: 4,
	sodium: 8,
	fiber: 9,
} as const;

/** Decode a fetched FoodsDictionary response body (windows-1255) to a string. */
export function decodeWin1255(buffer: ArrayBuffer): string {
	return new TextDecoder("windows-1255").decode(buffer);
}

/** Coerce a numeric string ("26.5", " 215 ", "1,234") to a number; NaN → undefined. */
function toNum(value: string | undefined): number | undefined {
	if (value == null) {
		return undefined;
	}
	const n = Number.parseFloat(value.replace(/,/g, "").trim());
	return Number.isFinite(n) ? n : undefined;
}

/** Pull a single `currentValue{idx}` data-start value out of the page HTML. */
function readValue(html: string, idx: number): number | undefined {
	const m = html.match(new RegExp(`currentValue${idx}"\\s+data-start="([^"]*)"`));
	return toNum(m?.[1]);
}

/** Decode common HTML entities found in titles (numeric + a few named). */
function decodeEntities(s: string): string {
	return s
		.replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, '"')
		.replace(/&#37;/g, "%")
		.replace(/&nbsp;/g, " ")
		.trim();
}

/** True if the page is a FoodsDictionary "not found" page (no nutrition table). */
export function isNotFound(html: string): boolean {
	return !/currentValue0"\s+data-start=/.test(html);
}

/**
 * Parse a FoodsDictionary product page into per-100g nutrition.
 * Returns null when the page has no nutrition table (e.g. a 404 page).
 */
export function parseProductNutrition(html: string, sourceUrl: string): FoodNutrition | null {
	if (isNotFound(html)) {
		return null;
	}

	const calories = readValue(html, NUTRIENT_INDEX.calories);
	const protein = readValue(html, NUTRIENT_INDEX.protein);
	const carbs = readValue(html, NUTRIENT_INDEX.carbs);
	const fat = readValue(html, NUTRIENT_INDEX.fat);

	// Calories is the minimal signal that this is a real product page.
	if (calories == null) {
		return null;
	}

	const titleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
	const name = titleMatch ? decodeEntities(titleMatch[1]) : "Unknown";

	const sizeMatch = html.match(/id="sizeNameTd"[^>]*>([^<]+)</);
	const servingSize = sizeMatch ? decodeEntities(sizeMatch[1]) : undefined;

	return {
		name,
		caloriesPer100g: calories,
		proteinPer100g: protein ?? 0,
		carbsPer100g: carbs ?? 0,
		fatPer100g: fat ?? 0,
		sugarPer100g: readValue(html, NUTRIENT_INDEX.sugar),
		fiberPer100g: readValue(html, NUTRIENT_INDEX.fiber),
		sodiumMgPer100g: readValue(html, NUTRIENT_INDEX.sodium),
		servingSize,
		sourceUrl,
	};
}

/** Parse the getSuggestions.php JSON body into a clean list of name strings. */
export function parseSuggestions(jsonText: string): string[] {
	try {
		const data = JSON.parse(jsonText) as { suggestions?: unknown };
		if (Array.isArray(data.suggestions)) {
			return data.suggestions
				.filter((s): s is string => typeof s === "string")
				.map((s) => s.trim())
				.filter((s) => s.length > 0);
		}
	} catch {
		/* fall through */
	}
	return [];
}
