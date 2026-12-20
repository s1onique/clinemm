/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01
 * W4 — EXECUTED model-to-production correspondence.
 *
 * TWO SEPARATELY ATTRIBUTABLE ELEMENTS per case:
 *   1. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (`tools/formal-verification/verification/aa03.task-evidence-view.dfy`
 *      via `aa03.correspondence-harness.dfy`), built with verification ENABLED.
 *   2. PRODUCTION OUTCOME from the real pure seam
 *      `decideTaskEvidenceViewAccess` / `projectTaskEvidenceView`.
 *
 * The oracle path is supplied by the runner (`AA03_ORACLE_PATH`). Without it
 * this suite SKIPS (honest skip count); the runner asserts ZERO skipped tests,
 * and an empty roster never counts as PASS.
 *
 * Inert fabricated fixture only: no real workspace, no session, no network.
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	decideTaskEvidenceViewAccess,
	projectTaskEvidenceView,
	TASK_EVIDENCE_VIEW_MAX_ITEMS,
	type TaskEvidenceGrantState,
	type TaskEvidenceViewCategory,
} from "../task-work-ledger/task-evidence-view"

const ORACLE_PATH = (process.env.AA03_ORACLE_PATH ?? "").trim()
const hasOracle = ORACLE_PATH.length > 0

interface DecisionRow {
	id: string
	capability: boolean
	identity: boolean
	grant: TaskEvidenceGrantState
	grantedView: TaskEvidenceViewCategory | null
	requestedView: TaskEvidenceViewCategory | null
	decision: string
}

interface ProjectionRow {
	id: string
	itemCount: number
	emitted: number
	truncated: boolean
	firstState: string
}

function parseBool(value: string, id: string, field: string): boolean {
	expect(value === "true" || value === "false", `oracle row ${id} field ${field}=${value}`).toBe(true)
	return value === "true"
}

function parseView(value: string): TaskEvidenceViewCategory | null {
	return value === "none" ? null : (value as TaskEvidenceViewCategory)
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

function readOracleRows(): { decision: DecisionRow[]; projection: ProjectionRow[] } {
	const decision: DecisionRow[] = []
	const projection: ProjectionRow[] = []
	const text = readFileSync(ORACLE_PATH, "utf8")
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.startsWith("AA03_ROW|")) {
			const parts = line.split("|")
			const id = parts[1]!
			const kv = parseKv(parts.slice(2), id)
			decision.push({
				id,
				capability: parseBool(kv.capability!, id, "capability"),
				identity: parseBool(kv.identity!, id, "identity"),
				grant: kv.grant as TaskEvidenceGrantState,
				grantedView: parseView(kv.grantedView!),
				requestedView: parseView(kv.requestedView!),
				decision: kv.decision!,
			})
		} else if (line.startsWith("AA03_PROJ|")) {
			const parts = line.split("|")
			const id = parts[1]!
			const kv = parseKv(parts.slice(2), id)
			projection.push({
				id,
				itemCount: Number(kv.itemCount),
				emitted: Number(kv.emitted),
				truncated: parseBool(kv.truncated!, id, "truncated"),
				firstState: kv.firstState!,
			})
		}
	}
	return { decision, projection }
}

/** The single comparison predicate used by the correspondence assertions AND
 * by the non-vacuity control: equality of the executed model decision and the
 * production decision rendered in the same canonical form. */
function compareDecision(modelDecision: string, observedProductionDecision: string): boolean {
	return modelDecision === observedProductionDecision
}

function productionDecisionLabel(row: DecisionRow): string {
	const decision = decideTaskEvidenceViewAccess({
		capabilityEnabled: row.capability,
		taskIdentityValid: row.identity,
		grant: row.grant,
		grantedView: row.grantedView,
		requestedView: row.requestedView,
	})
	return decision.admitted ? "admitted" : `refused:${decision.reason}`
}

