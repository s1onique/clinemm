/**
 * ACT-CLINEMM-ALS-04 — Semantic Code Intelligence MVP.
 *
 * ONE model-visible, typed, READ-ONLY navigation tool over the editor's
 * EXISTING language-provider infrastructure
 * (`vscode.executeDefinitionProvider` / `vscode.executeReferenceProvider` /
 * `vscode.executeHoverProvider`). No LSP daemon, index, language client or
 * retrieval framework is created.
 *
 * This module authors the model contract and the bounded execution. The host
 * adapter (`code-intelligence-vscode-host.ts`) supplies the task-authorized
 * workspace root, editor trust, the source document identity/version and the
 * FIXED-command dispatch. The provider command is selected HERE from a closed
 * union and is NEVER supplied by model input.
 */

import * as path from "node:path"
import { type AgentTool, type AgentToolContext, createTool } from "@cline/shared"
import { z } from "zod"

export const CODE_INTELLIGENCE_TOOL_NAME = "code_intelligence"

/** Provider-result deadline (ms). */
export const CODE_INTELLIGENCE_DEADLINE_MS = 5_000
/** Maximum returned source locations per call. */
export const CODE_INTELLIGENCE_MAX_LOCATIONS = 50
/** Maximum UTF-8 bytes of the serialized tool result. */
export const CODE_INTELLIGENCE_MAX_OUTPUT_BYTES = 8 * 1024
/** Maximum hover characters retained. */
export const CODE_INTELLIGENCE_MAX_HOVER_CHARS = 2_048
/** Bound on raw provider entries scanned during normalization. */
const CODE_INTELLIGENCE_MAX_RAW_SCAN = 400

/** Fixed provider commands — chosen internally from the closed operation union. */
export const CODE_INTELLIGENCE_PROVIDER_COMMANDS = {
	definition: "vscode.executeDefinitionProvider",
	references: "vscode.executeReferenceProvider",
	hover: "vscode.executeHoverProvider",
} as const

export type CodeIntelligenceOperation = keyof typeof CODE_INTELLIGENCE_PROVIDER_COMMANDS

export const CODE_INTELLIGENCE_OPERATIONS: readonly CodeIntelligenceOperation[] = [
	"definition",
	"references",
	"hover",
]

/**
 * Strict input contract. One closed operation union, one source location and
 * nothing else: no URI, no provider selection, no result destination and no
 * caller-supplied authority claim. `strict()` rejects unknown fields.
 */
export const CodeIntelligenceInputSchema = z
	.object({
		operation: z.enum(["definition", "references", "hover"]),
		path: z.string().min(1),
		line: z.number().int().min(1),
		column: z.number().int().min(1),
	})
	.strict()

export type CodeIntelligenceRequest = z.infer<typeof CodeIntelligenceInputSchema>

/** Stable closed status vocabulary. */
export type CodeIntelligenceStatus =
	| "ok"
	| "no_results_or_provider_unavailable"
	| "unavailable"
	| "invalid_input"
	| "unauthorized"
	| "stale"
	| "cancelled"
	| "deadline_or_occupied"
	| "provider_error"

export interface CodeIntelligenceRange {
	readonly startLine: number
	readonly startColumn: number
	readonly endLine: number
	readonly endColumn: number
}

export interface CodeIntelligenceLocation {
	/** Workspace-relative path (never an absolute or denied path). */
	readonly path: string
	/** 1-based line / 1-based UTF-16 code-unit column. */
	readonly range: CodeIntelligenceRange
}

export interface CodeIntelligenceResult {
	status: CodeIntelligenceStatus
	operation: CodeIntelligenceOperation | "unknown"
	reason?: string
	documentVersion?: number
	locations?: CodeIntelligenceLocation[]
	locationCount?: number
	filteredOutLocationCount?: number
	truncated?: boolean
	hoverText?: string
	hoverTruncated?: boolean
	note?: string
}

