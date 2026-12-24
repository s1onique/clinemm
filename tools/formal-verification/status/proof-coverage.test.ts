/**
 * ACT-CLINEMM-CQ-06-C1 / C2 — executable evidence for the canonical
 * proof-coverage census guard.
 *
 * Every case runs over an in-memory snapshot (no repository mutation, no
 * intentional failing tracked proof). C2 adds the adversarial discriminators
 * for the four promotion-blocking false greens:
 *   CG-RED-01 documentation/fabricated-metadata route surrogate
 *   CG-RED-02 unobservable whole-revision census hiding a stray proof
 *   CG-RED-03 actively consumed archived support / archived mutant
 *   CG-RED-04 basename-token alias / scope ambiguity
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { GitSnapshot } from "./freshness-status.ts";
import {
	CANONICAL_PROOF_ROOT,
	classifyProofPath,
	deriveCqCoverage,
	deriveRouteAuthority,
	DESIGNATED_MUTANT_ROOT,
	evaluateCohortCoverage,
	evaluateProofCoverage,
	type ProofCoverageSnapshot,
} from "./proof-coverage.ts";
import type { Registration } from "./registrations.ts";
import { buildRegistrations } from "./registrations.ts";
import { supportedRouteRoster } from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");

class MemProofSnapshot implements ProofCoverageSnapshot {
	private readonly files: Record<string, string>;
	constructor(files: Record<string, string>) {
		this.files = files;
	}
	listBlobPaths(prefix: string): readonly string[] | null {
		const p = prefix.replace(/\/$/, "");
		if (p === "" || p === ".") return Object.keys(this.files);
		return Object.keys(this.files).filter((k) => k === p || k.startsWith(`${p}/`));
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
}

/** Whole-revision listing unavailable; known roots still listable. */
class KnownRootOnlySnapshot extends MemProofSnapshot {
	override listBlobPaths(prefix: string): readonly string[] | null {
		if (prefix === "." || prefix === "") return null;
		return super.listBlobPaths(prefix);
	}
}

// The REAL incumbent gate kernel: a supported route must name a kernel whose
// selector, symbol, overlay and scope the gate roster actually declares.
const KERNEL_SUBJECT = "vtk-kernel.renewal-budget";
const KERNEL_SCOPE = "RENEWAL_BUDGET_PROOF_RECEIPT";
const HARNESS = `${CANONICAL_PROOF_ROOT}/harness_sweep.dfy`;
const ACTIVE = `${CANONICAL_PROOF_ROOT}/vtk02.renewal-budget.annotated-source.dfy`;
const ROUTE = `${CANONICAL_PROOF_ROOT}/aa01.formal-verify.ts`;

/**
 * The COMPLETE registered required-input closure the incumbent selective
 * executable roster demands of a gate-kernel route (G-C2-08). Without every
 * one of these roles the route is not roster-admitted and is refused.
 */
const KERNEL_CLOSURE_INPUTS = [
	{ path: `${CANONICAL_PROOF_ROOT}/vtk02.renewal-budget.annotated-source.ts`, role: "overlay" },
	{ path: `${CANONICAL_PROOF_ROOT}/contracts/vtk02.contracts.frozen.txt`, role: "frozen-contract" },
	{ path: "apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts", role: "production-source" },
	{ path: "tools/formal-verification/package-lock.json", role: "lockfile" },
	{ path: "tools/formal-verification/gate/vtk-qualify.ts", role: "runner" },
] as const;

function kernelRegistration(
	inputs: readonly string[],
	override: Partial<Registration> = {},
): Registration {
	return {
		subjectId: KERNEL_SUBJECT,
		family: "VTK-02",
		kind: "GATE_KERNEL",
		declaredScope: KERNEL_SCOPE,
		historical: {
			disposition: "UNKNOWN",
			earnedLevel: null,
			scope: KERNEL_SCOPE,
			evidenceRoot: null,
		},
		binding: {
			kind: "gate-canonical-receipt-json",
			receiptPath: "synth-receipt.json",
			primaryScope: "BASE_PROOF_QUALIFICATION",
			requiredScopes: [
				"BASE_PROOF_QUALIFICATION",
				"EXECUTABLE_QUALIFICATION",
				"FINAL_COMPOSED_QUALIFICATION",
			],
			receiptSubjectMarker: "SYNTH",
			overlayId: "vtk02.renewal-budget",
			kernelSymbol: "renewalBudget",
			requiredInputs: [
				...inputs.map((p) => ({ path: p, role: "proof-model" })),
				...KERNEL_CLOSURE_INPUTS,
			],
		},
		dependencies: [],
		requalificationEntry: "synth",
		requiredDafnyVersion: "4.11.0",
		requireSolverIdentity: true,
		selectedEnvironment: null,
		readinessPrerequisites: [],
		...override,
	};
}

