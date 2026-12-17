// VTK-06 C2 — PRODUCTION-SIDE exhaustive differential driver.
//
// It imports the ACTUAL production declarations `classifyLocalReceiptGate` and
// `classifyObservedLocalSubject` (no overlay, no handwriting) and enumerates
// exactly the same finite Cartesian products as `harness_vtk06.dfy`, printing
// the identical `inputs|outputs` line format so the two streams can be compared
// byte-for-byte and case-key by case-key.
//
// Run with: bun tools/formal-verification/verification/vtk06.differential.ts
import {
	classifyLocalReceiptGate,
	classifyObservedLocalSubject,
	type TWLLocalObservedSubjectDecision,
	type TWLLocalReceiptGateDecision,
} from "../../../apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification"

const BOOLS = [false, true]
const REASONS = ["outcome_not_pass", "oracle_not_authorized"]
const HEADS = ["head-1", "head-2"]

function gateName(d: TWLLocalReceiptGateDecision): string {
	switch (d.kind) {
		case "assurance_downgrade_refused":
			return `assurance_downgrade_refused:${d.detail}`
		case "receipt_capability_unverified":
			return "receipt_capability_unverified"
		case "receipt_scheme_unverified":
			return `receipt_scheme_unverified:${d.detail}`
		case "receipt_producer_unverified":
			return `receipt_producer_unverified:${d.detail}`
		case "task_mismatch":
			return `task_mismatch:${d.detail}`
		case "session_mismatch":
			return `session_mismatch:${d.detail}`
		case "workspace_mismatch":
			return `workspace_mismatch:${d.detail}`
		case "check_mismatch":
			return `check_mismatch:${d.detail}`
		case "definition_mismatch":
			return "definition_mismatch"
		case "outcome_not_pass":
			return `outcome_not_pass:${d.reason}:${d.detail}`
		case "stale_source":
			return "stale_source"
		case "observe":
			return "observe"
	}
}

function obsName(d: TWLLocalObservedSubjectDecision): string {
	switch (d.kind) {
		case "source_unavailable":
			return "source_unavailable"
		case "unsupported_index_state":
			return `unsupported_index_state:${d.detail}`
		case "relevant_source_unreadable":
			return "relevant_source_unreadable"
		case "relevant_source_unsupported":
			return "relevant_source_unsupported"
		case "stale_source":
			return `stale_source:${d.detail}`
		case "accepted":
			return "accepted"
	}
}

const lines: string[] = []
lines.push("#RECEIPT_GATE")
for (const assuranceOk of BOOLS)
	for (const receiptCapable of BOOLS)
		for (const schemeOk of BOOLS)
			for (const producerOk of BOOLS)
				for (const taskOk of BOOLS)
					for (const sessionOk of BOOLS)
						for (const workspaceOk of BOOLS)
							for (const checkOk of BOOLS)
								for (const digestOk of BOOLS)
									for (const checkCapable of BOOLS)
										for (const outcomeOk of BOOLS)
											for (const refusal of REASONS)
												for (const sourcePresent of BOOLS)
													for (const postSourcePresent of BOOLS) {
														const decision = classifyLocalReceiptGate({
															requiredAssurance: assuranceOk
																? "LOCAL_ENGINEERING_CHECK"
																: "ISOLATED_COMMITTED_SUBJECT",
															receiptCapable,
															receiptScheme: schemeOk ? "SCHEME_OK" : "SCHEME_BAD",
															expectedScheme: "SCHEME_OK",
															receiptProducerIdentity: producerOk ? "PRODUCER_OK" : "PRODUCER_BAD",
															expectedProducerIdentity: "PRODUCER_OK",
															receiptTaskId: taskOk ? "TASK_OK" : "TASK_BAD",
															taskId: "TASK_OK",
															receiptSessionId: sessionOk ? "SESSION_OK" : "SESSION_BAD",
															sessionId: "SESSION_OK",
															receiptWorkspaceRoot: workspaceOk ? "WS_OK" : "WS_BAD",
															workspaceRoot: "WS_OK",
															receiptCheckId: checkOk ? "CHECK_OK" : "CHECK_BAD",
															checkId: "CHECK_OK",
															receiptCheckDefinitionDigest: digestOk ? "DIGEST_OK" : "DIGEST_BAD",
															checkDefinitionDigest: "DIGEST_OK",
															checkCapable,
															receiptOutcome: outcomeOk ? "pass" : "fail",
															receiptRefusalReason: refusal,
															receiptSourcePresent: sourcePresent,
															receiptPostSourcePresent: postSourcePresent,
														})
														lines.push(
															`${assuranceOk},${receiptCapable},${schemeOk},${producerOk},${taskOk},${sessionOk},${workspaceOk},${checkOk},${digestOk},${checkCapable},${outcomeOk},${refusal},${sourcePresent},${postSourcePresent}|${gateName(decision)}`,
														)
													}

lines.push("#OBSERVED_SUBJECT")
for (const sourceAvailable of BOOLS)
	for (const unsupportedIndexStatePresent of BOOLS)
		for (const unreadableRelevantPathsPresent of BOOLS)
			for (const unsupportedRelevantPathsPresent of BOOLS)
				for (const digestOk of BOOLS)
					for (const head of HEADS) {
						const decision = classifyObservedLocalSubject({
							sourceAvailable,
							unsupportedIndexStatePresent,
							unsupportedIndexState: unsupportedIndexStatePresent ? "assume_unchanged" : "",
							unreadableRelevantPathsPresent,
							unsupportedRelevantPathsPresent,
							currentSubjectDigest: digestOk ? "sha256:aaa" : "sha256:bbb",
							postSourceSubjectDigest: "sha256:aaa",
							currentHead: head,
						})
						lines.push(
							`${sourceAvailable},${unsupportedIndexStatePresent},${unreadableRelevantPathsPresent},${unsupportedRelevantPathsPresent},${digestOk},${head}|${obsName(decision)}`,
						)
					}

process.stdout.write(`${lines.join("\n")}\n`)
