import { expect, test } from "bun:test";
import {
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
	GATE_FLAKE_LOCK_PATH,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_RUNNER_PATHS,
	buildRegistrations,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";
import {
	SELECTIVE_ACCEPTED_BY_ACT,
	SELECTIVE_ACT_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT,
	SELECTIVE_EXIT_BLOCKED,
	SELECTIVE_EXIT_INVALID_ARGUMENTS,
	SELECTIVE_EXIT_OK,
	SELECTIVE_EXIT_QUALIFICATION_FAILURE,
	buildSelectivePlan,
	evidenceDirectoryReason,
	evidenceRootForDirectory,
	executeSelectivePlan,
	receiptDestinationReason,
	runCli,
	successorEvidenceIdentity,
	supportedRouteRoster,
	unsupportedClassReason,
	type CliIo,
	type EnvironmentPreflight,
	type ExecuteDeps,
	type QualificationInvocation,
	type QualificationRunResult,
} from "./selective-requalify.ts";

// ---------------------------------------------------------------------------
// Fixtures — REAL status parsing, synthetic in-memory subject/provenance seams
// ---------------------------------------------------------------------------

const SUBJECT = "vtk-kernel.renewal-budget";
const KERNEL_ID = "renewal-budget";
const COMMIT = "1".repeat(40);
const TREE = "2".repeat(40);
const OLD_COMMIT = "3".repeat(40);
const OLD_TREE = "4".repeat(40);
const RECEIPT_PATH = "synth/kernel-receipt.json";
const EVIDENCE_ROOT = "synth/accepted";
const NEW_RECEIPT_PATH = "synth/accepted/cq03-successor.json";

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

class W3Snapshot implements Snapshot {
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

function w3BaseFiles(): Record<string, string> {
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

function w3RequiredInputs() {
	return [
		{ path: "synth/overlay.json", role: "overlay" },
		{ path: "synth/contract.md", role: "frozen-contract" },
		{ path: "synth/prod.ts", role: "production-source" },
		{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
		...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
	];
}

function w3ReceiptJson(files: Record<string, string>, subjectId: string): string {
	const sha = (p: string): string => sha256Hex(files[p] as string);
	const entry = {
		scope: "BASE_PROOF_QUALIFICATION",
		verdict: "PASS",
		act_id: subjectId,
		act_id_tokens: [subjectId],
		fingerprint_algorithm: "sha256-whole-file-v1",
		production_sources: { "synth/prod.ts": sha("synth/prod.ts") },
		lockfile_sha256: sha(GATE_LOCKFILE_PATH),
		schema_version: "vtk-gate-receipt-v2",
		dafny: "4.11.0",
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
		runner_identities: Object.fromEntries(GATE_RUNNER_PATHS.map((r) => [r, sha(r)])),
	};
	return JSON.stringify([entry]);
}

function w3Registration(subjectId: string, receiptPath: string): Registration {
	const binding: GateKernelBinding = {
		kind: "gate-canonical-receipt-json",
		receiptPath,
		primaryScope: "BASE_PROOF_QUALIFICATION",
		requiredScopes: ["BASE_PROOF_QUALIFICATION"],
		receiptSubjectMarker: subjectId,
		overlayId: "synth.overlay",
		kernelSymbol: "synthSym",
		requiredInputs: w3RequiredInputs(),
	};
	return {
		subjectId,
		family: "SYNTH",
		kind: "GATE_KERNEL",
		declaredScope: "synth.scope",
		historical: {
			disposition: "QUALIFIED",
			earnedLevel: "SYNTH",
			scope: "synth.scope",
			evidenceRoot: null,
		},
		binding,
		dependencies: [],
		requalificationEntry: `tools/formal-verification/qualify.sh --kernel ${KERNEL_ID}`,
		requiredDafnyVersion: "4.11.0",
		requireSolverIdentity: true,
		selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
		readinessPrerequisites: ["tools/formal-verification/qualify.sh", "tools/formal-verification/flake.nix"],
	};
}

function w3Subject(report: ReturnType<typeof evaluateStatus>, id: string): SubjectObservation {
	const s = report.subjects.find((x) => x.subjectId === id);
	if (s === undefined) throw new Error(`missing subject ${id}`);
	return s;
}

/** CURRENT fixture (historical baseline, no accepted-index entry). */
function w3Current() {
	const files = w3BaseFiles();
	files[RECEIPT_PATH] = w3ReceiptJson(files, SUBJECT);
	const registration = w3Registration(SUBJECT, RECEIPT_PATH);
	const snapshot = new W3Snapshot(files, {
		subjects: { [COMMIT]: { tree: TREE, files: { ...files } } },
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [registration],
	});
	return { files, registration, snapshot, report };
}

/** STALE fixture: receipt recorded the committed inputs but the snapshot changed. */
function w3Stale() {
	const committed = w3BaseFiles();
	const historicalReceipt = w3ReceiptJson(committed, SUBJECT);
	const files = {
		...committed,
		"synth/prod.ts": "prod-bytes-CHANGED",
		[RECEIPT_PATH]: historicalReceipt,
	};
	const registration = w3Registration(SUBJECT, RECEIPT_PATH);
	const snapshot = new W3Snapshot(files, {
		subjects: { [COMMIT]: { tree: TREE, files: { ...files } } },
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [registration],
	});
	const runnerReceipt = w3ReceiptJson(files, SUBJECT);
	return { files, registration, snapshot, report, runnerReceipt };
}

/**
 * STALE fixture that ALSO carries a prior ACCEPTED successor for this subject,
 * so publication must supersede it (one active acceptance) while preserving the
 * other subject's index entry untouched.
 */
function w3StaleWithPriorAcceptance() {
	const committed = w3BaseFiles();
	const oldReceipt = w3ReceiptJson(committed, SUBJECT);
	const oldReceiptPath = "synth/accepted/old-acceptance.json";
	const files: Record<string, string> = { ...committed, "synth/prod.ts": "prod-bytes-CHANGED" };
	files[oldReceiptPath] = oldReceipt;
	const requiredPaths = w3RequiredInputs().map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(committed[p] as string);
	const oldFingerprint = inputClosureFingerprint(recorded, requiredPaths);
	const priorEntry = {
		acceptanceId: "ACC-CQ02C1-RENEWAL-BUDGET-000",
		subjectId: SUBJECT,
		qualificationScope: "synth.scope",
		requestedScope: "synth.scope",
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
	const registration = w3Registration(SUBJECT, RECEIPT_PATH);
	const snapshot = new W3Snapshot(files, {
		subjects: {
			[OLD_COMMIT]: { tree: OLD_TREE, files: { ...committed } },
			[COMMIT]: { tree: TREE, files: { ...files } },
		},
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [registration],
	});
	const runnerReceipt = w3ReceiptJson(files, SUBJECT);
	return { files, registration, snapshot, report, runnerReceipt, priorEntry, otherEntry };
}

function w3Runner(receiptText: string | null, overrides: Partial<QualificationRunResult> = {}) {
	const calls: QualificationInvocation[] = [];
	const runner = (inv: QualificationInvocation): QualificationRunResult => {
		calls.push(inv);
		return {
			exitStatus: 0,
			signal: null,
			timedOut: false,
			stdout: "stub-stdout",
			stderr: "",
			receiptText,
			...overrides,
		};
	};
	return { runner, calls };
}

function w3Deps(overrides: {
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly runner?: ExecuteDeps["runner"];
	readonly clock?: () => string;
	readonly receiptPathFor?: (subjectId: string, evidenceToken: string) => string;
	readonly driftProbe?: ExecuteDeps["driftProbe"];
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	readonly evidenceRoot?: string;
	/** Existing files on the (synthetic) destination filesystem, for no-clobber controls. */
	readonly existingFiles?: Record<string, string>;
	readonly failWriteOn?: string;
}): { deps: ExecuteDeps; writes: Array<{ path: string; contents: string }> } {
	const writes: Array<{ path: string; contents: string }> = [];
	const existing = overrides.existingFiles ?? {};
	const deps: ExecuteDeps = {
		snapshot: overrides.snapshot,
		registrations: overrides.registrations,
		runner:
			overrides.runner ??
			(() => ({
				exitStatus: 0,
				signal: null,
				timedOut: false,
				stdout: "",
				stderr: "",
				receiptText: null,
			})),
		clock: overrides.clock ?? (() => "2026-01-01T00:00:00.000Z"),
		evidenceRoot: overrides.evidenceRoot ?? EVIDENCE_ROOT,
		receiptPathFor:
			overrides.receiptPathFor ??
			((_subjectId: string, evidenceToken: string) => `${EVIDENCE_ROOT}/${evidenceToken}.qualify-receipt.json`),
		driftProbe: overrides.driftProbe,
		postRunContextProbe: overrides.postRunContextProbe,
		indexCustodyProbe: overrides.indexCustodyProbe,
		readFileIfExists: (path: string) => existing[path] ?? null,
		writeFile: (path: string, contents: string) => {
			if (overrides.failWriteOn !== undefined && path === overrides.failWriteOn) {
				throw new Error(`synthetic write failure: ${path}`);
			}
			writes.push({ path, contents });
		},
	};
	return { deps, writes };
}

function planFor(report: ReturnType<typeof evaluateStatus>, registrations: readonly Registration[]) {
	return buildSelectivePlan(report, {
		selected: [SUBJECT],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations,
	});
}

// ---------------------------------------------------------------- C04–C12

test("CQ03-C04 CURRENT control is deterministic REUSE with zero invocations and no mutation", () => {
	const fx = w3Current();
	expect(w3Subject(fx.report, SUBJECT).applicability.status).toBe("CURRENT");
	const { runner, calls } = w3Runner("should-not-be-used");
	const plan = planFor(fx.report, [fx.registration]);
	const entry = plan.entries.find((e) => e.subjectId === SUBJECT);
	expect(entry?.selectionAction).toBe("REUSE");
	expect(entry?.willExecute).toBe(false);

	const { deps, writes } = w3Deps({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const result = executeSelectivePlan(plan, deps);
	expect(result.invocationCount).toBe(0);
	expect(calls.length).toBe(0);
	expect(writes.length).toBe(0);
	expect(result.outcomes.length).toBe(0);
});

test("CQ03-C05 registered STALE and ready runs exactly one supported invocation", () => {
	const fx = w3Stale();
	expect(w3Subject(fx.report, SUBJECT).applicability.status).toBe("STALE");
	const { runner, calls } = w3Runner(fx.runnerReceipt);
	const plan = planFor(fx.report, [fx.registration]);
	const entry = plan.entries.find((e) => e.subjectId === SUBJECT);
	expect(entry?.supported).toBe(true);
	expect(entry?.route?.argv).toEqual(["--kernel", KERNEL_ID]);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.willExecute).toBe(true);

	const { deps, writes } = w3Deps({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const result = executeSelectivePlan(plan, deps);
	expect(calls.length).toBe(1);
	expect(result.invocationCount).toBe(1);
	expect(calls[0]?.argv).toEqual(["--kernel", KERNEL_ID]);
	expect(calls[0]?.entrypoint).toBe("tools/formal-verification/qualify.sh");
	expect(result.outcomes[0]?.invoked).toBe(true);
	expect(result.outcomes[0]?.acceptance).toBe("ACCEPTED");
	expect(result.outcomes[0]?.published).toBe(true);
	expect(writes.length).toBe(2);
});

test("CQ03-C06 dry run / unsupported / not-ready route invokes nothing", () => {
	// (a) dry run: --execute not requested -> no invocation, explicit reason.
	const fx = w3Stale();
	const dryPlan = buildSelectivePlan(fx.report, {
		selected: [SUBJECT],
		execute: false,
		limit: 1,
		environment: ENV_OK,
		registrations: [fx.registration],
	});
	const dryEntry = dryPlan.entries.find((e) => e.subjectId === SUBJECT);
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_DRY_RUN_ONLY");

	// (b) unsupported class: a gate TARGET registration is not in the kernel roster.
	const targetReg = buildRegistrations().find((r) => r.kind === "GATE_TARGET");
	expect(targetReg).toBeDefined();
	if (targetReg !== undefined) {
		expect(supportedRouteRoster(buildRegistrations()).some((r) => r.subjectId === targetReg.subjectId)).toBe(false);
		expect(unsupportedClassReason(targetReg)?.code).toBe("UNSUPPORTED_GATE_TARGET_ROUTE");
	}

	// (c) not-ready route: readiness prerequisite missing -> BLOCKED, no invocation.
	const files = { ...fx.files };
	delete files["tools/formal-verification/flake.nix"];
	const blockedSnap = new W3Snapshot(files, {
		subjects: { [COMMIT]: { tree: TREE, files: { ...files } } },
	});
	const blockedReport = evaluateStatus(blockedSnap, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [fx.registration],
	});
	const blockedEntry = planFor(blockedReport, [fx.registration]).entries.find((e) => e.subjectId === SUBJECT);
	expect(blockedEntry?.readiness).toBe("BLOCKED");
	expect(blockedEntry?.willExecute).toBe(false);
	expect(blockedEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_ROUTE_NOT_READY");

	const { runner, calls } = w3Runner(fx.runnerReceipt);
	const { deps, writes } = w3Deps({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const result = executeSelectivePlan(dryPlan, deps);
	expect(result.invocationCount).toBe(0);
	expect(calls.length).toBe(0);
	expect(writes.length).toBe(0);
});

test("CQ03-C07 missing dependency or policy mismatch is an explained refusal", () => {
	const fx = w3Stale();
	// (a) Missing dependency: the dependent subject is BLOCKED, never auto-rerun.
	const missingDep = { ...fx.registration, dependencies: ["vtk-kernel.some-missing-kernel"] };
	const missingReport = evaluateStatus(fx.snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [missingDep],
	});
	const missingPlan = planFor(missingReport, [missingDep]);
	const missingEntry = missingPlan.entries.find((e) => e.subjectId === SUBJECT);
	expect(missingEntry?.willExecute).toBe(false);
	expect(missingEntry?.dependencyBlocker).toContain("vtk-kernel.some-missing-kernel");
	expect(missingEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_DEPENDENCY_NOT_CURRENT");

	// (b) Policy mismatch: a snapshot whose policy sources differ from the live
	// roster cannot authorise execution (declined applicability, no invocation).
	const diverged = new W3Snapshot(
		{ ...fx.files, "tools/formal-verification/status/registrations.ts": "// diverged roster\n" },
		{ subjects: { [COMMIT]: { tree: TREE, files: { ...fx.files } } } },
	);
	const mismatchReport = evaluateStatus(diverged, { observer: SUPPRESSED_OBSERVER });
	expect(mismatchReport.registrationPolicy.established).toBe(false);
	const mismatchSubject = w3Subject(mismatchReport, SUBJECT);
	expect(mismatchSubject.applicability.status).toBe("UNKNOWN");
	expect(mismatchSubject.applicability.reasons.map((r) => r.code)).toContain(
		"REGISTRATION_POLICY_SNAPSHOT_MISMATCH",
	);

	const mismatchPlan = buildSelectivePlan(mismatchReport, {
		selected: [SUBJECT],
		execute: true,
		limit: 1,
		environment: ENV_OK,
	});
	const mismatchEntry = mismatchPlan.entries.find((e) => e.subjectId === SUBJECT);
	expect(mismatchEntry?.willExecute).toBe(false);

	const { runner, calls } = w3Runner(fx.runnerReceipt);
	const { deps, writes } = w3Deps({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const result = executeSelectivePlan(missingPlan, deps);
	expect(result.invocationCount).toBe(0);
	expect(calls.length).toBe(0);
	expect(writes.length).toBe(0);
});

test("CQ03-C08 runner failure / incomplete verdict produces no new acceptance", () => {
	const fx = w3Stale();
	const plan = planFor(fx.report, [fx.registration]);

	// (a) Non-zero exit: refused, no publication, prior evidence conserved.
	const { runner: badRunner, calls } = w3Runner(fx.runnerReceipt, { exitStatus: 1 });
	const { deps: badDeps, writes } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: badRunner,
	});
	const badResult = executeSelectivePlan(plan, badDeps);
	expect(calls.length).toBe(1);
	expect(badResult.outcomes[0]?.acceptance).toBe("REFUSED");
	expect(badResult.outcomes[0]?.acceptanceReasons.map((r) => r.code)).toContain("RUNNER_NONZERO_EXIT");
	expect(badResult.outcomes[0]?.published).toBe(false);
	expect(writes.length).toBe(0);

	// (b) Incomplete verdict receipt: a FAIL verdict cannot be accepted even on exit 0.
	const failReceipt = fx.runnerReceipt.replace('"verdict":"PASS"', '"verdict":"FAIL"');
	const { runner: failRunner } = w3Runner(failReceipt);
	const { deps: failDeps, writes: failWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: failRunner,
	});
	const failResult = executeSelectivePlan(plan, failDeps);
	expect(failResult.outcomes[0]?.acceptance).toBe("REFUSED");
	expect(failResult.outcomes[0]?.candidateValidated).toBe(false);
	expect(failResult.outcomes[0]?.published).toBe(false);
	expect(failWrites.length).toBe(0);

	// (c) No receipt bytes at all: refused.
	const { runner: emptyRunner } = w3Runner(null);
	const { deps: emptyDeps, writes: emptyWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: emptyRunner,
	});
	const emptyResult = executeSelectivePlan(plan, emptyDeps);
	expect(emptyResult.outcomes[0]?.acceptance).toBe("REFUSED");
	expect(emptyResult.outcomes[0]?.acceptanceReasons.map((r) => r.code)).toContain(
		"RUNNER_NO_RECEIPT_BYTES",
	);
	expect(emptyWrites.length).toBe(0);
});

test("CQ03-C09 input/environment/subject drift or cancellation yields a typed failure", () => {
	const fx = w3Stale();
	const plan = planFor(fx.report, [fx.registration]);

	// (a) Subject drift detected before invocation -> not invoked, typed reason.
	const { runner: unusedRunner, calls: unusedCalls } = w3Runner(fx.runnerReceipt);
	const { deps: driftDeps, writes: driftWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: unusedRunner,
		driftProbe: () => ({ ok: false, reasons: [{ code: "SUBJECT_TREE_DRIFT", detail: "dirty" }] }),
	});
	const driftResult = executeSelectivePlan(plan, driftDeps);
	expect(driftResult.outcomes[0]?.invoked).toBe(false);
	expect(driftResult.outcomes[0]?.acceptance).toBe("NOT_ATTEMPTED");
	expect(driftResult.outcomes[0]?.acceptanceReasons.map((r) => r.code)).toContain("SUBJECT_TREE_DRIFT");
	expect(unusedCalls.length).toBe(0);
	expect(driftWrites.length).toBe(0);

	// (b) Environment preflight not OK -> no execution.
	const envPlan = buildSelectivePlan(fx.report, {
		selected: [SUBJECT],
		execute: true,
		limit: 1,
		environment: { ok: false, selectedEnvironment: null, reasons: [{ code: "TOOLCHAIN_UNAVAILABLE" }] },
		registrations: [fx.registration],
	});
	const envEntry = envPlan.entries.find((e) => e.subjectId === SUBJECT);
	expect(envEntry?.willExecute).toBe(false);
	expect(envEntry?.reasons.map((r) => r.code)).toContain("TOOLCHAIN_UNAVAILABLE");

	// (c) Cancellation (signal) and timeout are typed failures, no publication.
	const { runner: signalRunner } = w3Runner(null, { exitStatus: null, signal: "SIGTERM" });
	const { deps: signalDeps, writes: signalWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: signalRunner,
	});
	const signalResult = executeSelectivePlan(plan, signalDeps);
	expect(signalResult.outcomes[0]?.acceptance).toBe("REFUSED");
	expect(signalResult.outcomes[0]?.acceptanceReasons.map((r) => r.code)).toContain("RUNNER_INTERRUPTED");
	expect(signalWrites.length).toBe(0);

	const { runner: timeoutRunner } = w3Runner(null, { exitStatus: null, timedOut: true });
	const { deps: timeoutDeps, writes: timeoutWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: timeoutRunner,
	});
	const timeoutResult = executeSelectivePlan(plan, timeoutDeps);
	expect(timeoutResult.outcomes[0]?.acceptance).toBe("REFUSED");
	expect(timeoutResult.outcomes[0]?.acceptanceReasons.map((r) => r.code)).toContain("RUNNER_TIMEOUT");
	expect(timeoutWrites.length).toBe(0);
});

test("CQ03-C10 accepted successor publication is coherent, exact and conserves prior evidence", () => {
	const fx = w3StaleWithPriorAcceptance();
	const { runner } = w3Runner(fx.runnerReceipt);
	const plan = planFor(fx.report, [fx.registration]);
	const { deps, writes } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner,
	});
	const result = executeSelectivePlan(plan, deps);
	const outcome = result.outcomes[0];
	expect(outcome?.acceptance).toBe("ACCEPTED");
	expect(outcome?.candidateValidated).toBe(true);
	expect(outcome?.published).toBe(true);

	// receipt written FIRST, then the index (index never points at absent evidence).
	expect(writes.length).toBe(2);
	const expectedToken = successorEvidenceIdentity({
		subjectId: SUBJECT,
		commit: COMMIT,
		tree: TREE,
		receiptSha256: sha256Hex(fx.runnerReceipt),
	});
	expect(writes[0]?.path).toBe(`${EVIDENCE_ROOT}/${expectedToken}.qualify-receipt.json`);
	expect(writes[0]?.contents).toBe(fx.runnerReceipt);
	expect(writes[1]?.path).toBe(ACCEPTED_RECEIPT_INDEX_PATH);

	const next = JSON.parse(writes[1]?.contents as string) as {
		schema: string;
		entries: Array<Record<string, unknown>>;
	};
	expect(next.schema).toBe(ACCEPTED_RECEIPT_INDEX_SCHEMA);
	const successor = outcome?.successor;
	expect(successor).not.toBeNull();
	if (successor === null || successor === undefined) throw new Error("no successor");
	expect(successor.acceptanceId).toBe(`ACC-CQ03-RENEWAL-BUDGET-${expectedToken}`);
	expect(successor.subjectId).toBe(SUBJECT);
	expect(successor.qualificationScope).toBe("synth.scope");
	expect(successor.requestedScope).toBe("synth.scope");
	expect(successor.receiptSha256).toBe(sha256Hex(fx.runnerReceipt));
	expect(successor.requiredScopes).toEqual(["BASE_PROOF_QUALIFICATION"]);
	expect(successor.acceptanceState).toBe("ACCEPTED");
	expect(successor.acceptedByAct).toBe(SELECTIVE_ACCEPTED_BY_ACT);
	expect(successor.qualifiedSubjectCommit).toBe(COMMIT);
	expect(successor.qualifiedSubjectTree).toBe(TREE);
	expect(successor.supersedesAcceptanceId).toBe(fx.priorEntry.acceptanceId);

	// Exactly one ACCEPTED entry for the subject (no competing selections);
	// the OTHER subject's entry is preserved untouched; prior receipt untouched.
	const forSubject = next.entries.filter((e) => e.subjectId === SUBJECT);
	expect(forSubject.length).toBe(1);
	expect(forSubject[0]?.acceptanceId).toBe(successor.acceptanceId);
	expect(next.entries.some((e) => e.acceptanceId === fx.priorEntry.acceptanceId)).toBe(false);
	expect(next.entries.some((e) => e.acceptanceId === fx.otherEntry.acceptanceId)).toBe(true);
	expect(writes.some((w) => w.path === fx.priorEntry.receiptPath)).toBe(false);
});

function w3SettledSnapshot() {
	const fx = w3StaleWithPriorAcceptance();
	const { runner } = w3Runner(fx.runnerReceipt);
	const { deps, writes } = w3Deps({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	executeSelectivePlan(planFor(fx.report, [fx.registration]), deps);
	const receiptWrite = writes[0];
	const indexWrite = writes[1];
	if (receiptWrite === undefined || indexWrite === undefined) {
		throw new Error("settled fixture expected a receipt and an index publication");
	}
	const candidateFiles: Record<string, string> = {
		...fx.files,
		// the ACTUAL non-colliding successor destination, not a fixed filename
		[receiptWrite.path]: receiptWrite.contents,
		[ACCEPTED_RECEIPT_INDEX_PATH]: indexWrite.contents,
	};
	const snapshot = new W3Snapshot(candidateFiles, {
		subjects: {
			[OLD_COMMIT]: { tree: OLD_TREE, files: { ...fx.files } },
			[COMMIT]: { tree: TREE, files: { ...candidateFiles } },
		},
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [fx.registration],
	});
	return { fx, snapshot, report, candidateFiles };
}

test("CQ03-C11 repeated run after CURRENT is REUSE with no new run or duplicate entry", () => {
	const { fx, snapshot, report, candidateFiles } = w3SettledSnapshot();
	expect(w3Subject(report, SUBJECT).applicability.status).toBe("CURRENT");

	const { runner: secondRunner, calls: secondCalls } = w3Runner("should-not-run");
	const secondPlan = planFor(report, [fx.registration]);
	const secondEntry = secondPlan.entries.find((e) => e.subjectId === SUBJECT);
	expect(secondEntry?.selectionAction).toBe("REUSE");
	expect(secondEntry?.willExecute).toBe(false);
	const { deps: secondDeps, writes: secondWrites } = w3Deps({
		snapshot,
		registrations: [fx.registration],
		runner: secondRunner,
	});
	const secondResult = executeSelectivePlan(secondPlan, secondDeps);
	expect(secondResult.invocationCount).toBe(0);
	expect(secondCalls.length).toBe(0);
	expect(secondWrites.length).toBe(0);

	const index = JSON.parse(candidateFiles[ACCEPTED_RECEIPT_INDEX_PATH] as string) as {
		entries: Array<{ subjectId: string; acceptanceState: string }>;
	};
	expect(
		index.entries.filter((e) => e.subjectId === SUBJECT && e.acceptanceState === "ACCEPTED").length,
	).toBe(1);
});

test("CQ03-C12 unrelated committed input change does not invalidate freshness", () => {
	const { fx, candidateFiles } = w3SettledSnapshot();
	const withUnrelated: Record<string, string> = {
		...candidateFiles,
		"docs/unrelated-note.txt": "an unrelated committed change\n",
	};
	const unrelatedSnap = new W3Snapshot(withUnrelated, {
		subjects: {
			[OLD_COMMIT]: { tree: OLD_TREE, files: { ...fx.files } },
			[COMMIT]: { tree: TREE, files: { ...withUnrelated } },
		},
	});
	const report = evaluateStatus(unrelatedSnap, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [fx.registration],
	});
	const s = w3Subject(report, SUBJECT);
	expect(s.sourceFreshness.status).toBe("MATCHED");
	expect(s.applicability.status).toBe("CURRENT");
	const { calls } = w3Runner("never");
	const plan = planFor(report, [fx.registration]);
	expect(plan.entries.find((e) => e.subjectId === SUBJECT)?.selectionAction).toBe("REUSE");
	expect(calls.length).toBe(0);
});

// ------------------------------------------------- CQ-03-C1 (W2) controls
// SYNTHETIC fixtures over the REAL status/judge authority. These never touch
// actual qualification history or a live subject.

test("CQ03-C1-Q1 post-run subject/context mismatch refuses publication and conserves the raw run", () => {
	const fx = w3Stale();
	const { runner, calls } = w3Runner(fx.runnerReceipt);
	const { deps, writes } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner,
		// The gate completed, but the execution context no longer corresponds to
		// the committed subject (F1).
		postRunContextProbe: () => ({
			ok: false,
			reasons: [{ code: "POST_RUN_INPUT_DRIFT", detail: "synth/prod.ts" }],
		}),
	});
	const result = executeSelectivePlan(planFor(fx.report, [fx.registration]), deps);
	const o = result.outcomes[0];
	expect(calls.length).toBe(1);
	expect(o?.invoked).toBe(true);
	expect(o?.acceptance).toBe("REFUSED");
	expect(o?.candidateValidated).toBe(false);
	expect(o?.candidateFilesPrepared).toBe(false);
	expect(o?.published).toBe(false);
	expect(o?.acceptanceStage).toBe("NONE");
	expect(o?.successor).toBeNull();
	expect(o?.acceptanceReasons.map((r) => r.code)).toContain("POST_RUN_CONTEXT_DRIFT");
	expect(o?.acceptanceReasons.map((r) => r.code)).toContain("POST_RUN_INPUT_DRIFT");
	// the raw run result is conserved verbatim
	expect(o?.run?.exitStatus).toBe(0);
	expect(o?.run?.receiptText).toBe(fx.runnerReceipt);
	expect(o?.postRunConservation?.ok).toBe(false);
	expect(writes.length).toBe(0);
});

test("CQ03-C1-Q2 exact-subject conservation qualifies only with a complete receipt and input correspondence", () => {
	const fx = w3Stale();
	const { runner } = w3Runner(fx.runnerReceipt);
	let seenRecorded: Readonly<Record<string, string>> = {};
	let seenPaths: readonly string[] = [];
	const { deps, writes } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner,
		postRunContextProbe: (recordedInputs, requiredPaths) => {
			seenRecorded = recordedInputs;
			seenPaths = requiredPaths;
			return { ok: true, reasons: [] };
		},
	});
	const result = executeSelectivePlan(planFor(fx.report, [fx.registration]), deps);
	const o = result.outcomes[0];
	expect(o?.acceptance).toBe("ACCEPTED");
	expect(o?.candidateValidated).toBe(true);
	expect(o?.candidateFilesPrepared).toBe(true);
	expect(o?.published).toBe(true);
	expect(o?.acceptanceStage).toBe("INDEX_PUBLISHED");
	expect(o?.postRunConservation?.ok).toBe(true);
	// the post-run probe observed THE registered required-input closure, with the
	// receipt's recorded hashes corresponding to the committed subject
	expect([...seenPaths].sort()).toEqual(w3RequiredInputs().map((r) => r.path).sort());
	for (const p of seenPaths) {
		expect(seenRecorded[p]).toBe(sha256Hex(fx.files[p] as string));
	}
	expect(writes.length).toBe(2);
});

