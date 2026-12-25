import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	inputClosureFingerprint,
	sha256Hex,
	type Snapshot,
	type SnapshotEntry,
	type SubjectObservation,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	ESPC02_SUBJECT_ID,
	SDT02_CANONICAL_SCOPE,
	SDT02_SUBJECT_ID,
	SDT05_SUBJECT_ID,
	VTK03_CLASSIFICATION_CANONICAL_SCOPE,
	VTK03_CLASSIFICATION_SUBJECT_ID,
	VTK03_DECISION_CANONICAL_SCOPE,
	VTK03_DECISION_SUBJECT_ID,
	VTK04_EDITOR_AUTO_APPROVAL_CANONICAL_SCOPE,
	VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
	VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE,
	VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID,
	VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE,
	VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID,
	VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE,
	VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID,
	VTK10_CANONICAL_SCOPE,
	VTK10_CANONICAL_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_PINNED_DAFNY_VERSION,
	GATE_RUNNER_PATHS,
	buildRegistrations,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";
import {
	CI_CANDIDATE_STAGING_ROOT,
	CI_CONSERVATION_CONTROL_SUBJECT_ID,
	CI_MANDATORY_COHORT_POLICY,
	CI_MANDATORY_COHORT_POLICY_VERSION,
	CI_MANDATORY_QUALIFICATION_SCOPE,
	CI_MANDATORY_SUBJECT_ID,
	CI_OUTCOME_SCHEMA,
	CI_POLICY_VERSION,
	buildReportOnlyRoster,
	createCiCandidateSink,
	deriveCiRunIdentity,
	evaluateCiFreshness,
	prepareCiCandidate,
	resolveMandatoryPolicy,
	runCiCli,
	type CiCliIo,
	type CiOutcome,
} from "./ci-qualification.ts";
import {
	SELECTIVE_EXIT_BLOCKED,
	SELECTIVE_EXIT_INVALID_ARGUMENTS,
	SELECTIVE_EXIT_OK,
	SELECTIVE_EXIT_QUALIFICATION_FAILURE,
	type ExecuteDeps,
	type QualificationInvocation,
	type QualificationRunResult,
} from "./selective-requalify.ts";

// ---------------------------------------------------------------------------
// Fixtures — REAL status parsing, synthetic in-memory subject/provenance seams
// The mandatory CI subject is vtk-kernel.renewal-budget / RENEWAL_BUDGET_PROOF_RECEIPT.
// ---------------------------------------------------------------------------

const SUBJECT = CI_MANDATORY_SUBJECT_ID;
const KERNEL_ID = "renewal-budget";
const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const OLD_COMMIT = "c".repeat(40);
const OLD_TREE = "d".repeat(40);
const RECEIPT_PATH = "synth/kernel-receipt.json";
const ENV_OK = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