function fabricatedSnapshotWithItems(count: number): TWLSnapshotJson {
	const items = Array.from({ length: count }, () => ({
		itemId: "a",
		parentItemId: null,
		title: "t",
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: "c",
		conditionId: "c",
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		assuranceRequirement: "s",
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
	}))
	return {
		schemaVersion: 3,
		sessionId: "s",
		taskId: "t",
		revision: 1,
		status: { kind: "in_progress" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: null,
		terminalReason: null,
		completionPolicy: "host_verification_only",
	} as unknown as TWLSnapshotJson
}

describe.skipIf(!hasOracle)("W4 — executed model-to-production correspondence", () => {
	it("decision rows: the verified Dafny Decide matches the production pure decision", () => {
		const rows = readOracleRows().decision
		expect(rows.length).toBeGreaterThan(0)
		const expectedIds = [
			"F1_CAPABILITY_DISABLED",
			"F1_IDENTITY_INVALID",
			"F1_GRANT_ABSENT",
			"F1_ADMITTED_LEDGER",
			"F2_CROSS_VIEW_OBLIGATION",
			"F2_CROSS_VIEW_QUALIFICATION",
			"F2_ADMITTED_OBLIGATION",
			"F2_ADMITTED_QUALIFICATION",
			"F3_REVOKED",
			"F3_EXPIRED",
			"F3_TASK_MISMATCH",
			"F1_NO_REQUESTED_VIEW",
			"F1_NO_GRANTED_VIEW",
			"F1_PRECEDENCE_CAP_BEFORE_GRANT",
			"F1_PRECEDENCE_IDENTITY_BEFORE_GRANT",
		]
		expect(rows.map((r) => r.id)).toEqual(expectedIds)
		for (const row of rows) {
			expect(compareDecision(row.decision, productionDecisionLabel(row)), `row ${row.id}`).toBe(true)
		}
	})

	it("projection rows: the verified Project cardinality/truncation/state matches production", () => {
		const rows = readOracleRows().projection
		expect(rows.map((r) => r.id)).toEqual(["P0", "P1", "P5", "P24", "P30"])
		for (const row of rows) {
			const snapshot = fabricatedSnapshotWithItems(row.itemCount)
			const projection = projectTaskEvidenceView(snapshot, "obligation_summaries")
			const summaries = projection.obligationSummaries!
			// model cardinality bound must equal the production constant
			expect(row.emitted).toBe(Math.min(row.itemCount, TASK_EVIDENCE_VIEW_MAX_ITEMS))
			expect(row.truncated).toBe(row.itemCount > TASK_EVIDENCE_VIEW_MAX_ITEMS)
			// production observes at most what the model admits (size cap may trim more)
			expect(summaries.itemCount).toBe(row.itemCount)
			expect(summaries.emittedItemCount).toBeLessThanOrEqual(row.emitted)
			// F5: bounded output
			expect(summaries.emittedItemCount).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_ITEMS)
			// F6: no state promotion (fabricated state is "pending")
			for (const item of summaries.items) expect(item.state).toBe("pending")
			if (summaries.emittedItemCount > 0) expect(row.firstState).toBe("pending")
			else expect(row.firstState).toBe("none")
			// honest truncation: truncated whenever fewer items are emitted than total
			expect(projection.truncated).toBe(row.truncated || summaries.emittedItemCount < row.itemCount)
		}
	})

	it("non-vacuity control: the comparator detects deliberate disagreement", () => {
		const rows = readOracleRows().decision
		const admitted = rows.find((r) => r.decision === "admitted")
		expect(admitted, "roster must contain an admitted positive control (F7)").toBeDefined()
		// A deliberate mismatch must be detected by the SAME comparator.
		expect(compareDecision(admitted!.decision, "refused:capability_disabled")).toBe(false)
		expect(compareDecision("refused:grant_absent", "refused:grant_revoked")).toBe(false)
		// And the genuine row must compare equal.
		expect(compareDecision(admitted!.decision, productionDecisionLabel(admitted!))).toBe(true)
	})
})