test("CQ03-C1-Q3 distinct successor generations get distinct identities/paths and conserve prior evidence", () => {
	const fx = w3StaleWithPriorAcceptance();
	const receiptA = fx.runnerReceipt;
	// Distinguishable evidence: one extra trailing space changes the receipt bytes.
	const receiptB = receiptA.replace('"verdict":"PASS"', '"verdict":"PASS" ');
	expect(receiptB).not.toBe(receiptA);

	const runOnce = (receiptText: string) => {
		const { runner } = w3Runner(receiptText);
		const { deps, writes } = w3Deps({
			snapshot: fx.snapshot,
			registrations: [fx.registration],
			runner,
		});
		const result = executeSelectivePlan(planFor(fx.report, [fx.registration]), deps);
		return { result, writes };
	};

	const a = runOnce(receiptA);
	const b = runOnce(receiptB);
	const sa = a.result.outcomes[0]?.successor;
	const sb = b.result.outcomes[0]?.successor;
	expect(sa).not.toBeNull();
	expect(sb).not.toBeNull();
	expect(sa?.acceptanceId).not.toBe(sb?.acceptanceId);
	expect(sa?.receiptPath).not.toBe(sb?.receiptPath);
	expect(a.writes[0]?.path).not.toBe(b.writes[0]?.path);
	// lineage is recorded and the superseded receipt is never written
	expect(sa?.supersedesAcceptanceId).toBe(fx.priorEntry.acceptanceId);
	expect(sb?.supersedesAcceptanceId).toBe(fx.priorEntry.acceptanceId);
	expect(a.writes.some((w) => w.path === fx.priorEntry.receiptPath)).toBe(false);
	expect(b.writes.some((w) => w.path === fx.priorEntry.receiptPath)).toBe(false);
	// identical accepted evidence reuses the identical identity without churn
	const a2 = runOnce(receiptA);
	expect(a2.result.outcomes[0]?.successor?.acceptanceId).toBe(sa?.acceptanceId);
	expect(a2.result.outcomes[0]?.successor?.receiptPath).toBe(sa?.receiptPath);
});