class CiSnapshot implements Snapshot {
	readonly ref = "synthetic";
	readonly commit: string | null;
	readonly tree: string | null;
	private readonly files: Record<string, string>;
	private readonly subjects: Record<
		string,
		{ readonly tree: string; readonly files: Record<string, string> }
	>;
	constructor(
		files: Record<string, string>,
		opts: {
			readonly commit?: string | null;
			readonly tree?: string | null;
			readonly subjects?: Record<
				string,
				{ readonly tree: string; readonly files: Record<string, string> }
			>;
		} = {},
	) {
		this.files = files;
		this.commit = opts.commit === undefined ? COMMIT : opts.commit;
		this.tree = opts.tree === undefined ? TREE : opts.tree;
		this.subjects = opts.subjects ?? {};
	}
	read(path: string): SnapshotEntry {
		const text = this.files[path];
		if (text === undefined) {
			return { path, exists: false, objectType: "absent", mode: null, sha256: null, bytes: null };
		}
		const bytes = Buffer.from(text, "utf8");
		return { path, exists: true, objectType: "blob", mode: "100644", sha256: sha256Hex(bytes), bytes };
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
	subjectProvenance(commit: string): {
		readonly resolvedCommit: string | null;
		readonly resolvedTree: string | null;
		readBlobSha256(path: string): string | null;
	} | null {
		const s = this.subjects[commit];
		if (s === undefined) return null;
		return {
			resolvedCommit: commit,
			resolvedTree: s.tree,
			readBlobSha256: (path: string) => {
				const text = s.files[path];
				return text === undefined ? null : sha256Hex(text);
			},
		};
	}
}

function ciBaseFiles(): Record<string, string> {
	const files: Record<string, string> = {
		"synth/overlay.json": "overlay-bytes",
		"synth/contract.md": "contract-bytes",
		"synth/prod.ts": "prod-bytes",
		[GATE_LOCKFILE_PATH]: "lock-bytes",
		[GATE_PACKAGE_JSON_PATH]: JSON.stringify({ dependencies: { lemmascript: "0.6.21" } }),
		[GATE_FLAKE_LOCK_PATH]: JSON.stringify({
			nodes: { nixpkgs: { locked: { rev: "rev-abc", repo: "nixpkgs" } } },
		}),
		"tools/formal-verification/qualify.sh": "#!/bin/sh\n",
		"tools/formal-verification/flake.nix": "{}\n",
	};
	for (const r of GATE_RUNNER_PATHS) files[r] = `runner:${r}`;
	return files;
}

function ciRequiredInputs() {
	return [
		{ path: "synth/overlay.json", role: "overlay" },
		{ path: "synth/contract.md", role: "frozen-contract" },
		{ path: "synth/prod.ts", role: "production-source" },
		{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
		...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
	];
}

function ciReceiptJson(files: Record<string, string>, includeRunners = true): string {
	const sha = (p: string): string => sha256Hex(files[p] as string);
	const entry: Record<string, unknown> = {
		scope: "BASE_PROOF_QUALIFICATION",
		verdict: "PASS",
		act_id: SUBJECT,
		act_id_tokens: [SUBJECT],
		fingerprint_algorithm: "sha256-whole-file-v1",
		production_sources: { "synth/prod.ts": sha("synth/prod.ts") },
		lockfile_sha256: sha(GATE_LOCKFILE_PATH),
		schema_version: "vtk-gate-receipt-v2",
		dafny: GATE_PINNED_DAFNY_VERSION,
		node: "v22.22.3",
		bun: "1.4.4",
		lemmascript: "0.6.21",
		z3_path: "/x/z3",
		effective_tool_identities: {
			z3_version: "4.16.0",
			solver: { kind: "z3", version: "4.16.0" },
			environment: { nixpkgs_rev: "rev-abc", flake_lock_sha256: sha(GATE_FLAKE_LOCK_PATH) },
		},
		kernels: {
			"synth.overlay": {
				overlay_sha256: sha("synth/overlay.json"),
				frozen_contract_sha256: sha("synth/contract.md"),
				verification_errors: 0,
				verification_timeouts: 0,
				per_declaration: [{ symbol: "synthSym", verified: 1 }],
			},
		},
	};
	if (includeRunners) {
		entry.runner_identities = Object.fromEntries(GATE_RUNNER_PATHS.map((r) => [r, sha(r)]));
	}
	return JSON.stringify([entry]);
}

function ciRegistration(subjectId = SUBJECT, receiptPath = RECEIPT_PATH): Registration {
	const binding: GateKernelBinding = {
		kind: "gate-canonical-receipt-json",
		receiptPath,
		primaryScope: "BASE_PROOF_QUALIFICATION",
		requiredScopes: ["BASE_PROOF_QUALIFICATION"],
		receiptSubjectMarker: subjectId,
		overlayId: "synth.overlay",
		kernelSymbol: "synthSym",
		requiredInputs: ciRequiredInputs(),
	};
	return {
		subjectId,
		family: "SYNTH",
		kind: "GATE_KERNEL",
		declaredScope: CI_MANDATORY_QUALIFICATION_SCOPE,
		historical: {
			disposition: "QUALIFIED",
			earnedLevel: "SYNTH",
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			evidenceRoot: null,
		},
		binding,
		dependencies: [],
		requalificationEntry: `tools/formal-verification/qualify.sh --kernel ${KERNEL_ID}`,
		requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
		requireSolverIdentity: true,
		selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
		readinessPrerequisites: [
			"tools/formal-verification/qualify.sh",
			"tools/formal-verification/flake.nix",
		],
	};
}

function ciSubject(report: ReturnType<typeof evaluateStatus>): SubjectObservation {
	const s = report.subjects.find((x) => x.subjectId === SUBJECT);
	if (s === undefined) throw new Error(`missing subject ${SUBJECT}`);
	return s;
}

/** CURRENT fixture (historical baseline, no accepted-index entry). */
function ciCurrent() {
	const files = ciBaseFiles();
	files[RECEIPT_PATH] = ciReceiptJson(files);
	const registration = ciRegistration();
	const snapshot = new CiSnapshot(files, { subjects: { [COMMIT]: { tree: TREE, files: { ...files } } } });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	return { files, registration, snapshot, report };
}

/** STALE fixture: receipt recorded committed inputs but the snapshot changed. */
function ciStale() {
	const committed = ciBaseFiles();
	const historicalReceipt = ciReceiptJson(committed);
	const files = { ...committed, "synth/prod.ts": "prod-bytes-CHANGED", [RECEIPT_PATH]: historicalReceipt };
	const registration = ciRegistration();
	const snapshot = new CiSnapshot(files, { subjects: { [COMMIT]: { tree: TREE, files: { ...files } } } });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const runnerReceipt = ciReceiptJson(files);
	return { files, registration, snapshot, report, runnerReceipt };
}

/**
 * Understood legacy UNKNOWN fixture: the historical receipt omits the required
 * runner identities -> completeness LEGACY_PARTIAL, reason
 * LEGACY_UNRECORDED_REQUIRED_INPUTS -> applicability UNKNOWN, understood.
 */
function ciUnderstoodUnknown() {
	const files = ciBaseFiles();
	files[RECEIPT_PATH] = ciReceiptJson(files, false);
	const registration = ciRegistration();
	const snapshot = new CiSnapshot(files, { subjects: { [COMMIT]: { tree: TREE, files: { ...files } } } });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const runnerReceipt = ciReceiptJson(files, true);
	return { files, registration, snapshot, report, runnerReceipt };
}

// ---------------------------------------------------------------------------
// CLI harness
// ---------------------------------------------------------------------------

interface CiCliHarness {
	readonly io: CiCliIo;
	readonly stdout: () => string;
	readonly outcome: () => CiOutcome;
	readonly calls: QualificationInvocation[];
}

function ciCli(overrides: {
	readonly snapshot: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: ExecuteDeps["runner"];
	readonly environment?: CiCliIo["environment"];
	readonly shallow?: boolean;
	readonly driftProbe?: CiCliIo["driftProbe"];
	readonly postRunContextProbe?: CiCliIo["postRunContextProbe"];
	readonly indexCustodyProbe?: CiCliIo["indexCustodyProbe"];
	readonly candidateOutDir?: string;
	readonly shallowProbe?: boolean;
}): CiCliHarness {
	const chunks: string[] = [];
	const calls: QualificationInvocation[] = [];
	const io: CiCliIo = {
		stdout: (s: string) => chunks.push(s),
		repoRoot: "/tmp/cq04-synthetic-repo",
		snapshot: overrides.snapshot,
		registrations: overrides.registrations,
		runner:
			overrides.runner ??
			(inv => {
				calls.push(inv);
				return { exitStatus: 0, signal: null, timedOut: false, stdout: "", stderr: "", receiptText: null };
			}),
		environment: overrides.environment ?? ENV_OK,
		clock: () => "2026-12-20T00:00:00.000Z",
		driftProbe: overrides.driftProbe ?? (() => ({ ok: true, reasons: [] })),
		postRunContextProbe: overrides.postRunContextProbe ?? (() => ({ ok: true, reasons: [] })),
		indexCustodyProbe: overrides.indexCustodyProbe ?? (() => ({ ok: true, reasons: [] })),
		candidateOutDir: overrides.candidateOutDir,
		shallow: overrides.shallow ?? overrides.shallowProbe ?? false,
	};
	const outcome = (): CiOutcome => {
		const joined = chunks.join("");
		return JSON.parse(joined) as CiOutcome;
	};
	return { io, stdout: () => chunks.join(""), outcome, calls };
}

function ciRunner(receiptText: string | null, overrides: Partial<QualificationRunResult> = {}) {
	const calls: QualificationInvocation[] = [];
	const runner = (inv: QualificationInvocation): QualificationRunResult => {
		calls.push(inv);
		return { exitStatus: 0, signal: null, timedOut: false, stdout: "stub", stderr: "", receiptText, ...overrides };
	};
	return { runner, calls };
}

function tmpOutDir(): string {
	return mkdtempSync(join(tmpdir(), "cq04-ci-test-"));
}

/**
 * STALE fixture that ALSO carries a prior ACCEPTED successor for this subject AND
 * an unrelated other-subject index entry, so candidate publication must supersede
 * the prior acceptance while preserving the other entry untouched.
 */
function ciStaleWithPriorAcceptance() {
	const committed = ciBaseFiles();
	const oldReceipt = ciReceiptJson(committed);
	const oldReceiptPath = "synth/accepted/old-acceptance.json";
	const files: Record<string, string> = { ...committed, "synth/prod.ts": "prod-bytes-CHANGED" };
	files[oldReceiptPath] = oldReceipt;
	const requiredPaths = ciRequiredInputs().map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(committed[p] as string);
	const oldFingerprint = inputClosureFingerprint(recorded, requiredPaths);
	const priorEntry = {
		acceptanceId: "ACC-CQ02C1-RENEWAL-BUDGET-000",
		subjectId: SUBJECT,
		qualificationScope: CI_MANDATORY_QUALIFICATION_SCOPE,
		requestedScope: CI_MANDATORY_QUALIFICATION_SCOPE,
		receiptPath: oldReceiptPath,
		receiptSha256: sha256Hex(oldReceipt),
		requiredScopes: ["BASE_PROOF_QUALIFICATION"],
		inputFingerprint: oldFingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-02-C1",
		qualifiedSubjectCommit: OLD_COMMIT,
		qualifiedSubjectTree: OLD_TREE,
	};
	const otherEntry = {
		acceptanceId: "ACC-OTHER-SUBJECT-001",
		subjectId: "vtk-kernel.some-other-kernel",
		qualificationScope: "other.scope",
		requestedScope: "other.scope",
		receiptPath: "synth/accepted/other.json",
		receiptSha256: sha256Hex("other"),
		requiredScopes: ["BASE_PROOF_QUALIFICATION"],
		inputFingerprint: oldFingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-02-C1",
		qualifiedSubjectCommit: OLD_COMMIT,
		qualifiedSubjectTree: OLD_TREE,
	};
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify({
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: [priorEntry, otherEntry],
	});
	const registration = ciRegistration();
	const snapshot = new CiSnapshot(files, {
		subjects: {
			[OLD_COMMIT]: { tree: OLD_TREE, files: { ...committed } },
			[COMMIT]: { tree: TREE, files: { ...files } },
		},
	});
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const runnerReceipt = ciReceiptJson(files);
	return { files, registration, snapshot, report, runnerReceipt, priorEntry, otherEntry };
}

// ---------------------------------------------------------------------------
// CI01 — mandatory committed CURRENT reuses with zero invocations, no writes
// ---------------------------------------------------------------------------

test("CI01 renewal-only committed CURRENT is NOT a cohort PASS (BLOCKED, no false green); legacy prepare-candidate still REUSEs with zero invocations", () => {
	const fx = ciCurrent();
	expect(ciSubject(fx.report).applicability.status).toBe("CURRENT");
	const outDir = tmpOutDir();
	try {
		// CQ-06 C2-C2-C3: the ACTUAL required check is the two-family mandatory
		// cohort. A renewal-only registration fixture can NEVER be a whole-cohort
		// PASS — the ESPC member is unresolved — so the required check fails closed
		// (BLOCKED, non-zero). This is the "no single-subject false green" rule.
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], candidateOutDir: outDir });
		const code = runCiCli(["--mode", "check"], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(o.schema).toBe(CI_OUTCOME_SCHEMA);
		expect(o.freshness.verdict).toBe("FAIL");
		expect(o.stage).toBe("BLOCKED");
		expect(o.exit).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(o.committedAcceptance).toBe(false);
		// CQ-06 C4-C2: the cohort aggregate is explicit: denominator 9
		// (renewal, ESPC, SDT-05, SDT-02, VTK-03 classification + decision,
		// VTK-04 editor-auto-approval, VTK-06 receipt-gate + observed-subject),
		// renewal CURRENT, the rest registration missing. A single-subject
		// registration never stands in for all nine.
		expect(o.cohort?.denominator).toBe(11);
		expect(o.cohort?.members.length).toBe(11);
		expect(o.cohort?.members[0]?.subjectId).toBe(CI_MANDATORY_SUBJECT_ID);
		expect(o.cohort?.members[0]?.status).toBe("CURRENT");
		expect(o.cohort?.members[1]?.subjectId).toBe(ESPC02_SUBJECT_ID);
		expect(o.cohort?.members[1]?.status).toBeNull();
		expect(o.cohort?.members[2]?.subjectId).toBe(SDT05_SUBJECT_ID);
		expect(o.cohort?.members[2]?.status).toBeNull();
		expect(o.cohort?.members[3]?.subjectId).toBe(SDT02_SUBJECT_ID);
		expect(o.cohort?.members[3]?.status).toBeNull();
		expect(o.cohort?.members[4]?.subjectId).toBe(VTK03_CLASSIFICATION_SUBJECT_ID);
		expect(o.cohort?.members[4]?.status).toBeNull();
		expect(o.cohort?.members[5]?.subjectId).toBe(VTK03_DECISION_SUBJECT_ID);
		expect(o.cohort?.members[5]?.status).toBeNull();
		expect(o.cohort?.members[6]?.subjectId).toBe(VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID);
		expect(o.cohort?.members[6]?.status).toBeNull();
		expect(o.cohort?.members[7]?.subjectId).toBe(VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID);
		expect(o.cohort?.members[7]?.status).toBeNull();
		expect(o.cohort?.members[8]?.subjectId).toBe(VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID);
		expect(o.cohort?.members[8]?.status).toBeNull();
		expect(o.cohort?.members[9]?.subjectId).toBe(VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID);
		expect(o.cohort?.members[9]?.status).toBeNull();
		expect(o.cohort?.members[10]?.subjectId).toBe(VTK10_CANONICAL_SUBJECT_ID);
		expect(o.cohort?.members[10]?.status).toBeNull();
		expect(o.reasonCodes).toContain("CI_COHORT_REGISTRATION_MISSING");
		expect(h.calls.length).toBe(0);
		// no artifact / receipt / index bytes were produced
		expect(existsSync(join(outDir, "accepted-receipts.index.candidate.json"))).toBe(false);

		// prepare-candidate on an already CURRENT subject is REUSE (zero churn)
		const h2 = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], candidateOutDir: outDir });
		const code2 = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], h2.io);
		const o2 = h2.outcome();
		expect(code2).toBe(SELECTIVE_EXIT_OK);
		expect(o2.stage).toBe("REUSE_CURRENT");
		expect(o2.candidate?.invokedCount ?? 0).toBe(0);
		expect(h2.calls.length).toBe(0);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI02 — supported STALE: required FAIL, one bounded candidate run
// ---------------------------------------------------------------------------

test("CI02 mandatory supported STALE -> required FAIL, one bounded candidate run, no committed-acceptance claim", () => {
	const fx = ciStale();
	expect(ciSubject(fx.report).applicability.status).toBe("STALE");
	const outDir = tmpOutDir();
	try {
		// required freshness check fails (non-zero) on the committed snapshot: the
		// two-family cohort refuses (renewal STALE, ESPC member unresolved).
		const check = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration] });
		const checkCode = runCiCli(["--mode", "check"], check.io);
		expect(checkCode).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(check.outcome().freshness.verdict).toBe("FAIL");
		expect(check.outcome().cohort?.members[0]?.status).toBe("STALE");
		expect(check.calls.length).toBe(0);

		// bounded candidate: exactly one bounded run, preparation success, NOT CURRENT
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: outDir });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_OK);
		expect(calls.length).toBe(1);
		expect(calls[0]?.argv).toEqual(["--kernel", KERNEL_ID]);
		expect(o.freshness.verdict).toBe("FAIL"); // preparation success != CURRENT
		expect(o.candidate?.stage).toBe("CANDIDATE_PREPARED");
		expect(o.candidate?.invokedCount).toBe(1);
		expect(o.candidate?.candidateAccepted).toBe(true);
		expect(o.committedAcceptance).toBe(false);
		expect(o.candidate?.acceptedByAct ?? "").toContain("CI-QUALIFICATION-RUN");
		expect(o.candidate?.acceptedByAct ?? "").not.toContain("ACT-CLINEMM-VTK-CQ-03");
		expect(o.candidate?.acceptanceId ?? "").toStartWith("ACC-CQ04-CI-");
		expect(o.candidate?.stagedFiles.length ?? 0).toBeGreaterThan(0);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI03 — understood legacy UNKNOWN: same bounded candidate, not mislabelled STALE
// ---------------------------------------------------------------------------

test("CI03 mandatory understood legacy UNKNOWN -> same bounded candidate behavior without mislabelling as STALE", () => {
	const fx = ciUnderstoodUnknown();
	const s = ciSubject(fx.report);
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("STALE");
	const outDir = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: outDir });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_OK);
		expect(calls.length).toBe(1);
		expect(o.freshness.verdict).toBe("FAIL");
		expect(o.freshness.applicability).toBe("UNKNOWN");
		expect(o.freshness.applicability).not.toBe("STALE");
		expect(o.candidate?.stage).toBe("CANDIDATE_PREPARED");
		expect(o.committedAcceptance).toBe(false);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI04 — missing/ambiguous/scope-changed/unsupported mandatory policy