/** Source document identity/version + line metrics for bounds validation. */
export interface CodeIntelligenceDocumentSnapshot {
	readonly version: number
	readonly isDirty: boolean
	readonly lineCount: number
	/** UTF-16 code-unit length of the 1-based line, or `undefined` out of range. */
	lineLength(line: number): number | undefined
}

/**
 * The host seam. Production wires this to the editor (`vscode`); tests inject a
 * deterministic double. Nothing here grants authority: the host resolves the
 * task-authorized workspace root and trust, and dispatches the fixed command.
 */
export interface CodeIntelligenceHost {
	resolveWorkspaceRoot(): string | undefined
	isWorkspaceTrusted(): boolean | undefined
	classifyPath(absolutePath: string): Promise<"inside" | "outside" | "unavailable">
	resolveSourceDocument(absolutePath: string): Promise<CodeIntelligenceDocumentSnapshot | undefined>
	dispatchProviderCommand(command: string, absolutePath: string, line: number, character: number): Promise<unknown>
}

export interface CodeIntelligenceToolOptions {
	host: CodeIntelligenceHost
	deadlineMs?: number
	maxLocations?: number
	maxOutputBytes?: number
}

export const CODE_INTELLIGENCE_TOOL_DESCRIPTION =
	"Resolve code relationships through the editor's language providers. Read-only: it never edits, opens or runs anything. " +
	'Operations: "definition" (declaration/definition locations), "references" (semantic reference locations), "hover" (bounded plain-text type/signature/documentation). ' +
	"Arguments: operation, path (workspace-relative file path), line (1-based), column (1-based UTF-16 code-unit column). " +
	"Limits: trusted local workspace files only; at most 50 locations; provider deadline 5 s; 8 KiB result cap. " +
	"Provider results may be unavailable or incomplete — use ordinary code search and file reads for text matches, full coverage, or whenever a provider result is empty."

/** Raw JSON schema advertised to the model (strict; no unknown fields). */
const CODE_INTELLIGENCE_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operation: { type: "string", enum: [...CODE_INTELLIGENCE_OPERATIONS] },
		path: { type: "string", description: "Workspace-relative file path." },
		line: { type: "integer", minimum: 1, description: "1-based line number." },
		column: { type: "integer", minimum: 1, description: "1-based UTF-16 code-unit column." },
	},
	required: ["operation", "path", "line", "column"],
	additionalProperties: false,
} as const

interface LaneState {
	busy: boolean
}

interface CodeIntelligenceLimits {
	deadlineMs: number
	maxLocations: number
	maxOutputBytes: number
}

/**
 * Build the model-visible `code_intelligence` tool.
 *
 * One in-flight request per tool instance (the admitted host/task lane). A
 * deadline that wins the race does NOT free the lane: the in-flight accounting
 * is held until the underlying provider promise actually settles, so late
 * results are discarded and no unbounded provider work is abandoned silently.
 */
