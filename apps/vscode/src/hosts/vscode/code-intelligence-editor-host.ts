/**
 * ACT-CLINEMM-ALS-04-HOST-BRIDGE-PACKAGING-FIX-01 — the process-local VS Code
 * editor-host adapter for the read-only `code_intelligence` tool.
 *
 * The repository's enforced host-boundary policy (the `vscode-api.grit` Biome
 * plugin) permits direct editor API access only at the established VS Code
 * host boundary (`src/hosts/vscode/**`). This module is that boundary for the
 * two editor operations the code intelligence adapter needs:
 *
 *   1. opening a source file's text document (only when the caller has already
 *      established that no matching open document exists); and
 *   2. dispatching ONE of the FIXED semantic provider commands at a zero-based
 *      source position.
 *
 * The provider surface is NARROW: the command set is the code intelligence
 * tool's closed operation allowlist (`CODE_INTELLIGENCE_PROVIDER_COMMANDS`),
 * and anything outside that fixed set is refused before it can reach the
 * editor command dispatcher. No arbitrary/generic command capability is
 * exposed and no protocol/service is created.
 *
 * The editor transport is supplied by the caller's EXISTING `vscode` module
 * seam (`loadVscodeModule` / `codeIntelligenceEditorModule`), so production and
 * the qualification fixtures share this exact adapter path.
 */

import { CODE_INTELLIGENCE_PROVIDER_COMMANDS } from "@/sdk/code-intelligence-tool"
import type {
	VscodeCodeIntelligenceModule,
	VscodeCodeIntelligencePosition,
	VscodeCodeIntelligenceTextDocument,
	VscodeCodeIntelligenceUri,
} from "@/sdk/code-intelligence-vscode-host"

/** The closed set of fixed semantic provider commands this adapter may dispatch. */
export type CodeIntelligenceProviderCommand =
	(typeof CODE_INTELLIGENCE_PROVIDER_COMMANDS)[keyof typeof CODE_INTELLIGENCE_PROVIDER_COMMANDS]

const FIXED_PROVIDER_COMMANDS: ReadonlySet<string> = new Set(Object.values(CODE_INTELLIGENCE_PROVIDER_COMMANDS))

/** True only for one of the fixed provider commands the code intelligence tool selects. */
export function isCodeIntelligenceProviderCommand(command: string): command is CodeIntelligenceProviderCommand {
	return FIXED_PROVIDER_COMMANDS.has(command)
}

/**
 * Open the source file's text document through the editor's workspace API.
 *
 * Callers retain the open-document preference and snapshot/version semantics:
 * this operation is invoked ONLY when no matching open file document exists.
 */
export async function openCodeIntelligenceSourceDocument(
	editorModule: VscodeCodeIntelligenceModule,
	uri: VscodeCodeIntelligenceUri,
): Promise<VscodeCodeIntelligenceTextDocument> {
	return await editorModule.workspace.openTextDocument(uri)
}

/**
 * Forward ONE fixed semantic provider command through the editor's existing
 * command dispatcher, preserving the selected command, source URI and
 * zero-based position. Rejection propagates unchanged to the caller.
 */
export async function dispatchCodeIntelligenceProviderCommand(
	editorModule: VscodeCodeIntelligenceModule,
	command: CodeIntelligenceProviderCommand,
	uri: VscodeCodeIntelligenceUri,
	position: VscodeCodeIntelligencePosition,
): Promise<unknown> {
	if (!isCodeIntelligenceProviderCommand(command)) {
		throw new Error("unsupported code_intelligence provider command")
	}
	return await editorModule.commands.executeCommand(command, uri, position)
}
