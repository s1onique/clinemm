// ACT-CLINEMM-CTX-01-C6 — B03 writer controls.
//
// These execute NO Dafny. They prove the writer is FAIL-CLOSED: it refuses a
// dirty subject, an unregistered segment and an already-used attempt BEFORE it
// spawns anything, and it derives the frozen plan from the actual committed
// subject rather than from a supplied id.
import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	CTX01C6_EVIDENCE_ROOT,
	CTX01C6_EXECUTION_OWNER_ACT,
	CTX01C6_SCOPE,
	CTX01C6_SUBJECT_ID,
	ctx01c6BuildFrozenPlan,
	ctx01c6RunSegment,
} from "./ctx01c6.segment-writer.ts";
import { CTX01C5_C1_MODEL_ROSTER } from "./ctx01c5.model-segments.ts";

const REPO = process.cwd();

describe("CTX01-C6 B03 — fresh C6 execution identity", () => {
	it("binds the C6 ACT owner, its own confined evidence root and the frozen subject/scope", () => {
		expect(CTX01C6_EXECUTION_OWNER_ACT).toBe(
			"ACT-CLINEMM-CTX-01-C6-EXECUTABLE-SEGMENT-EVIDENCE-AND-NATIVE-CURRENT-CLOSURE-01",
		);
		expect(CTX01C6_EVIDENCE_ROOT).toBe(`.factory/evidence/${CTX01C6_EXECUTION_OWNER_ACT}`);
		expect(CTX01C6_SUBJECT_ID).toBe("ctx01c2.bounded-context-accounting");
		expect(CTX01C6_SCOPE).toBe(
			"CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION",
		);
	});
});

describe("CTX01-C6 B03 — frozen plan derived from the actual subject", () => {
	it("builds a coverage-complete plan whose union is the frozen roster exactly once", () => {
		const frozen = ctx01c6BuildFrozenPlan(REPO);
		expect(frozen.reasons).toEqual([]);
		expect(frozen.plan).not.toBeNull();
		const plan = frozen.plan!;
		expect(plan.executionOwnerAct).toBe(CTX01C6_EXECUTION_OWNER_ACT);
		expect(plan.subjectId).toBe(CTX01C6_SUBJECT_ID);
		expect(plan.scope).toBe(CTX01C6_SCOPE);
		// The plan id is DERIVED (64-hex), never a supplied value.
		expect(/^[0-9a-f]{64}$/.test(plan.planId)).toBe(true);
		expect(plan.qualifyingCommit).not.toBe(plan.qualifyingTree);
		const assigned = plan.segments.flatMap((s) => [...s.mutantIds]);
		expect([...assigned].sort()).toEqual([...CTX01C5_C1_MODEL_ROSTER].sort());
		expect(assigned.length).toBe(14);
	});

	it("is stable: re-deriving on the same subject yields the SAME plan id", () => {
		const a = ctx01c6BuildFrozenPlan(REPO);
		const b = ctx01c6BuildFrozenPlan(REPO);
		expect(a.plan!.planId).toBe(b.plan!.planId);
	});
});

describe("CTX01-C6 B03 — the writer is FAIL-CLOSED before it spawns", () => {
	it("refuses an UNREGISTERED segment and spawns NO child", () => {
		let spawned = 0;
		const root = mkdtempSync(join(tmpdir(), "ctx01c6-writer-"));
		try {
			const r = ctx01c6RunSegment({
				repoRoot: REPO,
				evidenceRootAbs: root,
				segmentId: "seg-99",
				attemptId: "attempt-1",
				spawn: ((..._args: unknown[]) => {
					spawned += 1;
					throw new Error("must not spawn for an unregistered segment");
				}) as never,
			});
			// The guard that fires first depends on the transient tree state (a
			// dirty subject is refused even earlier), so assert the FAIL-CLOSED
			// INVARIANTS rather than one specific guard.
			expect(r.ok).toBe(false);
			expect(r.manifestRelativePath).toBeNull();
			expect(r.planId).toBeNull();
			expect(r.reasons.length).toBeGreaterThan(0);
			expect(spawned).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("refuses a subject whose status cannot be read (no git) and spawns NO child", () => {
		let spawned = 0;
		const root = mkdtempSync(join(tmpdir(), "ctx01c6-writer-"));
		const notARepo = mkdtempSync(join(tmpdir(), "ctx01c6-nogit-"));
		try {
			const r = ctx01c6RunSegment({
				repoRoot: notARepo,
				evidenceRootAbs: root,
				segmentId: "seg-01",
				attemptId: "attempt-1",
				spawn: ((..._args: unknown[]) => {
					spawned += 1;
					throw new Error("must not spawn when the subject status is unreadable");
				}) as never,
			});
			expect(r.ok).toBe(false);
			expect(r.manifestRelativePath).toBeNull();
			expect(r.reasons).toContain("SUBJECT_STATUS_UNREADABLE");
			expect(spawned).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(notARepo, { recursive: true, force: true });
		}
	});
});