export function createCodeIntelligenceTool(options: CodeIntelligenceToolOptions): AgentTool {
	const lane: LaneState = { busy: false }
	const limits: CodeIntelligenceLimits = {
		deadlineMs: options.deadlineMs ?? CODE_INTELLIGENCE_DEADLINE_MS,
		maxLocations: options.maxLocations ?? CODE_INTELLIGENCE_MAX_LOCATIONS,
		maxOutputBytes: options.maxOutputBytes ?? CODE_INTELLIGENCE_MAX_OUTPUT_BYTES,
	}
	const tool: AgentTool = createTool({
		name: CODE_INTELLIGENCE_TOOL_NAME,
		description: CODE_INTELLIGENCE_TOOL_DESCRIPTION,
		inputSchema: {
			type: "object",
			properties: {
				operation: { type: "string", enum: [...CODE_INTELLIGENCE_OPERATIONS] },
				path: { type: "string", description: "Workspace-relative file path." },
				line: { type: "integer", minimum: 1, description: "1-based line number." },
				column: { type: "integer", minimum: 1, description: "1-based UTF-16 code-unit column." },
			},
			required: ["operation", "path", "line", "column"],
			additionalProperties: false,
		},
		retryable: false,
		maxRetries: 0,
		timeoutMs: limits.deadlineMs,
		execute: (input: unknown, context: AgentToolContext) =>
			runCodeIntelligenceRequest(input, context, options.host, limits, lane),
	})
	// Runtime input validator (pre-approval rejection of malformed model input).
	tool.validateInput = (input: unknown) => {
		const parsed = CodeIntelligenceInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${CODE_INTELLIGENCE_TOOL_NAME}: invalid arguments`
	}
	return tool
}

type RequestRejection = { status: "invalid_input" | "unauthorized"; reason: string }

function readRequestPath(requestedPath: string): RequestRejection | undefined {
	if (requestedPath.trim().length === 0 || requestedPath.includes("\u0000")) {
		return { status: "invalid_input", reason: "invalid_path" }
	}
	if (path.isAbsolute(requestedPath)) {
		return { status: "invalid_input", reason: "path_must_be_workspace_relative" }
	}
	return undefined
}

async function runCodeIntelligenceRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: CodeIntelligenceHost,
	limits: CodeIntelligenceLimits,
	lane: LaneState,
): Promise<CodeIntelligenceResult> {
	const parsed = CodeIntelligenceInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return { status: "invalid_input", operation: "unknown", reason: "invalid_arguments" }
	}
	const request = parsed.data
	const operation = request.operation

	if (context.signal?.aborted) {
		return { status: "cancelled", operation, reason: "task_cancelled" }
	}

	// AUTHORITY BEFORE ACTION: task-authorized workspace root + editor trust.
	const workspaceRoot = host.resolveWorkspaceRoot()
	if (workspaceRoot === undefined) {
		return { status: "unavailable", operation, reason: "no_authorized_workspace" }
	}
	if (host.isWorkspaceTrusted() !== true) {
		return { status: "unauthorized", operation, reason: "workspace_untrusted" }
	}

	// SOURCE PATH AUTHORITY: realpath containment (refuse before any provider call).
	const pathRejection = readRequestPath(request.path)
	if (pathRejection !== undefined) {
		return { status: pathRejection.status, operation, reason: pathRejection.reason }
	}
	const absolutePath = path.resolve(workspaceRoot, request.path)
	const classification = await host.classifyPath(absolutePath)
	if (classification === "outside") {
		return { status: "unauthorized", operation, reason: "path_outside_workspace" }
	}
	if (classification !== "inside") {
		return { status: "unavailable", operation, reason: "path_authority_unavailable" }
	}

	// SOURCE DOCUMENT IDENTITY + BOUNDS (no clamping; dirty buffers refused).
	const snapshot = await host.resolveSourceDocument(absolutePath)
	if (snapshot === undefined) {
		return { status: "unavailable", operation, reason: "source_document_unavailable" }
	}
	if (snapshot.isDirty) {
		return { status: "unavailable", operation, reason: "dirty_document_unsupported" }
	}
	const lineLength = snapshot.lineLength(request.line)
	if (request.line < 1 || request.line > snapshot.lineCount || lineLength === undefined) {
		return { status: "invalid_input", operation, reason: "line_out_of_range" }
	}
	if (request.column < 1 || request.column > lineLength + 1) {
		return { status: "invalid_input", operation, reason: "column_out_of_range" }
	}

	if (lane.busy) {
		return { status: "deadline_or_occupied", operation, reason: "lane_occupied", documentVersion: snapshot.version }
	}
	lane.busy = true

	// Exactly ONE checked conversion: 1-based UTF-16 -> 0-based VS Code Position.
	const zeroBasedLine = request.line - 1
	const zeroBasedCharacter = request.column - 1

	const providerOutcome = Promise.resolve()
		.then(() =>
			host.dispatchProviderCommand(
				CODE_INTELLIGENCE_PROVIDER_COMMANDS[operation],
				absolutePath,
				zeroBasedLine,
				zeroBasedCharacter,
			),
		)
		.then(
			(value) => ({ kind: "value" as const, value }),
			() => ({ kind: "error" as const }),
		)
		.then((settled) => {
			lane.busy = false
			return settled
		})

	let timer: ReturnType<typeof setTimeout> | undefined
	const deadline = new Promise<{ kind: "deadline" }>((resolve) => {
		timer = setTimeout(() => resolve({ kind: "deadline" }), limits.deadlineMs)
		;(timer as { unref?: () => void }).unref?.()
	})

	const outcome = await Promise.race([providerOutcome, deadline])
	if (timer !== undefined) clearTimeout(timer)

	if (outcome.kind === "deadline") {
		// Deadline vs provider termination are distinguished: the provider may
		// still settle; the lane stays occupied until it does.
		return { status: "deadline_or_occupied", operation, reason: "provider_deadline", documentVersion: snapshot.version }
	}
	if (outcome.kind === "error") {
		return { status: "provider_error", operation, reason: "provider_dispatch_error", documentVersion: snapshot.version }
	}
	if (context.signal?.aborted) {
		return { status: "cancelled", operation, reason: "task_cancelled", documentVersion: snapshot.version }
	}
	// REVALIDATE AUTHORITY + DOCUMENT CONTINUITY BEFORE PUBLICATION.
	if (host.resolveWorkspaceRoot() !== workspaceRoot || host.isWorkspaceTrusted() !== true) {
		return { status: "unauthorized", operation, reason: "authority_changed", documentVersion: snapshot.version }
	}
	const currentSnapshot = await host.resolveSourceDocument(absolutePath)
	if (currentSnapshot === undefined || currentSnapshot.isDirty || currentSnapshot.version !== snapshot.version) {
		return { status: "stale", operation, reason: "source_document_changed", documentVersion: snapshot.version }
	}
	const result =
		operation === "hover"
			? finalizeHoverResult(outcome.value, snapshot.version)
			: await finalizeLocationResult(outcome.value, operation, snapshot.version, host, workspaceRoot, limits.maxLocations)
	return fitResultToBudget(result, limits.maxOutputBytes)
}

interface ProviderLocation {
	absolutePath: string
	scheme?: string
	range: CodeIntelligenceRange
}

async function finalizeLocationResult(
	raw: unknown,
	operation: "definition" | "references",
	documentVersion: number,
	host: CodeIntelligenceHost,
	workspaceRoot: string,
	maxLocations: number,
): Promise<CodeIntelligenceResult> {
	if (raw === undefined || raw === null) {
		return { status: "no_results_or_provider_unavailable", operation, documentVersion }
	}
	if (!Array.isArray(raw)) {
		return { status: "provider_error", operation, reason: "unexpected_provider_shape", documentVersion }
	}
	if (raw.length === 0) {
		return { status: "no_results_or_provider_unavailable", operation, documentVersion }
	}
	const { locations, filteredOutLocationCount, truncated } = await normalizeLocations(raw, host, workspaceRoot, maxLocations)
	return {
		status: "ok",
		operation,
		documentVersion,
		locations,
		locationCount: locations.length,
		filteredOutLocationCount,
		truncated,
	}
}

async function normalizeLocations(
	raw: unknown[],
	host: CodeIntelligenceHost,
	workspaceRoot: string,
	maxLocations: number,
): Promise<{ locations: CodeIntelligenceLocation[]; filteredOutLocationCount: number; truncated: boolean }> {
	const scanLimit = Math.min(raw.length, CODE_INTELLIGENCE_MAX_RAW_SCAN)
	let filteredOutLocationCount = 0
	const seen = new Set<string>()
	const collected: CodeIntelligenceLocation[] = []
	for (let index = 0; index < scanLimit; index++) {
		const providerLocation = readProviderLocation(raw[index])
		if (providerLocation === undefined) {
			filteredOutLocationCount++
			continue
		}
		if (providerLocation.scheme !== undefined && providerLocation.scheme !== "file") {
			filteredOutLocationCount++
			continue
		}
		if (!path.isAbsolute(providerLocation.absolutePath)) {
			filteredOutLocationCount++
			continue
		}
		// Filter returned targets through the SAME containment policy.
		const classification = await host.classifyPath(providerLocation.absolutePath)
		if (classification !== "inside") {
			filteredOutLocationCount++
			continue
		}
		const relative = toWorkspaceRelative(workspaceRoot, providerLocation.absolutePath)
		if (relative === undefined) {
			filteredOutLocationCount++
			continue
		}
		const range = providerLocation.range
		const key = `${relative}#${range.startLine}:${range.startColumn}-${range.endLine}:${range.endColumn}`
		if (seen.has(key)) continue
		seen.add(key)
		collected.push({ path: relative, range })
	}
	let truncated = raw.length > scanLimit
	collected.sort(compareLocations)
	if (collected.length > maxLocations) truncated = true
	return {
		locations: collected.slice(0, maxLocations),
		filteredOutLocationCount,
		truncated,
	}
}