test("CQ03-C1-Q4 destination/index conflict and publication failure refuse without claiming success", () => {
	const fx = w3StaleWithPriorAcceptance();
	const token = successorEvidenceIdentity({
		subjectId: SUBJECT,
		commit: COMMIT,
		tree: TREE,
		receiptSha256: sha256Hex(fx.runnerReceipt),
	});
	const receiptPath = `${EVIDENCE_ROOT}/${token}.qualify-receipt.json`;

	// (a) an uncommitted destination with DIFFERENT bytes is a conflict.
	const { runner: conflictRunner } = w3Runner(fx.runnerReceipt);
	const { deps: conflictDeps, writes: conflictWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: conflictRunner,
		existingFiles: { [receiptPath]: "PRE-EXISTING-DIFFERENT-BYTES" },
	});
	const oc = executeSelectivePlan(planFor(fx.report, [fx.registration]), conflictDeps).outcomes[0];
	expect(oc?.acceptance).toBe("REFUSED");
	expect(oc?.published).toBe(false);
	expect(oc?.candidateValidated).toBe(true);
	expect(oc?.acceptanceStage).toBe("CANDIDATE_VALIDATED");
	expect(oc?.acceptanceReasons.map((r) => r.code)).toContain("PUBLICATION_DESTINATION_CONFLICT");
	expect(conflictWrites.length).toBe(0);

	// (b) identical existing bytes are REUSED without rewriting the receipt.
	const { runner: reuseRunner } = w3Runner(fx.runnerReceipt);
	const { deps: reuseDeps, writes: reuseWrites } = w3Deps({
		snapshot: fx.snapshot,
		registrations: [fx.registration],
		runner: reuseRunner,
		existingFiles: { [receiptPath]: fx.runnerReceipt },
	});
	const reuseOutcome = executeSelectivePlan(planFor(fx.report, [fx.registration]), reuseDeps).outcomes[0];
	expect(reuseOutcome?.acceptance).toBe("ACCEPTED");
	expect(reuseWrites.length).toBe(1);
	expect(reuseWrites[0]?.path).toBe(ACCEPTED_RECEIPT_INDEX_PATH);
});

