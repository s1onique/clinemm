/**
 * ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
 *
 * The PRODUCTION VS Code host adapter for the native single-document formatter.
 *
 * It binds the small pure formatter composition (`./native-document-formatter`)
 * to the REAL incumbent seams through the established VS Code host boundary
 * (`@/hosts/vscode/document-format-host`, which owns the one fixed proposal
 * command) and the ALREADY QUALIFIED revision-conditional guarded adapter
 * (`./revision-conditional-editor-mutation-vscode-host`). No mutation authority
 * is added: the guarded adapter owns the revision-conditional effect, the
 * incumbent scope authority and the operation approval.
 *
 * IDENTITY: the baseline (document URI/incarnation/version, exact line lengths,
 * text and EOL) is captured BEFORE the provider is awaited and bound through
 * `applyRevisionConditionalVscodeEdit` to the ORIGINAL expected revision — a
 * version that moves while the provider runs surfaces as `rejected_stale`, never
 * as a silent re-base. Only an ALREADY-OPEN ordinary `file` document that also
 * has a visible editor is admitted; no new document is opened or activated.
 *
 * LIMITATIONS (not claimed): which concrete provider answered is not observable
 * through the public proposal API and is UNKNOWN; a provider's own side effects
 * are not isolated; this adapter never saves and never claims buffer==disk.
 */

import * as path from "node:path"
import {
	dispatchFormatDocumentProvider,
	findVisibleEditorForPath,
	type VscodeFormatModule,
} from "@/hosts/vscode/document-format-host"
import { evaluateEditMutationScope } from "./editor-mutation-scope"
import {
	executeNativeFormatter,
	NATIVE_FORMATTER_LIMITS,
	type NativeFormatterHostDeps,
	NativeFormatterInvocationRegistry,
	type NativeFormatterProviderObservation,
	type NativeFormatterRequest,
	type NativeFormatterResult,
	type NativeFormatterTarget,
	normalizeProviderResult,
	type RawFormatterTextEdit,
} from "./native-document-formatter"
import type {
	RevisionConditionalDocumentEol,
	RevisionConditionalDocumentSnapshot,
	RevisionConditionalOperationRegistry,
} from "./revision-conditional-editor-mutation"
import {
	applyRevisionConditionalVscodeEdit,
	documentIncarnationOf,
	isOrdinaryOpenWorkspaceDocument,
} from "./revision-conditional-editor-mutation-vscode-host"

/** Minimal structural document/editor surface the host adapter reads. */
export interface VscodeFormatterDocument {
	readonly uri: { readonly fsPath: string; readonly scheme?: string; toString(): string }
	readonly version: number
	readonly lineCount: number
	readonly eol?: number
	readonly isClosed?: boolean
	lineAt(lineZeroBased: number): { readonly text: string }
	getText(): string
}

/**
 * The host-owned effective editor formatting options. VS Code's
 * `TextEditor.options` reports `tabSize: number | string` and
 * `insertSpaces: boolean | string` — `"auto"` (or a numeric string) is NOT a
 * resolved value and is NEVER reinterpreted here; an unresolved/ambiguous
 * value fails closed (see `resolveEffectiveFormattingOptions`).
 */
export interface VscodeFormatterEditorOptions {
	readonly tabSize?: unknown
	readonly insertSpaces?: unknown
}

export interface VscodeFormatterEditor {
	readonly document: VscodeFormatterDocument
	readonly options?: VscodeFormatterEditorOptions
}

export interface VscodeFormatterModule extends VscodeFormatModule {
	readonly window: {
		readonly visibleTextEditors?: readonly VscodeFormatterEditor[]
	}
}