function readProviderLocation(entry: unknown): ProviderLocation | undefined {
	if (entry === null || typeof entry !== "object") return undefined
	const record = entry as Record<string, unknown>
	const isLocationLink = record.targetUri !== undefined
	const uriValue = isLocationLink ? record.targetUri : record.uri
	const rangeValue = isLocationLink ? (record.targetSelectionRange ?? record.targetRange) : record.range
	const uri = readProviderUri(uriValue)
	const range = readProviderRange(rangeValue)
	if (uri === undefined || range === undefined) return undefined
	return { absolutePath: uri.absolutePath, scheme: uri.scheme, range }
}

function readProviderUri(uri: unknown): { absolutePath: string; scheme?: string } | undefined {
	if (uri !== null && typeof uri === "object") {
		const record = uri as Record<string, unknown>
		const absolutePath =
			typeof record.fsPath === "string" ? record.fsPath : typeof record.path === "string" ? record.path : undefined
		if (absolutePath === undefined || absolutePath.length === 0) return undefined
		const scheme = typeof record.scheme === "string" ? record.scheme : undefined
		return { absolutePath, scheme }
	}
	return undefined
}

function readProviderRange(range: unknown): CodeIntelligenceRange | undefined {
	if (range === null || typeof range !== "object") return undefined
	const record = range as Record<string, unknown>
	const start = record.start as Record<string, unknown> | undefined
	const end = record.end as Record<string, unknown> | undefined
	if (start === undefined || end === undefined) return undefined
	const startLine = start.line
	const startCharacter = start.character
	const endLine = end.line
	const endCharacter = end.character
	if (
		typeof startLine !== "number" ||
		typeof startCharacter !== "number" ||
		typeof endLine !== "number" ||
		typeof endCharacter !== "number"
	) {
		return undefined
	}
	// Provider ranges are 0-based; the tool returns 1-based positions.
	return {
		startLine: startLine + 1,
		startColumn: startCharacter + 1,
		endLine: endLine + 1,
		endColumn: endCharacter + 1,
	}
}

