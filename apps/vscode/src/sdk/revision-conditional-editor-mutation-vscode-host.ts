/**
 * ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01
 *
 * THE CONCRETE VS CODE HOST BINDING for the revision-conditional
 * single-document editor-buffer mutation seam.
 *
 * It binds ONE actual open ordinary authorized workspace `vscode.TextEditor` /
 * `vscode.TextDocument` and derives identity, incarnation, version, line
 * lengths and text from ACTUAL HOST STATE — never from a caller assertion.
 *
 * SUBJECT IDENTITY: `documentIncarnation` is minted per `TextDocument` OBJECT
 * (a WeakMap keyed by the document instance). A close/reopen or replacement
 * produces a NEW document object at the same URI and therefore a DIFFERENT
 * incarnation, so a same-URI/same-version reuse can never stand in for the
 * prior incarnation. A rename after admission changes `document.uri` and is
 * rejected by the baseline URI check.
 *
 * THE GUARDED EFFECT: the qualified public native edit route is
 * `TextEditor.edit(callback)`. The installed extension host captures
 * `document.version` synchronously at `edit()` and sends it with the editor
 * identity; the main-thread `MainThreadTextEditor.applyEdits` rejects WITHOUT
 * applying when the model version moved. That receiving-side guard is a
 * SOURCE-QUALIFIED HOST PREMISE — the public API returns only a boolean and
 * does NOT expose the rejection cause, so this binding does NOT claim
 * `receivingGuardRejected`. A bare `false` therefore surfaces as
 * `rejected_unknown`, never as `rejected_stale`. Pre-dispatch staleness IS
 * exact (the adapter compares the frozen baseline version to the observed
 * version) and surfaces as `rejected_stale`.
 *
 * AUTHORITY: the incumbent repository-mutation scope authority
 * (`evaluateEditMutationScope`) is evaluated for the bound document path, and
 * the incumbent operation approval must be bound to THIS operation id. A bare
 * `{ admitted: true }` is not a grant and is never accepted from a caller.
 *
 * LIMITATIONS (not claimed):
 *   - editor buffer only: this binding never saves and never asserts that the
 *     buffer and the disk agree;
 *   - it registers no formatter, no model-facing tool and no wire;
 *   - process-local operation lifetime only (see the registry).
 */

import * as vscode from "vscode"
import { evaluateEditMutationScope } from "./editor-mutation-scope"
import {
	applyRevisionConditionalEdit,
	type RevisionConditionalBaseline,
	type RevisionConditionalDocumentEol,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalHostDispatchResult,
	type RevisionConditionalOperationRegistry,
	type RevisionConditionalProposal,
	type RevisionConditionalResult,
} from "./revision-conditional-editor-mutation"

/**
 * Per-document-object incarnation. A fresh `TextDocument` instance (reopen or
 * replacement at the same URI) necessarily receives a fresh incarnation.
 */
const incarnations = new WeakMap<vscode.TextDocument, string>()
let incarnationCounter = 0

export function documentIncarnationOf(document: vscode.TextDocument): string {
	const existing = incarnations.get(document)
	if (existing !== undefined) return existing
	incarnationCounter += 1
	const minted = `vscode-incarnation-${incarnationCounter}`
	incarnations.set(document, minted)
	return minted
}

/**
 * An open ordinary FILE text document (never an untitled/virtual buffer).
 *
 * WORKSPACE CONTAINMENT is NOT probed here: the repo's `vscode-api.grit` rule
 * forbids direct `vscode.workspace.*` access in `src/sdk`, and the INCUMBENT
 * repository-mutation scope authority (`evaluateEditMutationScope`) already
 * decides containment for the bound document path at the production entrypoint
 * `applyRevisionConditionalVscodeEdit`. This predicate only excludes closed and
 * non-`file` buffers.
 */
export function isOrdinaryOpenWorkspaceDocument(document: vscode.TextDocument): boolean {
	if (document.isClosed) return false
	return document.uri.scheme === "file"
}

function eolOf(document: vscode.TextDocument): RevisionConditionalDocumentEol {
	// `vscode.EndOfLine.LF === 1`, `CRLF === 2`. The installed host always
	// reports one of the two for a file text model; anything else is not
	// established exactly, so the plan change fact stays UNKNOWN.
	if (document.eol === 1) return "lf"
	if (document.eol === 2) return "crlf"
	return "unsupported"
}

function snapshotOf(document: vscode.TextDocument): RevisionConditionalDocumentSnapshot {
	const lineLengths: number[] = []
	for (let line = 0; line < document.lineCount; line++) {
		lineLengths.push(document.lineAt(line).text.length)
	}
	return {
		documentUri: document.uri.toString(),
		documentIncarnation: documentIncarnationOf(document),
		version: document.version,
		lineLengths,
		text: document.getText(),
		eol: eolOf(document),
	}
}

export interface VscodeRevisionConditionalHostOptions {
	readonly editor: vscode.TextEditor
	/** Cancellation observed before dispatch (never after). */
	readonly isCancelled?: () => boolean
}

/**
 * The minimal host surface bound to ONE selected editor. The editor and its
 * document object are captured by identity at construction; a different editor
 * selected later cannot become the subject.
 */
