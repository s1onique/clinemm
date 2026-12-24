/**
 * ACT-CLINEMM-CQ-06-C1 — executable evidence for the canonical proof-coverage
 * census guard.
 *
 * Every case runs over an in-memory snapshot (no repository mutation, no
 * intentional failing tracked proof). RED is a genuinely unclassified proof or
 * an absent required edge on the real discovery/policy seam; GREEN is the same
 * seam after enrollment.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { GitSnapshot } from "./freshness-status.ts";
import {
	CANONICAL_PROOF_ROOT,
	classifyProofPath,
	DESIGNATED_MUTANT_ROOT,
	deriveCqCoverage,
	deriveFamilyId,
	evaluateProofCoverage,
	type ProofCoverageSnapshot,
} from "./proof-coverage.ts";
import type { Registration } from "./registrations.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");

class MemProofSnapshot implements ProofCoverageSnapshot {
	private readonly files: Record<string, string>;
	constructor(files: Record<string, string>) {
		this.files = files;
	}
	listBlobPaths(prefix: string): readonly string[] | null {
		const p = prefix.replace(/\/$/, "");
		if (p === "" || p === ".") return Object.keys(this.files);
		return Object.keys(this.files).filter(
			(k) => k === p || k.startsWith(`${p}/`),
		);
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
}

const ACTIVE = `${CANONICAL_PROOF_ROOT}/aa01.model.dfy`;
const ROUTE = `${CANONICAL_PROOF_ROOT}/aa01.formal-verify.ts`;

function enrollmentFor(paths: readonly string[]): Registration[] {
	return paths.map((p, i) => ({
		subjectId: `synth.subject.${i}`,
		family: "SYNTH",
		kind: "GATE_KERNEL",
		declaredScope: "SYNTH_SCOPE",
		historical: {
			disposition: "UNKNOWN",
			earnedLevel: null,
			scope: "SYNTH_SCOPE",
			evidenceRoot: null,
		},
		binding: {
			kind: "gate-canonical-receipt-json",
			receiptPath: "synth-receipt.json",
			primaryScope: "SYNTH_SCOPE",
			requiredScopes: ["SYNTH_SCOPE"],
			receiptSubjectMarker: "SYNTH",
			overlayId: "synth",
			kernelSymbol: "synth",
			requiredInputs: [{ path: p, role: "PROOF_MODEL" }],
		},
		dependencies: [],
		requalificationEntry: "synth",
		requiredDafnyVersion: "4.11.0",
		requireSolverIdentity: true,
		selectedEnvironment: null,
		readinessPrerequisites: [],
	})) as unknown as Registration[];
}

const enrolledFiles = { [ACTIVE]: "model", [ROUTE]: "verify aa01.model.dfy" };

test("W1-01 an empty proof population can never pass", () => {
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({}),
		referencingPaths: [],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("POPULATION_EMPTY");
});

test("W1-02 an unobservable listing is a refusal, never an empty population", () => {
	const blind: ProofCoverageSnapshot = { readText: () => null };
	const result = evaluateProofCoverage({
		snapshot: blind,
		referencingPaths: [],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("POPULATION_UNOBSERVABLE");
});

test("W1-03 RED: a newly added canonical proof with no route/enrollment is refused", () => {
	const snapshot = new MemProofSnapshot({
		...enrolledFiles,
		[`${CANONICAL_PROOF_ROOT}/zz99.new.dfy`]: "model",
	});
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([ACTIVE]),
	});
	expect(result.ok).toBe(false);
	const codes = result.gaps.map((g) => g.code);
	expect(codes).toContain("PROOF_ROUTE_MISSING");
	expect(codes).toContain("CQ_ENROLLMENT_MISSING");
	expect(
		result.gaps.some(
			(g) => g.detail === `${CANONICAL_PROOF_ROOT}/zz99.new.dfy`,
		),
	).toBe(true);
});

test("W1-04 GREEN: after enrollment the same seam passes", () => {
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot(enrolledFiles),
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([ACTIVE]),
	});
	expect(result.ok).toBe(true);
	expect(result.gaps).toEqual([]);
	expect(result.population.byRole.ACTIVE_MODEL).toBe(1);
});

test("W1-05 a tracked .dfy outside every known proof root is UNCLASSIFIED (fail closed)", () => {
	const snapshot = new MemProofSnapshot({
		...enrolledFiles,
		"docs/stray.dfy": "model",
	});
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([ACTIVE]),
	});
	expect(result.ok).toBe(false);
	expect(result.unclassified).toEqual(["docs/stray.dfy"]);
	expect(result.gaps.map((g) => g.code)).toContain("PROOF_INPUT_UNCLASSIFIED");
});

test("W1-06 a designated negative fixture stays a control and is never positive coverage", () => {
	const mutant = `${DESIGNATED_MUTANT_ROOT}/aa01_m01.dfy`;
	expect(classifyProofPath(mutant).role).toBe("NEGATIVE_CONTROL");
	// The mutant root is checked BEFORE the canonical root, so a control cannot
	// be reclassified as an active model by a naming change in the same tree.
	expect(
		classifyProofPath(`${CANONICAL_PROOF_ROOT}/mutants/aa01_m01.dfy`).role,
	).toBe("NEGATIVE_CONTROL");
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({ ...enrolledFiles, [mutant]: "mutant" }),
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([ACTIVE]),
	});
	expect(result.population.byRole.NEGATIVE_CONTROL).toBe(1);
	expect(result.population.byRole.ACTIVE_MODEL).toBe(1);
	expect(result.ok).toBe(true);
});

test("W1-07 frozen historical evidence is conserved and never active coverage", () => {
	const archived = ".factory/evidence/ACT-X/raw/model.dfy";
	expect(classifyProofPath(archived).role).toBe("FROZEN_HISTORICAL");
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({
			...enrolledFiles,
			[archived]: "historical",
		}),
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([ACTIVE]),
	});
	expect(result.population.byRole.FROZEN_HISTORICAL).toBe(1);
	expect(result.ok).toBe(true);
});

test("W1-08 family identity is stable and aliases are reported, never double-counted", () => {
	expect(
		deriveFamilyId(
			`${CANONICAL_PROOF_ROOT}/aa0521c1.correspondence-harness.dfy`,
		),
	).toBe("aa0521c1");
	const aliasA = `${CANONICAL_PROOF_ROOT}/aa01.model.dfy`;
	const aliasB = `${CANONICAL_PROOF_ROOT}/aa01.support.dfy`;
	const snapshot = new MemProofSnapshot({
		[aliasA]: "a",
		[aliasB]: "b",
		[ROUTE]: "aa01.model.dfy aa01.support.dfy",
	});
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: enrollmentFor([aliasA, aliasB]),
	});
	expect(result.duplicateFamilyIds).toEqual(["aa01"]);
});

test("W1-09 CQ coverage is derived from the incumbent registration authority", () => {
	const covered = deriveCqCoverage(enrollmentFor([ACTIVE]));
	expect([...(covered.get(ACTIVE) ?? [])]).toEqual(["synth.subject.0"]);
});

test("W1-10 real repository census is measured and the guard does not silently pass", () => {
	const snapshot = new GitSnapshot(REPO_ROOT, "HEAD");
	expect(snapshot.listBlobPaths(".")).not.toBeNull();
	// Referrer scanning is bounded to the gate roster + one verification script so
	// the control stays fast; the POPULATION and CQ-enrollment edges are still
	// measured over the whole tracked tree.
	const referencingPaths = ["tools/formal-verification/gate/kernels.ts"];
	const result = evaluateProofCoverage({ snapshot, referencingPaths });
	// The guard OBSERVES the real population and must not pass while any active
	// proof input remains unenrolled in the incumbent CQ authority.
	expect(result.population.trackedDfy).toBeGreaterThan(300);
	expect(result.population.byRole.ACTIVE_MODEL).toBeGreaterThan(100);
	expect(result.population.byRole.NEGATIVE_CONTROL).toBeGreaterThan(0);
	expect(result.population.byRole.FROZEN_HISTORICAL).toBeGreaterThan(0);
	expect(result.unclassified).toEqual([]);
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("CQ_ENROLLMENT_MISSING");
}, 120_000);