function toWorkspaceRelative(workspaceRoot: string, absolutePath: string): string | undefined {
	const relative = path.relative(workspaceRoot, absolutePath)
	if (relative.length === 0 || relative.startsWith("..") || path.isAbsolute(relative)) return undefined
	return relative.split(path.sep).join("/")
}

function compareLocations(left: CodeIntelligenceLocation, right: CodeIntelligenceLocation): number {
	const leftKey = `${left.path}#${left.range.startLine}:${left.range.startColumn}-${left.range.endLine}:${left.range.endColumn}`
	const rightKey = `${right.path}#${right.range.startLine}:${right.range.startColumn}-${right.range.endLine}:${right.range.endColumn}`
	if (leftKey < rightKey) return -1
	if (leftKey > rightKey) return 1
	return 0
}

function extractHoverText(raw: unknown[]): { text: string; hadContent: boolean } {
	const parts: string[] = []
	for (const hover of raw) {
		if (hover === null || typeof hover !== "object") continue
		const contents = (hover as Record<string, unknown>).contents
		if (contents === undefined) continue
		const items = Array.isArray(contents) ? contents : [contents]
		for (const item of items) {
			if (typeof item === "string") {
				parts.push(item)
				continue
			}
			if (item !== null && typeof item === "object") {
				const value = (item as Record<string, unknown>).value
				if (typeof value === "string") parts.push(value)
			}
		}
	}
	return { text: parts.join("\n").trim(), hadContent: parts.length > 0 }
}

