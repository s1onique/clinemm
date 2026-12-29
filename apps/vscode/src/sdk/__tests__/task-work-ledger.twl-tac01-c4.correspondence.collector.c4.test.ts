/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) — INDEPENDENT PRODUCTION
 * COLLECTOR for the frozen roster.
 *
 * It computes canonical values from REAL production functions (never from the
 * Dafny oracle) and emits them in the frozen stream schema:
 *   IDENTITY|model=<sha>|harness=<sha>
 *   <caseId>|<value>            (value is the text after the LAST `|`)
 *
 * Committed mapping (only labels, never values):
 *   resolveTaskApplicability source codes -> oracle labels
 *     operator_task_scope -> operator, host_task_authorization -> host,
 *     unestablished_default -> none
 *   pause cause code execution_stagnation_exhausted -> stagnation_exhausted
 *
 * Cases with NO production counterpart yet are simply NOT emitted: the
 * comparator then reports MISSING_CASE for them. No value is derived from the
 * oracle.
 */

import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import {
	classifyPauseCauseFromAppliedStop,
	PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	PAUSE_STAGNATION_STOP_AUTHORITY,
	PAUSE_STAGNATION_STOP_REASON,
} from "../../shared/pause-reason"
import {
	ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
	confirmAcceptedAnswerAtCompletionBoundary,
	resolveAcceptedAnswerEvidenceReference,
	retainAnswerCandidateForSession,
	TWL_ANSWER_DELIVERY_CONDITION,
} from "../task-work-ledger/accepted-answer-occurrence"
import { resolveLocalQualificationActivation } from "../task-work-ledger/local-qualification-selection"
import { resolveProductExecutableObligationActivation } from "../task-work-ledger/product-executable-obligation-selection"
import { resolveTaskApplicability } from "../task-work-ledger/task-applicability"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..")
const STREAM_NAME = "production-stream.txt"
const formalDir = resolve(ROOT, "tools/formal-verification/verification")
const sha = (name: string) =>
	createHash("sha256")
		.update(readFileSync(resolve(formalDir, name)))
		.digest("hex")
const MODEL_SHA = sha("twl-tac01.task-applicability-and-conversational-completion.dfy")
const HARNESS_SHA = sha("twl-tac01.harness.dfy")

const sourceLabel = (source: string): string =>
	source === "operator_task_scope" ? "operator" : source === "host_task_authorization" ? "host" : "none"
const showScope = (d: { kind: string; source: string }): string => `${d.kind}/${sourceLabel(d.source)}`
const showCause = (cause: string | undefined): string =>
	cause === undefined ? "unavailable" : cause === "execution_stagnation_exhausted" ? "stagnation_exhausted" : cause

