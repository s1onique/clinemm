/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2) — DURABLE RESTORE vs FRESH INITIATION.
 *
 * RED AT C4 ENTRY (HEAD 33982bbf4), real durable record on disk:
 *   {"inconsistentPairAccepted":true}      (kind ENGINEERING + source
 *                                           unestablished_default restored)
 *   {"missingRecordFallsThroughToEnv":"ENGINEERING"}  (a MISSING record fell
 *                                           through to the CURRENT env)
 *
 * WHAT THIS PROVES
 *   A proven fresh initiation may choose its own scope; an established
 *   restore/reattach may ONLY recover the committed one. An inconsistent,
 *   missing, malformed or foreign record mints NOTHING and never reinterprets
 *   the drifted environment.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (NOT a live installed-extension trace).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { clearTaskApplicability, peekTaskApplicability } from "../task-work-ledger/task-applicability"
import {
	releaseTaskApplicabilityBinding,
	resolveAndBindTaskApplicability,
	resolveAndBindTaskApplicabilityForStart,
	restoreTaskApplicabilityBinding,
} from "../task-work-ledger/task-applicability-intent"

const ENV_KEYS = ["CLINE_SESSION_DATA_DIR", "CLINEMM_TWL_TASK_SCOPE"] as const
const envSnapshot: Record<string, string | undefined> = {}
let dir = ""
const touched: string[] = []

/** Write a durable record the way the production binder writes one. */
function writeRecord(sessionId: string, record: Record<string, unknown>): void {
	writeFileSync(join(dir, `${sessionId}.task-applicability.json`), `${JSON.stringify(record)}\n`, "utf8")
}

function useSession(id: string): string {
	touched.push(id)
	clearTaskApplicability(id)
	return id
}

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r01b-restore-"))
	mkdirSync(dir, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.CLINE_SESSION_DATA_DIR = dir
	delete process.env.CLINEMM_TWL_TASK_SCOPE
})

afterEach(() => {
	for (const id of touched) {
		clearTaskApplicability(id)
		releaseTaskApplicabilityBinding(id)
	}
	touched.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	rmSync(dir, { recursive: true, force: true })
})

describe("R01b-2 — an inconsistent / invalid record can never mint authority", () => {
	it("an ENGINEERING + unestablished_default pair is REJECTED (never restored)", () => {
		const id = useSession("r01b2-inconsistent")
		writeRecord(id, { sessionId: id, kind: "ENGINEERING", source: "unestablished_default", detail: "x" })
		expect(restoreTaskApplicabilityBinding(id)).toBeUndefined()
	})

	it("a host_task_authorization record that does NOT yield ENGINEERING is rejected", () => {
		const id = useSession("r01b2-host-mismatch")
		writeRecord(id, { sessionId: id, kind: "ANSWER_ONLY", source: "host_task_authorization", detail: "x" })
		expect(restoreTaskApplicabilityBinding(id)).toBeUndefined()
	})

	it("a MALFORMED record restores nothing", () => {
		const id = useSession("r01b2-malformed")
		writeFileSync(join(dir, `${id}.task-applicability.json`), "{not json", "utf8")
		expect(restoreTaskApplicabilityBinding(id)).toBeUndefined()
	})

	it("a FOREIGN-ID record restores nothing", () => {
		const id = useSession("r01b2-foreign")
		writeRecord(id, {
			sessionId: "some-other-occurrence",
			kind: "ENGINEERING",
			source: "operator_task_scope",
			detail: "x",
		})
		expect(restoreTaskApplicabilityBinding(id)).toBeUndefined()
	})

	it("a missing record restores nothing", () => {
		const id = useSession("r01b2-missing")
		expect(restoreTaskApplicabilityBinding(id)).toBeUndefined()
	})
})

describe("R01b-2 — a restore never reinterprets the drifted environment", () => {
	it("committed ENGINEERING is conserved when the env drifts to answer-only", () => {
		const id = useSession("r01b2-env-eng")
		writeRecord(id, { sessionId: id, kind: "ENGINEERING", source: "operator_task_scope", detail: "committed" })
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"
		const decision = resolveAndBindTaskApplicabilityForStart(id, "restore_or_reattach")
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("operator_task_scope")
	})

	it("committed ANSWER_ONLY is conserved when the env drifts to engineering", () => {
		const id = useSession("r01b2-env-answer")
		writeRecord(id, { sessionId: id, kind: "ANSWER_ONLY", source: "operator_task_scope", detail: "committed" })
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const decision = resolveAndBindTaskApplicabilityForStart(id, "restore_or_reattach")
		expect(decision.kind).toBe("ANSWER_ONLY")
	})

	it("a MISSING record on a restore mints NO grant even when the env says engineering", () => {
		const id = useSession("r01b2-missing-restore")
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const decision = resolveAndBindTaskApplicabilityForStart(id, "restore_or_reattach")
		expect(decision.kind).toBe("UNESTABLISHED")
		expect(decision.source).toBe("unestablished_default")
		expect(process.env.CLINEMM_TWL_TASK_SCOPE).toBe("engineering")
	})

	it("an INVALID (inconsistent) record on a restore mints NO grant even when the env says engineering", () => {
		const id = useSession("r01b2-invalid-restore")
		writeRecord(id, { sessionId: id, kind: "ENGINEERING", source: "unestablished_default", detail: "x" })
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const decision = resolveAndBindTaskApplicabilityForStart(id, "restore_or_reattach")
		expect(decision.kind).toBe("UNESTABLISHED")
		expect(decision.source).toBe("unestablished_default")
	})

	it("a live binding already in force is conserved by a restore (no re-decide)", () => {
		const id = useSession("r01b2-live")
		resolveAndBindTaskApplicabilityForStart(id, "fresh_initiation", { operatorTaskScope: "ENGINEERING" })
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"
		expect(resolveAndBindTaskApplicabilityForStart(id, "restore_or_reattach").kind).toBe("ENGINEERING")
	})
})

describe("R01b-2 — a genuine FRESH initiation chooses its own scope", () => {
	it("a fresh task under its own explicit choice is bound to THAT choice", () => {
		const id = useSession("r01b2-fresh")
		const decision = resolveAndBindTaskApplicabilityForStart(id, "fresh_initiation", {
			operatorTaskScope: "ENGINEERING",
		})
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("operator_task_scope")
	})

	it("a fresh task does NOT inherit a stale record from another id", () => {
		const stale = useSession("r01b2-stale-src")
		writeRecord(stale, {
			sessionId: stale,
			kind: "ENGINEERING",
			source: "operator_task_scope",
			detail: "old lifetime",
		})
		const freshId = useSession("r01b2-fresh-other")
		const decision = resolveAndBindTaskApplicabilityForStart(freshId, "fresh_initiation")
		expect(decision.kind).toBe("UNESTABLISHED")
	})

	it("the incumbent fresh ingress still reads an explicit operator env override", () => {
		const id = useSession("r01b2-fresh-env")
		process.env.CLINEMM_TWL_TASK_SCOPE = "read-only"
		expect(resolveAndBindTaskApplicability(id).kind).toBe("READ_ONLY")
	})
})