// ---------------------------------------------------------------------------

test("CI04 missing/ambiguous/scope-changed/unsupported mandatory policy fails closed", () => {
	// missing mandatory registration
	const missing = resolveMandatoryPolicy([ciRegistration("vtk-kernel.other-kernel")]);
	expect(missing.ok).toBe(false);
	expect(missing.reasons.map((r) => r.code)).toContain("CI_MANDATORY_REGISTRATION_MISSING");

	// ambiguous mandatory registration (two for the same subject)
	const ambiguous = resolveMandatoryPolicy([ciRegistration(), ciRegistration()]);
	expect(ambiguous.ok).toBe(false);
	expect(ambiguous.reasons.map((r) => r.code)).toContain("CI_MANDATORY_REGISTRATION_AMBIGUOUS");

	// declared scope silently changed
	const changedReg: Registration = { ...ciRegistration(), declaredScope: "SOME_OTHER_SCOPE" };
	const changed = resolveMandatoryPolicy([changedReg]);
	expect(changed.ok).toBe(false);
	expect(changed.reasons.map((r) => r.code)).toContain("CI_MANDATORY_SCOPE_CHANGED");

	// mandatory route unsupported (incomplete required-input closure: no runner)
	const base = ciRegistration();
	const incompleteBinding: GateKernelBinding = {
		...(base.binding as GateKernelBinding),
		requiredInputs: (base.binding as GateKernelBinding).requiredInputs.filter((i) => i.role !== "runner"),
	};
	const unsupportedReg: Registration = { ...base, binding: incompleteBinding };
	const unsupported = resolveMandatoryPolicy([unsupportedReg]);
	expect(unsupported.ok).toBe(false);
	expect(unsupported.reasons.map((r) => r.code)).toContain("CI_MANDATORY_ROUTE_UNSUPPORTED");
});

test("CI04 missing Git provenance / environment / shallow history fail closed with zero invocations", () => {
	const fx = ciStale();
	// (a) unresolved revision
	const badRef = ciCli({ snapshot: new CiSnapshot(fx.files, { commit: null, tree: null }) });
	const badRefCode = runCiCli(["--mode", "check", "--ref", "HEAD"], badRef.io);
	expect(badRefCode).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(badRef.outcome().reasonCodes).toContain("CI_REF_UNRESOLVED");

	// (b) environment preflight not ok -> candidate BLOCKED, zero invocations
	const outDir = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const noEnv = ciCli({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner,
			environment: {
				ok: false,
				selectedEnvironment: null,
				reasons: [{ code: "PINNED_ENVIRONMENT_NOT_RESOLVED" }],
			},
			candidateOutDir: outDir,
		});
		const noEnvCode = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], noEnv.io);
		expect(noEnvCode).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(calls.length).toBe(0);
		expect(noEnv.outcome().candidate?.invokedCount).toBe(0);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}

	// (c) shallow history -> fail closed, zero invocations
	const shallowOut = tmpOutDir();
	try {
		const { runner: shallowRunner, calls: shallowCalls } = ciRunner(fx.runnerReceipt);
		const shallow = ciCli({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner: shallowRunner,
			shallow: true,
			candidateOutDir: shallowOut,
		});
		const shallowCode = runCiCli(["--mode", "prepare-candidate", "--candidate-out", shallowOut], shallow.io);
		expect(shallowCode).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(shallowCalls.length).toBe(0);
		expect(shallow.outcome().reasonCodes).toContain("CI_SHALLOW_HISTORY_INCOMPLETE");
	} finally {
		rmSync(shallowOut, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI05 — candidate PASS but not committed: success != required freshness
// ---------------------------------------------------------------------------

test("CI05 candidate prepared but not committed -> preparation success distinct from required FAIL; evidence preserved", () => {
	const fx = ciStale();
	const outDir = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: outDir });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], h.io);
		const o = h.outcome();
		// preparation success (exit 0) yet the REQUIRED freshness verdict is FAIL
		expect(code).toBe(SELECTIVE_EXIT_OK);
		expect(o.stage).toBe("CANDIDATE_PREPARED");
		expect(o.freshness.verdict).toBe("FAIL");
		expect(o.candidate?.candidateAccepted).toBe(true);
		expect(o.committedAcceptance).toBe(false);
		expect(calls.length).toBe(1);

		// candidate evidence was preserved in the disposable staging dir (receipt + index)
		const files = o.candidate?.stagedFiles ?? [];
		expect(files.length).toBeGreaterThanOrEqual(2);
		for (const f of files) {
			expect(f.startsWith(outDir)).toBe(true);
			expect(existsSync(f)).toBe(true);
		}
		const candidateIndex = join(outDir, "accepted-receipts.index.candidate.json");
		expect(existsSync(candidateIndex)).toBe(true);
		const parsed = JSON.parse(readFileSync(candidateIndex, "utf8")) as { entries: Array<{ acceptanceId: string }> };
		expect(parsed.entries.some((e) => e.acceptanceId.startsWith("ACC-CQ04-CI-"))).toBe(true);

		// a fresh required check on the SAME committed snapshot is still FAIL (not CURRENT)
		const recheck = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration] });
		const recheckCode = runCiCli(["--mode", "check"], recheck.io);
		expect(recheckCode).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(recheck.outcome().freshness.verdict).toBe("FAIL");
		expect(recheck.outcome().cohort?.members[0]?.status).toBe("STALE");
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI06 — candidate failure / timeout / drift / conflict: no accepted receipt
// ---------------------------------------------------------------------------

test("CI06 candidate timeout and nonzero exit -> FAILED, no accepted receipt, required check fails", () => {
	const fx = ciStale();
	// (a) timeout
	const timeoutOut = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt, { timedOut: true, exitStatus: null });
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: timeoutOut });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", timeoutOut], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
		expect(o.candidate?.stage).toBe("FAILED");
		expect(o.candidate?.candidateAccepted).toBe(false);
		expect(o.candidate?.stagedFiles.length ?? 0).toBe(0);
		expect(o.freshness.verdict).toBe("FAIL");
		expect(calls.length).toBe(1);
		expect(o.candidate?.reasons.map((r) => r.code)).toContain("RUNNER_TIMEOUT");
		expect(existsSync(join(timeoutOut, "accepted-receipts.index.candidate.json"))).toBe(false);
	} finally {
		rmSync(timeoutOut, { recursive: true, force: true });
	}

	// (b) nonzero exit, no receipt bytes
	const failOut = tmpOutDir();
	try {
		const { runner } = ciRunner(null, { exitStatus: 1 });
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: failOut });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", failOut], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
		expect(o.candidate?.stage).toBe("FAILED");
		expect(o.candidate?.candidateAccepted).toBe(false);
		expect(existsSync(join(failOut, "accepted-receipts.index.candidate.json"))).toBe(false);
	} finally {
		rmSync(failOut, { recursive: true, force: true });
	}
});

test("CI06 drift and custody conflict -> no accepted receipt, prior evidence conserved", () => {
	const fx = ciStale();
	// (a) pre-run drift -> NOT_ATTEMPTED -> BLOCKED, zero invocations, no writes
	const driftOut = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const h = ciCli({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner,
			driftProbe: () => ({ ok: false, reasons: [{ code: "PRE_RUN_CONTEXT_DRIFT" }] }),
			candidateOutDir: driftOut,
		});
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", driftOut], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(o.candidate?.stage).toBe("BLOCKED");
		expect(o.candidate?.candidateAccepted).toBe(false);
		expect(calls.length).toBe(0);
		expect(existsSync(join(driftOut, "accepted-receipts.index.candidate.json"))).toBe(false);
	} finally {
		rmSync(driftOut, { recursive: true, force: true });
	}

	// (b) post-run context drift -> FAILED, no accepted receipt
	const postOut = tmpOutDir();
	try {
		const { runner, calls } = ciRunner(fx.runnerReceipt);
		const h = ciCli({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner,
			postRunContextProbe: () => ({ ok: false, reasons: [{ code: "POST_RUN_CONTEXT_DRIFT" }] }),
			candidateOutDir: postOut,
		});
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", postOut], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
		expect(calls.length).toBe(1);
		expect(o.candidate?.stage).toBe("FAILED");
		expect(o.candidate?.candidateAccepted).toBe(false);
		expect(existsSync(join(postOut, "accepted-receipts.index.candidate.json"))).toBe(false);
	} finally {
		rmSync(postOut, { recursive: true, force: true });
	}

	// (c) index custody conflict -> publication refused -> FAILED, no accepted index
	const custodyOut = tmpOutDir();
	try {
		const { runner } = ciRunner(fx.runnerReceipt);
		const h = ciCli({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner,
			indexCustodyProbe: () => ({ ok: false, reasons: [{ code: "ACCEPTED_INDEX_CUSTODY_CHANGED" }] }),
			candidateOutDir: custodyOut,
		});
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", custodyOut], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
		expect(o.candidate?.candidateAccepted).toBe(false);
		expect(existsSync(join(custodyOut, "accepted-receipts.index.candidate.json"))).toBe(false);
	} finally {
		rmSync(custodyOut, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI07 — exact revision and input correspondence
// ---------------------------------------------------------------------------

test("CI07 result bound to evaluated commit/tree; unrelated evidence-only revision still reuses", () => {
	const fx = ciCurrent();
	// (a) outcome records the actual evaluated commit/tree
	const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration] });
	const code = runCiCli(["--mode", "check", "--ref", COMMIT], h.io);
	const o = h.outcome();
	// the cohort refuses a renewal-only fixture, but the outcome still records the
	// ACTUAL evaluated commit/tree (never a substitute)
	expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(o.evaluatedCommit).toBe(COMMIT);
	expect(o.evaluatedTree).toBe(TREE);
	expect(o.ref).toBe(COMMIT);

	// (b) an unrelated (non-closure) file change keeps the closure agreeing, and the
	// cohort still refuses the incomplete membership (no single-subject green)
	const files = { ...fx.files, "docs/unrelated-note.md": "changed in an unrelated revision" };
	const snap = new CiSnapshot(files, { subjects: { [COMMIT]: { tree: TREE, files: { ...files } } } });
	const h2 = ciCli({ snapshot: snap, registrations: [fx.registration] });
	const code2 = runCiCli(["--mode", "check"], h2.io);
	const o2 = h2.outcome();
	expect(code2).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(o2.freshness.verdict).toBe("FAIL");
	expect(o2.cohort?.members[0]?.status).toBe("CURRENT");
	expect(h2.calls.length).toBe(0);
});

// ---------------------------------------------------------------------------
// CI08 — invocation ownership and output conservation
// ---------------------------------------------------------------------------