export interface VscodeNativeFormatterHostOptions {
	/** The task's authorized workspace root (session `cwd`); `undefined` when absent. */
	workspaceRoot?: string
	/** Incumbent editor workspace-trust read; only `true` is trusted. */
	resolveWorkspaceTrust?: () => boolean | undefined
	/** Whether the native formatter capability is effectively enabled here. */
	resolveActivationEnabled?: () => boolean
	/** Cancellation observed before any effect (never after). */
	isCancelled?: () => boolean
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1 (F1) — the trusted runtime call identity
	 * (`AgentToolContext.toolCallId`) for THIS invocation. When supplied it is
	 * bound into the approval lookup and the trusted replay identity; the model
	 * cannot supply or spoof it. Absent leaves approval unbound (fail closed).
	 */
	trustedOperationIdentity?: () => string | undefined
	/** The shared process-local operation registry (incumbent owner). */
	registry: RevisionConditionalOperationRegistry
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1 (F2) — the bounded process-local invocation
	 * lifecycle (reserved BEFORE the provider is dispatched). When absent the
	 * host keeps one bounded lifecycle for this host instance.
	 */
	invocationRegistry?: NativeFormatterInvocationRegistry
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1-C1 (R1) — the incumbent approval observation for
	 * THIS exact trusted call identity AND the exact requested path. Supplied by
	 * the host's real approval producer (`NativeFormatterApprovalGrantStore`,
	 * bound to the runtime `toolCallId` + path at the incumbent
	 * `requestToolApproval` decision). An absent/refusing predicate leaves the
	 * guarded adapter's per-operation approval unbound, so mutation is refused.
	 */
	isOperationApproved?: (operationId: string, requestPath: string) => boolean
	/** Optional monotonic clock (ms) for the bounded provider-wait budget. */
	now?: () => number
	/** Optional narrowing of the provider-wait budget (never widened). */
	providerWaitMs?: number
	/** Test seam: substitute the `vscode` module. */
	loadVscodeModule?: () => VscodeFormatterModule
}

function eolOf(document: VscodeFormatterDocument): RevisionConditionalDocumentEol {
	if (document.eol === 1) return "lf"
	if (document.eol === 2) return "crlf"
	return "unsupported"
}

function snapshotOf(document: VscodeFormatterDocument): RevisionConditionalDocumentSnapshot {
	const lineLengths: number[] = []
	for (let line = 0; line < document.lineCount; line++) {
		lineLengths.push(document.lineAt(line).text.length)
	}
	return {
		documentUri: document.uri.toString(),
		documentIncarnation: documentIncarnationOf(document as never),
		version: document.version,
		lineLengths,
		text: document.getText(),
		eol: eolOf(document),
	}
}

/**
 * ACT-CLINEMM-SDT-02-C2-C1 (F5) — the STRICT native TextEdit ingress.
 *
 * It accepts ONLY the real nested VS Code TextEdit shape
 * (`{ range:{start:{line,character}, end:{line,character}}, newText }`). There
 * is NO `Number(...)` coercion, NO flat test-shape passthrough and NO partial
 * acceptance: a single malformed entry refuses the WHOLE proposal. Every
 * coordinate must be an actual finite non-negative safe integer; a numeric
 * string, `null`, boolean, `NaN`, non-integer/unsafe value or negative value is
 * malformed. The edit-count cap is checked BEFORE any entry is traversed or
 * copied, so an oversized array can never be materialized. Out-of-range
 * coordinates (beyond the frozen UTF-16 line lengths) are left for
 * `validateRevisionConditionalProposal` against the frozen baseline.
 */
const MALFORMED_PROVIDER_EDIT = "malformed_provider_edit"

function strictCoordinate(value: unknown): number | undefined {
	if (typeof value !== "number") return undefined
	if (!Number.isFinite(value)) return undefined
	if (!Number.isSafeInteger(value)) return undefined
	if (value < 0) return undefined
	return value
}

export type StrictIngress =
	| { readonly kind: "ok"; readonly value: unknown }
	| { readonly kind: "failed"; readonly reason: string }

