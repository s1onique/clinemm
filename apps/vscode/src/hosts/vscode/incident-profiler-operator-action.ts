/**
 * ACT-CLINEMM-TDP-04-UI — the NATIVE operator "Analyze Incident…" host action.
 *
 * The qualified TDP-04 profiler is embedded in the extension host: it runs
 * IN-PROCESS (library call), never as a shell/child process, never requiring
 * Bun, a repository checkout, PATH contents or the CLI script.
 *
 * ONE flow, owned by the extension host:
 *
 *   operator intent (webview RPC / registered command)
 *     -> native single-file Open dialog (ZIP / JSONL, local files only)
 *     -> bounded local read of the selected file
 *     -> readIncidentInput over the EXACT read bytes (no second disk read)
 *     -> explicit ordinal selection (Quick Pick) when the member has several
 *        records — NEVER a silent newest/active choice
 *     -> shared adapter provenance + profileRecord (qualified semantics as-is)
 *     -> renderReport
 *     -> literal untitled Markdown text document, shown Beside the conversation
 *
 * Nothing is uploaded, no model/provider is called, no shell/terminal/task is
 * started, and no workspace/input file is written. The selected file is
 * opened read-only; the report is an UNTITLED document whose saving is an
 * explicit operator action.
 *
 * FAILURE HYGIENE: every failure is a finite safe reason code. No raw archive
 * bytes, no private full path, no raw exception/stack and no report data is
 * logged, notified or returned over the webview RPC.
 */

import * as fs from "node:fs"
import * as vscode from "vscode"
import { assembleProvenance, lineageFromRecord, resolveRecordIndex } from "@/sdk/tdp04/adapter"
import { profileRecord } from "@/sdk/tdp04/profile"
import { READ_LIMITS, type ReadResult, readIncidentInput } from "@/sdk/tdp04/reader"
import { renderReport } from "@/sdk/tdp04/render"

/** The small typed outcome the host reports. Never carries any content. */
export type OperatorAnalysisStatus = "opened" | "cancelled" | "busy" | "failed"

export interface OperatorAnalysisOutcome {
	/** opened: the report document was shown. cancelled: the operator cancelled. */
	readonly status: OperatorAnalysisStatus
	/** A finite safe reason code, or null when there is nothing to report. */
	readonly reason: string | null
}

const DIALOG_TITLE = "Analyze Incident"
const IN_PROGRESS_REASON = "analysis_already_in_progress"

/**
 * HOST-SCOPED ADMISSION GUARD — ONE active operator analysis at a time.
 *
 * It lives in the host module, NOT in mounted React state: a duplicate click,
 * a command re-run, a header collapse/remount or a task switch can never open
 * a second dialog or misattribute a report. It is SET SYNCHRONOUSLY at
 * admission and cleared in the `finally` of the operation's OWN settlement.
 */
let analysisInFlight = false

/** Observation-only accessor (the host guard is authoritative). */
export function isOperatorIncidentAnalysisInFlight(): boolean {
	return analysisInFlight
}

type BoundedRead = { readonly ok: true; readonly bytes: Buffer } | { readonly ok: false; readonly reason: string }

/**
 * Bounded, read-only local file read.
 *
 * The size bound is checked BEFORE materialising the file AND over the actual
 * read bytes (not only as a precheck). Only a regular readable local file is
 * admissible; the reader's own declared limits remain the authority for the
 * archive/member/record bounds.
 */
async function readBoundedSelectedFile(filePath: string): Promise<BoundedRead> {
	try {
		const info = await fs.promises.stat(filePath)
		if (!info.isFile()) return { ok: false, reason: "input_not_regular_file" }
		if (info.size > READ_LIMITS.maxArchiveBytes) return { ok: false, reason: "input_size_limit_exceeded" }
		await fs.promises.access(filePath, fs.constants.R_OK)
	} catch {
		return { ok: false, reason: "input_read_failed" }
	}
	let bytes: Buffer
	try {
		bytes = await fs.promises.readFile(filePath)
	} catch {
		return { ok: false, reason: "input_read_failed" }
	}
	if (bytes.length > READ_LIMITS.maxArchiveBytes) return { ok: false, reason: "input_size_limit_exceeded" }
	return { ok: true, bytes }
}

interface RecordPickItem extends vscode.QuickPickItem {
	readonly recordIndex: number
}

function shortDigest(sha256: string | null): string {
	return sha256 === null ? "unknown" : `${sha256.slice(0, 12)}…`
}

/**
 * The Quick Pick items for an explicit record selection.
 *
 * Each item shows the ORIGINAL ORDINAL of the record in the member (the same
 * `recordIndex` the CLI's `--record-index` accepts) plus the bounded capture
 * lineage that can be read from that exact bounded read result. No task body,
 * title or message content is projected into a label.
 */
