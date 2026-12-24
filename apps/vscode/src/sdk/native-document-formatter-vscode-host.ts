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
	type VscodeFormatTextEdit,
} from "@/hosts/vscode/document-format-host"
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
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

export interface VscodeFormatterEditor {
	readonly document: VscodeFormatterDocument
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
	/** The shared process-local operation registry (incumbent owner). */
	registry: RevisionConditionalOperationRegistry
	/**
	 * Incumbent approval observation for a specific operation id. Supplied by the
	 * host's approval path; an absent/refusing predicate leaves the guarded
	 * adapter's per-operation approval unbound, so mutation is refused.
	 */
	isOperationApproved?: (operationId: string) => boolean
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
 * Flatten the raw VS Code TextEdit shape (`{ range:{start:{line,character},
 * end:{...}}, newText }`) into the bounded flat shape the pure normalizer
 * consumes. A malformed entry is passed through so the normalizer classifies
 * the whole proposal as `failed`.
 */
function flattenProviderEdits(raw: unknown): unknown[] | unknown {
	if (raw === undefined || raw === null) return raw
	if (!Array.isArray(raw)) return raw
	const flattened: unknown[] = []
	for (const entry of raw as readonly VscodeFormatTextEdit[]) {
		if (entry === null || typeof entry !== "object") {
			flattened.push(entry)
			continue
		}
		const candidate = entry as unknown as Record<string, unknown>
		const range = candidate.range as
			| { start?: { line?: unknown; character?: unknown }; end?: { line?: unknown; character?: unknown } }
			| undefined
		if (range === undefined) {
			// Already a flat edit (test fixture) — pass through unchanged.
			flattened.push(entry)
			continue
		}
		const flat: RawFormatterTextEdit = {
			startLine: Number(range.start?.line),
			startCharacter: Number(range.start?.character),
			endLine: Number(range.end?.line),
			endCharacter: Number(range.end?.character),
			newText: typeof candidate.newText === "string" ? candidate.newText : (undefined as unknown as string),
		}
		flattened.push(flat)
	}
	return flattened
}

function resolveAuthorizedWorkspaceRoot(candidate: string | undefined): string | undefined {
	if (typeof candidate !== "string") return undefined
	const trimmed = candidate.trim()
	if (trimmed.length === 0) return undefined
	if (!path.isAbsolute(trimmed)) return undefined
	return trimmed
}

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
): (request: NativeFormatterRequest, operationId: string) => Promise<NativeFormatterResult> {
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

	const depsFor = (absolutePath: string): NativeFormatterHostDeps => {
		const editorFor = (): VscodeFormatterEditor | undefined =>
			findVisibleEditorForPath(loadModule(), absolutePath) as VscodeFormatterEditor | undefined

		return {
			activationEnabled: () => options.resolveActivationEnabled?.() === true,
			workspaceTrusted: () => options.resolveWorkspaceTrust?.() === true,
			isCancelled: () => options.isCancelled?.() === true,
			resolveTarget: (): NativeFormatterTarget | undefined => {
				const editor = editorFor()
				if (editor === undefined) return undefined
				if (!isOrdinaryOpenWorkspaceDocument(editor.document as never)) return undefined
				return { documentUri: editor.document.uri.toString() }
			},
			captureBaseline: (target: NativeFormatterTarget): RevisionConditionalDocumentSnapshot | undefined => {
				const editor = editorFor()
				if (editor === undefined) return undefined
				const snapshot = snapshotOf(editor.document)
				if (snapshot.documentUri !== target.documentUri) return undefined
				return snapshot
			},
			requestProposal: async (
				_target: NativeFormatterTarget,
				_baseline: RevisionConditionalDocumentSnapshot,
			): Promise<NativeFormatterProviderObservation> => {
				try {
					const module = loadModule()
					const raw = await dispatchFormatDocumentProvider(module, absolutePath, {
						tabSize: 2,
						insertSpaces: true,
					})
					return normalizeProviderResult(flattenProviderEdits(raw))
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
				const approved = options.isOperationApproved?.(operationId) === true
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

	return async (request: NativeFormatterRequest, operationId: string): Promise<NativeFormatterResult> => {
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
		return await executeNativeFormatter(depsFor(absolutePath), { operationId, request })
	}
}
