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
/** Bound on nested hover content items scanned per hover entry. */
const CODE_INTELLIGENCE_MAX_HOVER_ITEMS = 32

/** Fixed provider commands — chosen internally from the closed operation union. */
export const CODE_INTELLIGENCE_PROVIDER_COMMANDS = {
	definition: "vscode.executeDefinitionProvider",
	references: "vscode.executeReferenceProvider",
	hover: "vscode.executeHoverProvider",
} as const

export type CodeIntelligenceOperation = keyof typeof CODE_INTELLIGENCE_PROVIDER_COMMANDS

export const CODE_INTELLIGENCE_OPERATIONS: readonly CodeIntelligenceOperation[] = ["definition", "references", "hover"]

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
	/**
	 * ACT-CLINEMM-ALS-04-C1 (F02): the LIFECYCLE identity of the open document
	 * instance, distinct from its version counter. A document that was closed
	 * and reopened (or replaced by a fresh editor buffer) gets a NEW identity
	 * even when its version counter or contents happen to match, so version
	 * equality alone is NOT identity.
	 */
	readonly documentId: string
	readonly version: number
	readonly isDirty: boolean
	readonly lineCount: number
	/** UTF-16 code-unit length of the 1-based line, or `undefined` out of range. */
	lineLength(line: number): number | undefined
}

/**
 * ACT-CLINEMM-ALS-04-C1 (F01) — the INCUMBENT READ-AUTHORITY decision for ONE
 * absolute path.
 *
 * `allowed`     — the path is inside the task-authorized workspace AND the
 *                 incumbent read/ignore/deny policy admits it.
 * `denied`      — the incumbent policy refuses it (outside the authorized
 *                 workspace, ignored, or explicitly denied).
 * `unavailable` — the authority could not be established (no policy, no
 *                 canonical identity, ambiguous workspace, policy error).
 *                 Fail closed: nothing is opened, dispatched or disclosed.
 */
export type CodeIntelligenceReadDecision = "allowed" | "denied" | "unavailable"

/**
 * ACT-CLINEMM-ALS-04-C1 (F04) — the bounded ADMISSION LANE.
 *
 * Production supplies ONE lane owned by the editor host, so two separately
 * created tool instances (two sessions) cannot both dispatch while a request
 * is unsettled. The lane is held until the admitted work ACTUALLY settles,
 * including when the deadline wins the race. It is one slot, not a queue.
 */
export interface CodeIntelligenceLane {
	tryAcquire(): boolean
	release(): void
}

/**
 * The host seam. Production wires this to the editor (`vscode`); tests inject a
 * deterministic double. Nothing here grants authority: the host resolves the
 * task-authorized workspace root and trust, the INCUMBENT read authority for
 * the source and for every disclosed target, the source document's lifecycle
 * identity/version and the FIXED-command dispatch.
 */
export interface CodeIntelligenceHost {
	resolveWorkspaceRoot(): string | undefined
	isWorkspaceTrusted(): boolean | undefined
	/**
	 * Containment branch only (kept as the narrow diagnostic surface the
	 * incumbent `classifyEditTarget` provides). Data admission uses
	 * `authorizeReadPath`, which composes containment WITH the incumbent
	 * read/ignore/deny policy.
	 */
	classifyPath(absolutePath: string): Promise<"inside" | "outside" | "unavailable">
	/**
	 * INCUMBENT READ AUTHORITY for one absolute path. Checked BEFORE any
	 * document access or provider dispatch, and again before publication for
	 * the source and for every location that may be disclosed.
	 */
	authorizeReadPath(absolutePath: string): Promise<CodeIntelligenceReadDecision>
	resolveSourceDocument(absolutePath: string): Promise<CodeIntelligenceDocumentSnapshot | undefined>
	/**
	 * ACT-CLINEMM-ALS-04-C2 (F11): a NARROW SYNCHRONOUS freshness read of the
	 * CURRENTLY open source document, used by the final synchronous publication
	 * gate (where the host API permits it). It must NOT perform I/O or open a
	 * document — an absent/unopened document is `undefined` (treated as stale).
	 * When a host does not expose it, the tool relies on the awaited
	 * `resolveSourceDocument` revalidation immediately before publication.
	 */
	peekSourceDocument?(absolutePath: string): CodeIntelligenceDocumentSnapshot | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13) — SYNCHRONOUS current-state read decision for
	 * one absolute path whose containment the SAME request established. It must
	 * NOT await: production composes current containment (canonical) with the
	 * incumbent read policy and bound-authority liveness, so it reflects the
	 * CURRENT state observed at the coherent boundary. Absent capability keeps
	 * the conservative awaited revalidation (a host without one never weakens).
	 */
	peekReadDecision?(absolutePath: string): CodeIntelligenceReadDecision
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13) — the CURRENT authority identity/revision.
	 * Captured at request entry and compared at the coherent boundary; a change
	 * means the authority generation changed and the request is refused.
	 */
	resolveAuthorityRevision?(): number | string | undefined
	dispatchProviderCommand(command: string, absolutePath: string, line: number, character: number): Promise<unknown>
	/** Host-scoped admission lane shared across tool instances/sessions. */
	lane?: CodeIntelligenceLane
}

