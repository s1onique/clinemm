// ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) -- THE INDEPENDENT PRODUCTION
// COLLECTOR.
//
// Verification-only tooling. It drives the ACTUAL production seams (the shared
// task-applicability resolver, the in-memory captured-ownership binding, the
// durable-record restore path, the accepted-answer occurrence authority, the
// accepted-answer evidence resolver and the applied-stop cause classifier) over
// the frozen roster in twl-tac01.correspondence-roster.json and prints the SAME
// canonical row shape the compiled Dafny oracle prints.
//
// It NEVER imports the Dafny model and NEVER copies the oracle's algebra: each
// value comes from a real production call.

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
	PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	PAUSE_STAGNATION_STOP_AUTHORITY,
	PAUSE_STAGNATION_STOP_REASON,
	classifyPauseCauseFromAppliedStop,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
import {
	bindTaskApplicability,
	clearTaskApplicability,
	peekTaskApplicability,
	peekTaskApplicabilityOwnership,
	readOperatorTaskScopeToken,
	releaseTaskApplicabilityOwned,
	resolveTaskApplicability,
	taskApplicationScopeProhibitsEngineeringCheck,
	type TWLTaskApplicabilityDecision,
} from "../../../apps/vscode/src/sdk/task-work-ledger/task-applicability.ts"
import {
	acceptedAnswerAuthorityForSession,
	clearAcceptedAnswersForSession,
	recordAcceptedAnswerFromEvent,
} from "../../../apps/vscode/src/sdk/task-work-ledger/accepted-answer-authority.ts"
import { resolveAnswerOccurrenceReference } from "../../../apps/vscode/src/sdk/task-work-ledger/answer-occurrence-evidence.ts"
import { isAuthorizedAnswerDeliveryCondition } from "../../../apps/vscode/src/sdk/task-work-ledger/answer-delivery-condition.ts"
import { resolveAndBindTaskApplicabilityForStart } from "../../../apps/vscode/src/sdk/task-work-ledger/task-applicability-intent.ts"

// The durable restore record lives beside the session's own durable data. Point
// the production storage at a fresh scratch directory so the probe is hermetic.
const scratch = mkdtempSync(join(tmpdir(), "twl-tac01-correspondence-"))
process.env.CLINE_SESSION_DATA_DIR = scratch
mkdirSync(scratch, { recursive: true })

// The selected auto-check count the model's AutomaticChecks is parameterised by.
const SELECTED_COUNT = 2

const lines: string[] = []
function emit(line: string): void {
	lines.push(line)
}

function checksToken(decision: TWLTaskApplicabilityDecision): number {
	return taskApplicationScopeProhibitsEngineeringCheck(decision) ? 0 : SELECTED_COUNT
}

function scopeRow(id: string, d: TWLTaskApplicabilityDecision): void {
	emit(`${id}|applicability=${d.kind}|source=${d.source}|checks=${checksToken(d)}`)
}

function ownershipRow(id: string, sessionId: string): void {
	const live = peekTaskApplicability(sessionId)
	if (live === undefined) {
		emit(`${id}|applicability=UNESTABLISHED|source=unestablished_default|bindingLive=false`)
		return
	}
	emit(`${id}|applicability=${live.kind}|source=${live.source}|bindingLive=true`)
}

function answerRow(id: string, sessionId: string, occurrenceId: string, ownerSessionId: string, condition: string): void {
	const conditionAuthorized = isAuthorizedAnswerDeliveryCondition(condition)
	// The coordinator gate: an answer-occurrence reference is admissible ONLY for
	// the authorized answer-delivery condition (coordinator.ts, R02).
	const resolved =
		conditionAuthorized &&
		resolveAnswerOccurrenceReference(
			`answer-occurrence:${occurrenceId}`,
			acceptedAnswerAuthorityForSession(sessionId),
			ownerSessionId,
		) !== null
	emit(`${id}|answerResolved=${resolved}|conditionAuthorized=${conditionAuthorized}`)
}

function causeRow(id: string, evidence: Parameters<typeof classifyPauseCauseFromAppliedStop>[0]): void {
	emit(`${id}|cause=${classifyPauseCauseFromAppliedStop(evidence)}`)
}

// ---------------------------------------------------------------------------
// scope: the trusted per-request decision (the real shared resolver)
// ---------------------------------------------------------------------------
scopeRow("C4_01_ORDINARY_NO_COMMAND", resolveTaskApplicability({}, {}))
scopeRow("C4_02_EXPLICIT_ANSWER_ONLY", resolveTaskApplicability({ operatorTaskScope: "ANSWER_ONLY" }, {}))
scopeRow("C4_03_READ_ONLY_INQUIRY", resolveTaskApplicability({ operatorTaskScope: "READ_ONLY" }, {}))
scopeRow("C4_04_OPERATOR_ENGINEERING", resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {}))
scopeRow("C4_05_HOST_ENGINEERING", resolveTaskApplicability({ hostEngineeringAuthorization: true }, {}))
const unknownToken = readOperatorTaskScopeToken("not-a-closed-scope-token")
scopeRow("C4_06_UNKNOWN_TOKEN", resolveTaskApplicability({ operatorTaskScope: unknownToken }, {}))