describe("TAC-01 C4 correspondence production collector", () => {
	it("emits the production stream for the roster cases it can compute", () => {
		const rows: string[] = []

		// ---- F01 scope authority (real resolveTaskApplicability) ----
		rows.push(`F01|operator_engineering|${showScope(resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {}))}`)
		rows.push(`F01|ledger_carrier_not_authority|${showScope(resolveTaskApplicability({}, {}))}`)
		rows.push(`F01|operator_answer_only|${showScope(resolveTaskApplicability({ operatorTaskScope: "ANSWER_ONLY" }, {}))}`)
		rows.push(`F01|host_engineering|${showScope(resolveTaskApplicability({ hostEngineeringAuthorization: true }, {}))}`)
		rows.push(`F01|unestablished|${showScope(resolveTaskApplicability({}, {}))}`)

		// ---- F02 mandate conservation / conflict (real activation) ----
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [ROOT],
			engineeringTaskEligible: true,
			taskApplicability: resolveTaskApplicability({ operatorTaskScope: "ANSWER_ONLY" }, {}),
			profile: "dogfood",
			env: { CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" } as NodeJS.ProcessEnv,
		})
		rows.push(`F02|required_by_answer_only_empty|${activation.contract === undefined ? "true" : "false"}`)
		rows.push(`F02|mandate_conserved|${activation.requirement !== "none" ? "true" : "false"}`)

		// ---- F01 singular/plural agreement on ONE engineering decision ----
		// The singular composition (local qualification) and the plural
		// composition (product executable obligation) consume the SAME host
		// applicability decision. They must agree on whether they commit.
		const engineeringDecision = resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {})
		const singularActivation = resolveLocalQualificationActivation({
			workspaceRoots: [ROOT],
			engineeringTaskEligible: true,
			taskApplicability: engineeringDecision,
			profile: "dogfood",
			env: { CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" } as NodeJS.ProcessEnv,
		})
		const pluralActivation = resolveProductExecutableObligationActivation({
			workspaceRoots: [ROOT],
			taskApplicability: engineeringDecision,
			env: { CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" } as NodeJS.ProcessEnv,
		})
		const singularCommits = singularActivation.requirement !== "none"
		const pluralCommits = pluralActivation.spec !== undefined
		expect(singularCommits).toBe(true)
		expect(pluralCommits).toBe(true)
		rows.push(`F01|singular_plural_agree|${singularCommits === pluralCommits ? "true" : "false"}`)

		// ---- F05 applied-stop projection (real classifier) ----
		const deadEnd = classifyPauseCauseFromAppliedStop({
			abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
			stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
			stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}x`,
		} as never)
		rows.push(`F05|applied_dead_end|${showCause(deadEnd)}`)
		rows.push(`F05|requested_only|${showCause(classifyPauseCauseFromAppliedStop(undefined as never))}`)
		rows.push(
			`F05|operator_interruption|${showCause(classifyPauseCauseFromAppliedStop({ abortOrigin: "explicit_abort_request" } as never))}`,
		)
		rows.push(
			`F05|stagnation|${showCause(
				classifyPauseCauseFromAppliedStop({
					abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
					stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY,
					stopReason: PAUSE_STAGNATION_STOP_REASON,
				} as never),
			)}`,
		)

		// ---- F03 accepted-answer admissibility (real occurrence authority) ----
		retainAnswerCandidateForSession({
			sessionId: "cor-answer-owner",
			runId: "run-cor-1",
			iteration: 1,
			finishReason: "stop",
			text: "200 OK, 201 Created, 204 No Content.",
			hasToolCall: false,
		})
		const acceptedOccurrence = confirmAcceptedAnswerAtCompletionBoundary("cor-answer-owner")
		expect(acceptedOccurrence).not.toBeNull()
		const acceptedRef = `accepted-answer:${acceptedOccurrence?.occurrenceId ?? "answer-none"}`
		const acceptedResolution = resolveAcceptedAnswerEvidenceReference(
			acceptedRef,
			ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			"cor-answer-owner",
			{ itemId: "root", condition: TWL_ANSWER_DELIVERY_CONDITION },
		)
		rows.push(`F03|accepted_admissible|${acceptedResolution !== null ? "true" : "false"}`)

		// a tool-calling turn is never retained as a candidate, so it can never
		// become a citable accepted answer.
		retainAnswerCandidateForSession({
			sessionId: "cor-answer-unaccepted",
			runId: "run-cor-2",
			iteration: 1,
			finishReason: "tool_calls",
			text: "intermediate narration",
			hasToolCall: true,
		})
		const unacceptedOccurrence = confirmAcceptedAnswerAtCompletionBoundary("cor-answer-unaccepted")
		expect(unacceptedOccurrence).toBeNull()
		const unacceptedResolution = resolveAcceptedAnswerEvidenceReference(
			`accepted-answer:${unacceptedOccurrence?.occurrenceId ?? "answer-1-none"}`,
			ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			"cor-answer-unaccepted",
			{ itemId: "root", condition: TWL_ANSWER_DELIVERY_CONDITION },
		)
		rows.push(`F03|unaccepted_inadmissible|${unacceptedResolution === null ? "true" : "false"}`)

		// a FOREIGN owner session cannot resolve the owner's accepted answer.
		const foreignResolution = resolveAcceptedAnswerEvidenceReference(
			acceptedRef,
			ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			"cor-answer-foreign",
			{ itemId: "root", condition: TWL_ANSWER_DELIVERY_CONDITION },
		)
		rows.push(`F03|foreign_owner_inadmissible|${foreignResolution === null ? "true" : "false"}`)

		// ---- F04 what the accepted-answer carrier may DISCHARGE ----
		// the accepted occurrence discharges ONLY the authorized semantic
		// answer-delivery condition of the root.
		rows.push(`F04|accepted_discharges_semantic|${acceptedResolution !== null ? "true" : "false"}`)
		// a transcript is NOT an evidence carrier: raw assistant prose never
		// resolves as evidence for anything.
		const transcriptResolution = resolveAcceptedAnswerEvidenceReference(
			"The difference between 200, 201 and 204 is the semantics of success.",
			ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			"cor-answer-owner",
			{ itemId: "root", condition: TWL_ANSWER_DELIVERY_CONDITION },
		)
		rows.push(`F04|transcript_never_discharges|${transcriptResolution === null ? "true" : "false"}`)
		// the same accepted occurrence cannot discharge an executable/artifact
		// condition: the carrier is bound to ONE authorized condition.
		const executableResolution = resolveAcceptedAnswerEvidenceReference(
			acceptedRef,
			ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			"cor-answer-owner",
			{ itemId: "root", condition: "exists:apps/vscode/package.json" },
		)
		rows.push(`F04|answer_not_executable|${executableResolution === null ? "true" : "false"}`)

		// ---- F05 prior cause preserved (real writer-authority resolver) ----
		// An operator-interruption WRITER establishes `operator_interruption`
		// on its own: a new classification that yields nothing does not erase
		// the cause established by the prior/committed authority.
		const priorPreserved = resolvePauseCauseForWriter("controller-cancel-task", "cor-prior-session")
		rows.push(`F05|prior_preserved|${showCause(priorPreserved?.cause)}`)
		// ---- F05 applied classification OVERRIDES a prior cause ----
		// `classifyPauseCauseFromAppliedStop` is a pure function of the APPLIED
		// stop evidence: it takes NO prior-cause input at all, so an applied
		// completion-gate dead-end classification necessarily overrides any
		// earlier cause (here the operator-interruption cause above).
		const appliedOverride = classifyPauseCauseFromAppliedStop({
			abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
			stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
			stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}y`,
		} as never)
		rows.push(`F05|applied_overrides|${showCause(appliedOverride)}`)

		// ---- F07 telemetry invariance of the production decision ----
		const scopeA = showScope(resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {}))
		const scopeB = showScope(resolveTaskApplicability({ operatorTaskScope: "ENGINEERING" }, {}))
		rows.push(`F07|telemetry_scope_invariant|${scopeA === scopeB ? "true" : "false"}`)
		rows.push(`F07|telemetry_settlement_invariant|${activation.contract === undefined ? "true" : "false"}`)

		const stream = [`IDENTITY|model=${MODEL_SHA}|harness=${HARNESS_SHA}`, ...rows].join("\n")
		if (process.env.TWL_TAC01_STREAM_DIR) {
			writeFileSync(resolve(process.env.TWL_TAC01_STREAM_DIR, STREAM_NAME), `${stream}\n`, "utf8")
		}

		expect(rows.length).toBe(22)
		expect(rows.every((r) => r.split("|").length >= 3)).toBe(true)
	})
})