export function strictTextFieldEdits(raw: unknown): StrictIngress {
	if (raw === undefined || raw === null) return { kind: "ok", value: raw }
	if (!Array.isArray(raw)) return { kind: "failed", reason: "unexpected_provider_shape" }
	// Cap BEFORE traversal/copy: an oversized array is never materialized.
	if (raw.length > NATIVE_FORMATTER_LIMITS.maxProposalEdits) {
		return { kind: "failed", reason: "too_many_provider_edits" }
	}
	if (raw.length === 0) return { kind: "ok", value: raw }
	const flattened: RawFormatterTextEdit[] = []
	let totalChars = 0
	for (const entry of raw) {
		if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
			return { kind: "failed", reason: MALFORMED_PROVIDER_EDIT }
		}
		const record = entry as Record<string, unknown>
		const range = record.range
		if (range === null || typeof range !== "object" || Array.isArray(range)) {
			return { kind: "failed", reason: MALFORMED_PROVIDER_EDIT }
		}
		const rangeRecord = range as Record<string, unknown>
		const start = rangeRecord.start
		const end = rangeRecord.end
		if (
			start === null ||
			typeof start !== "object" ||
			Array.isArray(start) ||
			end === null ||
			typeof end !== "object" ||
			Array.isArray(end)
		) {
			return { kind: "failed", reason: MALFORMED_PROVIDER_EDIT }
		}
		const startRecord = start as Record<string, unknown>
		const endRecord = end as Record<string, unknown>
		const startLine = strictCoordinate(startRecord.line)
		const startCharacter = strictCoordinate(startRecord.character)
		const endLine = strictCoordinate(endRecord.line)
		const endCharacter = strictCoordinate(endRecord.character)
		if (startLine === undefined || startCharacter === undefined || endLine === undefined || endCharacter === undefined) {
			return { kind: "failed", reason: MALFORMED_PROVIDER_EDIT }
		}
		const newText = record.newText
		if (typeof newText !== "string") {
			return { kind: "failed", reason: MALFORMED_PROVIDER_EDIT }
		}
		if (newText.length > NATIVE_FORMATTER_LIMITS.maxNewTextCharsPerEdit) {
			return { kind: "failed", reason: "edit_text_too_large" }
		}
		totalChars += newText.length
		if (totalChars > NATIVE_FORMATTER_LIMITS.maxTotalNewTextChars) {
			return { kind: "failed", reason: "total_text_too_large" }
		}
		flattened.push({ startLine, startCharacter, endLine, endCharacter, newText })
	}
	return { kind: "ok", value: flattened }
}

/** Bounded effective tab-size range. Never widened for convenience. */
export const NATIVE_FORMATTER_EFFECTIVE_OPTIONS_LIMITS = {
	maxTabSize: 64,
} as const

/**
 * ACT-CLINEMM-SDT-02-C2-C1 (F6) — validate the host-observed effective editor
 * options. `tabSize` must be a finite positive integer within the bounded range
 * and `insertSpaces` a real boolean; `"auto"` / numeric strings are NOT
 * reinterpreted and an unresolved value returns `undefined` (fail closed — no
 * silent hardcoded substitute).
 */
export function resolveEffectiveFormattingOptions(
	options: VscodeFormatterEditorOptions | undefined,
): { readonly tabSize: number; readonly insertSpaces: boolean } | undefined {
	if (options === undefined || options === null || typeof options !== "object") return undefined
	const tabSize = options.tabSize
	const insertSpaces = options.insertSpaces
	if (typeof tabSize !== "number") return undefined
	if (!Number.isInteger(tabSize) || tabSize <= 0) return undefined
	if (tabSize > NATIVE_FORMATTER_EFFECTIVE_OPTIONS_LIMITS.maxTabSize) return undefined
	if (typeof insertSpaces !== "boolean") return undefined
	return { tabSize, insertSpaces }
}

function resolveAuthorizedWorkspaceRoot(candidate: string | undefined): string | undefined {
	if (typeof candidate !== "string") return undefined
	const trimmed = candidate.trim()
	if (trimmed.length === 0) return undefined
	if (!path.isAbsolute(trimmed)) return undefined
	return trimmed
}

/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 (R2) — the ONE bounded invocation-lifecycle owner
 * of this host instance. It is allocated ONCE and closed over by `depsFor`, so
 * the registry the host allocates is the registry the formatter invocation
 * consumes (the previous code stored it in `effectiveOptions` while `depsFor`
 * read the raw `options.invocationRegistry`, so a default-registered host had
 * NO lifecycle owner and a duplicate could dispatch the provider twice).
 */
type InvocationLifecycleOwner = NativeFormatterInvocationRegistry

/** A bounded `unavailable` adapter result when no editor remains to compose. */
function unavailableResult(operationId: string, expectedVersion: number) {
	return {
		operationId,
		outcome: "unavailable" as const,
		committed: false,
		expectedVersion,
		versionAtDispatch: -1,
		dispatched: false,
		acknowledgement: "none" as const,
		receivingGuardRejected: false,
		localRefusal: "none" as const,
		nativeInvoked: "not_invoked" as const,
		duplicateObservation: false,
	}
}

/**
 * Create the production native formatter host over the REAL incumbent seams.
 * The returned function runs ONE admitted formatter operation for a
 * workspace-relative path of an ALREADY-OPEN ordinary document.
 */
