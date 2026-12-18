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
import type { CodeIntelligenceDocumentSnapshot, CodeIntelligenceHost } from "./code-intelligence-tool"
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
	/** Test seam: substitute the `vscode` module. */
	loadVscodeModule?: () => VscodeCodeIntelligenceModule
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
		resolveSourceDocument: async (absolutePath: string) => {
			try {
				const vscode = loadModule()
				const uri = vscode.Uri.file(absolutePath)
				let document = (vscode.workspace.textDocuments ?? []).find(
					(candidate) => candidate.uri.fsPath === absolutePath,
				)
				if (document === undefined) {
					document = await vscode.workspace.openTextDocument(uri)
				}
				if (document === undefined) return undefined
				const openDocument = document
				const snapshot: CodeIntelligenceDocumentSnapshot = {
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
				return snapshot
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
