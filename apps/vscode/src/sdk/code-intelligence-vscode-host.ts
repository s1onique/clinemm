/**
 * ACT-CLINEMM-ALS-04 — the PRODUCTION host adapter for `code_intelligence`.
 *
 * The process-local editor API operations live behind the established VS Code
 * host boundary (`@/hosts/vscode/code-intelligence-editor-host`), so the tool
 * contract in `code-intelligence-tool.ts` stays deterministic and testable and
 * this module contains no direct `vscode` host-boundary calls.
 *
 * This adapter never creates a language client, index, daemon or scheduler. It
 * forwards the tool's FIXED provider command through the editor-host adapter
 * (which retains the fixed allowlist), and it reuses the incumbent
 * path-authority (`classifyEditTarget`: realpath canonicalization + workspace
 * containment).
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	dispatchCodeIntelligenceProviderCommand,
	isCodeIntelligenceProviderCommand,
	openCodeIntelligenceSourceDocument,
} from "@/hosts/vscode/code-intelligence-editor-host"
import type {
	CodeIntelligenceDocumentSnapshot,
	CodeIntelligenceHost,
	CodeIntelligenceLane,
	CodeIntelligenceReadDecision,
} from "./code-intelligence-tool"
import { classifyEditTarget } from "./editor-path-authority"

/** Minimal structural shape of the `vscode` surface this adapter consumes. */
export interface VscodeCodeIntelligenceUri {
	readonly fsPath: string
	readonly scheme?: string
}

export interface VscodeCodeIntelligencePosition {
	readonly line: number
	readonly character: number
}

export interface VscodeCodeIntelligenceTextDocument {
	readonly uri: VscodeCodeIntelligenceUri
	readonly version: number
	readonly isDirty: boolean
	readonly lineCount: number
	lineAt(lineZeroBased: number): { readonly text: string }
}

export interface VscodeCodeIntelligenceModule {
	readonly Uri: { file(fsPath: string): VscodeCodeIntelligenceUri }
	readonly Position: new (line: number, character: number) => VscodeCodeIntelligencePosition
	readonly workspace: {
		readonly textDocuments?: readonly VscodeCodeIntelligenceTextDocument[]
		openTextDocument(uri: VscodeCodeIntelligenceUri): Promise<VscodeCodeIntelligenceTextDocument>
	}
	readonly commands: {
		executeCommand(command: string, ...args: unknown[]): Promise<unknown> | unknown
	}
}

export interface VscodeCodeIntelligenceHostOptions {
	/** The task's authorized workspace root (session `cwd`); `undefined` when absent. */
	workspaceRoot?: string
	/** Incumbent editor workspace-trust read; only `true` is trusted. */
	resolveWorkspaceTrust?: () => boolean | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C1 (F01) — the INCUMBENT read-authority predicate.
	 *
	 * It MUST come from the host's existing read policy (for the VS Code host,
	 * the incumbent `.clineignore` controller's `validateAccess`). It answers
	 * ONLY "does the incumbent read/ignore/deny policy admit this ABSOLUTE
	 * path"; workspace containment is established here by
	 * `classifyEditTarget`. When no predicate is supplied the decision is
	 * `unavailable` — containment alone is NOT data authorization — so the
	 * safe defaults refuse rather than assume.
	 */
	resolveReadAuthority?: (absolutePath: string) => boolean | "unavailable" | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13) — the CURRENT authority identity/revision of
	 * the live session authority this adapter is bound to (`0` when it is not
	 * live). The tool captures it at request entry and compares it again at the
	 * coherent publication boundary: a change means the authority generation
	 * changed and the request is refused.
	 */
	resolveAuthorityRevision?: () => number | string | undefined
	/** Test seam: substitute the `vscode` module. */
	loadVscodeModule?: () => VscodeCodeIntelligenceModule
	/** Test seam: substitute the host-scoped admission lane. */
	lane?: CodeIntelligenceLane
}

/**
 * ACT-CLINEMM-ALS-04-C1 (F04) — ONE host-scoped admission lane per editor host
 * process. Every `code_intelligence` tool instance created in this host shares
 * it, so two sessions cannot both have an unsettled semantic request in
 * flight. It is one slot held until actual settlement — not a queue.
 */