// --------------------------------------------- CQ-03-C1 CLI-stage controls
// The REAL CLI entrypoint with injected io; the fixture repo root is a
// SYNTHETIC path and no byte is written anywhere on disk.

const SYNTH_REPO_ROOT = "/tmp/cq03c1-synthetic-repo";
const SYNTH_RECEIPT_DIR = `${SYNTH_REPO_ROOT}/${SELECTIVE_ACT_EVIDENCE_ROOT}/w3`;

function cliIo(overrides: {
	readonly snapshot: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: ExecuteDeps["runner"];
	readonly existingFiles?: Record<string, string>;
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
}): { io: CliIo; writes: Array<{ path: string; contents: string }>; stage: () => string | null; stdout: () => string } {
	const chunks: string[] = [];
	const writes: Array<{ path: string; contents: string }> = [];
	const io: CliIo = {
		stdout: (s: string) => {
			chunks.push(s);
		},
		repoRoot: SYNTH_REPO_ROOT,
		snapshot: overrides.snapshot,
		registrations: overrides.registrations,
		runner:
			overrides.runner ??
			(() => ({
				exitStatus: 0,
				signal: null,
				timedOut: false,
				stdout: "",
				stderr: "",
				receiptText: null,
			})),
		clock: () => "2026-01-01T00:00:00.000Z",
		driftProbe: () => ({ ok: true, reasons: [] }),
		postRunContextProbe: overrides.postRunContextProbe ?? (() => ({ ok: true, reasons: [] })),
		indexCustodyProbe: overrides.indexCustodyProbe ?? (() => ({ ok: true, reasons: [] })),
		readFileIfExists: (p: string) => (overrides.existingFiles ?? {})[p] ?? null,
		writeFile: (p: string, c: string) => {
			writes.push({ path: p, contents: c });
		},
		environment: ENV_OK,
	};
	const stage = (): string | null => {
		for (let i = chunks.length - 1; i >= 0; i -= 1) {
			try {
				const parsed = JSON.parse(chunks[i] as string) as { stage?: unknown };
				if (typeof parsed.stage === "string") return parsed.stage;
			} catch {
				// not a JSON chunk
			}
		}
		return null;
	};
	return { io, writes, stage, stdout: () => chunks.join("") };
}