const enrolledFiles: Record<string, string> = {
	[ACTIVE]: "model",
	[HARNESS]: "harness",
	[ROUTE]: "verify vtk02.renewal-budget.annotated-source.dfy",
};

test("W1-01 an empty proof population can never pass", () => {
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({}),
		referencingPaths: [],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("POPULATION_EMPTY");
});

test("W1-02 an unobservable listing is a refusal, never an empty population", () => {
	const blind: ProofCoverageSnapshot = { readText: () => null };
	const result = evaluateProofCoverage({
		snapshot: blind,
		referencingPaths: [],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("POPULATION_UNOBSERVABLE");
});

test("W1-03 RED: a newly added canonical proof with no supported route is refused", () => {
	const stray = `${CANONICAL_PROOF_ROOT}/zz99.new.dfy`;
	const theSnapshot = new MemProofSnapshot({ ...enrolledFiles, [stray]: "model" });
	const result = evaluateProofCoverage({
		snapshot: theSnapshot,
		referencingPaths: [ROUTE],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.ok).toBe(false);
	const codes = result.gaps.map((g) => g.code);
	expect(codes).toContain("PROOF_ROUTE_MISSING");
	expect(codes).toContain("CQ_ENROLLMENT_MISSING");
	expect(result.gaps.some((g) => g.detail === stray)).toBe(true);
});

test("W1-04 GREEN: after a REAL gate-derived enrollment the same seam passes", () => {
	const registrations = [kernelRegistration([ACTIVE])];
	const authority = deriveRouteAuthority(registrations);
	expect(authority.refused).toEqual([]);
	expect(authority.supported.map((r) => r.subjectId)).toEqual([KERNEL_SUBJECT]);
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot(enrolledFiles),
		referencingPaths: [ROUTE],
		registrations,
	});
	expect(result.ok).toBe(true);
	expect(result.gaps).toEqual([]);
	expect(result.population.byRole.ACTIVE_MODEL).toBe(2);
	// exact bytes are bound into the consuming scope
	expect(result.consumingScopes[KERNEL_SCOPE]).toContain(ACTIVE);
	const cls = result.classifications.find((c) => c.path === ACTIVE);
	expect(cls?.inputDigest).not.toBeNull();
	expect(cls?.declaredScope).toBe(KERNEL_SCOPE);
});

test("W1-05 a tracked .dfy outside every known proof root is UNCLASSIFIED (fail closed)", () => {
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({ ...enrolledFiles, "docs/stray.dfy": "model" }),
		referencingPaths: [ROUTE],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.ok).toBe(false);
	expect(result.unclassified).toEqual(["docs/stray.dfy"]);
	expect(result.gaps.map((g) => g.code)).toContain("PROOF_INPUT_UNCLASSIFIED");
});

test("W1-06 a designated negative fixture stays a control and is never positive coverage", () => {
	const mutant = `${DESIGNATED_MUTANT_ROOT}/vtk02_b01.dfy`;
	expect(classifyProofPath(mutant).role).toBe("NEGATIVE_CONTROL");
	expect(classifyProofPath(`${CANONICAL_PROOF_ROOT}/mutants/vtk02_b01.dfy`).role).toBe(
		"NEGATIVE_CONTROL",
	);
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({ ...enrolledFiles, [mutant]: "mutant" }),
		referencingPaths: [ROUTE],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.population.byRole.NEGATIVE_CONTROL).toBe(1);
	expect(result.ok).toBe(true);
});