/**
 * Serialize bounded INERT plain text only: no MarkdownString rendering, no
 * command URIs, no link actions, no raw HTML elements. TypeScript generics
 * such as `Array<string>` are preserved because only well-known HTML element
 * names are stripped.
 */
function sanitizeHoverText(raw: string): string {
	return raw
		.replace(/\r\n?/g, "\n")
		.replace(/\u0000/g, "")
		.replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1")
		.replace(/\bcommand:\S+/gi, "[redacted-command-uri]")
		.replace(
			/<\/?(?:script|style|iframe|img|a|div|span|p|br|b|i|u|em|strong|h[1-6]|ul|ol|li|table|tr|td|th|pre|code|hr|input|object|embed|svg|link|meta)\b[^>]*>/gi,
			"",
		)
		.trim()
}

function finalizeHoverResult(raw: unknown, documentVersion: number): CodeIntelligenceResult {
	if (raw === undefined || raw === null) {
		return { status: "no_results_or_provider_unavailable", operation: "hover", documentVersion }
	}
	if (!Array.isArray(raw)) {
		return { status: "provider_error", operation: "hover", reason: "unexpected_provider_shape", documentVersion }
	}
	const extracted = extractHoverText(raw)
	if (!extracted.hadContent) {
		return { status: "no_results_or_provider_unavailable", operation: "hover", documentVersion }
	}
	const sanitized = sanitizeHoverText(extracted.text)
	if (sanitized.length === 0) {
		return { status: "no_results_or_provider_unavailable", operation: "hover", documentVersion }
	}
	let hoverText = sanitized
	let hoverTruncated = false
	if (hoverText.length > CODE_INTELLIGENCE_MAX_HOVER_CHARS) {
		hoverText = hoverText.slice(0, CODE_INTELLIGENCE_MAX_HOVER_CHARS)
		hoverTruncated = true
	}
	return {
		status: "ok",
		operation: "hover",
		documentVersion,
		hoverText,
		hoverTruncated,
		note: "UNTRUSTED_PROVIDER_TEXT: inert plain text only; not workspace-granting evidence",
	}
}

function serializedBytes(result: CodeIntelligenceResult): number {
	return new TextEncoder().encode(JSON.stringify(result)).length
}

/**
 * Deterministically fit the serialized result inside the UTF-8 byte budget by
 * trimming hover text first (and then locations from the end), marking the
 * result truncated. Never emits raw provider error payloads.
 */
function fitResultToBudget(result: CodeIntelligenceResult, maxBytes: number): CodeIntelligenceResult {
	let guards = 0
	while (serializedBytes(result) > maxBytes && guards < 64) {
		guards++
		if (typeof result.hoverText === "string" && result.hoverText.length > 1) {
			result.hoverText = result.hoverText.slice(0, Math.max(1, Math.floor(result.hoverText.length / 2)))
			result.hoverTruncated = true
			continue
		}
		if (result.locations !== undefined && result.locations.length > 0) {
			result.locations = result.locations.slice(0, result.locations.length - 1)
			result.truncated = true
			result.locationCount = result.locations.length
			continue
		}
		if (result.note !== undefined) {
			delete result.note
			continue
		}
		break
	}
	return result
}