function recordPickItems(read: ReadResult): RecordPickItem[] {
	return read.records.map((record, index) => {
		const lineage = lineageFromRecord(record)
		return {
			label: `Record ${index + 1} of ${read.records.length} (recordIndex ${index})`,
			description: lineage.capturedAt === null ? "capturedAt unknown" : `capturedAt ${lineage.capturedAt}`,
			detail: [
				`session=${lineage.scope.sessionId ?? "unknown"}`,
				`task=${lineage.scope.taskId ?? "unknown"}`,
				`observationEpoch=${lineage.scope.observationEpoch ?? "unknown"}`,
				`captureOrigin=${lineage.captureOrigin ?? "unknown"}`,
				`ledgerRevision=${lineage.ledgerRevision ?? "unknown"}`,
				`recordSha256=${shortDigest(read.recordSha256[index] ?? null)}`,
			].join(" · "),
			recordIndex: index,
		}
	})
}

/** Notify a SAFE finite reason code and return the failed outcome. */
function failed(reason: string): OperatorAnalysisOutcome {
	void vscode.window.showErrorMessage(`ClineMM: the incident could not be analyzed (${reason}).`)
	return { status: "failed", reason }
}

/**
 * The ONE operator analysis action (webview RPC + Command Palette share it).
 */
export async function runOperatorIncidentAnalysis(): Promise<OperatorAnalysisOutcome> {
	if (analysisInFlight) {
		void vscode.window.showInformationMessage("ClineMM: an incident analysis is already in progress.")
		return { status: "busy", reason: IN_PROGRESS_REASON }
	}
	// SET SYNCHRONOUSLY, before any await: a second admission is refused.
	analysisInFlight = true
	try {
		// 1. The NATIVE single-file Open dialog. Local files only; a folder is
		//    not selectable; the filters name the two ClineMM evidence shapes.
		const picked = await vscode.window.showOpenDialog({
			title: `${DIALOG_TITLE}…`,
			openLabel: "Analyze",
			canSelectMany: false,
			canSelectFiles: true,
			canSelectFolders: false,
			filters: {
				"ClineMM incident archive (ZIP)": ["zip"],
				"ClineMM allocation evidence (JSONL)": ["jsonl"],
			},
		})
		const uri = picked && picked.length > 0 ? picked[0] : undefined
		if (!uri) {
			// Cancel is a clean no-op: no report, no file, no error notification.
			return { status: "cancelled", reason: null }
		}
		if (uri.scheme !== "file") {
			// Only a host-supported LOCAL file returned by the native chooser
			// is admissible. No path reinterpretation, no remote transport.
			return failed("unsupported_location")
		}

		// 2. Bounded local read, off the dialog path.
		const bounded = await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: `${DIALOG_TITLE}…`,
				cancellable: false,
			},
			async () => readBoundedSelectedFile(uri.fsPath),
		)
		if (!bounded.ok) return failed(bounded.reason)

		// 3. The qualified reader over the EXACT read bytes. The profiler hashes
		//    and parses the bytes read above; there is no second file read, not
		//    even after the operator selects a record.
		const read: ReadResult = readIncidentInput(uri.fsPath, () => bounded.bytes)
		if (read.status !== "ok") {
			return failed(read.reason === null ? read.status : `${read.status}:${read.reason}`)
		}

		// 4. EXPLICIT ordinal selection when the member carries several records.
		//    A single record is used; several records REQUIRE the operator's own
		//    choice. The bounded immutable read result is held through selection
		//    and discarded when the operation settles.
		let chosenIndex: number | null = null
		if (read.records.length > 1) {
			const items = recordPickItems(read)
			const choice = await vscode.window.showQuickPick(items, {
				title: `${DIALOG_TITLE}…`,
				placeHolder: `Select which of the ${read.records.length} allocation records to profile`,
				canPickMany: false,
			})
			if (!choice) {
				// The operator cancelled the record selector: no report, no error.
				return { status: "cancelled", reason: null }
			}
			chosenIndex = choice.recordIndex
		}
		const selection = resolveRecordIndex(read, chosenIndex)
		if (!selection.ok) return failed(selection.reason)
		const index = selection.index

		// 5. Shared adapter provenance + the qualified profile + the qualified
		//    report renderer, used AS-IS. A valid partial profile still opens
		//    with its explicit limitations; a reader/parser failure above never
		//    reaches here and can never produce a fabricated report.
		const report = await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: `${DIALOG_TITLE}…`,
				cancellable: false,
			},
			async () => {
				const provenance = assembleProvenance(read, index)
				const profile = profileRecord(read.records[index], provenance)
				return renderReport(profile)
			},
		)

		// 6. The report is opened as a LITERAL untitled Markdown text document
		//    Beside the conversation. No webview, no browser, no external URI,
		//    no markdown preview execution and no workspace file is written.
		const document = await vscode.workspace.openTextDocument({ content: report, language: "markdown" })
		await vscode.window.showTextDocument(document, {
			viewColumn: vscode.ViewColumn.Beside,
			preview: false,
			preserveFocus: false,
		})
		return { status: "opened", reason: null }
	} catch {
		// A raw exception, stack trace or path is NEVER surfaced or logged.
		return failed("analysis_failed")
	} finally {
		// The operation's OWN settlement (opened / cancelled / failed) releases
		// the host guard.
		analysisInFlight = false
	}
}