export interface CodeIntelligenceToolOptions {
	host: CodeIntelligenceHost
	deadlineMs?: number
	maxLocations?: number
	maxOutputBytes?: number
}

export const CODE_INTELLIGENCE_TOOL_DESCRIPTION =
	"Resolve code relationships through the editor's language providers. Read-only: it never edits, opens or runs anything. " +
	'Operations: "definition" (declaration/definition locations), "references" (semantic reference locations). ' +
	'The "hover" operation is intentionally unavailable (opaque provider prose cannot be proven to disclose only authorized provenance) and is refused without dispatching a provider. ' +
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

function createLocalLane(): CodeIntelligenceLane {
	const state: LaneState = { busy: false }
	return {
		tryAcquire: () => {
			if (state.busy) return false
			state.busy = true
			return true
		},
		release: () => {
			state.busy = false
		},
	}
}

interface CodeIntelligenceLimits {
	deadlineMs: number
	maxLocations: number
	maxOutputBytes: number
}

/**
 * Build the model-visible `code_intelligence` tool.
 *
 * ACT-CLINEMM-ALS-04-C1 (F04): the admitted lane is the HOST's when the host
 * supplies one (production: one lane per editor host, so two separately created
 * tool instances / sessions cannot both dispatch while a request is
 * unsettled); otherwise the tool keeps its own single local slot. A deadline
 * that wins the race never frees the lane — the in-flight accounting is held
 * until the admitted work ACTUALLY settles, so late results are discarded and
 * no unbounded provider work is abandoned silently.
 */
export function createCodeIntelligenceTool(options: CodeIntelligenceToolOptions): AgentTool {
	const localLane = createLocalLane()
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
			runCodeIntelligenceRequest(input, context, options.host, limits, localLane),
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
	localLane: CodeIntelligenceLane,
): Promise<CodeIntelligenceResult> {
	const parsed = CodeIntelligenceInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return { status: "invalid_input", operation: "unknown", reason: "invalid_arguments" }
	}
	const request = parsed.data
	const operation = request.operation

	// ACT-CLINEMM-ALS-04-C3 (F16): hover is deliberately disabled. Opaque
	// provider prose can disclose information derived from ignored/denied
	// dependencies whose provenance this tool cannot authorize. Refuse with a
	// typed unavailable result BEFORE any authority/document/provider work:
	// zero dispatch, no document open, no payload. No hidden raw hover route.
	if (operation === "hover") {
		return { status: "unavailable", operation, reason: "hover_not_authorized" }
	}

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

	// SOURCE PATH AUTHORITY (syntactic pre-check before any blocking work).
	const pathRejection = readRequestPath(request.path)
	if (pathRejection !== undefined) {
		return { status: pathRejection.status, operation, reason: pathRejection.reason }
	}
	const absolutePath = path.resolve(workspaceRoot, request.path)

	// ACT-CLINEMM-ALS-04-C2 (F10): acquire the host-wide single admission lane
	// BEFORE any potentially blocking request work, so an extra request is
	// rejected with no provider work and no document open.
	const lane = host.lane ?? localLane
	if (!lane.tryAcquire()) {
		return { status: "deadline_or_occupied", operation, reason: "lane_occupied" }
	}

	// ACT-CLINEMM-ALS-04-C2 (F10): the whole-request budget starts at ENTRY,
	// before async path/authority/document resolution. Expiry is STICKY.
	let expired = false
	let timer: ReturnType<typeof setTimeout> | undefined
	const deadline = new Promise<{ kind: "deadline" }>((resolve) => {
		timer = setTimeout(() => {
			expired = true
			resolve({ kind: "deadline" })
		}, limits.deadlineMs)
		;(timer as { unref?: () => void }).unref?.()
	})
	const isExpired = () => expired

	// ACT-CLINEMM-ALS-04-C3 (F13): capture the coherent authority identity at
	// ENTRY (synchronous, before any awaited work). It is compared again at the
	// coherent final boundary: a change means the authority generation changed.
	const authorityRevisionAtEntry = host.resolveAuthorityRevision?.()

	// The admitted work: admission + dispatch + normalization + every
	// revalidation. The lane is released ONLY when this promise settles.
	const settledWork = runAdmittedLifecycle({
		operation,
		absolutePath,
		workspaceRoot,
		request,
		context,
		host,
		limits,
		isExpired,
		authorityRevisionAtEntry,
	}).then(
		(value) => ({ kind: "value" as const, value }),
		() => ({ kind: "error" as const }),
	)
	const watched = settledWork.then((settled) => {
		lane.release()
		return settled
	})

	const outcome = await Promise.race([watched, deadline])
	if (timer !== undefined) clearTimeout(timer)

	if (outcome.kind === "deadline") {
		// Deadline vs provider termination are distinguished: the admitted work
		// may still be running; the lane stays occupied until it settles.
		return { status: "deadline_or_occupied", operation, reason: "provider_deadline" }
	}
	if (outcome.kind === "error") {
		return { status: "provider_error", operation, reason: "tool_internal_error" }
	}
	// ACT-CLINEMM-ALS-04-C3 (F13): the ACTUAL owned handoff. No awaits run
	// after this synchronous coherent gate, so it observes the state at the
	// moment the model-visible value is produced (the awaited lifecycle/race
	// continuations above can no longer invalidate it).
	return applyCoherentPublicationGate(outcome.value, {
		context,
		host,
		isExpired,
		authorityRevisionAtEntry,
		limits,
	})
}