export function createVscodeRevisionConditionalEditorHost(
	options: VscodeRevisionConditionalHostOptions,
): RevisionConditionalEditorHost {
	const boundEditor = options.editor
	const boundDocument = options.editor.document
	documentIncarnationOf(boundDocument)

	return {
		get subjectAvailable() {
			return boundEditor.document === boundDocument && isOrdinaryOpenWorkspaceDocument(boundDocument)
		},
		snapshot() {
			if (boundEditor.document !== boundDocument) return undefined
			if (!isOrdinaryOpenWorkspaceDocument(boundDocument)) return undefined
			return snapshotOf(boundDocument)
		},
		async applyEdits(
			baseline: RevisionConditionalBaseline,
			edits: readonly RevisionConditionalEdit[],
		): Promise<RevisionConditionalHostDispatchResult> {
			// The editor and document identity must still be the bound ones, the
			// incarnation must still be the baseline incarnation, and the URI must
			// still be the baseline URI (a rename after admission is refused).
			// A refusal HERE is a LOCAL pre-native refusal of this binding: the
			// native editor primitive is never invoked, and the receiving-side
			// guard has made no observation at all.
			const document = boundEditor.document
			if (
				document !== boundDocument ||
				document.isClosed ||
				documentIncarnationOf(document) !== baseline.documentIncarnation ||
				document.uri.toString() !== baseline.documentUri
			) {
				return {
					acknowledgement: "rejected",
					localRefusal: "subject_changed",
					nativeInvoked: false,
				}
			}
			// Exact pre-dispatch baseline comparison. The adapter already made this
			// comparison in the same synchronous turn, so this is a second exact
			// check, not a newer-version recapture — and it is still LOCAL: it
			// produces a typed pre-native stale refusal, NOT `receivingGuardRejected`.
			if (document.version !== baseline.version) {
				return {
					acknowledgement: "rejected",
					localRefusal: "stale_before_native",
					nativeInvoked: false,
				}
			}
			// The qualified public native edit route: `TextEditor.edit` captures
			// document.version synchronously. `WorkspaceEdit` is never used here —
			// it carries no expected-version guard.
			const accepted = await boundEditor.edit((builder) => {
				for (const edit of edits) {
					builder.replace(
						new vscode.Range(
							new vscode.Position(edit.startLine, edit.startCharacter),
							new vscode.Position(edit.endLine, edit.endCharacter),
						),
						edit.newText,
					)
				}
			})
			// The native call WAS invoked. The public API returns only a boolean
			// and does NOT expose the rejection cause, so neither
			// `receivingGuardRejected` nor a stale cause is claimed here: a bare
			// `false` surfaces as `rejected_unknown`.
			return accepted
				? { acknowledgement: "accepted", nativeInvoked: true }
				: { acknowledgement: "rejected", nativeInvoked: true }
		},
		isCancelled: () => options.isCancelled?.() === true,
	}
}

/** A proposal whose identity/version are derived from ACTUAL host state. */
export function createRevisionConditionalProposalFromLiveDocument(
	editor: vscode.TextEditor,
	operationId: string,
	edits: readonly RevisionConditionalEdit[],
): RevisionConditionalProposal | undefined {
	if (!isOrdinaryOpenWorkspaceDocument(editor.document)) return undefined
	const snapshot = snapshotOf(editor.document)
	return {
		operationId,
		documentUri: snapshot.documentUri,
		documentIncarnation: snapshot.documentIncarnation,
		expectedVersion: snapshot.version,
		edits,
	}
}

/**
 * The incumbent approval observation for THIS operation. It is supplied by the
 * incumbent approval path and must name the same operation id; a blanket
 * `{ admitted: true }` is never a grant and is never accepted here.
 */
export interface VscodeRevisionConditionalApproval {
	readonly operationId: string
	readonly approved: boolean
}

export interface VscodeRevisionConditionalEntrypoint {
	readonly editor: vscode.TextEditor
	/** The incumbent task-repository root the write-scope authority checks against. */
	readonly taskRoot: string
	/** Incumbent approval observation for this operation; absent means refused. */
	readonly approval?: VscodeRevisionConditionalApproval
	readonly isCancelled?: () => boolean
}

/**
 * The concrete production entrypoint: incumbent repository-scope authority is
 * evaluated through the real `evaluateEditMutationScope`, the incumbent
 * approval must bind to THIS operation id, and the guarded dispatch runs
 * through the concrete editor binding. Nothing here is a surrogate defined only
 * by tests.
 */
export async function applyRevisionConditionalVscodeEdit(
	entrypoint: VscodeRevisionConditionalEntrypoint,
	registry: RevisionConditionalOperationRegistry,
	proposal: RevisionConditionalProposal,
): Promise<RevisionConditionalResult> {
	const scope = await evaluateEditMutationScope("editor", { path: entrypoint.editor.document.uri.fsPath }, entrypoint.taskRoot)
	const approvalMatches =
		entrypoint.approval !== undefined &&
		entrypoint.approval.operationId === proposal.operationId &&
		entrypoint.approval.approved === true
	const authority = { admitted: scope.admitted && approvalMatches }
	const host = createVscodeRevisionConditionalEditorHost({
		editor: entrypoint.editor,
		...(entrypoint.isCancelled !== undefined ? { isCancelled: entrypoint.isCancelled } : {}),
	})
	return applyRevisionConditionalEdit(registry, host, proposal, authority)
}