test("CQ03-C1-Q5 real CLI blocked/unsupported request is a non-success exit with zero runs and writes", () => {
	// (a) a selected subject that is not in the roster at all.
	const fx = w3Stale();
	const { runner: unusedRunner, calls } = w3Runner(fx.runnerReceipt);
	const notInRoster = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner: unusedRunner });
	const code = runCli(
		["--execute", "--select", "vtk-kernel.not-registered", "--receipt-dir", SYNTH_RECEIPT_DIR],
		notInRoster.io,
	);
	expect(code).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(code).not.toBe(SELECTIVE_EXIT_OK);
	expect(notInRoster.stage()).toBe("BLOCKED");
	expect(calls.length).toBe(0);
	expect(notInRoster.writes.length).toBe(0);

	// (b) REAL roster: a gate TARGET subject is an unsupported route class.
	const realSnapshot = new GitSnapshot(process.cwd(), "HEAD");
	const realCli = cliIo({ snapshot: realSnapshot });
	const realCode = runCli(
		[
			"--execute",
			"--select",
			"vtk-target.vtk-09-publication-fencing",
			"--receipt-dir",
			SYNTH_RECEIPT_DIR,
			"--out",
			"/dev/null",
		],
		realCli.io,
	);
	expect(realCode).toBe(SELECTIVE_EXIT_BLOCKED);
	expect(realCli.stage()).toBe("BLOCKED");
	expect(realCli.writes.length).toBe(0);

	// (c) a receipt destination outside the ACT-owned evidence root is refused.
	const outsideDir = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration] });
	const outsideCode = runCli(
		["--execute", "--select", SUBJECT, "--receipt-dir", `${SYNTH_REPO_ROOT}/tmp/elsewhere`],
		outsideDir.io,
	);
	expect(outsideCode).toBe(SELECTIVE_EXIT_INVALID_ARGUMENTS);
	expect(outsideDir.stage()).toBe("INVALID_ARGUMENTS");
	expect(outsideDir.writes.length).toBe(0);
	expect(calls.length).toBe(0);
}, 120_000); // measured slowness: part (b) evaluates the REAL roster (~34s); bounded, not a retry