export function createVscodeNativeFormatterHost(
	options: VscodeNativeFormatterHostOptions,
): (
	request: NativeFormatterRequest,
	operationId: string,
	invocation?: { readonly isCancelled?: () => boolean; readonly trustedCallId?: string },
) => Promise<NativeFormatterResult> {
	const workspaceRoot = resolveAuthorizedWorkspaceRoot(options.workspaceRoot)
	const loadModule =
		options.loadVscodeModule ??
		(() => {
			// Lazy require: keeps this module loadable outside the extension host.
			// eslint-disable-next-line @typescript-eslint/no-require-imports
			return require("vscode") as VscodeFormatterModule
		})

	/** Resolve the absolute path the model named, containment-checked to root. */
	const resolveAbsolutePath = (requestedPath: string): string | undefined => {
		if (workspaceRoot === undefined) return undefined
		if (requestedPath.trim().length === 0 || requestedPath.includes("\u0000")) return undefined
		if (path.isAbsolute(requestedPath)) return undefined
		const absolute = path.resolve(workspaceRoot, requestedPath)
		if (absolute !== workspaceRoot && !absolute.startsWith(workspaceRoot + path.sep)) return undefined
		return absolute
	}

	// R2: the ONE bounded lifecycle owner allocated for this host instance.
	const invocationLifecycle: InvocationLifecycleOwner = options.invocationRegistry ?? new NativeFormatterInvocationRegistry()

	const depsFor = (
		absolutePath: string,
		invocationIsCancelled?: () => boolean,
		trustedCallId?: string,
		operationId?: string,
		requestPath?: string,
	): NativeFormatterHostDeps => {
		const editorFor = (): VscodeFormatterEditor | undefined =>
			findVisibleEditorForPath(loadModule(), absolutePath) as VscodeFormatterEditor | undefined

		// F6: the effective options are captured ONCE from the ACTUAL resolved
		// editor BEFORE the provider is awaited, then bound into the invocation
		// identity and forwarded verbatim. Unresolved options fail closed.
		let capturedOptions: { readonly tabSize: number; readonly insertSpaces: boolean } | undefined
		// R5: the approval key is ONLY the trusted runtime call identity. There is
		// NO fallback to the operation id (which can be locally minted), so a
		// missing trusted identity yields an empty key and the pre-provider
		// approval gate refuses (fail closed).
		const approvalKey = trustedCallId ?? ""

		return {
			activationEnabled: () => options.resolveActivationEnabled?.() === true,
			workspaceTrusted: () => options.resolveWorkspaceTrust?.() === true,
			// F1: the incumbent approval observation for THIS exact trusted
			// operation identity. Absent predicate or false => refuse BEFORE the
			// provider (an unadmitted request never invokes the opaque provider).
			approvalBound: () =>
				approvalKey.length > 0 &&
				typeof requestPath === "string" &&
				requestPath.length > 0 &&
				options.isOperationApproved?.(approvalKey, requestPath) === true,
			// F1: cancellation is the REAL invocation cancellation composed with
			// any host-supplied predicate — never a model value.
			isCancelled: () => options.isCancelled?.() === true || invocationIsCancelled?.() === true,
			now: options.now,
			...(options.providerWaitMs !== undefined ? { providerWaitMs: options.providerWaitMs } : {}),
			// R2: ALWAYS the host-owned lifecycle owner (allocated once per host
			// instance), never the raw option that a default-registered host omits.
			invocationRegistry: invocationLifecycle,
			resolveTarget: (): NativeFormatterTarget | undefined => {
				const editor = editorFor()
				if (editor === undefined) return undefined
				if (!isOrdinaryOpenWorkspaceDocument(editor.document as never)) return undefined
				return { documentUri: editor.document.uri.toString() }
			},
			captureBaseline: (target: NativeFormatterTarget): RevisionConditionalDocumentSnapshot | undefined => {
				const editor = editorFor()
				if (editor === undefined) return undefined
				// F5/W3: refuse a document beyond the finite line bound BEFORE the
				// unbounded snapshot walk/allocation.
				if (editor.document.lineCount > NATIVE_FORMATTER_LIMITS.maxLineCount) return undefined
				const snapshot = snapshotOf(editor.document)
				if (snapshot.documentUri !== target.documentUri) return undefined
				capturedOptions = resolveEffectiveFormattingOptions(editor.options)
				return snapshot
			},
			isSubjectCurrent: (): boolean => {
				const editor = editorFor()
				if (editor === undefined) return false
				if (!isOrdinaryOpenWorkspaceDocument(editor.document as never)) return false
				return true
			},
			bindingIdentity: (): string => {
				const optionsIdentity =
					capturedOptions === undefined
						? "options:unresolved"
						: `options:${capturedOptions.tabSize}:${String(capturedOptions.insertSpaces)}`
				const trustedIdentity = options.trustedOperationIdentity?.() ?? trustedCallId ?? ""
				return `${optionsIdentity}\u0000${trustedIdentity}`
			},
			requestProposal: async (
				_target: NativeFormatterTarget,
				_baseline: RevisionConditionalDocumentSnapshot,
			): Promise<NativeFormatterProviderObservation> => {
				// F6: forward the EXACT captured effective options; an unresolved
				// value is refused honestly BEFORE any provider dispatch.
				if (capturedOptions === undefined) {
					return { kind: "failed", reason: "formatting_options_unresolved" }
				}
				try {
					const module = loadModule()
					const raw = await dispatchFormatDocumentProvider(module, absolutePath, capturedOptions)
					const ingress = strictTextFieldEdits(raw)
					if (ingress.kind === "failed") {
						return { kind: "failed", reason: ingress.reason }
					}
					return normalizeProviderResult(ingress.value)
				} catch {
					return { kind: "failed", reason: "provider_threw" }
				}
			},
			applyPlan: async (operationId, baseline, edits) => {
				const editor = editorFor()
				if (editor === undefined) {
					return unavailableResult(operationId, baseline.version)
				}
				const proposal = {
					operationId,
					documentUri: baseline.documentUri,
					documentIncarnation: baseline.documentIncarnation,
					expectedVersion: baseline.version,
					edits,
				}
				const approved =
					typeof requestPath === "string" &&
					requestPath.length > 0 &&
					options.isOperationApproved?.(operationId, requestPath) === true
				return await applyRevisionConditionalVscodeEdit(
					{
						editor: editor as never,
						taskRoot: workspaceRoot ?? "",
						...(approved ? { approval: { operationId, approved: true } } : {}),
						...(options.isCancelled !== undefined ? { isCancelled: options.isCancelled } : {}),
					},
					options.registry,
					proposal,
				)
			},
		}
	}

	return async (
		request: NativeFormatterRequest,
		operationId: string,
		invocation?: { readonly isCancelled?: () => boolean; readonly trustedCallId?: string },
	): Promise<NativeFormatterResult> => {
		const absolutePath = resolveAbsolutePath(request.path)
		if (absolutePath === undefined) {
			// An unresolvable/out-of-root path is a bounded refusal BEFORE any
			// provider call.
			return {
				operationId,
				outcome: "subject_unavailable",
				expectedVersion: -1,
			}
		}
		// ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01 (Q1 scope):
		// CONSUME the INCUMBENT canonical repository-scope authority BEFORE any
		// provider dispatch. A grant records the incumbent approval decision; it
		// is NOT a grant of scope. This reuses the SAME evaluator the guarded
		// effect validates with (evaluateEditMutationScope) — no second path
		// policy — so a lexically-in-root but canonically-outside target (symlink
		// escape / nested independent repo) never reaches the opaque provider.
		if (workspaceRoot !== undefined) {
			const scope = await evaluateEditMutationScope("editor", { path: absolutePath }, workspaceRoot)
			if (!scope.admitted) {
				return {
					operationId,
					outcome: "rejected_refused",
					expectedVersion: -1,
				}
			}
		}
		// R5: the runtime-trusted call identity travels on the invocation binding
		// (`invocation.trustedCallId`, stamped by the tool from
		// `AgentToolContext.toolCallId`). A direct host option is retained only
		// for the standalone adapter seam; the operation id is NEVER used as a
		// substitute for the trusted identity.
		const trustedCallId = invocation?.trustedCallId ?? options.trustedOperationIdentity?.()
		return await executeNativeFormatter(
			depsFor(absolutePath, invocation?.isCancelled, trustedCallId, operationId, request.path),
			{
				operationId,
				request,
			},
		)
	}
}
