/**
 * ACT-CLINEMM-ALS-04 — the PRODUCTION host adapter for `code_intelligence`.
 *
 * Everything that touches `vscode` lives here, so the tool contract in
 * `code-intelligence-tool.ts` stays deterministic and testable.
 *
 * This adapter never creates a language client, index, daemon or scheduler. It
 * forwards the tool's FIXED provider command to the editor's existing
 * `vscode.commands.executeCommand`, and it reuses the incumbent path-authority
 * (`classifyEditTarget`: realpath canonicalization + workspace containment).
 */

import * as path from "node:path"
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

export function createVscodeCodeIntelligenceHost(options: VscodeCodeIntelligenceHostOptions): CodeIntelligenceHost {
	const workspaceRoot = resolveAuthorizedWorkspaceRoot(options.workspaceRoot)
	const loadModule = options.loadVscodeModule ?? defaultLoadVscodeModule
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
			const predicate = options.resolveReadAuthority
			if (typeof predicate !== "function") return "unavailable"
			try {
				const verdict = predicate(absolutePath)
				if (verdict === true) return "allowed"
				if (verdict === false) return "denied"
				return "unavailable"
			} catch {
				return "unavailable"
			}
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
					document = await vscode.workspace.openTextDocument(uri)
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
			const vscode = loadModule()
			const uri = vscode.Uri.file(absolutePath)
			const position = new vscode.Position(line, character)
			return await vscode.commands.executeCommand(command, uri, position)
		},
	}
}
