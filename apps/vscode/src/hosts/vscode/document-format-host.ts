/**
 * ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
 *
 * The VS Code HOST BOUNDARY adapter for the native single-document formatter
 * proposal route.
 *
 * The repository's enforced host-boundary policy (the `vscode-api.grit` Biome
 * plugin) forbids direct `vscode.commands.executeCommand` / `vscode.window.*`
 * access in `src/sdk`. This module is that boundary for the ONE formatting
 * operation the formatter needs:
 *
 *   1. find the ALREADY VISIBLE editor for a named document (never opens or
 *      activates a NEW document); and
 *   2. dispatch the FIXED proposal command `vscode.executeFormatDocumentProvider`
 *      for that document, returning the provider's raw TextEdit array (or
 *      `undefined`/`null` when no provider answered).
 *
 * The provider command is a CLOSED constant: no model input reaches it and no
 * arbitrary/generic command capability is exposed. The provider-proposal API is
 * NOT the apply operation — the guarded apply remains the C1-C2 adapter. Which
 * concrete provider answered is NOT observable through this API and is treated
 * as UNKNOWN.
 */

/** The single fixed command that returns formatting proposals for one document. */
export const EXECUTE_FORMAT_DOCUMENT_PROVIDER = "vscode.executeFormatDocumentProvider"

/** Minimal structural shape of the `vscode` surface this boundary consumes. */
export interface VscodeFormatUri {
	readonly fsPath: string
	readonly scheme?: string
	toString(): string
}

export interface VscodeFormatPosition {
	readonly line: number
	readonly character: number
}

export interface VscodeFormatRange {
	readonly start: VscodeFormatPosition
	readonly end: VscodeFormatPosition
}

/** A provider-returned TextEdit (untrusted). */
export interface VscodeFormatTextEdit {
	readonly range: VscodeFormatRange
	readonly newText: string
}

/** The minimal text-document surface the adapter reads for identity. */
export interface VscodeFormatTextDocument {
	readonly uri: VscodeFormatUri
	readonly version: number
	readonly lineCount: number
	lineAt(lineZeroBased: number): { readonly text: string }
	getText(): string
}

/** The minimal editor surface the adapter needs. */
export interface VscodeFormatTextEditor {
	readonly document: VscodeFormatTextDocument
}

export interface VscodeFormatModule {
	readonly Uri: { file(fsPath: string): VscodeFormatUri }
	readonly window: {
		readonly visibleTextEditors?: readonly VscodeFormatTextEditor[]
	}
	readonly commands: {
		executeCommand(command: string, ...args: unknown[]): Promise<unknown> | unknown
	}
}

/**
 * Find an ALREADY VISIBLE editor bound to the named absolute file path.
 *
 * This NEVER opens or activates a document: only an editor that is already on
 * screen for the exact `file` scheme path qualifies. Returns `undefined` when
 * none matches (the formatter then refuses `subject_unavailable`).
 */
export function findVisibleEditorForPath(
	editorModule: VscodeFormatModule,
	absolutePath: string,
): VscodeFormatTextEditor | undefined {
	const editors = editorModule.window.visibleTextEditors ?? []
	for (const editor of editors) {
		const uri = editor.document.uri
		if (uri.fsPath === absolutePath && (uri.scheme ?? "file") === "file") {
			return editor
		}
	}
	return undefined
}

/**
 * Dispatch the ONE fixed formatting-proposal command for the named document.
 *
 * `options` are the incumbent host formatting options (tab size / spaces),
 * chosen by the host — never by the model. Rejection propagates unchanged to
 * the caller so the formatter can classify it as `failed`.
 */
export async function dispatchFormatDocumentProvider(
	editorModule: VscodeFormatModule,
	absolutePath: string,
	options: { readonly tabSize: number; readonly insertSpaces: boolean },
): Promise<unknown> {
	const uri = editorModule.Uri.file(absolutePath)
	return await editorModule.commands.executeCommand(EXECUTE_FORMAT_DOCUMENT_PROVIDER, uri, options)
}
