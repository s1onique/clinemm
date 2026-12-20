import { expect, test } from "bun:test";
import {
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
	buildSelectivePlan,
	executeSelectivePlan,
	supportedRouteRoster,
	unsupportedClassReason,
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
	readonly receiptPathFor?: (subjectId: string) => string;
	readonly driftProbe?: ExecuteDeps["driftProbe"];
}): { deps: ExecuteDeps; writes: Array<{ path: string; contents: string }> } {
	const writes: Array<{ path: string; contents: string }> = [];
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
		receiptPathFor: overrides.receiptPathFor ?? (() => NEW_RECEIPT_PATH),
		driftProbe: overrides.driftProbe,
		writeFile: (path: string, contents: string) => {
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
	expect(writes[0]?.path).toBe(NEW_RECEIPT_PATH);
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
	expect(successor.acceptanceId).toBe("ACC-CQ03-RENEWAL-BUDGET-001");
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
	const candidateFiles: Record<string, string> = {
		...fx.files,
		[NEW_RECEIPT_PATH]: writes[0]?.contents as string,
		[ACCEPTED_RECEIPT_INDEX_PATH]: writes[1]?.contents as string,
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