test("W1-07 unconsumed frozen historical evidence is conserved and never coverage", () => {
	const archived = ".factory/evidence/ACT-X/raw/model.dfy";
	const cls = classifyProofPath(archived);
	expect(cls.role).toBe("FROZEN_HISTORICAL");
	expect(cls.declaredScope).toBeNull();
	const result = evaluateProofCoverage({
		snapshot: new MemProofSnapshot({ ...enrolledFiles, [archived]: "historical" }),
		referencingPaths: [ROUTE],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.population.byRole.FROZEN_HISTORICAL).toBe(1);
	expect(result.ok).toBe(true);
});

test("W1-09 CQ coverage is derived from the SUPPORTED registration authority only", () => {
	const covered = deriveCqCoverage([kernelRegistration([ACTIVE])]);
	expect([...(covered.get(ACTIVE) ?? [])]).toEqual([KERNEL_SUBJECT]);
});

test("CG-RED-01 GREEN: a doc mention and fabricated metadata never establish a route", () => {
	const documented = `${CANONICAL_PROOF_ROOT}/zz01.documented.dfy`;
	const snapshot = new MemProofSnapshot({
		...enrolledFiles,
		[documented]: "model",
		"docs/notes.md": `see ${documented} for details`,
	});
	// (a) documentation mention only — no supported registration
	const a = evaluateProofCoverage({
		snapshot,
		referencingPaths: ["docs/notes.md"],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(a.ok).toBe(false);
	expect(a.unenrolledActive).toContain(documented);
	expect(a.gaps.map((g) => g.code)).toContain("CQ_ENROLLMENT_MISSING");

	// (b) fabricated registration: manifest-only binding is not executable
	const manifestOnly = kernelRegistration([ACTIVE], {
		subjectId: "vtk-kernel.synthetic",
		binding: {
			kind: "sha256-manifest",
			receiptPath: "synth-manifest.txt",
			manifestSectionBases: {},
			manifestExcludeSections: [],
			uncommittedArtifacts: [],
			recordedToolsFixed: {},
			acceptance: {
				reportPath: "r",
				dispositionKey: "D",
				requiredDispositionPrefix: "D",
				requiredScopeLabel: "S",
				verificationLogPath: "l",
				expectedVerify: [],
			},
			evidenceSectionHeader: "H",
			evidenceSectionBase: "B",
		},
	});
	const b = evaluateProofCoverage({
		snapshot,
		referencingPaths: ["docs/notes.md"],
		registrations: [kernelRegistration([ACTIVE]), manifestOnly],
	});
	expect(b.ok).toBe(false);
	expect(b.gaps.map((g) => g.code)).toContain("ROUTE_UNSUPPORTED");
	expect(b.unenrolledActive).toContain(documented);

	// (c) fabricated registration with a MISMATCHED declared scope
	const mismatch = kernelRegistration([documented], { declaredScope: "NOT_THE_KERNEL_SCOPE" });
	const c = evaluateProofCoverage({
		snapshot,
		referencingPaths: ["docs/notes.md"],
		registrations: [kernelRegistration([ACTIVE]), mismatch],
	});
	expect(c.ok).toBe(false);
	expect(c.unenrolledActive).toContain(documented);
	expect(
		c.gaps.some((g) => g.code === "ROUTE_UNSUPPORTED" && g.detail.includes("declared scope")),
	).toBe(true);
});

test("CG-RED-02 GREEN: an unobservable whole census can never pass on a known-root fallback", () => {
	const snapshot = new KnownRootOnlySnapshot({
		...enrolledFiles,
		"docs/stray.dfy": "model",
	});
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: [kernelRegistration([ACTIVE])],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toEqual(["POPULATION_UNOBSERVABLE"]);
	// the known-root partial listing is diagnostic only: it hides the stray proof
	// (docs/stray.dfy is outside every known root) and can never become a verdict
	expect(result.population.trackedDfy).toBe(2);
	expect(result.unclassified).toEqual([]);
});

test("CG-RED-03 GREEN: consumed archived support beats archive classification (active and adverse)", () => {
	const activeArchived = ".factory/evidence/ACT-X/raw/vtk_toca.baseline.dfy";
	const archivedMutant = ".factory/acts/ACT-Y/mutants/m1.dfy";
	const snapshot = new MemProofSnapshot({
		...enrolledFiles,
		[activeArchived]: "archived baseline",
		[archivedMutant]: "archived mutant",
	});
	// A supported route consuming the archived baseline as a positive model and
	// the archived mutant as a designated adverse control.
	const consuming = kernelRegistration([ACTIVE, activeArchived, archivedMutant], {
		binding: {
			kind: "gate-canonical-receipt-json",
			receiptPath: "synth-receipt.json",
			primaryScope: "BASE_PROOF_QUALIFICATION",
			requiredScopes: ["BASE_PROOF_QUALIFICATION"],
			receiptSubjectMarker: "SYNTH",
			overlayId: "vtk02.renewal-budget",
			kernelSymbol: "renewalBudget",
			requiredInputs: [
				{ path: ACTIVE, role: "proof-model" },
				{ path: activeArchived, role: "proof-model" },
				{ path: archivedMutant, role: "proof-mutant" },
				...KERNEL_CLOSURE_INPUTS,
			],
		},
	});
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: [consuming],
	});
	const active = result.classifications.find((c) => c.path === activeArchived);
	expect(active?.role).toBe("ACTIVE_MODEL");
	expect(active?.declaredScope).toBe(KERNEL_SCOPE);
	expect(active?.inputDigest).not.toBeNull();
	expect(result.consumingScopes[KERNEL_SCOPE]).toContain(activeArchived);
	const mutant = result.classifications.find((c) => c.path === archivedMutant);
	expect(mutant?.role).toBe("NEGATIVE_CONTROL");
	expect(result.population.byRole.FROZEN_HISTORICAL).toBe(0);
	expect(result.ok).toBe(true);
});

test("CG-RED-04 GREEN: family identity is the declared owner and scope ambiguity is refused", () => {
	const a = `${CANONICAL_PROOF_ROOT}/shared.model.dfy`;
	const b = `${CANONICAL_PROOF_ROOT}/shared.support.dfy`;
	const snapshot = new MemProofSnapshot({ [a]: "a", [b]: "b", [HARNESS]: "h" });
	// Two routes with DIFFERENT declared scopes consuming the same path.
	const second = kernelRegistration([b], {
		subjectId: "vtk-kernel.renewal-classification",
		declaredScope: "RENEWAL_CLASSIFICATION_PROOF_RECEIPT",
		binding: {
			kind: "gate-canonical-receipt-json",
			receiptPath: "synth-receipt-2.json",
			primaryScope: "BASE_PROOF_QUALIFICATION",
			requiredScopes: ["BASE_PROOF_QUALIFICATION"],
			receiptSubjectMarker: "SYNTH2",
			overlayId: "vtk03.renewal-decision-core",
			kernelSymbol: "classifyRenewalProgressCore",
			requiredInputs: [{ path: b, role: "proof-model" }, ...KERNEL_CLOSURE_INPUTS],
		},
	});
	const shared = kernelRegistration([a, b]);
	const result = evaluateProofCoverage({
		snapshot,
		referencingPaths: [ROUTE],
		registrations: [shared, second],
	});
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("CONSUMING_SCOPE_AMBIGUOUS");
	const cls = result.classifications.find((c) => c.path === a);
	expect(cls?.familyId).toBe("VTK-02");
	expect(cls?.declaredScope).toBe(KERNEL_SCOPE);
});

test("W4-01 bounded cohort coverage requires a supported exact-scope route with observed inputs", () => {
	const snapshot = new MemProofSnapshot(enrolledFiles);
	const registrations = [kernelRegistration([ACTIVE])];
	const ok = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(ok.ok).toBe(true);
	expect(ok.members[0]?.supported).toBe(true);
	expect(ok.members[0]?.requiredPhases.length).toBeGreaterThan(0);
	expect(ok.members[0]?.missingInputs).toEqual([]);

	// wrong declared scope -> refused
	const wrongScope = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: "SOME_OTHER_SCOPE" }],
	);
	expect(wrongScope.ok).toBe(false);
	expect(wrongScope.gaps.map((g) => g.code)).toContain("COHORT_MEMBER_UNSUPPORTED");

	// required input hidden from the census -> refused
	const hidden = new MemProofSnapshot({ [ACTIVE]: "model", [ROUTE]: "route" });
	const missing = evaluateCohortCoverage(
		{ snapshot: hidden, referencingPaths: [ROUTE], registrations },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(missing.ok).toBe(false);
	expect(missing.gaps.map((g) => g.code)).toContain("COHORT_REQUIRED_INPUT_ABSENT");

	// empty cohort -> refused
	const empty = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations },
		[],
	);
	expect(empty.ok).toBe(false);
	expect(empty.gaps.map((g) => g.code)).toContain("COHORT_POLICY_EMPTY");
});