const HOST_LANE_STATE = { busy: false }
export const CODE_INTELLIGENCE_HOST_LANE: CodeIntelligenceLane = {
	tryAcquire: () => {
		if (HOST_LANE_STATE.busy) return false
		HOST_LANE_STATE.busy = true
		return true
	},
	release: () => {
		HOST_LANE_STATE.busy = false
	},
}

/**
 * ACT-CLINEMM-ALS-04-C1 (F02) — LIFECYCLE identity of an open editor document.
 *
 * The editor does not expose an open-instance identifier, so the adapter
 * assigns one per document OBJECT it observes. A closed-and-reopened (or
 * replaced) document is a different object and therefore a different
 * identity, even when its version counter is identical. This is a
 * within-process lifecycle token, not a persistence identity.
 */
const DOCUMENT_LIFECYCLE_IDS = new WeakMap<object, string>()
let nextDocumentLifecycleId = 0

function documentLifecycleId(document: object): string {
	const existing = DOCUMENT_LIFECYCLE_IDS.get(document)
	if (existing !== undefined) return existing
	nextDocumentLifecycleId += 1
	const minted = `doc-${nextDocumentLifecycleId}`
	DOCUMENT_LIFECYCLE_IDS.set(document, minted)
	return minted
}

function defaultLoadVscodeModule(): VscodeCodeIntelligenceModule {
	// Lazy require: keeps this module loadable outside the extension host.
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	return require("vscode") as VscodeCodeIntelligenceModule
}

function resolveAuthorizedWorkspaceRoot(candidate: string | undefined): string | undefined {
	if (typeof candidate !== "string") return undefined
	const trimmed = candidate.trim()
	if (trimmed.length === 0) return undefined
	if (!path.isAbsolute(trimmed)) return undefined
	return trimmed
}

function toSnapshot(openDocument: VscodeCodeIntelligenceTextDocument): CodeIntelligenceDocumentSnapshot {
	return {
		documentId: documentLifecycleId(openDocument),
		version: openDocument.version,
		isDirty: openDocument.isDirty,
		lineCount: openDocument.lineCount,
		lineLength: (line: number) => {
			if (line < 1 || line > openDocument.lineCount) return undefined
			try {
				return openDocument.lineAt(line - 1).text.length
			} catch {
				return undefined
			}
		},
	}
}

function canonicalize(absolutePath: string): string | undefined {
	try {
		return fs.realpathSync(path.normalize(absolutePath))
	} catch {
		return undefined
	}
}

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — SYNCHRONOUS containment of an absolute path in
 * the canonical workspace root. No awaits: used by the coherent final read
 * decision. Fail closed (`unavailable`) on any non-absolute input, unresolvable
 * root or unresolvable path.
 */
function syncContainment(absolutePath: string, workspaceRoot: string): "inside" | "outside" | "unavailable" {
	if (typeof absolutePath !== "string" || absolutePath.length === 0) return "unavailable"
	if (!path.isAbsolute(absolutePath)) return "unavailable"
	let canonicalRoot: string
	try {
		canonicalRoot = fs.realpathSync(workspaceRoot)
	} catch {
		return "unavailable"
	}
	const canonical = canonicalize(absolutePath)
	if (canonical === undefined) return "unavailable"
	if (canonical === canonicalRoot) return "inside"
	if (canonical.startsWith(canonicalRoot + path.sep)) return "inside"
	return "outside"
}

