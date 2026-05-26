import { FoodsDictionaryError } from "./client.js";
import { ValidationError } from "./transforms.js";

/** MCP tool response shape. */
export interface McpToolResponse {
	[x: string]: unknown;
	content: Array<{ type: "text"; text: string }>;
	isError?: boolean;
}

const STATUS_CODE_MESSAGES: Record<number, string> = {
	400: "Invalid request parameters",
	403: "Forbidden — FoodsDictionary blocked or rate-limited the request",
	404: "Food not found",
	429: "Rate limit exceeded",
	500: "FoodsDictionary site error",
	502: "FoodsDictionary returned an unexpected response",
	503: "FoodsDictionary is temporarily unavailable",
};

function getStatusMessage(status: number): string {
	return STATUS_CODE_MESSAGES[status] || `Unexpected error (HTTP ${status})`;
}

/** Format a FoodsDictionaryError into an MCP tool response. */
export function formatFoodsDictionaryError(error: FoodsDictionaryError): McpToolResponse {
	const parts: string[] = [];
	parts.push(`❌ ${getStatusMessage(error.status)}`);
	parts.push("");
	parts.push("**What went wrong:**");
	parts.push(error.message);

	parts.push("");
	parts.push("**How to fix:**");
	switch (error.status) {
		case 403:
		case 429:
			parts.push("  - FoodsDictionary may be rate-limiting — wait and retry");
			break;
		case 404:
			parts.push("  - Try a different or more common Hebrew spelling");
			break;
		case 500:
		case 502:
		case 503:
			parts.push("  - Temporary site issue — try again shortly");
			break;
		default:
			parts.push("  - Review the error details above");
	}

	return { content: [{ type: "text", text: parts.join("\n") }], isError: true };
}

function formatValidationError(error: ValidationError): McpToolResponse {
	return {
		content: [
			{
				type: "text",
				text: `❌ Validation Error\n\n**What went wrong:**\n${error.message}\n\n**How to fix:**\n  - Review the message above and correct the input.`,
			},
		],
		isError: true,
	};
}

/** Central error handler routing errors to the right formatter. */
export function handleError(error: unknown): McpToolResponse {
	if (error instanceof FoodsDictionaryError) {
		return formatFoodsDictionaryError(error);
	}
	if (error instanceof ValidationError) {
		return formatValidationError(error);
	}
	if (error instanceof Error) {
		return { content: [{ type: "text", text: `❌ Error: ${error.message}` }], isError: true };
	}
	return { content: [{ type: "text", text: "❌ An unknown error occurred" }], isError: true };
}