interface PublicationGate {
	readonly operation: CodeIntelligenceOperation
	readonly workspaceRoot: string
	readonly sourceAbsolutePath: string
	readonly snapshot: CodeIntelligenceDocumentSnapshot
	readonly documentVersion: number
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — the result of the admitted lifecycle plus the
 * coherent publication gate inputs needed at the ACTUAL owned handoff.
 */
interface LifecycleValue {
	readonly result: CodeIntelligenceResult
	readonly gate?: PublicationGate
}

interface AdmissionLifecycleRequest {
	operation: CodeIntelligenceOperation
	absolutePath: string
	workspaceRoot: string
	request: CodeIntelligenceRequest
	context: AgentToolContext
	host: CodeIntelligenceHost
	limits: CodeIntelligenceLimits
	isExpired: () => boolean
	authorityRevisionAtEntry: number | string | undefined
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — fail-closed synchronous peek of the host's
 * current-state read decision. A throwing / absent capability yields
 * `undefined` (no synchronous filtering performed).
 */
function safePeekReadDecision(
	host: CodeIntelligenceHost,
	absolutePath: string,
): CodeIntelligenceReadDecision | undefined {
	if (typeof host.peekReadDecision !== "function") return undefined
	try {
		const decision = host.peekReadDecision(absolutePath)
		if (decision === "allowed" || decision === "denied" || decision === "unavailable") return decision
		return "unavailable"
	} catch {
		return "unavailable"
	}
}

function skipReadDecisionToResult(
	decision: CodeIntelligenceReadDecision,
	operation: CodeIntelligenceOperation,
	documentVersion: number,
): CodeIntelligenceResult {
	return {
		status: decision === "denied" ? "unauthorized" : "unavailable",
		operation,
		reason: decision === "denied" ? "source_read_denied" : "read_authority_unavailable",
		documentVersion,
	}
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — SYNCHRONOUS coherent source/target read
 * validation performed in ONE pass with no awaits. Returns a refusal result
 * when the SOURCE is no longer admitted, or a filtered result when a
 * previously-accepted target is no longer admitted (a denied target is never
 * disclosed; a result whose every target is now filtered is unavailable).
 */
function coherentSyncReadValidation(
	host: CodeIntelligenceHost,
	result: CodeIntelligenceResult,
	gate: PublicationGate,
): CodeIntelligenceResult {
	const sourceDecision = safePeekReadDecision(host, gate.sourceAbsolutePath)
	if (sourceDecision === undefined) return result
	if (sourceDecision !== "allowed") {
		return skipReadDecisionToResult(sourceDecision, gate.operation, gate.documentVersion)
	}
	if (result.locations === undefined || result.locations.length === 0) return result
	const kept: CodeIntelligenceLocation[] = []
	let newlyFiltered = 0
	for (const location of result.locations) {
		const absolutePath = path.resolve(gate.workspaceRoot, location.path)
		const decision = safePeekReadDecision(host, absolutePath)
		if (decision === "allowed") {
			kept.push(location)
		} else {
			newlyFiltered++
		}
	}
	if (newlyFiltered === 0) return result
	const filteredOut = (result.filteredOutLocationCount ?? 0) + newlyFiltered
	if (kept.length === 0) {
		return {
			status: "unavailable",
			operation: gate.operation,
			reason: "all_results_filtered_out",
			documentVersion: gate.documentVersion,
			locations: [],
			locationCount: 0,
			filteredOutLocationCount: filteredOut,
			truncated: result.truncated,
		}
	}
	return {
		...result,
		locations: kept,
		locationCount: kept.length,
		filteredOutLocationCount: filteredOut,
	}
}

/**
 * ACT-CLINEMM-ALS-04-C2 (F10) — the admitted lifecycle, INCLUDING async
 * pre-admission (containment, incumbent read authority, source document), so
 * the whole request is bounded by the entry deadline and holds the lane.
 * Sticky expiry/cancellation: after every awaited boundary the admission
 * re-checks expiry and cancellation and refuses rather than opening a document
 * or dispatching a provider command.
 */
async function runAdmittedLifecycle(req: AdmissionLifecycleRequest): Promise<LifecycleValue> {
	const { operation, absolutePath, workspaceRoot, request, context, host, limits, isExpired, authorityRevisionAtEntry } =
		req

	const stickyPreAdmission = (): CodeIntelligenceResult | undefined => {
		if (context.signal?.aborted) return { status: "cancelled", operation, reason: "task_cancelled" }
		if (isExpired()) return { status: "deadline_or_occupied", operation, reason: "provider_deadline" }
		if (host.resolveWorkspaceRoot() !== workspaceRoot || host.isWorkspaceTrusted() !== true) {
			return { status: "unauthorized", operation, reason: "authority_changed" }
		}
		return undefined
	}

	// SOURCE PATH AUTHORITY: realpath containment (refuse before any provider call).
	const classification = await host.classifyPath(absolutePath)
	const stickyAfterClassify = stickyPreAdmission()
	if (stickyAfterClassify !== undefined) return { result: stickyAfterClassify }
	if (classification === "outside") {
		return { result: { status: "unauthorized", operation, reason: "path_outside_workspace" } }
	}
	if (classification !== "inside") {
		return { result: { status: "unavailable", operation, reason: "path_authority_unavailable" } }
	}

	// ACT-CLINEMM-ALS-04-C1 (F01): INCUMBENT READ AUTHORITY for the SOURCE,
	// checked BEFORE any document access or provider dispatch.
	const sourceRead = await authorizeRead(host, absolutePath)
	const stickyAfterRead = stickyPreAdmission()
	if (stickyAfterRead !== undefined) return { result: stickyAfterRead }
	if (sourceRead === "denied") {
		return { result: { status: "unauthorized", operation, reason: "source_read_denied" } }
	}
	if (sourceRead !== "allowed") {
		return { result: { status: "unavailable", operation, reason: "read_authority_unavailable" } }
	}

	// SOURCE DOCUMENT IDENTITY + BOUNDS (no clamping; dirty buffers refused).
	const snapshot = await host.resolveSourceDocument(absolutePath)
	const stickyAfterSnapshot = stickyPreAdmission()
	if (stickyAfterSnapshot !== undefined) return { result: stickyAfterSnapshot }
	if (snapshot === undefined) {
		return { result: { status: "unavailable", operation, reason: "source_document_unavailable" } }
	}
	if (snapshot.isDirty) {
		return { result: { status: "unavailable", operation, reason: "dirty_document_unsupported" } }
	}
	const lineLength = snapshot.lineLength(request.line)
	if (request.line < 1 || request.line > snapshot.lineCount || lineLength === undefined) {
		return { result: { status: "invalid_input", operation, reason: "line_out_of_range" } }
	}
	if (request.column < 1 || request.column > lineLength + 1) {
		return { result: { status: "invalid_input", operation, reason: "column_out_of_range" } }
	}

	const result = await runAdmittedRequest({
		operation,
		absolutePath,
		workspaceRoot,
		snapshot,
		request,
		context,
		host,
		limits,
		isExpired,
		authorityRevisionAtEntry,
	})
	return {
		result,
		gate: {
			operation,
			workspaceRoot,
			sourceAbsolutePath: absolutePath,
			snapshot,
			documentVersion: snapshot.version,
		},
	}
}

interface AdmittedRequest {
	operation: CodeIntelligenceOperation
	absolutePath: string
	workspaceRoot: string
	snapshot: CodeIntelligenceDocumentSnapshot
	request: CodeIntelligenceRequest
	context: AgentToolContext
	host: CodeIntelligenceHost
	limits: CodeIntelligenceLimits
	isExpired: () => boolean
	authorityRevisionAtEntry: number | string | undefined
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13/K02) — the SYNCHRONOUS pre-dispatch gate. It runs
 * immediately before `dispatchProviderCommand` with NO awaits after it: the
 * continuity state, the captured authority identity AND the live incumbent
 * read decision for the SOURCE are all observed together, so a withdrawal
 * staged during a pre-dispatch await can no longer reach dispatch.
 */
function syncDispatchGate(input: {
	context: AgentToolContext
	host: CodeIntelligenceHost
	workspaceRoot: string
	isExpired: () => boolean
	authorityRevisionAtEntry: number | string | undefined
	absolutePath: string
}): { status: CodeIntelligenceStatus; reason: string } | undefined {
	const { context, host, workspaceRoot, isExpired, authorityRevisionAtEntry, absolutePath } = input
	const continuity = checkContinuity(context, host, workspaceRoot, isExpired)
	if (continuity !== undefined) return continuity
	if (typeof host.resolveAuthorityRevision === "function") {
		const current = host.resolveAuthorityRevision()
		if (current !== authorityRevisionAtEntry) return { status: "unauthorized", reason: "authority_changed" }
	}
	const decision = safePeekReadDecision(host, absolutePath)
	if (decision !== undefined && decision !== "allowed") {
		return {
			status: decision === "denied" ? "unauthorized" : "unavailable",
			reason: decision === "denied" ? "source_read_denied" : "read_authority_unavailable",
		}
	}
	return undefined
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — the ACTUAL owned publication gate, invoked
 * synchronously at the tool's return boundary with no awaits after it. It
 * re-observes continuity, the captured authority identity, the source
 * document freshness and the CURRENT read decision for the source and every
 * disclosed target in ONE synchronous pass. A revoked source refuses the whole
 * result; a revoked previously-accepted target is never published.
 */
function applyCoherentPublicationGate(
	value: LifecycleValue,
	input: {
		context: AgentToolContext
		host: CodeIntelligenceHost
		isExpired: () => boolean
		authorityRevisionAtEntry: number | string | undefined
		limits: CodeIntelligenceLimits
	},
): CodeIntelligenceResult {
	const { context, host, isExpired, authorityRevisionAtEntry, limits } = input
	const result = value.result
	// A refusal carries no semantic payload; only a payload-bearing result
	// requires the coherent publication validation.
	if (value.gate === undefined || result.status !== "ok") return result
	const gate = value.gate
	if (context.signal?.aborted) {
		return {
			status: "cancelled",
			operation: gate.operation,
			reason: "task_cancelled",
			documentVersion: gate.documentVersion,
		}
	}
	if (isExpired()) {
		return {
			status: "deadline_or_occupied",
			operation: gate.operation,
			reason: "provider_deadline",
			documentVersion: gate.documentVersion,
		}
	}
	if (host.resolveWorkspaceRoot() !== gate.workspaceRoot || host.isWorkspaceTrusted() !== true) {
		return {
			status: "unauthorized",
			operation: gate.operation,
			reason: "authority_changed",
			documentVersion: gate.documentVersion,
		}
	}
	if (typeof host.resolveAuthorityRevision === "function") {
		const current = host.resolveAuthorityRevision()
		if (current !== authorityRevisionAtEntry) {
			return {
				status: "unauthorized",
				operation: gate.operation,
				reason: "authority_changed",
				documentVersion: gate.documentVersion,
			}
		}
	}
	if (typeof host.peekSourceDocument === "function") {
		const fresh = host.peekSourceDocument(gate.sourceAbsolutePath)
		if (
			fresh === undefined ||
			fresh.isDirty ||
			fresh.documentId !== gate.snapshot.documentId ||
			fresh.version !== gate.snapshot.version
		) {
			return {
				status: "stale",
				operation: gate.operation,
				reason: "source_document_changed",
				documentVersion: gate.documentVersion,
			}
		}
	}
	const coherent = coherentSyncReadValidation(host, result, gate)
	return fitResultToBudget(coherent, limits.maxOutputBytes)
}

/**
 * ACT-CLINEMM-ALS-04-C1 (F02) — the admitted async body.
 *
 * Authority, cancellation and identity are re-established at every boundary
 * where a previous `await` could have let them change: immediately before the
 * provider dispatch, immediately after the provider settles, after target
 * normalization, and SYNCHRONOUSLY immediately before the value is returned.
 */
async function runAdmittedRequest(req: AdmittedRequest): Promise<CodeIntelligenceResult> {
	const { operation, absolutePath, workspaceRoot, snapshot, request, context, host, limits, isExpired, authorityRevisionAtEntry } =
		req
	const documentVersion = snapshot.version

	// ---- boundary 1: immediately BEFORE the provider dispatch -------------
	const first = checkContinuity(context, host, workspaceRoot, isExpired)
	if (first !== undefined) return { ...first, operation, documentVersion }
	const liveRead = await authorizeRead(host, absolutePath)
	const stickyAfterLiveRead = checkContinuity(context, host, workspaceRoot, isExpired)
	if (stickyAfterLiveRead !== undefined) return { ...stickyAfterLiveRead, operation, documentVersion }
	if (liveRead !== "allowed") {
		return {
			status: liveRead === "denied" ? "unauthorized" : "unavailable",
			operation,
			reason: liveRead === "denied" ? "source_read_denied" : "read_authority_unavailable",
			documentVersion,
		}
	}
	const containment = await host.classifyPath(absolutePath)
	const stickyAfterContainment = checkContinuity(context, host, workspaceRoot, isExpired)
	if (stickyAfterContainment !== undefined) return { ...stickyAfterContainment, operation, documentVersion }
	if (containment !== "inside") {
		return {
			status: containment === "outside" ? "unauthorized" : "unavailable",
			operation,
			reason: containment === "outside" ? "path_outside_workspace" : "path_authority_unavailable",
			documentVersion,
		}
	}
	// ACT-CLINEMM-ALS-04-C3 (F13/K02): ONE synchronous current-state gate
	// immediately before dispatch (no awaits after it).
	const second = syncDispatchGate({
		context,
		host,
		workspaceRoot,
		isExpired,
		authorityRevisionAtEntry,
		absolutePath,
	})
	if (second !== undefined) return { ...second, operation, documentVersion }

	// Exactly ONE checked conversion: 1-based UTF-16 -> 0-based VS Code Position.
	const zeroBasedLine = request.line - 1
	const zeroBasedCharacter = request.column - 1

	let raw: unknown
	try {
		raw = await host.dispatchProviderCommand(
			CODE_INTELLIGENCE_PROVIDER_COMMANDS[operation],
			absolutePath,
			zeroBasedLine,
			zeroBasedCharacter,
		)
	} catch {
		return { status: "provider_error", operation, reason: "provider_dispatch_error", documentVersion }
	}

	// ---- boundary 2: immediately AFTER the provider settles ---------------
	const third = checkContinuity(context, host, workspaceRoot, isExpired)
	if (third !== undefined) return { ...third, operation, documentVersion }
	const sourceAfterProvider = await revalidateSource(host, absolutePath, snapshot)
	if (sourceAfterProvider !== undefined) return { ...sourceAfterProvider, operation, documentVersion }

	// ---- boundary 3: bounded normalization (no denied data disclosed) -----
	const result =
		operation === "hover"
			? finalizeHoverResult(raw, documentVersion)
			: await finalizeLocationResult(raw, operation, documentVersion, host, workspaceRoot, limits.maxLocations)

	// ---- boundary 4: FINAL revalidation immediately before publication ----
	const finalContinuity = checkContinuity(context, host, workspaceRoot, isExpired)
	if (finalContinuity !== undefined) return { ...finalContinuity, operation, documentVersion }
	// ACT-CLINEMM-ALS-04-C2 (F09): re-establish SOURCE read permission in the
	// final publication path (it was only checked before dispatch before).
	const finalRead = await authorizeRead(host, absolutePath)
	if (finalRead !== "allowed") {
		return {
			status: finalRead === "denied" ? "unauthorized" : "unavailable",
			operation,
			reason: finalRead === "denied" ? "source_read_denied" : "read_authority_unavailable",
			documentVersion,
		}
	}
	const finalSource = await revalidateSource(host, absolutePath, snapshot)
	if (finalSource !== undefined) return { ...finalSource, operation, documentVersion }
	// ACT-CLINEMM-ALS-04-C2 (F09): recheck every disclosed target's
	// authorization before disclosure — an early accepted target can be
	// invalidated while a later target is normalized. Any newly-denied target
	// is filtered out (never disclosed).
	let published = result
	if (result.locations !== undefined && result.locations.length > 0) {
		published = await reauthorizeDisclosedTargets(result, host, workspaceRoot)
	}
	// Synchronous liveness/identity/authority gate: nothing awaits between here
	// and the returned value, so a cancellation, authority, or document change
	// cannot slip in.
	if (context.signal?.aborted) {
		return { status: "cancelled", operation, reason: "task_cancelled", documentVersion }
	}
	if (isExpired()) {
		return { status: "deadline_or_occupied", operation, reason: "provider_deadline", documentVersion }
	}
	if (host.resolveWorkspaceRoot() !== workspaceRoot || host.isWorkspaceTrusted() !== true) {
		return { status: "unauthorized", operation, reason: "authority_changed", documentVersion }
	}
	// ACT-CLINEMM-ALS-04-C2 (F11): the last synchronous gate ALSO checks the
	// source document's identity/version/dirtiness through a narrow synchronous
	// freshness read where the host exposes one (a previously captured boolean
	// or version alone is insufficient).
	if (typeof host.peekSourceDocument === "function") {
		const fresh = host.peekSourceDocument(absolutePath)
		if (
			fresh === undefined ||
			fresh.isDirty ||
			fresh.documentId !== snapshot.documentId ||
			fresh.version !== snapshot.version
		) {
			return { status: "stale", operation, reason: "source_document_changed", documentVersion }
		}
	}
	return fitResultToBudget(published, limits.maxOutputBytes)
}

/**
 * ACT-CLINEMM-ALS-04-C2 (F09) — recheck admitted target authorizations before
 * disclosure. Any target the incumbent policy no longer admits is dropped from
 * the published result and its count is attributed truthfully; a result whose
 * every target is now filtered is reported as unavailable (never an empty
 * authoritative semantic index).
 */
async function reauthorizeDisclosedTargets(
	result: CodeIntelligenceResult,
	host: CodeIntelligenceHost,
	workspaceRoot: string,
): Promise<CodeIntelligenceResult> {
	if (result.locations === undefined || result.locations.length === 0) return result
	const kept: CodeIntelligenceLocation[] = []
	let newlyFiltered = 0
	for (const location of result.locations) {
		const absolutePath = path.resolve(workspaceRoot, location.path)
		const decision = await authorizeRead(host, absolutePath)
		if (decision === "allowed") {
			kept.push(location)
		} else {
			newlyFiltered++
		}
	}
	if (newlyFiltered === 0) return result
	const filteredOut = (result.filteredOutLocationCount ?? 0) + newlyFiltered
	if (kept.length === 0) {
		return {
			status: "unavailable",
			operation: result.operation,
			reason: "all_results_filtered_out",
			documentVersion: result.documentVersion,
			locations: [],
			locationCount: 0,
			filteredOutLocationCount: filteredOut,
			truncated: result.truncated,
		}
	}
	return {
		...result,
		locations: kept,
		locationCount: kept.length,
		filteredOutLocationCount: filteredOut,
	}
}

function checkContinuity(
	context: AgentToolContext,
	host: CodeIntelligenceHost,
	workspaceRoot: string,
	isExpired: () => boolean,
): { status: CodeIntelligenceStatus; reason: string } | undefined {
	if (context.signal?.aborted) return { status: "cancelled", reason: "task_cancelled" }
	// ACT-CLINEMM-ALS-04-C2 (F10): sticky expiry is part of continuity, so no
	// provider dispatch or payload is produced once the request has expired.
	if (isExpired()) return { status: "deadline_or_occupied", reason: "provider_deadline" }
	if (host.resolveWorkspaceRoot() !== workspaceRoot || host.isWorkspaceTrusted() !== true) {
		return { status: "unauthorized", reason: "authority_changed" }
	}
	return undefined
}

async function revalidateSource(
	host: CodeIntelligenceHost,
	absolutePath: string,
	captured: CodeIntelligenceDocumentSnapshot,
): Promise<{ status: CodeIntelligenceStatus; reason: string } | undefined> {
	const current = await host.resolveSourceDocument(absolutePath)
	if (
		current === undefined ||
		current.isDirty ||
		current.documentId !== captured.documentId ||
		current.version !== captured.version
	) {
		return { status: "stale", reason: "source_document_changed" }
	}
	return undefined
}

/** Fail-closed read-authority consultation (a throwing host is `unavailable`). */
async function authorizeRead(host: CodeIntelligenceHost, absolutePath: string): Promise<CodeIntelligenceReadDecision> {
	try {
		const decision = await host.authorizeReadPath(absolutePath)
		if (decision === "allowed" || decision === "denied" || decision === "unavailable") return decision
		return "unavailable"
	} catch {
		return "unavailable"
	}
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
	const { locations, filteredOutLocationCount, truncated, scanned } = await normalizeLocations(
		raw,
		host,
		workspaceRoot,
		maxLocations,
	)
	// ACT-CLINEMM-ALS-04-C1 (F05): an all-filtered result is NOT an
	// authoritative empty semantic index. Report it truthfully as unavailable,
	// with bounded counts only — never a denied target identity.
	if (locations.length === 0) {
		return {
			status: "unavailable",
			operation,
			reason: "all_results_filtered_out",
			documentVersion,
			locations: [],
			locationCount: 0,
			filteredOutLocationCount,
			truncated,
		}
	}
	return {
		status: "ok",
		operation,
		documentVersion,
		locations,
		locationCount: locations.length,
		filteredOutLocationCount,
		truncated: truncated || scanned === false,
	}
}

async function normalizeLocations(
	raw: unknown[],
	host: CodeIntelligenceHost,
	workspaceRoot: string,
	maxLocations: number,
): Promise<{
	locations: CodeIntelligenceLocation[]
	filteredOutLocationCount: number
	truncated: boolean
	scanned: boolean
}> {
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
		if (!path.isAbsolute(providerLocation.absolutePath)) {
			filteredOutLocationCount++
			continue
		}
		// ACT-CLINEMM-ALS-04-C1 (F01): every disclosed target passes the SAME
		// INCUMBENT READ AUTHORITY as the source — containment AND the
		// read/ignore/deny policy. An unavailable policy excludes the target.
		const decision = await authorizeRead(host, providerLocation.absolutePath)
		if (decision !== "allowed") {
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
		scanned: raw.length <= scanLimit,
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
	if (uri === null || typeof uri !== "object") return undefined
	try {
		const record = uri as Record<string, unknown>
		// ACT-CLINEMM-ALS-04-C1 (F05): an EXPLICIT local `file` scheme is
		// required. A missing, remote, virtual or non-string scheme is rejected
		// rather than coerced into a local path.
		const scheme = record.scheme
		if (typeof scheme !== "string" || scheme !== "file") return undefined
		// A `file` URI with a non-empty AUTHORITY is a remote/UNC form and is
		// not a local workspace path.
		const authority = record.authority
		if (authority !== undefined && authority !== null && authority !== "") return undefined
		const absolutePath =
			typeof record.fsPath === "string" ? record.fsPath : typeof record.path === "string" ? record.path : undefined
		if (absolutePath === undefined || absolutePath.length === 0) return undefined
		if (absolutePath.includes("\u0000")) return undefined
		if (!path.isAbsolute(absolutePath)) return undefined
		return { absolutePath, scheme }
	} catch {
		// An accessor/transport failure is a rejected result, never an escaping
		// provider exception.
		return undefined
	}
}

function isSafeCoordinate(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && Number.isSafeInteger(value) && value >= 0
}

function readProviderRange(range: unknown): CodeIntelligenceRange | undefined {
	if (range === null || typeof range !== "object") return undefined
	try {
		const record = range as Record<string, unknown>
		const start = record.start as Record<string, unknown> | undefined
		const end = record.end as Record<string, unknown> | undefined
		if (start === undefined || start === null || end === undefined || end === null) return undefined
		const startLine = start.line
		const startCharacter = start.character
		const endLine = end.line
		const endCharacter = end.character
		// ACT-CLINEMM-ALS-04-C1 (F05): finite safe nonnegative integers only.
		if (
			!isSafeCoordinate(startLine) ||
			!isSafeCoordinate(startCharacter) ||
			!isSafeCoordinate(endLine) ||
			!isSafeCoordinate(endCharacter)
		) {
			return undefined
		}
		// A reversed range is malformed, not something to clamp or reorder.
		if (endLine < startLine || (endLine === startLine && endCharacter < startCharacter)) return undefined
		// Provider ranges are 0-based; the tool returns 1-based positions.
		return {
			startLine: startLine + 1,
			startColumn: startCharacter + 1,
			endLine: endLine + 1,
			endColumn: endCharacter + 1,
		}
	} catch {
		return undefined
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

/**
 * ACT-CLINEMM-ALS-04-C1 (F03) — BOUNDED hover extraction.
 *
 * Everything is capped BEFORE any join, regex or full serialization: the raw
 * hover array, the nested item array, per-item characters and the total
 * retained characters. Nothing renders or executes raw provider objects,
 * commands, HTML or links.
 */
function extractHoverText(raw: unknown[]): {
	text: string
	hadContent: boolean
	truncated: boolean
	scanned: number
} {
	const parts: string[] = []
	let retainedChars = 0
	let truncated = false
	let scanned = 0
	const hoverLimit = Math.min(raw.length, CODE_INTELLIGENCE_MAX_RAW_SCAN)
	for (let hoverIndex = 0; hoverIndex < hoverLimit; hoverIndex++) {
		scanned++
		if (retainedChars >= CODE_INTELLIGENCE_MAX_HOVER_CHARS) {
			truncated = true
			break
		}
		const hover = raw[hoverIndex]
		if (hover === null || typeof hover !== "object") continue
		let contents: unknown
		let items: unknown[]
		try {
			contents = (hover as Record<string, unknown>).contents
			if (contents === undefined) continue
			items = Array.isArray(contents) ? contents : [contents]
		} catch {
			continue
		}
		const itemLimit = Math.min(items.length, CODE_INTELLIGENCE_MAX_HOVER_ITEMS)
		if (items.length > itemLimit) truncated = true
		for (let itemIndex = 0; itemIndex < itemLimit; itemIndex++) {
			if (retainedChars >= CODE_INTELLIGENCE_MAX_HOVER_CHARS) {
				truncated = true
				break
			}
			let candidate: string | undefined
			try {
				const item = items[itemIndex]
				if (typeof item === "string") {
					candidate = item
				} else if (item !== null && typeof item === "object") {
					const value = (item as Record<string, unknown>).value
					if (typeof value === "string") candidate = value
				}
			} catch {
				continue
			}
			if (candidate === undefined || candidate.length === 0) continue
			const remaining = CODE_INTELLIGENCE_MAX_HOVER_CHARS - retainedChars
			if (candidate.length > remaining) {
				candidate = candidate.slice(0, remaining)
				truncated = true
			}
			parts.push(candidate)
			retainedChars += candidate.length + 1
		}
	}
	if (raw.length > hoverLimit) truncated = true
	return { text: parts.join("\n").trim(), hadContent: parts.length > 0, truncated, scanned }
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
	// `extracted.text` is ALREADY bounded (per-item and total) before any
	// regex/transform runs, so sanitization operates on bounded input only.
	const sanitized = sanitizeHoverText(extracted.text)
	if (sanitized.length === 0) {
		return { status: "no_results_or_provider_unavailable", operation: "hover", documentVersion }
	}
	let hoverText = sanitized
	let hoverTruncated = extracted.truncated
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