test("CI08 candidate is run-owned, confined to staging, supersedes prior, preserves other entries", () => {
	const fx = ciStaleWithPriorAcceptance();
	const outDir = tmpOutDir();
	try {
		const { runner } = ciRunner(fx.runnerReceipt);
		const h = ciCli({ snapshot: fx.snapshot, registrations: [fx.registration], runner, candidateOutDir: outDir });
		const code = runCiCli(["--mode", "prepare-candidate", "--candidate-out", outDir], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_OK);
		expect(o.candidate?.stage).toBe("CANDIDATE_PREPARED");

		// run-owned, non-colliding ownership (CI-owned, never the CQ-03 ACT)
		expect(o.candidate?.acceptedByAct ?? "").toContain("CI-QUALIFICATION-RUN");
		expect(o.candidate?.acceptanceId ?? "").toStartWith("ACC-CQ04-CI-");

		// all staged files confined within the disposable staging dir
		const staged = o.candidate?.stagedFiles ?? [];
		expect(staged.length).toBeGreaterThanOrEqual(2);
		for (const f of staged) expect(f.startsWith(outDir)).toBe(true);

		// candidate index: prior acceptance superseded, OTHER entry untouched
		const idx = JSON.parse(readFileSync(join(outDir, "accepted-receipts.index.candidate.json"), "utf8")) as {
			entries: Array<{ acceptanceId: string; subjectId: string }>;
		};
		expect(idx.entries.some((e) => e.acceptanceId === fx.priorEntry.acceptanceId)).toBe(false);
		expect(idx.entries.some((e) => e.acceptanceId === fx.otherEntry.acceptanceId)).toBe(true);
		expect(idx.entries.some((e) => e.acceptanceId.startsWith("ACC-CQ04-CI-"))).toBe(true);

		// no write to the superseded prior receipt path and no sealed ACT root touched
		expect(staged.some((f) => f.endsWith("old-acceptance.json"))).toBe(false);
		expect(staged.some((f) => f.includes(".factory/evidence/"))).toBe(false);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

test("CI08 candidate sink refuses escaping destinations and confines basenames", () => {
	const outDir = tmpOutDir();
	try {
		const sink = createCiCandidateSink(outDir);
		// tracked accepted index redirects to a candidate basename inside staging
		sink.writeFile(ACCEPTED_RECEIPT_INDEX_PATH, "{}");
		expect(sink.candidateIndexPhysicalPath).toBe(join(outDir, "accepted-receipts.index.candidate.json"));
		expect(existsSync(join(outDir, "accepted-receipts.index.candidate.json"))).toBe(true);

		// a path-traversal-shaped repo path is reduced to its basename inside staging
		sink.writeFile("../../escape/receipt.json", "receipt");
		const staged = sink.stagedFiles();
		expect(staged.every((f) => f.startsWith(outDir))).toBe(true);
		expect(staged.some((f) => f === join(outDir, "receipt.json"))).toBe(true);
		expect(existsSync(join(outDir, "receipt.json"))).toBe(true);

		// an empty basename is refused (no ambiguous/escaping destination)
		expect(() => sink.writeFile("", "x")).toThrow();
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------
// CI09 — scope boundary: mandatory existence/identity, no auto-enrollment
// ---------------------------------------------------------------------------

test("CI09 mandatory scope exists in real registrations; no auto-enrollment; conservation control visible", () => {
	const real = buildRegistrations();
	const resolved = resolveMandatoryPolicy(real);
	expect(resolved.ok).toBe(true);
	expect(resolved.subjectId).toBe(CI_MANDATORY_SUBJECT_ID);
	expect(resolved.scope).toBe(CI_MANDATORY_QUALIFICATION_SCOPE);

	// a newly discovered subject is NOT auto-enrolled as mandatory
	const withNew = resolveMandatoryPolicy([...real, ciRegistration("vtk-kernel.brand-new-kernel")]);
	expect(withNew.ok).toBe(true);
	expect(withNew.subjectId).toBe(CI_MANDATORY_SUBJECT_ID);

	// report-only roster keeps the whole discovered roster visible; it never alters
	// the mandatory verdict. CQ-06 C4-C2: `editor-auto-approval` is now an EXPLICIT
	// MANDATORY member, so the stale historical non-gating conservation-control
	// label is suppressed for it (it can never read as an exemption).
	const fx = ciCurrent();
	const regs = [
		fx.registration,
		ciRegistration(CI_CONSERVATION_CONTROL_SUBJECT_ID, "synth/editor-receipt.json"),
	];
	const snap = new CiSnapshot(fx.files, { subjects: { [COMMIT]: { tree: TREE, files: { ...fx.files } } } });
	const report = evaluateStatus(snap, { observer: SUPPRESSED_OBSERVER, registrations: regs });
	const roster = buildReportOnlyRoster(report, regs);
	const control = roster.find((r) => r.subjectId === CI_CONSERVATION_CONTROL_SUBJECT_ID);
	expect(CI_CONSERVATION_CONTROL_SUBJECT_ID).toBe(VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID);
	expect(control?.conservationControl).toBe(false);
	expect(roster.some((r) => r.subjectId === SUBJECT)).toBe(true);
});

// ---------------------------------------------------------------------------
// CI10 — trust/permissions and workflow contract
// ---------------------------------------------------------------------------

test("CI10 workflow contract: least privilege, trusted candidate context, bounded, no commit/push", () => {
	const workflowPath = fileURLToPath(
		new URL("../../../.github/workflows/vtk-qualification-freshness.yml", import.meta.url),
	);
	const raw = readFileSync(workflowPath, "utf8");
	const wf = parseYaml(raw) as {
		on: Record<string, unknown>;
		permissions: Record<string, string>;
		jobs: Record<
			string,
			{
				if?: string;
				"timeout-minutes"?: number;
				steps: Array<{ uses?: string; run?: string; with?: Record<string, unknown> }>;
			}
		>;
	};

	// triggers: push + pull_request + workflow_dispatch, no narrow path filter
	expect(Object.keys(wf.on)).toEqual(expect.arrayContaining(["pull_request", "push", "workflow_dispatch"]));
	expect((wf.on.pull_request as { paths?: unknown })?.paths).toBeUndefined();
	const pushTrig = wf.on.push as { branches?: string[]; paths?: unknown };
	expect(pushTrig.branches).toEqual(["main"]);
	expect(pushTrig.paths).toBeUndefined();

	// least privilege: top-level contents read only; NO job but the dedicated
	// CQ-06 publication job may hold write, and no secret is referenced.
	expect(wf.permissions).toEqual({ contents: "read" });
	expect(raw).not.toMatch(/\bsecrets\./);
	const jobsWithPermissions = Object.entries(wf.jobs).filter(
		([, j]) => (j as { permissions?: Record<string, string> }).permissions !== undefined,
	);
	expect(jobsWithPermissions.map(([name]) => name)).toEqual(["qualification-enrolled-publication"]);
	expect((jobsWithPermissions[0]?.[1] as { permissions?: Record<string, string> }).permissions).toEqual({
		contents: "write",
	});
	// no broader write scopes anywhere (no package, id-token, actions write)
	expect(raw).not.toMatch(/(packages|id-token|actions|pull-requests|deployments|checks):\s*write/);

	// both jobs bounded by finite timeouts
	for (const job of Object.values(wf.jobs)) {
		expect(typeof job["timeout-minutes"]).toBe("number");
		expect(job["timeout-minutes"] as number).toBeGreaterThan(0);
		expect(job["timeout-minutes"] as number).toBeLessThanOrEqual(60);
	}

	// full history checked out (provenance), no commit/push/merge in any run step
	const allSteps = Object.values(wf.jobs).flatMap((j) => j.steps);
	const allRun = allSteps.map((s) => s.run ?? "").join("\n");
	expect(allRun).not.toMatch(/git\s+push/);
	expect(allRun).not.toMatch(/git\s+commit/);
	expect(allRun).not.toMatch(/git\s+merge/);
	const checkouts = allSteps.filter((s) => (s.uses ?? "").startsWith("actions/checkout"));
	expect(checkouts.length).toBeGreaterThan(0);
	for (const c of checkouts) expect(c.with?.["fetch-depth"]).toBe(0);

	// candidate job runs ONLY in trusted eligible context (push main / dispatch main)
	const cand = wf.jobs["qualification-candidate"];
	expect(cand).toBeDefined();
	expect(cand?.if ?? "").toContain("refs/heads/main");
	expect(cand?.if ?? "").toContain("github.event_name == 'push'");
	expect(cand?.if ?? "").toContain("workflow_dispatch");
	// candidate mode bounded to the single mandatory subject (no arbitrary selector)
	const candRun = (cand?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(candRun).toContain("--mode prepare-candidate");
	expect(candRun).not.toMatch(/--kernel/);
});

// ---------------------------------------------------------------------------
// CI11 — newly committed valid successor / repeat check
// ---------------------------------------------------------------------------

test("CI11 committed successor is CURRENT with zero repeat invocations; candidate-only stays not CURRENT", () => {
	// (a) build a COMMITTED successor: stale state + accepted index entry pointing
	//     at a genuine complete successor receipt bound to COMMIT/TREE.
	const committed = ciBaseFiles();
	const files: Record<string, string> = { ...committed, "synth/prod.ts": "prod-bytes-CHANGED" };
	const successorReceipt = ciReceiptJson(files);
	const successorPath = "synth/accepted/successor-accepted.json";
	files[successorPath] = successorReceipt;
	const requiredPaths = ciRequiredInputs().map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(files[p] as string);
	const fingerprint = inputClosureFingerprint(recorded, requiredPaths);
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify({
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: [
			{
				acceptanceId: "ACC-CQ04-CI-COMMITTED0001",
				subjectId: SUBJECT,
				qualificationScope: CI_MANDATORY_QUALIFICATION_SCOPE,
				requestedScope: CI_MANDATORY_QUALIFICATION_SCOPE,
				receiptPath: successorPath,
				receiptSha256: sha256Hex(successorReceipt),
				requiredScopes: ["BASE_PROOF_QUALIFICATION"],
				inputFingerprint: fingerprint,
				acceptanceState: "ACCEPTED",
				acceptedByAct: "CI-QUALIFICATION-RUN:github-actions:1001:attempt:1",
				qualifiedSubjectCommit: COMMIT,
				qualifiedSubjectTree: TREE,
			},
		],
	});
	const registration = ciRegistration();
	const snap = new CiSnapshot(files, {
		subjects: {
			[OLD_COMMIT]: { tree: OLD_TREE, files: { ...committed } },
			[COMMIT]: { tree: TREE, files: { ...files } },
		},
	});
	const report = evaluateStatus(snap, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	expect(ciSubject(report).applicability.status).toBe("CURRENT");

	// repeat check: the two-family cohort refuses the renewal-only membership (no
	// single-subject green) with ZERO proof invocations; the renewal member itself
	// is CURRENT via the committed successor (0 invocations, no runner).
	const h = ciCli({ snapshot: snap, registrations: [registration] });
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.cohort?.members[0]?.status).toBe("CURRENT");
	expect(h.calls.length).toBe(0);
	// repeat prepare-candidate is REUSE, zero invocations
	const h2 = ciCli({ snapshot: snap, registrations: [registration] });
	const code2 = runCiCli(["--mode", "prepare-candidate"], h2.io);
	expect(code2).toBe(SELECTIVE_EXIT_OK);
	expect(h2.outcome().stage).toBe("REUSE_CURRENT");
	expect(h2.calls.length).toBe(0);

	// (b) candidate-only fixture (no committed index entry) remains NOT CURRENT
	const staleOnly = ciStale();
	expect(ciSubject(staleOnly.report).applicability.status).not.toBe("CURRENT");
	const h3 = ciCli({ snapshot: staleOnly.snapshot, registrations: [staleOnly.registration] });
	const code3 = runCiCli(["--mode", "check"], h3.io);
	expect(code3).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(h3.outcome().freshness.verdict).toBe("FAIL");
});

// ===========================================================================
// CQ-06 C2-C2-C3 — two-family mandatory cohort REQUIRED-check discriminators.
//
// These exercise the ACTUAL required-check boundary (`--mode check`, no
// `--subject`) through `runCiCli`. Snapshots are the REAL committed HEAD
// snapshot layered with in-memory overrides; synthetic fixtures are not genuine
// proof evidence. The bounded-cohort guard runs on real read/list snapshot data.
// ===========================================================================

const COHORT_REPO_ROOT = resolve(import.meta.dir, "../../..");
const cohortBase = new GitSnapshot(COHORT_REPO_ROOT, "HEAD");
const cohortRegs = buildRegistrations();

function cohortIndexWithout(remove: readonly string[]) {
	const text = cohortBase.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) throw new Error("accepted index absent at HEAD");
	const parsed = JSON.parse(text) as { schema: string; entries: Array<{ subjectId?: unknown }> };
	const kept = parsed.entries.filter((e) => !remove.includes(String(e.subjectId)));
	return { replaceText: `${JSON.stringify({ schema: parsed.schema, entries: kept }, null, 2)}\n` };
}

function cohortCli(snapshot: Snapshot, registrations: readonly Registration[] = cohortRegs) {
	return ciCli({ snapshot, registrations, shallow: false });
}

/**
 * Transitive declarative dependents of a cohort member among the cohort
 * registrations. Used to scope the "unaffected members" assertion: removing a
 * member's accepted-index row legitimately cascades to any member that DECLARES
 * a dependency on it (e.g. VTK-07 multi-target-aggregation -> VTK-04
 * editor-auto-approval). This preserves the negative assertion (the cohort still
 * refuses and the removed member is not CURRENT) without pretending an actually
 * dependent member is unaffected.
 */
function cohortDependentsOf(subjectId: string): Set<string> {
	const dependents = new Set<string>();
	let changed = true;
	while (changed) {
		changed = false;
		for (const r of cohortRegs) {
			if (r.subjectId === subjectId || dependents.has(r.subjectId)) continue;
			const deps = r.dependencies ?? [];
			if (deps.includes(subjectId) || deps.some((d) => dependents.has(d))) {
				dependents.add(r.subjectId);
				changed = true;
			}
		}
	}
	return dependents;
}

test("COHORT-01 GREEN: exact members CURRENT + guard PASS -> aggregate PASS, exit 0, REUSE_CURRENT, 0 invocations/publications", () => {
	const h = cohortCli(cohortBase);
	const code = runCiCli(["--mode", "check", "--ref", "HEAD"], h.io);
	const o = h.outcome();
	expect(code).toBe(SELECTIVE_EXIT_OK);
	expect(o.stage).toBe("REUSE_CURRENT");
	expect(o.exit).toBe(SELECTIVE_EXIT_OK);
	expect(o.freshness.verdict).toBe("PASS");
	expect(o.cohort?.kind).toBe("REQUIRED_MANDATORY_COHORT");
	expect(o.cohort?.denominator).toBe(11);
	expect(o.cohort?.members.length).toBe(CI_MANDATORY_COHORT_POLICY.length);
	expect(o.cohort?.members.map((m) => m.subjectId)).toEqual([
		CI_MANDATORY_SUBJECT_ID,
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
		SDT02_SUBJECT_ID,
		VTK03_CLASSIFICATION_SUBJECT_ID,
		VTK03_DECISION_SUBJECT_ID,
		VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
		VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID,
		VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID,
		VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID,
		VTK10_CANONICAL_SUBJECT_ID,
	]);
	expect(o.cohort?.members.every((m) => m.status === "CURRENT" && m.resolved)).toBe(true);
	expect(o.cohort?.members.every((m) => (m.acceptanceId ?? "").startsWith("ACC-CQ03-"))).toBe(true);
	// the guard PASSES on the bounded cohort while the full census stays RED with
	// classified pending out-of-cohort families (never a fatal census)
	expect(o.cohort?.guard.ok).toBe(true);
	expect(o.cohort?.guard.gaps).toEqual([]);
	expect(o.cohort?.guard.fullCensusOk).toBe(false);
	expect(o.cohort?.guard.pendingOutOfCohortTypes).toContain("CQ_ENROLLMENT_MISSING");
	expect(o.cohort?.proofInvocations).toBe(0);
	expect(o.cohort?.publicationCount).toBe(0);
	expect(h.calls.length).toBe(0);
	expect(o.committedAcceptance).toBe(false);
}, 120_000);

test("COHORT-02 RED discriminator: old single-renewal projection would PASS while the two-family cohort refuses (no single-subject green)", () => {
	// Remove ONLY the ESPC accepted-index entry in memory: renewal stays CURRENT.
	const snap = new FixtureSnapshot(cohortBase, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([ESPC02_SUBJECT_ID]),
	});
	const report = evaluateStatus(snap, { observer: SUPPRESSED_OBSERVER, registrations: cohortRegs });
	// OLD single-subject projection: renewal-only CURRENT would have passed.
	const legacy = evaluateCiFreshness({
		report,
		resolution: resolveMandatoryPolicy(cohortRegs),
		shallow: false,
	});
	expect(legacy.verdict).toBe("PASS");
	// NEW required check: renewal CURRENT + ESPC failure is REFUSED.
	const h = cohortCli(snap);
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	expect(o.stage).toBe("FAILED");
	expect(o.exit).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.cohort?.members[0]?.subjectId).toBe(CI_MANDATORY_SUBJECT_ID);
	expect(o.cohort?.members[0]?.status).toBe("CURRENT");
	expect(o.cohort?.members[1]?.subjectId).toBe(ESPC02_SUBJECT_ID);
	expect(o.cohort?.members[1]?.status).toBe("UNKNOWN");
	expect(h.calls.length).toBe(0);
});


test("COHORT-03 refusals: converse (ESPC CURRENT + renewal UNKNOWN) and both non-CURRENT are refused", () => {
	const converse = new FixtureSnapshot(cohortBase, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([CI_MANDATORY_SUBJECT_ID]),
	});
	const h = cohortCli(converse);
	expect(runCiCli(["--mode", "check"], h.io)).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	expect(h.outcome().cohort?.members[0]?.status).toBe("UNKNOWN");
	expect(h.outcome().cohort?.members[1]?.status).toBe("CURRENT");

	const both = new FixtureSnapshot(cohortBase, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([CI_MANDATORY_SUBJECT_ID, ESPC02_SUBJECT_ID]),
	});
	const h2 = cohortCli(both);
	expect(runCiCli(["--mode", "check"], h2.io)).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	// CQ-06 C4-C2: renewal + ESPC UNKNOWN while the SDT-05, SDT-02, both VTK-03 and
	// the three newly enrolled VTK-04/VTK-06 members stay CURRENT — the 9-member
	// cohort still refuses (no partial green).
	expect(h2.outcome().cohort?.members.map((m) => m.status)).toEqual([
		"UNKNOWN",
		"UNKNOWN",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
	]);
}, 120_000);

test("COHORT-04 policy refusals: missing/duplicate member registration, wrong scope, unsupported route -> BLOCKED non-zero", () => {
	const espcReg = cohortRegs.find((r) => r.subjectId === ESPC02_SUBJECT_ID) as Registration;
	const cases: Array<{ label: string; regs: readonly Registration[] }> = [
		{
			label: "CI_COHORT_REGISTRATION_MISSING",
			regs: cohortRegs.filter((r) => r.subjectId !== ESPC02_SUBJECT_ID),
		},
		{ label: "CI_COHORT_REGISTRATION_AMBIGUOUS", regs: [...cohortRegs, espcReg] },
		{
			label: "CI_COHORT_SCOPE_CHANGED",
			regs: cohortRegs.map((r) =>
				r.subjectId === ESPC02_SUBJECT_ID ? { ...r, declaredScope: "WRONG_SCOPE" } : r,
			),
		},
		{
			label: "CI_COHORT_ROUTE_UNSUPPORTED",
			regs: cohortRegs.map((r) => (r.subjectId === ESPC02_SUBJECT_ID ? { ...r, binding: null } : r)),
		},
	];
	for (const c of cases) {
		const h = cohortCli(cohortBase, c.regs);
		const code = runCiCli(["--mode", "check"], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(o.stage).toBe("BLOCKED");
		expect(o.cohort?.resolved).toBe(false);
		expect(o.reasonCodes).toContain(c.label);
		expect(h.calls.length).toBe(0);
	}
}, 120_000);


// ===========================================================================
// CQ-06 C3-C2 — focused SDT-05 member discriminators for the 3-member cohort.
// Synthetic in-memory controls layered on the REAL committed snapshot.
// ===========================================================================

test("COHORT-09 SDT-05 missing accepted-index entry refuses the mandatory cohort", () => {
	// Remove ONLY the SDT-05 accepted-index entry: renewal + ESPC stay CURRENT.
	const snap = new FixtureSnapshot(cohortBase, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([SDT05_SUBJECT_ID]),
	});
	const h = cohortCli(snap);
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).not.toBe(SELECTIVE_EXIT_OK);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.cohort?.denominator).toBe(11);
	expect(o.cohort?.members.map((m) => m.subjectId)).toEqual([
		CI_MANDATORY_SUBJECT_ID,
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
		SDT02_SUBJECT_ID,
		VTK03_CLASSIFICATION_SUBJECT_ID,
		VTK03_DECISION_SUBJECT_ID,
		VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
		VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID,
		VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID,
		VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID,
		VTK10_CANONICAL_SUBJECT_ID,
	]);
	expect(o.cohort?.members.map((m) => m.status)).toEqual([
		"CURRENT",
		"CURRENT",
		"UNKNOWN",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
		"CURRENT",
	]);
	expect(o.cohort?.members[2]?.reasons.map((r) => r.code)).toContain("CI_COHORT_NOT_CURRENT");
	expect(h.calls.length).toBe(0);
}, 120_000);

