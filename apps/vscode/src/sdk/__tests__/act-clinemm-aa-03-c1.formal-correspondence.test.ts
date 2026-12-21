/**
 * ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01
 * W4 — EXECUTED model-to-production correspondence of the grant-commitment
 * (lifecycle) contract.
 *
 * TWO SEPARATELY ATTRIBUTABLE ELEMENTS per case:
 *   1. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (`tools/formal-verification/verification/aa03c1.grant-commit.dfy` via
 *      `aa03c1.correspondence-harness.dfy`), built with verification ENABLED.
 *   2. PRODUCTION OUTCOME from the real pure seam
 *      `decideTaskEvidenceGrantCommit` in
 *      `apps/vscode/src/sdk/task-work-ledger/task-evidence-grant-ingress.ts`.
 *
 * The oracle path is supplied by the runner (`AA03C1_ORACLE_PATH`). Without it
 * this suite SKIPS (honest skip count); the runner asserts ZERO skipped tests,
 * and an empty roster never counts as PASS.
 *
 * Inert fabricated facts only: no session, no filesystem, no network.
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
	decideTaskEvidenceGrantCommit,
	type TaskEvidenceGrantCommitFacts,
	type TaskEvidenceGrantCommitRefusal,
} from "../task-work-ledger/task-evidence-grant-ingress"

const ORACLE_PATH = (process.env.AA03C1_ORACLE_PATH ?? "").trim()
const hasOracle = ORACLE_PATH.length > 0

interface CommitRow {
	readonly id: string
	readonly facts: TaskEvidenceGrantCommitFacts
	readonly decision: string
}

function parseBool(value: string, id: string, field: string): boolean {
	expect(value === "true" || value === "false", `oracle row ${id} field ${field}=${value}`).toBe(true)
	return value === "true"
}

function parseKv(parts: string[], id: string): Record<string, string> {
	const kv: Record<string, string> = {}
	for (const part of parts) {
		const eq = part.indexOf("=")
		expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0)
		kv[part.slice(0, eq)] = part.slice(eq + 1)
	}
	return kv
}

function readOracleRows(): CommitRow[] {
	const rows: CommitRow[] = []
	const text = readFileSync(ORACLE_PATH, "utf8")
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("AA03C1_ROW|")) continue
		const parts = line.split("|")
		const id = parts[1]!
		const kv = parseKv(parts.slice(2), id)
		rows.push({
			id,
			facts: {
				operatorConfirmed: parseBool(kv.confirmed!, id, "confirmed"),
				capabilityEnabled: parseBool(kv.capabilityEnabled!, id, "capabilityEnabled"),
				bindingPresent: parseBool(kv.bindingPresent!, id, "bindingPresent"),
				bindingOccurrenceCurrent: parseBool(kv.occurrenceCurrent!, id, "occurrenceCurrent"),
				taskIdentityUnchanged: parseBool(kv.identityUnchanged!, id, "identityUnchanged"),
				grantLifecycleUnchanged: parseBool(kv.lifecycleUnchanged!, id, "lifecycleUnchanged"),
				conflictingStandingGrant: parseBool(kv.conflict!, id, "conflict"),
			},
			decision: kv.decision!,
		})
	}
	return rows
}

/** The production decision label, from the real pure seam. */
function productionDecisionLabel(row: CommitRow): string {
	const decision = decideTaskEvidenceGrantCommit(row.facts)
	return decision.commit ? "commit" : `refused:${decision.reason as TaskEvidenceGrantCommitRefusal}`
}

/** The comparator: model row outcome must EQUAL the production outcome. */
function compareDecision(modelDecision: string, productionDecision: string): boolean {
	return modelDecision === productionDecision
}

describe.skipIf(!hasOracle)("W4 — executed commitment-contract correspondence", () => {
	it("commitment rows: the verified Dafny Decide matches the production pure decision", () => {
		const rows = readOracleRows()
		expect(rows.length).toBeGreaterThan(0)
		const expectedIds = [
			"L5_VALID_COMMIT",
			"L4_DECLINED_ALL_CURRENT",
			"L4_DECLINED_WITH_CONFLICT",
			"L2_BINDING_RELEASED",
			"L3_BINDING_SUPERSEDED",
			"L3_TASK_IDENTITY_CHANGED",
			"L2_CONFLICTING_GRANT",
			"PRECEDENCE_DECLINE_BEFORE_UNBOUND",
			"PRECEDENCE_UNBOUND_BEFORE_SUPERSEDED",
			"PRECEDENCE_SUPERSEDED_BEFORE_IDENTITY",
			"PRECEDENCE_IDENTITY_BEFORE_CONFLICT",
			"PRECEDENCE_IDENTITY_BEFORE_LIFECYCLE",
			"PRECEDENCE_LIFECYCLE_BEFORE_CONFLICT",
			"L1_CONFIRMED_ONLY_UNBOUND",
			"L1_CONFIRMED_ONLY_SUPERSEDED",
			"L1_CONFIRMED_ONLY_IDENTITY",
			"L1_CONFIRMED_ONLY_CONFLICT",
			"G3_CAPABILITY_DISABLED",
			"G3_DISABLED_DECLINED",
			"PRECEDENCE_DISABLED_BEFORE_UNBOUND",
			"G2_GRANT_REVOKED_INFLIGHT",
			"G7_FRESH_AUTHORIZATION_COMMIT",
		]
		expect(rows.map((row) => row.id)).toEqual(expectedIds)
		for (const row of rows) {
			expect(compareDecision(row.decision, productionDecisionLabel(row)), `row ${row.id}`).toBe(true)
		}
		// The roster is non-vacuous in BOTH directions: it contains a positive
		// commit and the six distinct refusal classes (incl. the C2 facts).
		expect(rows.some((row) => row.decision === "commit")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:operator_declined")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:capability_disabled")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:task_unbound_before_commit")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:binding_superseded")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:task_identity_changed")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:authorization_request_superseded")).toBe(true)
		expect(rows.some((row) => row.decision === "refused:existing_grant_conflict")).toBe(true)
	})

	it("non-vacuity control: the SAME comparator detects deliberate disagreement", () => {
		const rows = readOracleRows()
		const commitRow = rows.find((row) => row.decision === "commit")
		expect(commitRow, "roster must contain a positive commit control (L5)").toBeDefined()
		// A deliberate mismatch must be detected by the SAME comparator.
		expect(compareDecision(commitRow!.decision, "refused:operator_declined")).toBe(false)
		expect(compareDecision("refused:binding_superseded", "refused:task_identity_changed")).toBe(false)
		// And the genuine row must compare equal.
		expect(compareDecision(commitRow!.decision, productionDecisionLabel(commitRow!))).toBe(true)
	})
})