test("W4-02 a bounded cohort verdict never implies whole-population coverage", () => {
	const pending = `${CANONICAL_PROOF_ROOT}/aa01.pending.dfy`;
	const snapshot = new MemProofSnapshot({ ...enrolledFiles, [pending]: "model" });
	const result = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations: [kernelRegistration([ACTIVE])] },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(result.ok).toBe(true);
	expect(result.fullCensusOk).toBe(false);
	expect(result.fullCensusGaps).toContain("CQ_ENROLLMENT_MISSING");
});

test("G-C2-05 GREEN: a fatal census condition refuses the cohort but pending families stay pending", () => {
	// unclassified tracked proof OUTSIDE the cohort is a FATAL census condition.
	const stray = "docs/stray-proof.dfy";
	const withStray = new MemProofSnapshot({ ...enrolledFiles, [stray]: "model" });
	const fatal = evaluateCohortCoverage(
		{ snapshot: withStray, referencingPaths: [ROUTE], registrations: [kernelRegistration([ACTIVE])] },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(fatal.ok).toBe(false);
	expect(fatal.gaps.map((g) => g.code)).toContain("COHORT_CENSUS_FATAL");
	expect(fatal.gaps.find((g) => g.code === "COHORT_CENSUS_FATAL")?.detail).toBe("PROOF_INPUT_UNCLASSIFIED");

	// an UNOBSERVABLE whole census refuses the cohort too
	const blind: ProofCoverageSnapshot = { readText: () => null };
	const unobservable = evaluateCohortCoverage(
		{ snapshot: blind, referencingPaths: [ROUTE], registrations: [kernelRegistration([ACTIVE])] },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(unobservable.ok).toBe(false);
	expect(unobservable.gaps.map((g) => g.code)).toContain("COHORT_CENSUS_FATAL");

	// a CLASSIFIED unresolved out-of-cohort canonical family stays PENDING: the
	// bounded cohort still passes while the full-population verdict is false.
	const pending = `${CANONICAL_PROOF_ROOT}/aa01.pending.dfy`;
	const withPending = new MemProofSnapshot({ ...enrolledFiles, [pending]: "model" });
	const bounded = evaluateCohortCoverage(
		{ snapshot: withPending, referencingPaths: [ROUTE], registrations: [kernelRegistration([ACTIVE])] },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(bounded.ok).toBe(true);
	expect(bounded.fullCensusOk).toBe(false);
	expect(bounded.fullCensusGaps).toContain("CQ_ENROLLMENT_MISSING");
	expect(bounded.gaps.map((g) => g.code)).not.toContain("COHORT_CENSUS_FATAL");
});

test("G-C2-06 GREEN: a required input with unreadable bytes can never qualify the cohort", () => {
	// The required proof input is listed in the census but its bytes are unreadable.
	class UnreadableSnapshot extends MemProofSnapshot {
		constructor(
			files: Record<string, string>,
			private readonly unreadable: ReadonlySet<string>,
		) {
			super(files);
		}
		override readText(path: string): string | null {
			if (this.unreadable.has(path)) return null;
			return super.readText(path);
		}
	}
	const snapshot = new UnreadableSnapshot(enrolledFiles, new Set([HARNESS]));
	const result = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations: [kernelRegistration([ACTIVE])] },
		[{ subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE }],
	);
	expect(result.ok).toBe(false);
	expect(result.gaps.map((g) => g.code)).toContain("COHORT_REQUIRED_INPUT_UNREADABLE");

	// legitimate shared SUPPORT across scopes is NOT an ownership conflict.
	const support = `${CANONICAL_PROOF_ROOT}/harness_vtk03.dfy`;
	const sharedSupport = new MemProofSnapshot({ ...enrolledFiles, [support]: "harness" });
	const second = kernelRegistration([ACTIVE]);
	const authority = deriveRouteAuthority([second]);
	expect(authority.supported.length).toBe(1);
	// The refined ambiguity rule: two scopes sharing a gate-harness is not fatal.
	const full = evaluateProofCoverage({
		snapshot: sharedSupport,
		referencingPaths: [ROUTE],
		registrations: [second],
	});
	expect(full.gaps.map((g) => g.code)).not.toContain("CONSUMING_SCOPE_AMBIGUOUS");
});

test("G-C2-07 GREEN: duplicate, ambiguous and malformed cohort populations are refused", () => {
	const snapshot = new MemProofSnapshot(enrolledFiles);
	const registrations = [kernelRegistration([ACTIVE])];
	const member = { subjectId: KERNEL_SUBJECT, declaredScope: KERNEL_SCOPE };

	// duplicate required subject/scope
	const duplicate = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations },
		[member, member],
	);
	expect(duplicate.ok).toBe(false);
	expect(duplicate.gaps.map((g) => g.code)).toContain("COHORT_MEMBER_DUPLICATE");

	// ambiguous route: two supported routes for the same subject+scope
	const duplicateRoute = kernelRegistration([ACTIVE]);
	const ambiguous = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations: [registrations[0] as Registration, duplicateRoute] },
		[member],
	);
	expect(ambiguous.ok).toBe(false);
	expect(ambiguous.gaps.map((g) => g.code)).toContain("COHORT_ROUTE_AMBIGUOUS");

	// valid unique bounded cohort still passes
	const valid = evaluateCohortCoverage(
		{ snapshot, referencingPaths: [ROUTE], registrations },
		[member],
	);
	expect(valid.ok).toBe(true);
});