export function createVscodeCodeIntelligenceHost(options: VscodeCodeIntelligenceHostOptions): CodeIntelligenceHost {
	const workspaceRoot = resolveAuthorizedWorkspaceRoot(options.workspaceRoot)
	const loadModule = options.loadVscodeModule ?? defaultLoadVscodeModule

	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13) — the incumbent read/ignore/deny policy
	 * verdict for an absolute path, evaluated on BOTH the requested (lexical)
	 * path AND its canonical target. A permitted alias whose canonical target
	 * the incumbent policy denies is DENIED (never discloses a denied/out-of-root
	 * canonical target). No policy -> `unavailable`.
	 */
	const evaluatePolicy = (absolutePath: string): CodeIntelligenceReadDecision => {
		const predicate = options.resolveReadAuthority
		if (typeof predicate !== "function") return "unavailable"
		try {
			const lexical = predicate(absolutePath)
			if (lexical === "unavailable" || lexical === undefined) return "unavailable"
			if (lexical === false) return "denied"
			const canonical = canonicalize(absolutePath)
			if (canonical === undefined) return "unavailable"
			if (canonical === absolutePath) return "allowed"
			const canonicalVerdict = predicate(canonical)
			if (canonicalVerdict === "unavailable" || canonicalVerdict === undefined) return "unavailable"
			if (canonicalVerdict === false) return "denied"
			return "allowed"
		} catch {
			return "unavailable"
		}
	}

	return {
		resolveWorkspaceRoot: () => workspaceRoot,
		isWorkspaceTrusted: () => {
			try {
				const trusted = options.resolveWorkspaceTrust ? options.resolveWorkspaceTrust() : undefined
				return trusted === true
			} catch {
				return false
			}
		},
		resolveAuthorityRevision: () => options.resolveAuthorityRevision?.(),
		classifyPath: async (absolutePath: string) => {
			if (workspaceRoot === undefined) return "unavailable"
			return await classifyEditTarget(absolutePath, workspaceRoot)
		},
		// ACT-CLINEMM-ALS-04-C1 (F01): compose containment WITH the incumbent
		// read/ignore/deny policy. No policy -> `unavailable` (fail closed).
		authorizeReadPath: async (absolutePath: string): Promise<CodeIntelligenceReadDecision> => {
			if (workspaceRoot === undefined) return "unavailable"
			const containment = await classifyEditTarget(absolutePath, workspaceRoot)
			if (containment === "outside") return "denied"
			if (containment !== "inside") return "unavailable"
			return evaluatePolicy(absolutePath)
		},
		// ACT-CLINEMM-ALS-04-C3 (F13): SYNCHRONOUS current-state read decision
		// for a path whose containment the SAME request established. No awaits;
		// reflects the live incumbent policy and bound-authority liveness.
		peekReadDecision: (absolutePath: string): CodeIntelligenceReadDecision => {
			if (workspaceRoot === undefined) return "unavailable"
			const containment = syncContainment(absolutePath, workspaceRoot)
			if (containment === "outside") return "denied"
			if (containment !== "inside") return "unavailable"
			return evaluatePolicy(absolutePath)
		},
		lane: options.lane ?? CODE_INTELLIGENCE_HOST_LANE,
		resolveSourceDocument: async (absolutePath: string) => {
			try {
				const vscode = loadModule()
				const uri = vscode.Uri.file(absolutePath)
				let document = (vscode.workspace.textDocuments ?? []).find(
					(candidate) => candidate.uri.fsPath === absolutePath && (candidate.uri.scheme ?? "file") === "file",
				)
				if (document === undefined) {
					document = await openCodeIntelligenceSourceDocument(vscode, uri)
				}
				if (document === undefined) return undefined
				return toSnapshot(document)
			} catch {
				return undefined
			}
		},
		// ACT-CLINEMM-ALS-04-C2 (F11): narrow SYNCHRONOUS freshness read of the
		// CURRENTLY open source document (no I/O, no open). Used by the final
		// synchronous publication gate. An absent document is `undefined` and
		// the tool treats that as stale.
		peekSourceDocument: (absolutePath: string) => {
			try {
				const vscode = loadModule()
				const open = (vscode.workspace.textDocuments ?? []).find(
					(candidate) => candidate.uri.fsPath === absolutePath && (candidate.uri.scheme ?? "file") === "file",
				)
				if (open === undefined) return undefined
				return toSnapshot(open)
			} catch {
				return undefined
			}
		},
		dispatchProviderCommand: async (command: string, absolutePath: string, line: number, character: number) => {
			if (!isCodeIntelligenceProviderCommand(command)) {
				throw new Error("unsupported code_intelligence provider command")
			}
			const vscode = loadModule()
			const uri = vscode.Uri.file(absolutePath)
			const position = new vscode.Position(line, character)
			return await dispatchCodeIntelligenceProviderCommand(vscode, command, uri, position)
		},
	}
}
