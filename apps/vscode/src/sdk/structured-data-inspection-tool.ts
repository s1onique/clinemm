/**
 * ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
 *
 * The PRODUCTION, MODEL-CALLABLE typed operation for the pure bounded
 * structured-data inspection kernel (`./structured-data-inspection.ts`).
 *
 * WHAT IT IS
 * ----------
 * `inspect_json` answers the exact questions a `python3 -c` heredoc was being
 * asked in the live incident — "which keys has this object", "how many rows",
 * "what is this one record", "show me this array bounded" — over data the
 * caller ALREADY holds as text.
 *
 * WHAT THE MODEL MAY SUPPLY (strict schema, no unknown fields)
 * -----------------------------------------------------------
 *   operationId, content (the JSON text), mode, and optionally location /
 *   fields / match. There is deliberately NO path, NO uri, NO ref, NO root,
 *   NO grant and NO authority field: the schema is `strict()` over a closed
 *   object, so an attempt to make the operation read something is REFUSED as
 *   an invalid request before any data work.
 *
 * WHAT IT CANNOT DO
 * -----------------
 * It opens no path, resolves no reference, discovers no resource, spawns no
 * subprocess, invokes no program, contacts no network and mutates nothing. It
 * confers no authority: the caller's existing authority (how the content was
 * lawfully obtained) is what the operation rests on and it is unchanged.
 * It is not an integrity verifier and emits no digest.
 */

import { type AgentTool, createTool } from "@cline/shared"
import { z } from "zod"
import {
	DEFAULT_STRUCTURED_INSPECTION_LIMITS,
	runStructuredDataInspection,
	type StructuredInspectionLimits,
	type StructuredInspectionMode,
	type StructuredInspectionRequest,
	type StructuredInspectionResult,
} from "./structured-data-inspection"

export const STRUCTURED_DATA_INSPECTION_TOOL_NAME = "inspect_json"

/**
 * Strict input contract. `strict()` rejects unknown fields outright, which is
 * what makes "there is no way to name a resource" an executable fact rather
 * than a promise.
 */
export const StructuredDataInspectionToolInputSchema = z
	.object({
		operationId: z.string().min(1),
		content: z.string().min(1),
		mode: z.enum(["shape", "count", "select", "record", "excerpt", "project"]),
		location: z.array(z.union([z.string(), z.number().int()])).optional(),
		fields: z.array(z.string().min(1)).optional(),
		match: z
			.object({ field: z.string().min(1), value: z.string() })
			.strict()
			.optional(),
		keyField: z.string().min(1).optional(),
		expectedKeys: z.array(z.string()).optional(),
	})
	.strict()

export type StructuredDataInspectionToolInput = z.infer<typeof StructuredDataInspectionToolInputSchema>

/** Raw JSON schema advertised to the model (strict; no resource/authority field). */
const STRUCTURED_DATA_INSPECTION_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this pure operation." },
		content: {
			type: "string",
			description:
				"The JSON text the caller already holds (for example the bounded result of an authorized read). The ONLY data input: this operation never opens a path or resolves a reference.",
		},
		mode: {
			type: "string",
			enum: ["shape", "count", "select", "record", "excerpt", "project"],
			description:
				"shape = kind/keyCount/sorted keys/itemCount; count = key/item/character count; select = exact dotted-path field values; record = the single exact record match over an array; excerpt = bounded compact display; project = exact bounded multi-row key projection over an array by a declared expected key roster.",
		},
		location: {
			type: "array",
			description: "Exact location inside the supplied document: keys and/or array indexes. Default: the document root.",
			items: { type: ["string", "number"] },
		},
		fields: {
			type: "array",
			description:
				"mode=select/project: exact dotted field paths resolved from the location (select) or from each matched row (project). Never an expression.",
			items: { type: "string" },
		},
		match: {
			type: "object",
			description: "mode=record: the single exact field->value match over the array at the location.",
			properties: {
				field: { type: "string" },
				value: { type: "string" },
			},
			required: ["field", "value"],
			additionalProperties: false,
		},
		keyField: {
			type: "string",
			description:
				'mode=project: the exact own-field name (no dots, no expression) of each object element used as that row\'s KEY. Only an own STRING-valued key matches the string-typed roster by exact string equality (numeric 1 vs string "1" and boolean true vs string "true" are DISTINCT; no coercion). A row whose key is missing, null or non-string is counted unkeyed/invalid and never matches.',
		},
		expectedKeys: {
			type: "array",
			description:
				"mode=project: the DECLARED expected key roster (distinct, string-typed). Exactly one projected row per expected key; empty roster is a legitimate explicit empty expectation, never a wildcard (exact only for an empty array). Keys present but not declared are surfaced, never dropped.",
			items: { type: "string" },
		},
	},
	required: ["operationId", "content", "mode"],
	additionalProperties: false,
} as const