test("COHORT-10 SDT-05 source drift refuses the mandatory cohort (member STALE, no reuse)", () => {
	// Change a recorded SDT-05 required input in memory only: drift -> STALE.
	const snap = new FixtureSnapshot(cohortBase, {
		"apps/vscode/src/sdk/exact-content-search.ts": {
			transformText: (t) => `${t}\n// ACT-CLINEMM-CQ-06-C3-C2 synthetic drift control\n`,
		},
	});
	const h = cohortCli(snap);
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).not.toBe(SELECTIVE_EXIT_OK);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.cohort?.members[2]?.subjectId).toBe(SDT05_SUBJECT_ID);
	expect(o.cohort?.members[2]?.status).toBe("STALE");
	expect(h.calls.length).toBe(0);
}, 120_000);

test("COHORT-11 SDT-05 policy refusals: missing/duplicate registration, wrong scope, unsupported route -> BLOCKED", () => {
	const sdtReg = cohortRegs.find((r) => r.subjectId === SDT05_SUBJECT_ID) as Registration;
	const cases: Array<{ label: string; regs: readonly Registration[] }> = [
		{
			label: "CI_COHORT_REGISTRATION_MISSING",
			regs: cohortRegs.filter((r) => r.subjectId !== SDT05_SUBJECT_ID),
		},
		{ label: "CI_COHORT_REGISTRATION_AMBIGUOUS", regs: [...cohortRegs, sdtReg] },
		{
			label: "CI_COHORT_SCOPE_CHANGED",
			regs: cohortRegs.map((r) =>
				r.subjectId === SDT05_SUBJECT_ID ? { ...r, declaredScope: "WRONG_SCOPE" } : r,
			),
		},
		{
			label: "CI_COHORT_ROUTE_UNSUPPORTED",
			regs: cohortRegs.map((r) => (r.subjectId === SDT05_SUBJECT_ID ? { ...r, binding: null } : r)),
		},
	];
	for (const c of cases) {
		const h = cohortCli(cohortBase, c.regs);
		const code = runCiCli(["--mode", "check"], h.io);
		const o = h.outcome();
		expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
		expect(o.stage).toBe("BLOCKED");
		expect(o.cohort?.resolved).toBe(false);
		expect(o.reasonCodes).toContain(c.label);
		expect(h.calls.length).toBe(0);
	}
}, 120_000);


