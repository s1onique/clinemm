/**
 * ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * W1a / W1c — EXPLICITLY CONTROL-LABELLED COMPARATOR FIXTURES.
 *
 * These fixtures build a COMPLETE, WELL-FORMED control row for every frozen key
 * so the comparator's structural contract can be exercised without any
 * production observation. They are NEVER qualification evidence:
 *
 *   - the subject is route = COMPARATOR_CONTROL;
 *   - every identity is control-labelled;
 *   - the QUALIFICATION route refuses control-labelled provenance outright.
 *
 * The required per-case outcome fields and typed case evidence are DERIVED from
 * the frozen case contract — never hand-listed — so a control row cannot drift
 * from the frozen obligations it is meant to exercise.
 */

import type { CorrespondenceRow, RequiredSubject } from "./lri01c2.correspondence-compare"
import type { CaseContractEntry } from "./lri01c2c2.case-contract"
import {
	FROZEN_CORRESPONDENCE_PATH,
	FROZEN_CORRESPONDENCE_SHA256,
	type FrozenRoster,
} from "./lri01c2.correspondence-roster"

/** The control subject: every binding present, every identity control-labelled. */
export const CONTROL_SUBJECT: RequiredSubject = {
	sourceDigest: "control-fixture-source-digest",
	rosterDigest: FROZEN_CORRESPONDENCE_SHA256,
	harnessDigest: "control-fixture-harness-digest",
	oracleArtifactDigest: "control-fixture-oracle-artifact-digest",
	collectorArtifactDigest: "control-fixture-collector-artifact-digest",
	oracleCollector: "COMPARATOR_CONTROL_ORACLE",
	productionCollector: "COMPARATOR_CONTROL_COLLECTOR",
	oracleInvocation: ["bun", "lri01c2c2.comparator-control-fixtures.ts", "--oracle-control"],
	collectorInvocation: ["bun", "lri01c2c2.comparator-control-fixtures.ts", "--collector-control"],
	admittedRuntimeClasses: ["COMPARATOR_CONTROL"],
	route: "COMPARATOR_CONTROL",
}

/** One frozen protected-state snapshot (the frozen ProtectedState shape). */
export function controlProtectedState(): Record<string, string> {
	return { taskState: "idle", approvalState: "none", mutationState: "unchanged" }
}

/** Derive the closed outcome for a control row from the frozen contract. */
export function controlOutcome(entry: CaseContractEntry): Record<string, unknown> {
	const outcome: Record<string, unknown> = {}
	for (const literal of entry.outcomeLiterals) {
		outcome[literal.field] = literal.value
	}
	for (const equality of entry.outcomeFieldEqualities) {
		if (equality.left === "protectedStateBefore" || equality.right === "protectedStateAfter") {
			// Two SEPARATE snapshots that agree: independent observations, not a
			// copied reference.
			outcome[equality.left] = controlProtectedState()
			outcome[equality.right] = controlProtectedState()
		} else {
			const value = "control-identity"
			outcome[equality.left] = value
			outcome[equality.right] = value
		}
	}
	return outcome
}

/** Derive the typed case evidence for a control row from the frozen contract. */
export function controlEvidence(entry: CaseContractEntry): Record<string, unknown> {
	const evidence: Record<string, unknown> = {}
	for (const spec of entry.evidence) {
		if (spec.equals !== undefined) {
			evidence[spec.key] = spec.equals
			continue
		}
		if (spec.type === "number") {
			evidence[spec.key] = spec.gt !== undefined ? spec.gt + 1 : 1
		} else if (spec.type === "string") {
			evidence[spec.key] = "control"
		} else if (spec.type === "boolean") {
			evidence[spec.key] = true
		} else {
			evidence[spec.key] = {}
		}
	}
	// Second pass: resolve relational bounds so the control row is coherent.
	for (const spec of entry.evidence) {
		if (spec.lteKey !== undefined) {
			evidence[spec.key] = Math.min(1, Number(evidence[spec.lteKey]))
		}
	}
	return evidence
}

/** Build ONE complete control row for a frozen key. NOT an observation. */
export function buildControlRow(
	roster: FrozenRoster,
	entry: CaseContractEntry,
	caseKey: string,
	side: "expected" | "observed",
	overrides: Partial<CorrespondenceRow> = {},
): CorrespondenceRow {
	const frozen = roster.rows.find((row) => row.caseKey === caseKey)
	if (frozen === undefined) {
		throw new Error(`control fixture: ${caseKey} is not a frozen roster key`)
	}
	const inputFactsDigest = (() => {
		const h = new Bun.CryptoHasher("sha256")
		h.update(frozen.inputFacts)
		return h.digest("hex")
	})()
	const control = side === "expected" ? "COMPARATOR_CONTROL_ORACLE" : "COMPARATOR_CONTROL_COLLECTOR"
	return {
		schemaVersion: "lri01.c2.correspondence/1",
		caseKey,
		side,
		evidenceClass: "SYNTHETIC_REAL",
		fIds: [...frozen.fIds],
		mutantKeys: [...frozen.mutantKeys],
		input: { scenarioKey: caseKey, inputFactsDigest },
		outcome: controlOutcome(entry),
		caseEvidence: controlEvidence(entry),
		provenance: {
			collector: control,
			runtimeClass: "COMPARATOR_CONTROL",
			commandArgv: [
				...(side === "expected" ? CONTROL_SUBJECT.oracleInvocation : CONTROL_SUBJECT.collectorInvocation),
			],
			sourceDigest: CONTROL_SUBJECT.sourceDigest,
			rosterDigest: CONTROL_SUBJECT.rosterDigest,
			harnessDigest: CONTROL_SUBJECT.harnessDigest,
			artifactDigest:
				side === "expected"
					? CONTROL_SUBJECT.oracleArtifactDigest
					: CONTROL_SUBJECT.collectorArtifactDigest,
		},
		...overrides,
	}
}

export { FROZEN_CORRESPONDENCE_PATH }