test("CQ03-C1-Q6 multi-selection or excessive limit is rejected before invocation; read-only roster plan is retained", () => {
	const fx = w3Stale();
	const { runner: unusedRunner, calls } = w3Runner(fx.runnerReceipt);

	// (a) multi-selection in execution mode is refused before any invocation.
	const multi = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner: unusedRunner });
	const multiCode = runCli(
		[
			"--execute",
			"--select",
			`${SUBJECT},vtk-kernel.renewal-classification`,
			"--receipt-dir",
			SYNTH_RECEIPT_DIR,
		],
		multi.io,
	);
	expect(multiCode).toBe(SELECTIVE_EXIT_INVALID_ARGUMENTS);
	expect(multi.stage()).toBe("INVALID_ARGUMENTS");
	expect(calls.length).toBe(0);
	expect(multi.writes.length).toBe(0);

	// (b) an excessive execution limit is refused before any invocation.
	const excessive = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner: unusedRunner });
	const excessiveCode = runCli(
		[
			"--execute",
			"--select",
			SUBJECT,
			"--limit",
			"3",
			"--receipt-dir",
			SYNTH_RECEIPT_DIR,
		],
		excessive.io,
	);
	expect(excessiveCode).toBe(SELECTIVE_EXIT_INVALID_ARGUMENTS);
	expect(excessive.stage()).toBe("INVALID_ARGUMENTS");
	expect(calls.length).toBe(0);
	expect(excessive.writes.length).toBe(0);

	// (c) the READ-ONLY multi-subject plan is still available (zero invocations).
	const planOnly = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner: unusedRunner });
	const planCode = runCli(
		["--select", `${SUBJECT},vtk-kernel.renewal-classification`],
		planOnly.io,
	);
	expect(planCode).toBe(SELECTIVE_EXIT_OK);
	expect(planOnly.stage()).toBe("PLAN_ONLY");
	expect(calls.length).toBe(0);
	expect(planOnly.writes.length).toBe(0);
	expect(planOnly.stdout()).toContain("vtk-kernel.renewal-classification");
});