export const STRUCTURED_DATA_INSPECTION_TOOL_DESCRIPTION =
	"Bounded, pure structured inspection of JSON text you already hold: shape (kind, key count, sorted keys, item count), " +
	"count, exact dotted-path field selection, one exact record match over an array, a bounded compact excerpt, or " +
	"`project` — exact bounded multi-row key projection: supply `keyField`, a declared distinct `expectedKeys` roster and " +
	"exact `fields`, and get exactly one projected row per expected key over a fully visited array (per-key status " +
	"`present`/`absent`/`duplicate`, with any undeclared keys surfaced in `unexpectedKeys`, never dropped). " +
	"`project` returns an AUTHORITATIVE exactness assessment to read INSTEAD of inferring exactness from `status` or a " +
	"single counter: `scanComplete` (a valid array was fully visited under the scan bound — a prefix is not a full scan), " +
	"`rosterExact` (valid distinct string roster, complete scan, exactly one own STRING key match per declared key, zero " +
	"unexpected keys and zero unkeyed/non-string-key rows), `fieldsComplete` (complete scan, exactly one row per expected " +
	"key and every requested field present with its whole value emitted — null/false/0/empty string are present, not " +
	"missing), and `exactProjection` (all of the above, usable and untruncated). A `status` of `complete` by itself does " +
	"NOT certify roster exactness or field completeness — read `exactProjection`. The roster is STRING-typed: only an own " +
	'string key matches by exact string equality (numeric 1 vs string \\"1\\" and boolean true vs string \\"true\\" are ' +
	"distinct; no coercion). " +
	"Supply the JSON text itself in `content` — this operation opens no path, resolves no reference, runs no program, " +
	"spawns no subprocess, touches no network and mutates nothing; it is an alternative to running an interpreter just to read " +
	"a JSON file that was already read. Report the returned `status` honestly: `truncated` is a bounded display, not the whole " +
	"value; `missing` and `ambiguous` are not results; `malformed` means the text was not JSON. No digest is produced and no " +
	"file integrity is verified."

export interface StructuredDataInspectionToolOptions {
	limits?: StructuredInspectionLimits
}

/**
 * Build the model-visible `inspect_json` tool.
 *
 * The tool carries NO host authority seam because it performs no resource
 * access of its own: every byte it processes was supplied by the caller. That
 * absence is the design, not an omission.
 */
export function createStructuredDataInspectionTool(options?: StructuredDataInspectionToolOptions): AgentTool {
	const limits = options?.limits ?? DEFAULT_STRUCTURED_INSPECTION_LIMITS
	const tool: AgentTool = createTool({
		name: STRUCTURED_DATA_INSPECTION_TOOL_NAME,
		description: STRUCTURED_DATA_INSPECTION_TOOL_DESCRIPTION,
		inputSchema: STRUCTURED_DATA_INSPECTION_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 5_000,
		execute: async (input: unknown) => runStructuredDataInspectionToolRequest(input, limits),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = StructuredDataInspectionToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${STRUCTURED_DATA_INSPECTION_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/**
 * The tool entry point. A malformed input is REFUSED — never coerced, never
 * partially applied — so an attempt to slip a resource field into the request
 * produces no data at all.
 */
export function runStructuredDataInspectionToolRequest(
	rawInput: unknown,
	limits: StructuredInspectionLimits = DEFAULT_STRUCTURED_INSPECTION_LIMITS,
): StructuredInspectionResult {
	const parsed = StructuredDataInspectionToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return {
			operationId: "",
			mode: "shape",
			status: "refused",
			reason: "request_invalid",
			emittedChars: 0,
			truncated: false,
			dataScope: "caller_supplied_content_only",
		}
	}
	const data = parsed.data
	const request: StructuredInspectionRequest = {
		operationId: data.operationId,
		content: data.content,
		mode: data.mode as StructuredInspectionMode,
		...(data.location === undefined ? {} : { location: data.location }),
		...(data.fields === undefined ? {} : { fields: data.fields }),
		...(data.match === undefined ? {} : { match: data.match }),
		...(data.keyField === undefined ? {} : { keyField: data.keyField }),
		...(data.expectedKeys === undefined ? {} : { expectedKeys: data.expectedKeys }),
	}
	return runStructuredDataInspection(request, limits)
}