// E05 conflict: the operator's explicit choice governs; a host engineering
// mandate overrides nothing.
scopeRow(
	"C4_26_CONFLICT_ANSWER_ONLY_WITH_HOST_MANDATE",
	resolveTaskApplicability({ operatorTaskScope: "ANSWER_ONLY", hostEngineeringAuthorization: true }, {}),
)
scopeRow(
	"C4_27_CONFLICT_READ_ONLY_WITH_HOST_MANDATE",
	resolveTaskApplicability({ operatorTaskScope: "READ_ONLY", hostEngineeringAuthorization: true }, {}),
)

// ---------------------------------------------------------------------------
// ownership: the captured-occurrence-ownership binding
// ---------------------------------------------------------------------------
const engDecision = resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {})
const freshDecision = resolveTaskApplicability({}, {})

const oneGrant = "collector-one-grant"
bindTaskApplicability(oneGrant, engDecision)
bindTaskApplicability(oneGrant, freshDecision)
ownershipRow("C4_07_ONE_GRANT_ONE_REQUEST", oneGrant)

const staleOwner = "collector-stale-owner"
bindTaskApplicability(staleOwner, engDecision)
const firstOwnership = peekTaskApplicabilityOwnership(staleOwner)
releaseTaskApplicabilityOwned(staleOwner, firstOwnership)
bindTaskApplicability(staleOwner, engDecision)
releaseTaskApplicabilityOwned(staleOwner, firstOwnership)
ownershipRow("C4_08_STALE_EQUAL_VALUED_OWNER_RELEASE", staleOwner)

const ownerless = "collector-ownerless"
bindTaskApplicability(ownerless, engDecision)
releaseTaskApplicabilityOwned(ownerless, undefined)
ownershipRow("C4_09_OWNERLESS_RELEASE", ownerless)

const ownedRelease = "collector-owned-release"
bindTaskApplicability(ownedRelease, engDecision)
releaseTaskApplicabilityOwned(ownedRelease, peekTaskApplicabilityOwnership(ownedRelease))
ownershipRow("C4_10_VALID_OWNED_RELEASE", ownedRelease)

// ---------------------------------------------------------------------------
// restore: fresh initiation vs restore of the durable committed record
// ---------------------------------------------------------------------------
const restoreConserves = "collector-restore-conserves"
resolveAndBindTaskApplicabilityForStart(restoreConserves, "fresh_initiation", { operatorTaskScope: "ENGINEERING" }, {})
clearTaskApplicability(restoreConserves)
scopeRow(
	"C4_11_RESTORE_CONSERVES_SCOPE",
	resolveAndBindTaskApplicabilityForStart(restoreConserves, "restore_or_reattach", {}, {}),
)

const restoreMissing = "collector-restore-missing"
scopeRow(
	"C4_12_RESTORE_MISSING_FAILS_CLOSED",
	resolveAndBindTaskApplicabilityForStart(restoreMissing, "restore_or_reattach", { hostEngineeringAuthorization: true }, {}),
)

const restoreImpossible = "collector-restore-impossible"
writeFileSync(
	join(scratch, `${restoreImpossible}.task-applicability.json`),
	JSON.stringify({
		sessionId: restoreImpossible,
		kind: "ENGINEERING",
		source: "unestablished_default",
		detail: "a kind/source pair the real resolver can never produce",
	}),
	"utf8",
)
scopeRow(
	"C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE",
	resolveAndBindTaskApplicabilityForStart(restoreImpossible, "restore_or_reattach", { hostEngineeringAuthorization: true }, {}),
)

const freshOwnScope = "collector-fresh-own-scope"
scopeRow(
	"C4_14_FRESH_NEW_OCCURRENCE_OWN_SCOPE",
	resolveAndBindTaskApplicabilityForStart(freshOwnScope, "fresh_initiation", { operatorTaskScope: "ANSWER_ONLY" }, {}),
)

// ---------------------------------------------------------------------------
// answer: the accepted-answer occurrence authority and its reference resolver
// ---------------------------------------------------------------------------
type AcceptedEvent = Parameters<typeof recordAcceptedAnswerFromEvent>[0]["event"]
const ANSWER_DELIVERY = "answer-delivery"
const ARTIFACT_CONDITION = "exists:reports/artifact.txt"
const MACHINE_CONDITION = "structure:reports/out.txt:HEAD|expected-sha"
const ENGINEERING_CONDITION = "engineering-obligation:ACT-CLINEMM-TWL-TAC-01-C4"