test("CQ03-C1-Q7 successful single-subject candidate path runs once and reports its exact stage", () => {
	const fx = w3StaleWithPriorAcceptance();
	const { runner, calls } = w3Runner(fx.runnerReceipt);
	const cli = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const code = runCli(
		["--execute", "--select", SUBJECT, "--receipt-dir", SYNTH_RECEIPT_DIR],
		cli.io,
	);
	expect(code).toBe(SELECTIVE_EXIT_OK);
	expect(cli.stage()).toBe("CANDIDATE_PREPARED");
	expect(calls.length).toBe(1);
	expect(calls[0]?.argv).toEqual(["--kernel", KERNEL_ID]);
	// exactly one receipt (inside the confined evidence root) then the index
	expect(cli.writes.length).toBe(2);
	expect(cli.writes[0]?.path).toBe(
		`${SELECTIVE_ACT_EVIDENCE_ROOT}/w3/${SUBJECT}.${successorEvidenceIdentity({
			subjectId: SUBJECT,
			commit: COMMIT,
			tree: TREE,
			receiptSha256: sha256Hex(fx.runnerReceipt),
		})}.qualify-receipt.json`,
	);
	expect(cli.writes[0]?.contents).toBe(fx.runnerReceipt);
	expect(cli.writes[1]?.path).toBe(ACCEPTED_RECEIPT_INDEX_PATH);
	// the CLI never claims a committed acceptance or a CURRENT status
	expect(cli.stdout()).toContain('"committedAcceptance": false');
});

test("CQ03-C1-Q8 CURRENT selection is REUSE with zero runner calls and no evidence or index change", () => {
	const fx = w3Current();
	expect(w3Subject(fx.report, SUBJECT).applicability.status).toBe("CURRENT");
	const { runner, calls } = w3Runner("must-not-be-used");
	const cli = cliIo({ snapshot: fx.snapshot, registrations: [fx.registration], runner });
	const code = runCli(
		["--execute", "--select", SUBJECT, "--receipt-dir", SYNTH_RECEIPT_DIR],
		cli.io,
	);
	expect(code).toBe(SELECTIVE_EXIT_OK);
	expect(cli.stage()).toBe("REUSE_CURRENT");
	expect(calls.length).toBe(0);
	expect(cli.writes.length).toBe(0);
});

// ------------------------------------------- ACT-CLINEMM-CQ-06-C2-C1 admission
// Two bounded admissions were required to settle the single mandatory CQ
// subject. These tests pin the EXACT admitted case and the UNCHANGED refusals.

const RENEWAL_BUDGET_SUBJECT = "vtk-kernel.renewal-budget";
const RENEWAL_BUDGET_SCOPE = "RENEWAL_BUDGET_PROOF_RECEIPT";

/**
 * A synthetic fixture whose accepted-index entry for the exact subject points
 * at a qualified subject commit that is NOT resolvable in the snapshot, so the
 * status authority genuinely yields ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE.
 */