test("COHORT-05 guard is load-bearing: an unobservable census fails closed even with CURRENT observations", () => {
	// A snapshot that can read values but CANNOT list the tracked proof population.
	class CensusBlindSnapshot implements Snapshot {
		readonly ref = cohortBase.ref;
		readonly commit = cohortBase.commit;
		readonly tree = cohortBase.tree;
		read = (p: string) => cohortBase.read(p);
		readText = (p: string) => cohortBase.readText(p);
		subjectProvenance = (c: string) => cohortBase.subjectProvenance(c);
		subSnapshot = (c: string) => cohortBase.subSnapshot(c);
	}
	const blind = new CensusBlindSnapshot();
	// the observations are still CURRENT — the guard, not the observations, refuses
	const report = evaluateStatus(blind, { observer: SUPPRESSED_OBSERVER, registrations: cohortRegs });
	const memberStatuses = report.subjects
		.filter(
			(s) =>
				s.subjectId === CI_MANDATORY_SUBJECT_ID ||
				s.subjectId === ESPC02_SUBJECT_ID ||
				s.subjectId === SDT05_SUBJECT_ID,
		)
		.map((s) => s.applicability.status);
	expect(memberStatuses).toEqual(["CURRENT", "CURRENT", "CURRENT"]);

	const h = cohortCli(blind);
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.cohort?.guard.ok).toBe(false);
	expect(o.cohort?.guard.gaps.map((g) => g.code)).toContain("COHORT_CENSUS_FATAL");
	expect(o.reasonCodes).toContain("CI_COHORT_GUARD_FAILED");
	expect(h.calls.length).toBe(0);
}, 120_000);

test("COHORT-06 shallow history fails closed (no aggregate PASS)", () => {
	const h = ciCli({ snapshot: cohortBase, registrations: cohortRegs, shallow: true });
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(code).toBe(SELECTIVE_EXIT_QUALIFICATION_FAILURE);
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.reasonCodes).toContain("CI_SHALLOW_HISTORY_INCOMPLETE");
	expect(h.calls.length).toBe(0);
}, 120_000);

test("COHORT-07 the required check never invokes a runner and writes nothing", () => {
	const outDir = tmpOutDir();
	try {
		let invoked = false;
		const h = ciCli({
			snapshot: cohortBase,
			registrations: cohortRegs,
			candidateOutDir: outDir,
			runner: () => {
				invoked = true;
				throw new Error("runner must not be invoked by the required check");
			},
		});
		const code = runCiCli(["--mode", "check", "--ref", "HEAD", "--candidate-out", outDir], h.io);
		expect(code).toBe(SELECTIVE_EXIT_OK);
		expect(invoked).toBe(false);
		expect(h.calls.length).toBe(0);
		expect(existsSync(join(outDir, "accepted-receipts.index.candidate.json"))).toBe(false);
		expect(h.outcome().cohort?.proofInvocations).toBe(0);
		expect(h.outcome().cohort?.publicationCount).toBe(0);
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
}, 120_000);

test("COHORT-08 the top-level verdict/exit reflect the aggregate cohort, not the renewal singleton", () => {
	// renewal CURRENT + ESPC UNKNOWN: the legacy renewal projection is PASS, but the
	// aggregate top-level verdict/exit MUST be the cohort's FAIL/non-zero.
	const snap = new FixtureSnapshot(cohortBase, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([ESPC02_SUBJECT_ID]),
	});
	const h = cohortCli(snap);
	const code = runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	const report = evaluateStatus(snap, { observer: SUPPRESSED_OBSERVER, registrations: cohortRegs });
	const legacy = evaluateCiFreshness({
		report,
		resolution: resolveMandatoryPolicy(cohortRegs),
		shallow: false,
	});
	expect(legacy.verdict).toBe("PASS");
	expect(o.freshness.verdict).toBe("FAIL");
	expect(o.exit).not.toBe(SELECTIVE_EXIT_OK);
	expect(code).not.toBe(SELECTIVE_EXIT_OK);
}, 120_000);


// ---------------------------------------------------------------------------
// CQ-06 C2-C2-C3 — the ACTUAL required CI job runs the no-selector aggregate
// command and propagates its exit; a report-only check would be insufficient.
// ---------------------------------------------------------------------------

test("WORKFLOW-01 the required qualification-freshness job runs the no-selector aggregate check and propagates exit", () => {
	const workflowPath = fileURLToPath(
		new URL("../../../.github/workflows/vtk-qualification-freshness.yml", import.meta.url),
	);
	const raw = readFileSync(workflowPath, "utf8");
	const wf = parseYaml(raw) as {
		jobs: Record<
			string,
			{ name?: string; steps: Array<{ name?: string; run?: string; "continue-on-error"?: unknown }> }
		>;
	};
	const job = wf.jobs["qualification-freshness"];
	expect(job).toBeDefined();
	// legacy display context intentionally preserved (possible required check name)
	expect(job?.name).toBe("Required qualification freshness (vtk-kernel.renewal-budget)");

	const steps = job?.steps ?? [];
	const checkSteps = steps.filter((s) => (s.run ?? "").includes("ci-qualification.ts"));
	expect(checkSteps.length).toBe(1);
	const run = checkSteps[0]?.run ?? "";
	// the actual required command: --mode check with NO --subject selector
	expect(run).toContain("--mode check");
	expect(run).not.toMatch(/--subject/);
	expect(run).toContain("--ref HEAD");
	// exit is propagated: no step-level continue-on-error and no ignored exit
	expect(steps.every((s) => s["continue-on-error"] === undefined)).toBe(true);
	expect(run).not.toMatch(/\|\|\s*true/);
	expect(raw).not.toMatch(/continue-on-error:\s*true/);
});


// ============================================================================
// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — FOUR-FAMILY MANDATORY COHORT POLICY.
// The fourth member (SDT-02) was appended ONLY after its committed accepted
// CURRENT existed; every prior member and scope is conserved and nothing is
// auto-enrolled. A selected subset never stands in for all four.
// ============================================================================

test("COHORT-12 the policy is exactly eleven subjects with the conserved prior nine and the imported VTK-04/VTK-06/VTK-07/VTK-10 identities", () => {
	expect(CI_MANDATORY_COHORT_POLICY.length).toBe(11);
	expect(CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId)).toEqual([
		CI_MANDATORY_SUBJECT_ID,
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
		SDT02_SUBJECT_ID,
		VTK03_CLASSIFICATION_SUBJECT_ID,
		VTK03_DECISION_SUBJECT_ID,
		VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
		VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID,
		VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID,
		VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID,
		VTK10_CANONICAL_SUBJECT_ID,
	]);
	// The fourth scope is the incumbent registry identity, never a literal copy.
	expect(CI_MANDATORY_COHORT_POLICY[3]?.scope).toBe(SDT02_CANONICAL_SCOPE);
	// The two VTK-03 scopes are distinct incumbent identities on one shared
	// family/overlay — each member carries its own declared scope.
	expect(CI_MANDATORY_COHORT_POLICY[4]?.scope).toBe(VTK03_CLASSIFICATION_CANONICAL_SCOPE);
	expect(CI_MANDATORY_COHORT_POLICY[5]?.scope).toBe(VTK03_DECISION_CANONICAL_SCOPE);
	expect(VTK03_CLASSIFICATION_CANONICAL_SCOPE).not.toBe(VTK03_DECISION_CANONICAL_SCOPE);
	// CQ-06 C4-C2 — VTK-04 is ONE scope; VTK-06 is TWO distinct scopes over the
	// SAME overlay/harness. Every identity is the incumbent KERNELS-derived pair.
	expect(CI_MANDATORY_COHORT_POLICY[6]?.scope).toBe(VTK04_EDITOR_AUTO_APPROVAL_CANONICAL_SCOPE);
	expect(CI_MANDATORY_COHORT_POLICY[7]?.scope).toBe(VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE);
	expect(CI_MANDATORY_COHORT_POLICY[8]?.scope).toBe(VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE);
	// ACT-CLINEMM-CQ-06-C4-C3-C3 — the appended VTK-07 and VTK-10 identities are the
	// incumbent registry subject/scope pair constants.
	expect(CI_MANDATORY_COHORT_POLICY[9]?.scope).toBe(VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE);
	expect(CI_MANDATORY_COHORT_POLICY[10]?.scope).toBe(VTK10_CANONICAL_SCOPE);
	expect(VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE).not.toBe(VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE);
	expect(VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID).not.toBe(VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID);
	// No duplicate / malformed member.
	const ids = CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId);
	expect(new Set(ids).size).toBe(ids.length);
	expect(CI_MANDATORY_COHORT_POLICY.every((m) => typeof m.scope === "string" && m.scope.length > 0)).toBe(true);
	// The resolved cohort reports the same denominator and the policy version.
	const h = cohortCli(cohortBase);
	runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	expect(o.cohort?.denominator).toBe(11);
	expect(o.cohort?.members.length).toBe(11);
	expect(o.cohort?.resolved).toBe(true);
	expect(o.cohort?.policyVersion).toBe(CI_MANDATORY_COHORT_POLICY_VERSION);
	expect(CI_MANDATORY_COHORT_POLICY_VERSION).toBe("cq06-eleven-subject-mandatory-cohort-v1");
}, 120_000);