function acceptedEvent(text: string, finishReason: AcceptedEvent["finishReason"]): AcceptedEvent {
	return { message: { content: [{ type: "text", text }] }, finishReason } as AcceptedEvent
}

function acceptFor(sessionId: string, occurrenceId: string): void {
	recordAcceptedAnswerFromEvent({
		sessionId,
		occurrenceId,
		event: acceptedEvent("The delivered answer for this occurrence.", "stop"),
	})
}

acceptFor("collector-answer-accepted", "occ-7@e4")
answerRow("C4_15_ACCEPTED_DELIVERY", "collector-answer-accepted", "occ-7@e4", "collector-answer-accepted", ANSWER_DELIVERY)

recordAcceptedAnswerFromEvent({
	sessionId: "collector-answer-unaccepted",
	occurrenceId: "occ-7@e4",
	event: acceptedEvent("an intermediate tool-driven candidate", "tool-calls"),
})
answerRow("C4_16_UNACCEPTED_INTERMEDIATE", "collector-answer-unaccepted", "occ-7@e4", "collector-answer-unaccepted", ANSWER_DELIVERY)

recordAcceptedAnswerFromEvent({
	sessionId: "collector-answer-empty",
	occurrenceId: "occ-7@e4",
	event: { message: { content: [] }, finishReason: "stop" } as AcceptedEvent,
})
answerRow("C4_17_EMPTY_ANSWER", "collector-answer-empty", "occ-7@e4", "collector-answer-empty", ANSWER_DELIVERY)

acceptFor("collector-answer-superseded", "occ-7@e4")
clearAcceptedAnswersForSession("collector-answer-superseded")
answerRow("C4_18_SUPERSEDED_CANDIDATE", "collector-answer-superseded", "occ-7@e4", "collector-answer-superseded", ANSWER_DELIVERY)

acceptFor("collector-answer-wrong-epoch", "occ-7@e4")
answerRow("C4_19_WRONG_EPOCH", "collector-answer-wrong-epoch", "occ-7@e5", "collector-answer-wrong-epoch", ANSWER_DELIVERY)

acceptFor("collector-answer-wrong-occurrence", "occ-7@e4")
answerRow("C4_20_WRONG_OCCURRENCE", "collector-answer-wrong-occurrence", "occ-8@e4", "collector-answer-wrong-occurrence", ANSWER_DELIVERY)

acceptFor("collector-answer-foreign-owner", "occ-7@e4")
answerRow(
	"C4_21_FOREIGN_OWNER",
	"collector-answer-foreign-owner",
	"occ-7@e4",
	"collector-answer-someone-else",
	ANSWER_DELIVERY,
)

answerRow("C4_22_NO_CANDIDATE", "collector-answer-no-candidate", "occ-7@e4", "collector-answer-no-candidate", ANSWER_DELIVERY)

acceptFor("collector-answer-artifact", "occ-7@e4")
answerRow(
	"C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE",
	"collector-answer-artifact",
	"occ-7@e4",
	"collector-answer-artifact",
	ARTIFACT_CONDITION,
)

acceptFor("collector-answer-machine", "occ-7@e4")
answerRow(
	"C4_24_TRANSCRIPT_NOT_MACHINE_EVIDENCE",
	"collector-answer-machine",
	"occ-7@e4",
	"collector-answer-machine",
	MACHINE_CONDITION,
)

acceptFor("collector-answer-engineering", "occ-7@e4")
answerRow(
	"C4_25_TRANSCRIPT_NOT_ENGINEERING_EVIDENCE",
	"collector-answer-engineering",
	"occ-7@e4",
	"collector-answer-engineering",
	ENGINEERING_CONDITION,
)

// ---------------------------------------------------------------------------
// cause: the applied completion-dead-end cause classifier
// ---------------------------------------------------------------------------
causeRow("C4_29_APPLIED_TWL_COMPLETION_DEAD_END", {
	abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root:blocked-prerequisite`,
})
causeRow("C4_30_REQUESTED_ONLY_NOT_APPLIED", undefined)
causeRow("C4_31_WRONG_STOP_AUTHORITY", {
	abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	stopAuthority: "some_other_authority",
	stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root:blocked-prerequisite`,
})
causeRow("C4_32_MISSING_CANONICAL_PREFIX", {
	abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	stopReason: "completion blocked without the canonical bounded prefix",
})
causeRow("C4_33_UNKNOWN_STOP_EVIDENCE", {
	abortOrigin: "unknown_origin",
	stopAuthority: "unknown_authority",
	stopReason: "unknown",
})
causeRow("C4_34_OPERATOR_INTERRUPTION", { abortOrigin: "explicit_abort_request" })
causeRow("C4_35_EXECUTION_STAGNATION", {
	abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY,
	stopReason: PAUSE_STAGNATION_STOP_REASON,
})

process.stdout.write(`${lines.join("\n")}\n`)