function cq06UnavailableProvenanceFixture(
	opts: {
		readonly subjectId?: string;
		readonly declaredScope?: string;
		readonly receiptShaOverride?: string;
	} = {},
) {
	const subjectId = opts.subjectId ?? RENEWAL_BUDGET_SUBJECT;
	const declaredScope = opts.declaredScope ?? RENEWAL_BUDGET_SCOPE;
	const committed = w3BaseFiles();
	const receiptPath = "synth/accepted/cq06-historical-receipt.json";
	const receipt = w3ReceiptJson(committed, subjectId);
	const files: Record<string, string> = {
		...committed,
		[receiptPath]: receipt,
		// The registration's own baseline receipt is present, so the ONLY
		// acceptance obstruction is the unresolvable historical subject provenance.
		[RECEIPT_PATH]: receipt,
	};
	const requiredPaths = w3RequiredInputs().map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(committed[p] as string);
	const fingerprint = inputClosureFingerprint(recorded, requiredPaths);
	const entry = {
		acceptanceId: "ACC-CQ03-RENEWAL-BUDGET-UNAVAILABLE",
		subjectId,
		qualificationScope: declaredScope,
		requestedScope: declaredScope,
		receiptPath,
		receiptSha256: opts.receiptShaOverride ?? sha256Hex(receipt),
		requiredScopes: ["BASE_PROOF_QUALIFICATION"],
		inputFingerprint: fingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
		qualifiedSubjectCommit: OLD_COMMIT,
		qualifiedSubjectTree: OLD_TREE,
	};
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify({
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: [entry],
	});
	const baseReg = w3Registration(subjectId, RECEIPT_PATH);
	const registration: Registration = {
		...baseReg,
		declaredScope,
		historical: { ...baseReg.historical, scope: declaredScope },
	};
	// OLD_COMMIT is deliberately ABSENT: provenance for the historical acceptance
	// cannot be resolved from this snapshot.
	const snapshot = new W3Snapshot(files, {
		subjects: { [COMMIT]: { tree: TREE, files: { ...files } } },
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [registration],
	});
	return { registration, snapshot, report };
}

function cq06Plan(
	report: ReturnType<typeof evaluateStatus>,
	registrations: readonly Registration[],
	selected: string,
) {
	return buildSelectivePlan(report, {
		selected: [selected],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations,
	});
}

test("CQ06-C2-C1-D1 only the exact ACT receipt root is admitted; sibling/outside/traversal stay refused", () => {
	const root = SYNTH_REPO_ROOT;
	const permitted = `${root}/${SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT}/renewal-budget`;
	expect(evidenceDirectoryReason(root, permitted)).toBeNull();
	expect(evidenceRootForDirectory(root, permitted)).toBe(SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT);

	// A sibling ACT root (same prefix, different ACT) is NOT admitted.
	const sibling = `${root}/.factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-SOME-OTHER-ACT/renewal-budget`;
	expect(evidenceDirectoryReason(root, sibling)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceRootForDirectory(root, sibling)).toBeNull();

	// The unconfined parent and a fully outside directory are refused.
	expect(evidenceDirectoryReason(root, `${root}/.factory/evidence`)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceDirectoryReason(root, `${root}/tmp/elsewhere`)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);

	// Traversal escaping the admitted root is refused.
	const escape = `${root}/${SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT}/../../../tmp/elsewhere`;
	expect(evidenceDirectoryReason(root, escape)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);

	// The repo root itself is not a receipt directory.
	expect(evidenceDirectoryReason(root, root)?.code).toBe("PUBLICATION_DESTINATION_INVALID");
});

test("CQ06-C2-C1-D2 the exact renewal-budget unavailable-provenance UNKNOWN admits one fresh candidate", () => {
	const fx = cq06UnavailableProvenanceFixture();
	const obs = w3Subject(fx.report, RENEWAL_BUDGET_SUBJECT);
	// The status authority genuinely refuses the historical acceptance for absent provenance.
	expect(obs.applicability.status).toBe("UNKNOWN");
	expect(obs.applicability.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
	);
	const entry = cq06Plan(fx.report, [fx.registration], RENEWAL_BUDGET_SUBJECT).entries.find(
		(e) => e.subjectId === RENEWAL_BUDGET_SUBJECT,
	);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.willExecute).toBe(true);
	expect(entry?.reasons.map((r) => r.code)).toContain("SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD");

	// NOT an explicit selection -> still blocked, no execution.
	const unselected = buildSelectivePlan(fx.report, {
		selected: [],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: [fx.registration],
	});
	const unselectedEntry = unselected.entries.find((e) => e.subjectId === RENEWAL_BUDGET_SUBJECT);
	expect(unselectedEntry?.willExecute).toBe(false);
	expect(unselectedEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_NOT_EXPLICITLY_SELECTED");

	// A dry run is still a plan, never an execution.
	const dryRun = buildSelectivePlan(fx.report, {
		selected: [RENEWAL_BUDGET_SUBJECT],
		execute: false,
		limit: 1,
		environment: ENV_OK,
		registrations: [fx.registration],
	});
	const dryEntry = dryRun.entries.find((e) => e.subjectId === RENEWAL_BUDGET_SUBJECT);
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_DRY_RUN_ONLY");
});

test("CQ06-C2-C1-D3 the fresh-candidate admission refuses an unexpected reason, wrong scope or another subject", () => {
	// (a) an unexpected additional reason (receipt identity mismatch) must refuse.
	const mismatch = cq06UnavailableProvenanceFixture({ receiptShaOverride: "0".repeat(64) });
	const mismatchEntry = cq06Plan(
		mismatch.report,
		[mismatch.registration],
		RENEWAL_BUDGET_SUBJECT,
	).entries.find((e) => e.subjectId === RENEWAL_BUDGET_SUBJECT);
	expect(mismatchEntry?.willExecute).toBe(false);
	expect(mismatchEntry?.reasons.map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	// (b) a wrong declared scope for the same subject must refuse.
	const wrongScope = cq06UnavailableProvenanceFixture({
		declaredScope: "RENEWAL_CLASSIFICATION_PROOF_RECEIPT",
	});
	const wrongScopeEntry = cq06Plan(
		wrongScope.report,
		[wrongScope.registration],
		RENEWAL_BUDGET_SUBJECT,
	).entries.find((e) => e.subjectId === RENEWAL_BUDGET_SUBJECT);
	expect(wrongScopeEntry?.willExecute).toBe(false);
	expect(wrongScopeEntry?.reasons.map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	// (c) another subject with the same scope and reason must NOT receive the admission.
	const otherSubject = cq06UnavailableProvenanceFixture({
		subjectId: "vtk-kernel.renewal-classification",
	});
	const otherEntry = cq06Plan(
		otherSubject.report,
		[otherSubject.registration],
		"vtk-kernel.renewal-classification",
	).entries.find((e) => e.subjectId === "vtk-kernel.renewal-classification");
	expect(otherEntry?.willExecute).toBe(false);
	expect(otherEntry?.reasons.map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);
});