test("COHORT-13 the FOURTH member is load-bearing: missing / unsupported / STALE / non-CURRENT / unreadable refuses the cohort", () => {
	// 1. accepted-index entry removed -> the fourth member is UNKNOWN.
	const missing = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([SDT02_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], missing.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oMissing = missing.outcome();
	expect(oMissing.freshness.verdict).toBe("FAIL");
	expect(oMissing.cohort?.members[3]?.subjectId).toBe(SDT02_SUBJECT_ID);
	expect(oMissing.cohort?.members[3]?.status).toBe("UNKNOWN");
	expect(missing.calls.length).toBe(0);

	// 2. registration removed -> policy cannot resolve the fourth member.
	const sdt02Reg = cohortRegs.find((r) => r.subjectId === SDT02_SUBJECT_ID) as Registration;
	expect(sdt02Reg).toBeDefined();
	const noReg = cohortCli(cohortBase, cohortRegs.filter((r) => r.subjectId !== SDT02_SUBJECT_ID));
	expect(runCiCli(["--mode", "check"], noReg.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(noReg.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_MISSING");

	// 3. duplicated / ambiguous fourth registration -> BLOCKED.
	const dup = cohortCli(cohortBase, [...cohortRegs, sdt02Reg]);
	expect(runCiCli(["--mode", "check"], dup.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(dup.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_AMBIGUOUS");

	// 4. wrong declared scope for the fourth member -> BLOCKED.
	const wrongScope = cohortCli(
		cohortBase,
		cohortRegs.map((r) => (r.subjectId === SDT02_SUBJECT_ID ? { ...r, declaredScope: "WRONG_SCOPE" } : r)),
	);
	expect(runCiCli(["--mode", "check"], wrongScope.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(wrongScope.outcome().reasonCodes).toContain("CI_COHORT_SCOPE_CHANGED");

	// 5. unsupported route for the fourth member -> BLOCKED.
	const unsupported = cohortCli(
		cohortBase,
		cohortRegs.map((r) => (r.subjectId === SDT02_SUBJECT_ID ? { ...r, binding: null } : r)),
	);
	expect(runCiCli(["--mode", "check"], unsupported.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(unsupported.outcome().reasonCodes).toContain("CI_COHORT_ROUTE_UNSUPPORTED");

	// 6. genuine source drift on a recorded SDT-02 input -> fourth member STALE.
	// (The drift target is a real SDT-02 required-input roster member; a
	// never-tracked path would be a no-op control.)
	const drifted = cohortCli(
		new FixtureSnapshot(cohortBase, {
			"apps/vscode/src/sdk/native-document-formatter.ts": {
				transformText: (t) => `${t}\n// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 synthetic drift control\n`,
			},
		}),
	);
	const codeDrift = runCiCli(["--mode", "check"], drifted.io);
	const oDrift = drifted.outcome();
	expect(codeDrift).not.toBe(SELECTIVE_EXIT_OK);
	expect(oDrift.cohort?.members[3]?.subjectId).toBe(SDT02_SUBJECT_ID);
	expect(oDrift.cohort?.members[3]?.status).toBe("STALE");
	expect(drifted.calls.length).toBe(0);
}, 120_000);

test("COHORT-14 a PRIOR member non-CURRENT still fails, and a selected subset never stands in for all six", () => {
	// Prior member still load-bearing: remove ONLY the ESPC entry.
	const prior = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([ESPC02_SUBJECT_ID]),
		}),
	);
	const codePrior = runCiCli(["--mode", "check"], prior.io);
	const oPrior = prior.outcome();
	expect(codePrior).not.toBe(SELECTIVE_EXIT_OK);
	expect(oPrior.cohort?.members[1]?.subjectId).toBe(ESPC02_SUBJECT_ID);
	expect(oPrior.cohort?.members[1]?.status).toBe("UNKNOWN");

	// A --subject subset selection can never produce the aggregate cohort green:
	// the required check is the whole six-member cohort.
	const subset = cohortCli(cohortBase);
	const codeSubset = runCiCli(["--mode", "check", "--subject", SDT02_SUBJECT_ID], subset.io);
	const oSubset = subset.outcome();
	// Either the selector is rejected or the outcome carries no six-member PASS.
	if (codeSubset === SELECTIVE_EXIT_OK) {
		expect(oSubset.cohort?.denominator).toBe(6);
		expect(oSubset.cohort?.members.length).toBe(6);
	} else {
		expect(oSubset.freshness.verdict).not.toBe("PASS");
	}
	expect(subset.calls.length).toBe(0);
}, 120_000);

// ============================================================================
// ACT-CLINEMM-CQ-06-C4-C1 — VTK-03 DUAL-SCOPE MANDATORY MEMBERSHIP.
// Both VTK-03 scopes were enrolled ONLY after their committed accepted CURRENT
// existed. They share one overlay/family and the canonical `harness_vtk03.dfy`,
// so the shared support is legitimate — but a single VTK-03 receipt never stands
// in for both scopes, and neither member is auto-enrolled.
// ============================================================================

test("COHORT-15 the VTK-03 classification member is load-bearing: absent / STALE / missing / duplicate / wrong-scope / unsupported refuses the cohort", () => {
	// 1. accepted-index entry removed -> classification member UNKNOWN (FAIL).
	const missingEntry = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK03_CLASSIFICATION_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], missingEntry.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oMissingEntry = missingEntry.outcome();
	expect(oMissingEntry.freshness.verdict).toBe("FAIL");
	expect(oMissingEntry.cohort?.members[4]?.subjectId).toBe(VTK03_CLASSIFICATION_SUBJECT_ID);
	expect(oMissingEntry.cohort?.members[4]?.status).toBe("UNKNOWN");
	// The OTHER VTK-03 scope stays CURRENT (a shared family does not co-fail).
	expect(oMissingEntry.cohort?.members[5]?.subjectId).toBe(VTK03_DECISION_SUBJECT_ID);
	expect(oMissingEntry.cohort?.members[5]?.status).toBe("CURRENT");
	expect(missingEntry.calls.length).toBe(0);

	// 2. registration removed -> policy cannot resolve the member (BLOCKED).
	const noReg = cohortCli(
		cohortBase,
		cohortRegs.filter((r) => r.subjectId !== VTK03_CLASSIFICATION_SUBJECT_ID),
	);
	expect(runCiCli(["--mode", "check"], noReg.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(noReg.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_MISSING");

	// 3. duplicated / ambiguous registration -> BLOCKED.
	const reg = cohortRegs.find((r) => r.subjectId === VTK03_CLASSIFICATION_SUBJECT_ID) as Registration;
	expect(reg).toBeDefined();
	const dup = cohortCli(cohortBase, [...cohortRegs, reg]);
	expect(runCiCli(["--mode", "check"], dup.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(dup.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_AMBIGUOUS");

	// 4. wrong declared scope -> BLOCKED.
	const wrongScope = cohortCli(
		cohortBase,
		cohortRegs.map((r) =>
			r.subjectId === VTK03_CLASSIFICATION_SUBJECT_ID ? { ...r, declaredScope: "WRONG_SCOPE" } : r,
		),
	);
	expect(runCiCli(["--mode", "check"], wrongScope.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(wrongScope.outcome().reasonCodes).toContain("CI_COHORT_SCOPE_CHANGED");

	// 5. unsupported route -> BLOCKED.
	const unsupported = cohortCli(
		cohortBase,
		cohortRegs.map((r) => (r.subjectId === VTK03_CLASSIFICATION_SUBJECT_ID ? { ...r, binding: null } : r)),
	);
	expect(runCiCli(["--mode", "check"], unsupported.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(unsupported.outcome().reasonCodes).toContain("CI_COHORT_ROUTE_UNSUPPORTED");

	// 6. genuine source drift on a recorded shared input -> member STALE.
	const drifted = cohortCli(
		new FixtureSnapshot(cohortBase, {
			"apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts": {
				transformText: (t) => `${t}\n// ACT-CLINEMM-CQ-06-C4-C1 synthetic drift control\n`,
			},
		}),
	);
	const codeDrift = runCiCli(["--mode", "check"], drifted.io);
	const oDrift = drifted.outcome();
	expect(codeDrift).not.toBe(SELECTIVE_EXIT_OK);
	expect(oDrift.cohort?.members[4]?.subjectId).toBe(VTK03_CLASSIFICATION_SUBJECT_ID);
	expect(oDrift.cohort?.members[4]?.status).toBe("STALE");
	expect(drifted.calls.length).toBe(0);
}, 120_000);

test("COHORT-16 the VTK-03 decision member is load-bearing: absent / STALE / missing / duplicate / wrong-scope / unsupported refuses the cohort", () => {
	// 1. accepted-index entry removed -> decision member UNKNOWN (FAIL).
	const missingEntry = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK03_DECISION_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], missingEntry.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oMissingEntry = missingEntry.outcome();
	expect(oMissingEntry.freshness.verdict).toBe("FAIL");
	expect(oMissingEntry.cohort?.members[5]?.subjectId).toBe(VTK03_DECISION_SUBJECT_ID);
	expect(oMissingEntry.cohort?.members[5]?.status).toBe("UNKNOWN");
	expect(oMissingEntry.cohort?.members[4]?.subjectId).toBe(VTK03_CLASSIFICATION_SUBJECT_ID);
	expect(oMissingEntry.cohort?.members[4]?.status).toBe("CURRENT");
	expect(missingEntry.calls.length).toBe(0);

	// 2. registration removed -> BLOCKED.
	const noReg = cohortCli(
		cohortBase,
		cohortRegs.filter((r) => r.subjectId !== VTK03_DECISION_SUBJECT_ID),
	);
	expect(runCiCli(["--mode", "check"], noReg.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(noReg.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_MISSING");

	// 3. duplicated / ambiguous registration -> BLOCKED.
	const reg = cohortRegs.find((r) => r.subjectId === VTK03_DECISION_SUBJECT_ID) as Registration;
	expect(reg).toBeDefined();
	const dup = cohortCli(cohortBase, [...cohortRegs, reg]);
	expect(runCiCli(["--mode", "check"], dup.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(dup.outcome().reasonCodes).toContain("CI_COHORT_REGISTRATION_AMBIGUOUS");

	// 4. wrong declared scope -> BLOCKED.
	const wrongScope = cohortCli(
		cohortBase,
		cohortRegs.map((r) =>
			r.subjectId === VTK03_DECISION_SUBJECT_ID ? { ...r, declaredScope: "WRONG_SCOPE" } : r,
		),
	);
	expect(runCiCli(["--mode", "check"], wrongScope.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(wrongScope.outcome().reasonCodes).toContain("CI_COHORT_SCOPE_CHANGED");

	// 5. unsupported route -> BLOCKED.
	const unsupported = cohortCli(
		cohortBase,
		cohortRegs.map((r) => (r.subjectId === VTK03_DECISION_SUBJECT_ID ? { ...r, binding: null } : r)),
	);
	expect(runCiCli(["--mode", "check"], unsupported.io)).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(unsupported.outcome().reasonCodes).toContain("CI_COHORT_ROUTE_UNSUPPORTED");

	// 6. genuine source drift on a recorded shared input -> member STALE.
	const drifted = cohortCli(
		new FixtureSnapshot(cohortBase, {
			"apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts": {
				transformText: (t) => `${t}\n// ACT-CLINEMM-CQ-06-C4-C1 synthetic drift control\n`,
			},
		}),
	);
	const codeDrift = runCiCli(["--mode", "check"], drifted.io);
	const oDrift = drifted.outcome();
	expect(codeDrift).not.toBe(SELECTIVE_EXIT_OK);
	expect(oDrift.cohort?.members[5]?.subjectId).toBe(VTK03_DECISION_SUBJECT_ID);
	expect(oDrift.cohort?.members[5]?.status).toBe("STALE");
	expect(drifted.calls.length).toBe(0);
}, 120_000);

test("COHORT-17 a single VTK-03 receipt never stands in for both scopes (the shared overlay/harness does not collapse the two members)", () => {
	// Remove ONLY the decision row: classification stays CURRENT; decision UNKNOWN.
	const classificationOnly = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK03_DECISION_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], classificationOnly.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oClassOnly = classificationOnly.outcome();
	expect(oClassOnly.cohort?.members[4]?.status).toBe("CURRENT");
	expect(oClassOnly.cohort?.members[5]?.status).toBe("UNKNOWN");

	// Remove ONLY the classification row: decision stays CURRENT; classification UNKNOWN.
	const decisionOnly = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK03_CLASSIFICATION_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], decisionOnly.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oDecOnly = decisionOnly.outcome();
	expect(oDecOnly.cohort?.members[4]?.status).toBe("UNKNOWN");
	expect(oDecOnly.cohort?.members[5]?.status).toBe("CURRENT");

	// Both VTK-03 rows removed: both UNKNOWN, still a nine-member denominator.
	const bothMissing = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([
				VTK03_CLASSIFICATION_SUBJECT_ID,
				VTK03_DECISION_SUBJECT_ID,
			]),
		}),
	);
	expect(runCiCli(["--mode", "check"], bothMissing.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oBoth = bothMissing.outcome();
	expect(oBoth.cohort?.denominator).toBe(11);
	expect(oBoth.cohort?.members[4]?.status).toBe("UNKNOWN");
	expect(oBoth.cohort?.members[5]?.status).toBe("UNKNOWN");
	// The shared support remains valid — the four prior members stay CURRENT.
	expect(oBoth.cohort?.members.slice(0, 4).every((m) => m.status === "CURRENT")).toBe(true);
	expect(classificationOnly.calls.length).toBe(0);
	expect(decisionOnly.calls.length).toBe(0);
	expect(bothMissing.calls.length).toBe(0);
}, 120_000);

test("COHORT-18 the eleven-member required check stays check-only: 0 invocations, 0 publications, accepted-index bytes conserved", () => {
	const indexBefore = cohortBase.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	const h = cohortCli(cohortBase);
	const code = runCiCli(["--mode", "check", "--ref", "HEAD"], h.io);
	expect(code).toBe(SELECTIVE_EXIT_OK);
	const o = h.outcome();
	expect(o.cohort?.denominator).toBe(11);
	expect(o.cohort?.proofInvocations).toBe(0);
	expect(o.cohort?.publicationCount).toBe(0);
	expect(h.calls.length).toBe(0);
	// The accepted index bytes are not rewritten by a check-only run.
	expect(cohortBase.readText(ACCEPTED_RECEIPT_INDEX_PATH)).toBe(indexBefore);
	// Out-of-cohort classified pending gaps remain pending; the full census stays
	// RED (never excluded to turn the guard green).
	expect(o.cohort?.guard.ok).toBe(true);
	expect(o.cohort?.guard.fullCensusOk).toBe(false);
	expect(o.cohort?.guard.pendingOutOfCohortTypes).toContain("CQ_ENROLLMENT_MISSING");
}, 120_000);

// ============================================================================
// ACT-CLINEMM-CQ-06-C4-C2 — NINE-SUBJECT MANDATORY COHORT POLICY.
// The three new members (VTK-04 editor-auto-approval, VTK-06 receipt-gate and
// observed-subject) were appended ONLY after each committed accepted CURRENT
// existed. Each is load-bearing: its absence/refusal fails the required check.
// ============================================================================

test("COHORT-19 each new member is load-bearing: missing accepted-index entry refuses the eleven-member cohort", () => {
	const cases: Array<{ subjectId: string; memberIndex: number }> = [
		{ subjectId: VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID, memberIndex: 6 },
		{ subjectId: VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID, memberIndex: 7 },
		{ subjectId: VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID, memberIndex: 8 },
		{ subjectId: VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID, memberIndex: 9 },
		{ subjectId: VTK10_CANONICAL_SUBJECT_ID, memberIndex: 10 },
	];
	for (const c of cases) {
		const h = cohortCli(
			new FixtureSnapshot(cohortBase, {
				[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([c.subjectId]),
			}),
		);
		const code = runCiCli(["--mode", "check"], h.io);
		const o = h.outcome();
		expect({ c: c.subjectId, ok: code !== SELECTIVE_EXIT_OK }).toEqual({ c: c.subjectId, ok: true });
		expect(o.freshness.verdict).toBe("FAIL");
		expect(o.cohort?.denominator).toBe(11);
		expect(o.cohort?.members[c.memberIndex]?.subjectId).toBe(c.subjectId);
		expect(o.cohort?.members[c.memberIndex]?.status).not.toBe("CURRENT");
		expect(o.cohort?.members[c.memberIndex]?.reasons.map((r) => r.code)).toContain(
			"CI_COHORT_NOT_CURRENT",
		);
		// every OTHER member is unaffected and stays CURRENT (excluding any declared
		// dependent that legitimately cascades from the removed member)
		const dependents = cohortDependentsOf(c.subjectId);
		expect(
			o.cohort?.members
				.filter((m) => m.subjectId !== c.subjectId && !dependents.has(m.subjectId))
				.every((m) => m.status === "CURRENT"),
		).toBe(true);
		expect(h.calls.length).toBe(0);
	}
}, 120_000);


test("COHORT-20 one VTK-06 receipt never covers both scopes (distinct members, shared harness support counted once)", () => {
	// Remove ONLY the observed-subject row: receipt-gate stays CURRENT.
	const gateOnly = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], gateOnly.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oGate = gateOnly.outcome();
	expect(oGate.cohort?.members[7]?.status).toBe("CURRENT");
	expect(oGate.cohort?.members[8]?.status).toBe("UNKNOWN");

	// Remove ONLY the receipt-gate row: observed-subject stays CURRENT.
	const observedOnly = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], observedOnly.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oObs = observedOnly.outcome();
	expect(oObs.cohort?.members[7]?.status).toBe("UNKNOWN");
	expect(oObs.cohort?.members[8]?.status).toBe("CURRENT");

	// The two members carry DISTINCT acceptance ids and DISTINCT declared scopes
	// over the SAME shared overlay/harness support.
	const h = cohortCli(cohortBase);
	runCiCli(["--mode", "check"], h.io);
	const o = h.outcome();
	const gate = o.cohort?.members[7];
	const observed = o.cohort?.members[8];
	expect(gate?.scope).toBe(VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE);
	expect(observed?.scope).toBe(VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE);
	expect(gate?.acceptanceId).not.toBe(observed?.acceptanceId);
}, 120_000);


test("COHORT-21 the legacy VTK-04 conservation control cannot exempt its mandatory scope", () => {
	// The historical report-only conservation-control id IS the mandatory VTK-04
	// member: its report-only row is not flagged as a non-gating control.
	const h = cohortCli(cohortBase);
	expect(runCiCli(["--mode", "check"], h.io)).toBe(SELECTIVE_EXIT_OK);
	const o = h.outcome();
	const vtk04Row = o.reportOnly.find((r) => r.subjectId === VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID);
	expect(vtk04Row?.applicability).toBe("CURRENT");
	expect(vtk04Row?.supported).toBe(true);
	expect(vtk04Row?.conservationControl).toBe(false);
	expect(o.cohort?.members[6]?.subjectId).toBe(VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID);
	expect(o.cohort?.members[6]?.status).toBe("CURRENT");

	// Removing the VTK-04 accepted row fails the required check even though the
	// historical label called it a "conservation control".
	const missing = cohortCli(
		new FixtureSnapshot(cohortBase, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: cohortIndexWithout([VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID]),
		}),
	);
	expect(runCiCli(["--mode", "check"], missing.io)).not.toBe(SELECTIVE_EXIT_OK);
	const oMissing = missing.outcome();
	expect(oMissing.freshness.verdict).toBe("FAIL");
	expect(oMissing.cohort?.members[6]?.status).not.toBe("CURRENT");
	// the other members stay CURRENT except any declared dependent that cascades
	// from VTK-04 (VTK-07 multi-target-aggregation): the refusal is caused by the
	// VTK-04 member (and its declared dependent), not an unrelated family.
	const vtk04Dependents = cohortDependentsOf(VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID);
	expect(
		oMissing.cohort?.members
			.filter(
				(m) =>
					m.subjectId !== VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID &&
					!vtk04Dependents.has(m.subjectId),
			)
			.every((m) => m.status === "CURRENT"),
	).toBe(true);
}, 120_000);

test("COHORT-22 exact scope mismatch / unsupported route / ambiguous registration for the new members refuses", () => {
	const vtk04Reg = cohortRegs.find(
		(r) => r.subjectId === VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
	) as Registration;
	const cases: Array<{ label: string; regs: readonly Registration[] }> = [
		{
			label: "CI_COHORT_REGISTRATION_MISSING",
			regs: cohortRegs.filter((r) => r.subjectId !== VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID),
		},
		{ label: "CI_COHORT_REGISTRATION_AMBIGUOUS", regs: [...cohortRegs, vtk04Reg] },
		{
			label: "CI_COHORT_SCOPE_CHANGED",
			regs: cohortRegs.map((r) =>
				r.subjectId === VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID
					? { ...r, declaredScope: "WRONG_SCOPE" }
					: r,
			),
		},
		{
			label: "CI_COHORT_ROUTE_UNSUPPORTED",
			regs: cohortRegs.map((r) =>
				r.subjectId === VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID ? { ...r, binding: null } : r,
			),
		},
	];
	for (const c of cases) {
		const h = cohortCli(cohortBase, c.regs);
		const code = runCiCli(["--mode", "check"], h.io);
		const o = h.outcome();
		expect({ label: c.label, code }).toEqual({ label: c.label, code: SELECTIVE_EXIT_BLOCKED });
		expect(o.stage).toBe("BLOCKED");
		expect(o.cohort?.resolved).toBe(false);
		expect(o.reasonCodes).toContain(c.label);
		expect(h.calls.length).toBe(0);
	}
}, 120_000);

