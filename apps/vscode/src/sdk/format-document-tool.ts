/**
 * ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
 *
 * The ONE model-facing, typed, single-document native formatter tool.
 *
 * The model supplies ONLY a workspace-relative path. It cannot supply a
 * provider, an executable, arguments, a configuration, a destination or any
 * authority claim. The host (the VS Code host adapter) owns the target
 * resolution, the provider route, the immutable baseline, and the guarded apply.
 *
 * This is an EXPLICIT formatting action — it is NOT attached to ordinary edits
 * and does NOT trigger format-on-save, a save or any workspace-wide formatting.
 */

import { type AgentTool, type AgentToolContext, createTool } from "@cline/shared"
import { z } from "zod"
import { FORMAT_DOCUMENT_TOOL_NAME, type NativeFormatterRequest, type NativeFormatterResult } from "./native-document-formatter"

export const FORMAT_DOCUMENT_TOOL_DESCRIPTION =
	"Format ONE already-open, authorized workspace file document with the editor's own configured formatting provider. " +
	"This is an explicit single-document action (never format-on-save, never a save, never workspace-wide). " +
	"It requests the native formatter's proposal and applies it through the guarded revision-conditional editor adapter, " +
	"so a document that changed while the formatter ran is refused rather than overwritten. " +
	"Report the returned outcome honestly: `committed` is a proven changing edit; `no_op` is a proven no-change; " +
	"`no_edits_offered` / `provider_no_result` mean NO formatting was applied (not that formatting succeeded)."

/** Strict input contract: one workspace-relative file path, nothing else. */
export const FormatDocumentInputSchema = z
	.object({
		path: z.string().min(1),
	})
	.strict()

export type FormatDocumentInput = z.infer<typeof FormatDocumentInputSchema>

/**
 * ACT-CLINEMM-SDT-02-C2-C1 (F1) — the per-invocation binding handed to the
 * host runner. `isCancelled` binds the REAL invocation cancellation (the
 * runtime `AgentToolContext.signal`), never a model-supplied value.
 */
export interface FormatDocumentInvocation {
	readonly isCancelled?: () => boolean
}

/** The host-side runner the tool delegates to (binds the VS Code host adapter). */
export type FormatDocumentRunner = (
	request: NativeFormatterRequest,
	operationId: string,
	invocation?: FormatDocumentInvocation,
) => Promise<NativeFormatterResult>

export interface FormatDocumentToolOptions {
	/** The production host runner (createVscodeNativeFormatterHost(...) in the VS Code host). */
	run: FormatDocumentRunner
	/** Operation-id minter; host-owned, monotonic, never model-supplied. */
	mintOperationId?: () => string
}

let fallbackOperationCounter = 0
function defaultMintOperationId(): string {
	fallbackOperationCounter += 1
	return `format-document-${Date.now()}-${fallbackOperationCounter}`
}

export function createFormatDocumentTool(options: FormatDocumentToolOptions): AgentTool {
	const mintOperationId = options.mintOperationId ?? defaultMintOperationId
	const tool: AgentTool = createTool({
		name: FORMAT_DOCUMENT_TOOL_NAME,
		description: FORMAT_DOCUMENT_TOOL_DESCRIPTION,
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path of an already-open file document." },
			},
			required: ["path"],
			additionalProperties: false,
		},
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown, context: AgentToolContext) => {
			const parsed = FormatDocumentInputSchema.safeParse(input)
			if (!parsed.success) {
				return {
					operationId: "",
					outcome: "proposal_invalid" as const,
					expectedVersion: -1,
					note: "invalid input: format_document expects { path: string }",
				}
			}
			const request: NativeFormatterRequest = { path: parsed.data.path }
			// ACT-CLINEMM-SDT-02-C2-C1 (F1): the trusted runtime call identity is
			// the runtime-minted `context.toolCallId` — never a model field and
			// never a bare minted counter when the runtime supplies one. The real
			// invocation cancellation is the runtime `context.signal`.
			const trustedCallId =
				typeof context?.toolCallId === "string" && context.toolCallId.length > 0 ? context.toolCallId : undefined
			const operationId = trustedCallId ?? mintOperationId()
			const signal = context?.signal
			const invocation: FormatDocumentInvocation = {
				isCancelled: () => signal?.aborted === true,
			}
			return await options.run(request, operationId, invocation)
		},
	})
	tool.validateInput = (input: unknown) => {
		const parsed = FormatDocumentInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${FORMAT_DOCUMENT_TOOL_NAME}: invalid arguments`
	}
	return tool
}
