import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { FoodsDictionaryClient } from "./lib/client.js";
import { handleError } from "./lib/errors.js";
import type { FoodNutrition } from "./lib/transforms.js";
import type { Env, Props } from "./types.js";

function nutritionLine(f: FoodNutrition): string {
	const extras: string[] = [];
	if (f.sugarPer100g != null) extras.push(`sugar ${f.sugarPer100g}g`);
	if (f.fiberPer100g != null) extras.push(`fiber ${f.fiberPer100g}g`);
	if (f.sodiumMgPer100g != null) extras.push(`sodium ${f.sodiumMgPer100g}mg`);
	const extra = extras.length ? ` · ${extras.join(" · ")}` : "";
	const ref = f.servingSize ? ` [${f.servingSize}]` : " [per 100g]";
	return (
		`${f.name}${ref}\n` +
		`   ${f.caloriesPer100g} kcal · P ${f.proteinPer100g}g · C ${f.carbsPer100g}g · F ${f.fatPer100g}g${extra}`
	);
}

export class MyMCP extends McpAgent<Env, Record<string, never>, Props> {
	server = new McpServer({
		name: "FoodsDictionary",
		version: "1.0.0",
		title: "FoodsDictionary (Israeli Hebrew foods)",
	});

	private getClient(): FoodsDictionaryClient {
		return new FoodsDictionaryClient();
	}

	async init() {
		// ============================================
		// SEARCH HEBREW FOOD → per-100g nutrition
		// ============================================
		this.server.tool(
			"search_food_hebrew",
			{
				query: z
					.string()
					.describe(
						"Hebrew food name to look up on FoodsDictionary.co.il, e.g. 'בננה', 'חזה עוף', 'אורז'. English works poorly — prefer Hebrew.",
					),
				max_results: z
					.number()
					.int()
					.min(1)
					.max(10)
					.optional()
					.default(5)
					.describe("Max foods to return nutrition for (default 5, max 10)."),
			},
			async ({ query, max_results }) => {
				try {
					const client = this.getClient();
					const { foods, suggestions } = await client.search(query, max_results);

					const content: Array<{ type: "text"; text: string }> = [];

					if (foods.length > 0) {
						const list = foods
							.map((f, i) => `${i + 1}. ${nutritionLine(f)}`)
							.join("\n\n");
						content.push({
							type: "text",
							text: `Nutrition for "${query}" (per 100g, source: FoodsDictionary.co.il):\n\n${list}`,
						});
						content.push({
							type: "text",
							text:
								'\nTo log to Cronometer: use create_custom_food with these per-100g values (serving_grams: 100), then log_food. For a real portion, scale by grams eaten (e.g. 150g = values × 1.5).',
						});
					} else {
						content.push({
							type: "text",
							text: `No generic-food nutrition page resolved for "${query}". FoodsDictionary only exposes generic ("מילון המזון") foods by name; branded products aren't reachable programmatically.`,
						});
					}

					if (suggestions.length > 0) {
						content.push({
							type: "text",
							text: `Name suggestions from FoodsDictionary (try one of these as the query for an exact match):\n${suggestions
								.map((s) => `  • ${s}`)
								.join("\n")}`,
						});
					}

					content.push({
						type: "text",
						text: `\n\nRaw data:\n${JSON.stringify({ foods, suggestions }, null, 2)}`,
					});

					return { content };
				} catch (error) {
					return handleError(error);
				}
			},
		);
	}
}