test("G-C2-08 GREEN: guard support is intersected with the real selective executable roster", () => {
	const snapshot = new GitSnapshot(REPO_ROOT, "HEAD");
	const full = evaluateProofCoverage({ snapshot, referencingPaths: [] });
	const derivedSupported = full.routeAuthority.supported.map((r) => r.subjectId).sort();
	const rosterSubjects = supportedRouteRoster(buildRegistrations())
		.map((r) => r.subjectId)
		.sort();
	// CONSERVATION: the guard's supported set equals the real selective roster.
	expect(derivedSupported).toEqual(rosterSubjects);
	// The six legacy gate-target receipt-text registrations are refused, not supported.
	const refusedTargets = full.routeAuthority.refused
		.filter((r) => r.subjectId.startsWith("vtk-target."))
		.map((r) => r.subjectId);
	expect(refusedTargets.length).toBeGreaterThan(0);
	for (const s of refusedTargets) expect(rosterSubjects).not.toContain(s);
	// renewal-budget remains supported and roster-admitted.
	expect(derivedSupported).toContain("vtk-kernel.renewal-budget");
}, 120_000);

test("W1-10 real repository census is measured and the guard keeps a truthful conservation invariant", () => {
	const snapshot = new GitSnapshot(REPO_ROOT, "HEAD");
	expect(snapshot.listBlobPaths(".")).not.toBeNull();
	const result = evaluateProofCoverage({ snapshot, referencingPaths: [] });
	// Measured population, never a fixed expectation about pending families.
	expect(result.population.trackedDfy).toBeGreaterThan(300);
	expect(result.population.byRole.ACTIVE_MODEL).toBeGreaterThan(100);
	expect(result.population.byRole.NEGATIVE_CONTROL).toBeGreaterThan(0);
	expect(result.population.byRole.FROZEN_HISTORICAL).toBeGreaterThan(0);
	expect(result.unclassified).toEqual([]);
	// Conservation invariant: the verdict is derived from the measured gaps.
	expect(result.ok).toBe(result.gaps.length === 0);
	for (const p of result.pendingOutOfCohort) {
		expect(result.gaps.some((g) => g.code === "CQ_ENROLLMENT_MISSING" && g.detail === p)).toBe(true);
	}
	// The real gate roster must yield at least one SUPPORTED route
	// (renewal-budget) and its harness must be consumed, not pending.
	const supported = result.routeAuthority.supported.map((r) => r.subjectId);
	expect(supported).toContain("vtk-kernel.renewal-budget");
	expect(result.consumingScopes["RENEWAL_BUDGET_PROOF_RECEIPT"]).toContain(HARNESS);
}, 120_000);
