/**
 * ACT-CLINEMM-VTK-CQ-02 — executable controls for the freshness status authority.
 *
 * Frozen case set: 27 cases — Q01–Q10 (CQ-01 invariants, revised multi-axis
 * output), C01–C12 (CQ-02 discriminators), IT1–IT5 (real receipt families +
 * live-inventory reconciliation + determinism).
 *
 * Controls are SYNTHETIC fixture observations layered (in memory) over the real
 * committed snapshot; no repository mutation, no external target, no receipt
 * command execution. Fixture-level results are SYNTHETIC, not live receipts.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	runCli,
	sha256Hex,
	type HostToolObservation,
	type Snapshot,
	type SnapshotEntry,
	type SnapshotOverride,
	type StatusReport,
	type SubjectObservation,
} from "./freshness-status.ts";
import {
	buildRegistrations,
	GATE_FLAKE_LOCK_PATH,
	GATE_KERNEL_RECEIPT,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_RUNNER_PATHS,
	VTK10_TERMINAL_REPORT_PATH,
	VTK10_UNCOMMITTED_ARTIFACT,
	type Registration,
} from "./registrations.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const baseReport = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

function subject(report: StatusReport, id: string): SubjectObservation {
	const s = report.subjects.find((x) => x.subjectId === id);
	if (s === undefined) throw new Error(`missing subject ${id}`);
	return s;
}
function reasonCodes(s: SubjectObservation): string[] {
	return s.applicability.reasons.map((r) => r.code);
}
function runOver(
	overrides: Record<string, SnapshotOverride>,
	options: {
		readonly observer?: HostToolObservation;
		readonly registrations?: readonly Registration[];
		readonly observeUncommittedArtifact?: (p: string) => string | null;
	} = {},
): StatusReport {
	return evaluateStatus(new FixtureSnapshot(base, overrides), {
		observer: options.observer ?? SUPPRESSED_OBSERVER,
		registrations: options.registrations,
		observeUncommittedArtifact: options.observeUncommittedArtifact,
	});
}

class MemSnapshot implements Snapshot {
	readonly ref = "synthetic";
	readonly commit = "synthetic-commit";
	readonly tree = "synthetic-tree";
	private readonly files: Record<string, string>;
	constructor(files: Record<string, string>) {
		this.files = files;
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
}

interface SynthKernelOptions {
	readonly includeRunners?: boolean;
	readonly dependencies?: readonly string[];
	readonly subjectId?: string;
}

/** A synthetic new-schema gate kernel whose complete binding yields CURRENT. */
function synthCompleteKernel(opts: SynthKernelOptions = {}): { snapshot: Snapshot; registration: Registration } {
	const subjectId = opts.subjectId ?? "synth.kernel";
	const files: Record<string, string> = {
		"synth/overlay.json": "overlay-bytes",
		"synth/contract.md": "contract-bytes",
		"synth/prod.ts": "prod-bytes",
		[GATE_LOCKFILE_PATH]: "lock-bytes",
		[GATE_PACKAGE_JSON_PATH]: JSON.stringify({ dependencies: { lemmascript: "0.6.21" } }),
		[GATE_FLAKE_LOCK_PATH]: JSON.stringify({ nodes: { nixpkgs: { locked: { rev: "rev-abc", repo: "nixpkgs" } } } }),
		"tools/formal-verification/qualify.sh": "#!/bin/sh\n",
		"tools/formal-verification/flake.nix": "{}\n",
	};
	for (const r of GATE_RUNNER_PATHS) files[r] = `runner:${r}`;
	const sha = (p: string): string => sha256Hex(files[p] as string);
	const entry: Record<string, unknown> = {
		scope: "BASE_PROOF_QUALIFICATION",
		verdict: "PASS",
		act_id: "SYNTH-ACT",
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
	};
	if (opts.includeRunners !== false) {
		const runnerIdentities: Record<string, string> = {};
		for (const r of GATE_RUNNER_PATHS) runnerIdentities[r] = sha(r);
		entry.runner_identities = runnerIdentities;
	}
	files["synth/kernel-receipt.json"] = JSON.stringify([entry]);
	const registration: Registration = {
		subjectId,
		family: "SYNTH",
		kind: "GATE_KERNEL",
		declaredScope: "synth.scope",
		historical: { disposition: "QUALIFIED", earnedLevel: "SYNTH", scope: "synth.scope", evidenceRoot: null },
		binding: {
			kind: "gate-canonical-receipt-json",
			receiptPath: "synth/kernel-receipt.json",
			primaryScope: "BASE_PROOF_QUALIFICATION",
			requiredScopes: ["BASE_PROOF_QUALIFICATION"],
			receiptSubjectMarker: "SYNTH",
			overlayId: "synth.overlay",
			kernelSymbol: "synthSym",
			requiredInputs: [
				{ path: "synth/overlay.json", role: "overlay" },
				{ path: "synth/contract.md", role: "frozen-contract" },
				{ path: "synth/prod.ts", role: "production-source" },
				{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
				...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
			],
		},
		dependencies: opts.dependencies ?? [],
		requalificationEntry: "tools/formal-verification/qualify.sh --kernel synth",
		requiredDafnyVersion: "4.11.0",
		requireSolverIdentity: true,
		selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
		readinessPrerequisites: ["tools/formal-verification/qualify.sh", "tools/formal-verification/flake.nix"],
	};
	return { snapshot: new MemSnapshot(files), registration };
}

const AA01 = "vtk-target.vtk-aa-01-auto-approval-authority";
const KERNEL = "vtk-kernel.renewal-budget";
const VTK09 = "vtk-target.vtk-09-publication-fencing";
const VTK10 = "vtk10.elm-obligation-eligibility";
const aa01Matched = subject(baseReport, AA01).sourceFreshness.matched;
const proofPath =
	aa01Matched.find((p) => p.endsWith(".dfy")) ??
	aa01Matched.find((p) => /model/.test(p)) ??
	(aa01Matched[0] as string);
const sourcePath =
	aa01Matched.find((p) => p.endsWith(".ts") && !p.includes("__tests__")) ??
	aa01Matched.find((p) => p.endsWith(".ts")) ??
	(aa01Matched[1] as string);
const otherMatchedPath = aa01Matched.find((p) => p !== proofPath && p !== sourcePath) as string;
const vtk09Reg = buildRegistrations().find((r) => r.subjectId === VTK09) as Registration;
const vtk09ReceiptPath = (vtk09Reg.binding as { receiptPath: string }).receiptPath;

// ---------------------------------------------------------------- Q01–Q10

test("Q01 unchanged complete binding is CURRENT (synthetic new-schema kernel)", () => {
	const { snapshot, registration } = synthCompleteKernel();
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const s = subject(report, "synth.kernel");
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.status).toBe("MATCHED");
	expect(s.sourceFreshness.completeness).toBe("COMPLETE_WHOLE_FILE");
	expect(s.toolchain.status).toBe("MATCHED");
	expect(s.applicability.status).toBe("CURRENT");
	expect(s.action.class).toBe("REUSE");
});

test("Q02 unrelated input change leaves every subject unaffected", () => {
	const report = runOver({ "docs/unrelated-cq02-fixture.txt": { replaceText: "changed\n" } });
	const before = baseReport.subjects.map((s) => [s.subjectId, s.applicability.status]);
	const after = report.subjects.map((s) => [s.subjectId, s.applicability.status]);
	expect(after).toEqual(before);
});

test("Q03 a changed production source input invalidates applicability (STALE)", () => {
	const report = runOver({ [sourcePath]: { replaceText: "mutated-source\n" } });
	const s = subject(report, AA01);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(sourcePath);
	expect(s.applicability.status).toBe("STALE");
});

test("Q04 a changed proof/correspondence input invalidates applicability (STALE)", () => {
	const report = runOver({ [proofPath]: { replaceText: "mutated-proof\n" } });
	const s = subject(report, AA01);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(proofPath);
	expect(s.applicability.status).toBe("STALE");
});

test("Q05 an observer/host tool version is NOT a source or toolchain change", () => {
	const observer: HostToolObservation = {
		dafny: "4.12.0",
		node: "v26.0.0",
		bun: "9.9.9",
		recordedToolPath: { path: "/run/current-system/sw/bin/z3", observed: "absent" },
		probeErrors: [],
	};
	const report = runOver({}, { observer });
	const s = subject(report, KERNEL);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.status).not.toBe("CHANGED");
	expect(s.toolchain.status).toBe("INCOMPLETE");
	expect(s.toolchain.status).not.toBe("CHANGED");
	expect(reasonCodes(s)).not.toContain("TOOLCHAIN_INPUT_CHANGED");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.observerEnvironment.dafny).toBe("4.12.0");
});

test("Q06 a deleted/missing recorded input invalidates identity (CHANGED, not hidden)", () => {
	const report = runOver({ [proofPath]: { delete: true } });
	const s = subject(report, AA01);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.missing).toContain(proofPath);
	expect(reasonCodes(s)).toContain("INPUT_MISSING");
	expect(s.applicability.status).toBe("STALE");
});

test("Q07 invalid receipt verdict -> no STALE claim without a valid baseline (UNKNOWN)", () => {
	const report = runOver({
		[vtk09ReceiptPath]: {
			transformText: (t) => t.replace("VTK_CANONICAL_QUALIFICATION=PASS", "VTK_CANONICAL_QUALIFICATION=FAIL"),
		},
	});
	const s = subject(report, VTK09);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.baseline.valid).toBe(false);
	expect(reasonCodes(s)).toContain("RECEIPT_VERDICT_NOT_PASS");
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("STALE");
	expect(reasonCodes(s)).toContain("KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE");
});

test("Q08 an absent registered dependency -> UNKNOWN (never CURRENT)", () => {
	const { snapshot, registration } = synthCompleteKernel({ dependencies: ["missing.subject"] });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const s = subject(report, "synth.kernel");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(reasonCodes(s)).toContain("DEPENDENCY_UNRESOLVED");
});

test("Q09 a dependency cycle -> UNKNOWN with explicit cycle diagnostic", () => {
	const a = synthCompleteKernel({ subjectId: "synth.cycle-a", dependencies: ["synth.cycle-b"] });
	const b = synthCompleteKernel({ subjectId: "synth.cycle-b", dependencies: ["synth.cycle-a"] });
	const report = evaluateStatus(a.snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [a.registration, b.registration],
	});
	const sa = subject(report, "synth.cycle-a");
	const sb = subject(report, "synth.cycle-b");
	expect(sa.applicability.status).toBe("UNKNOWN");
	expect(sb.applicability.status).toBe("UNKNOWN");
	const all = [...reasonCodes(sa), ...reasonCodes(sb)];
	expect(all).toContain("DEPENDENCY_CYCLE");
});

test("Q10 incomplete legacy binding (unrecorded required runners) is never CURRENT", () => {
	const { snapshot, registration } = synthCompleteKernel({ includeRunners: false });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const s = subject(report, "synth.kernel");
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.completeness).toBe("LEGACY_PARTIAL");
	expect(s.sourceFreshness.unrecordedRequired.length).toBeGreaterThan(0);
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("CURRENT");
});

// ---------------------------------------------------------------- C01–C12

test("C01 legacy accepted scope with incomplete runner/tool binding is never CURRENT", () => {
	const s = subject(baseReport, KERNEL);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.completeness).toBe("LEGACY_PARTIAL");
	expect(s.sourceFreshness.unrecordedRequired).toContain("tools/formal-verification/gate/kernels.ts");
	expect(s.sourceFreshness.unrecordedRequired).toContain("tools/formal-verification/gate/vtk-qualify.ts");
	expect(reasonCodes(s)).toContain("LEGACY_UNRECORDED_REQUIRED_INPUTS");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("CURRENT");
});

test("C02 historical absolute tool path absent -> source preserved, no semantic change claim", () => {
	const observer: HostToolObservation = {
		dafny: null,
		node: null,
		bun: null,
		recordedToolPath: { path: "/run/current-system/sw/bin/z3", observed: "absent" },
		probeErrors: [],
	};
	const report = runOver({}, { observer });
	const s = subject(report, KERNEL);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.status).not.toBe("CHANGED");
	expect(s.toolchain.status).not.toBe("CHANGED");
	const pathComp = s.toolchain.components.find((c) => c.name === "historical_tool_path");
	expect(pathComp?.status).toBe("NOT_APPLICABLE");
	expect(pathComp?.observed).toBe("absent");
	expect(s.readiness.status).toBe("READY");
	expect(reasonCodes(s)).not.toContain("TOOLCHAIN_INPUT_CHANGED");
});

test("C03 a bound toolchain input change is surfaced despite unavailable executables", () => {
	const report = runOver({ [GATE_LOCKFILE_PATH]: { replaceText: "changed-lockfile\n" } });
	const s = subject(report, KERNEL);
	expect(s.observerEnvironment.dafny).toBeNull();
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(GATE_LOCKFILE_PATH);
	expect(s.applicability.status).toBe("STALE");
});

test("C04 manifest hashes match but acceptance evidence missing / wrong scope is not CURRENT", () => {
	const missing = runOver({ [VTK10_TERMINAL_REPORT_PATH]: { delete: true } });
	const s1 = subject(missing, VTK10);
	expect(s1.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s1.baseline.valid).toBe(false);
	expect(reasonCodes(s1)).toContain("ACCEPTANCE_REPORT_MISSING");
	expect(s1.applicability.status).toBe("UNKNOWN");

	const wrong = runOver({
		[VTK10_TERMINAL_REPORT_PATH]: {
			transformText: (t) => t.replace("TERMINAL_DISPOSITION=D1 ", "TERMINAL_DISPOSITION=D2 "),
		},
	});
	const s2 = subject(wrong, VTK10);
	expect(s2.baseline.valid).toBe(false);
	expect(reasonCodes(s2)).toContain("ACCEPTANCE_DISPOSITION_MISMATCH");
	expect(s2.applicability.status).toBe("UNKNOWN");
});

test("C05 VTK-10 source matches but compiled artifact not commit-bound -> no compiled CURRENT", () => {
	const recordedSha = subject(baseReport, VTK10).artifactBinding[0]?.recordedSha256 ?? null;
	expect(recordedSha).not.toBeNull();
	const report = runOver(
		{},
		{
			observeUncommittedArtifact: (p) => (p === VTK10_UNCOMMITTED_ARTIFACT ? recordedSha : null),
		},
	);
	const s = subject(report, VTK10);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.unobservable).toContain(VTK10_UNCOMMITTED_ARTIFACT);
	expect(s.artifactBinding[0]?.commitBound).toBe(false);
	expect(s.artifactBinding[0]?.workingTreeObservation).toBe("matches-recorded");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("CURRENT");
});

test("C06 source mismatch plus unrelated missing input preserves both typed reasons", () => {
	const report = runOver({ [sourcePath]: { replaceText: "x\n" }, [otherMatchedPath]: { delete: true } });
	const s = subject(report, AA01);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(sourcePath);
	expect(s.sourceFreshness.missing).toContain(otherMatchedPath);
	expect(reasonCodes(s)).toContain("INPUT_CHANGED");
	expect(reasonCodes(s)).toContain("INPUT_MISSING");
	expect(s.applicability.status).toBe("STALE");
});

test("C07 malformed receipt and duplicate registration never yield CURRENT", () => {
	const malformed = runOver({ [GATE_KERNEL_RECEIPT]: { replaceText: "{ not json" } });
	const s = subject(malformed, KERNEL);
	expect(s.baseline.valid).toBe(false);
	expect(reasonCodes(s)).toContain("RECEIPT_PARSE_ERROR");
	expect(s.applicability.status).toBe("UNKNOWN");

	const { snapshot, registration } = synthCompleteKernel();
	const dup = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [registration, registration],
	});
	const ds = subject(dup, "synth.kernel");
	expect(reasonCodes(ds)).toContain("DUPLICATE_REGISTRATION");
	expect(ds.applicability.status).toBe("UNKNOWN");
	expect(ds.applicability.status).not.toBe("CURRENT");
});

test("C08 changed object type and deletion/rename invalidate identity (no path alias)", () => {
	const typeChanged = runOver({ [proofPath]: { typeChangeTo: "symlink" } });
	const t = subject(typeChanged, AA01);
	expect(t.sourceFreshness.status).toBe("CHANGED");
	expect(t.sourceFreshness.changed).toContain(proofPath);
	expect(reasonCodes(t)).toContain("INPUT_OBJECT_TYPE_CHANGED");
	expect(t.applicability.status).toBe("STALE");

	const renamedPath = "apps/vscode/src/sdk/cq02-renamed-fixture.ts";
	const renamed = runOver({ [proofPath]: { delete: true }, [renamedPath]: { aliasOf: proofPath } });
	const r = subject(renamed, AA01);
	expect(r.sourceFreshness.status).toBe("CHANGED");
	expect(r.sourceFreshness.missing).toContain(proofPath);
	expect(r.sourceFreshness.matched).not.toContain(renamedPath);
	expect(r.sourceFreshness.changed).not.toContain(renamedPath);
});

test("C09 new or removed roster subject is discovered and reconciled", () => {
	const added = synthCompleteKernel({ subjectId: "synth.new-subject" });
	const withAdded = evaluateStatus(base, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [...buildRegistrations(), added.registration],
	});
	expect(withAdded.subjects.some((s) => s.subjectId === "synth.new-subject")).toBe(true);
	expect(withAdded.baselineReconciliation?.added).toContain("synth.new-subject");

	const removedId = "vtk-family.cfp";
	const removedRegs = buildRegistrations().filter((r) => r.subjectId !== removedId);
	const withRemoved = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER, registrations: removedRegs });
	expect(withRemoved.subjects.some((s) => s.subjectId === removedId)).toBe(false);
	expect(withRemoved.baselineReconciliation?.removed).toContain(removedId);
});

test("C10 a pinned snapshot is immune to later HEAD moves and dirty working bytes", () => {
	const dir = mkdtempSync(join(tmpdir(), "cq02-snapshot-"));
	try {
		const git = (args: string[]) => spawnSync("git", args, { cwd: dir, encoding: "utf8" });
		git(["init", "-q"]);
		git(["config", "user.email", "cq02@example.test"]);
		git(["config", "user.name", "cq02"]);
		writeFileSync(join(dir, "file.txt"), "committed-v1\n");
		git(["add", "file.txt"]);
		git(["commit", "-q", "-m", "c1"]);
		const first = (git(["rev-parse", "HEAD"]).stdout ?? "").trim();
		// Advance HEAD and dirty the working tree after pinning.
		writeFileSync(join(dir, "file.txt"), "committed-v2\n");
		git(["add", "file.txt"]);
		git(["commit", "-q", "-m", "c2"]);
		writeFileSync(join(dir, "file.txt"), "dirty-uncommitted\n");
		const pinned = new GitSnapshot(dir, first);
		expect(pinned.read("file.txt").sha256).toBe(sha256Hex("committed-v1\n"));
		const head = new GitSnapshot(dir, "HEAD");
		expect(head.read("file.txt").sha256).toBe(sha256Hex("committed-v2\n"));
		expect(pinned.commit).not.toBe(head.commit);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("C11 a receipt-supplied command string is never executed; only registered metadata is reported", () => {
	const sentinel = join(tmpdir(), `cq02-sentinel-${Date.now()}-${Math.random().toString(16).slice(2)}`);
	const report = runOver({
		[vtk09ReceiptPath]: { transformText: (t) => `${t}\nREQUALIFICATION_COMMAND=touch ${sentinel}\n` },
	});
	const s = subject(report, VTK09);
	expect(existsSync(sentinel)).toBe(false);
	expect(s.readiness.registeredEntry).toBe(
		"tools/formal-verification/qualify.sh --target vtk-09-publication-fencing",
	);
	expect(JSON.stringify(report)).not.toContain(sentinel);
});

test("C12 optional strict mode fails required non-CURRENT selection; read-only inventory remains useful", () => {
	const out1: string[] = [];
	expect(runCli(["--strict"], { snapshot: base, stdout: (s) => out1.push(s) })).toBe(2);
	const out2: string[] = [];
	expect(runCli(["--strict", "--require", VTK09], { snapshot: base, stdout: (s) => out2.push(s) })).toBe(1);
	const out3: string[] = [];
	expect(runCli(["--human"], { snapshot: base, stdout: (s) => out3.push(s) })).toBe(0);
	expect(out3.join("")).toContain("CQ-02 qualification freshness status");
});

// ---------------------------------------------------------------- IT1–IT5

test("IT1 real gate-kernel receipt family: historical retained, legacy binding incomplete", () => {
	const s = subject(baseReport, KERNEL);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.historicalAssurance.receiptIdentity).not.toBeNull();
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.matched.length).toBeGreaterThan(0);
	expect(s.sourceFreshness.changed.length).toBe(0);
	expect(s.sourceFreshness.completeness).toBe("LEGACY_PARTIAL");
	expect(s.toolchain.status).toBe("INCOMPLETE");
});

test("IT2 real VTK-09 richest-binding target receipt: STALE with changed + unrecorded required", () => {
	const s = subject(baseReport, VTK09);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain("tools/formal-verification/gate/kernels.ts");
	expect(s.sourceFreshness.changed).toContain("tools/formal-verification/gate/vtk-qualify.ts");
	expect(s.sourceFreshness.unrecordedRequired).toContain("apps/vscode/src/sdk/SdkController.ts");
	expect(s.sourceFreshness.unrecordedRequired).toContain("tools/formal-verification/package-lock.json");
	expect(s.applicability.status).toBe("STALE");
	expect(s.action.class).toBe("REGISTERED_REQUALIFICATION_CANDIDATE");
});

test("IT3 real VTK-10-02 manifest + accepted qualification evidence", () => {
	const s = subject(baseReport, VTK10);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.unobservable).toContain(VTK10_UNCOMMITTED_ARTIFACT);
	expect(s.artifactBinding.length).toBe(1);
	expect(s.artifactBinding[0]?.commitBound).toBe(false);
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.readiness.status).toBe("READY");
});

test("IT4 live inventory reconciles the 21-subject CQ-01 census", () => {
	expect(baseReport.summary.subjectCount).toBe(21);
	expect(baseReport.summary.historical).toEqual({ QUALIFIED: 14, PARTIAL: 2, NOT_QUALIFIED: 1, UNKNOWN: 4 });
	expect(baseReport.baselineReconciliation).not.toBeNull();
	expect(baseReport.baselineReconciliation?.censusSubjectCount).toBe(21);
	expect(baseReport.baselineReconciliation?.added).toEqual([]);
	expect(baseReport.baselineReconciliation?.removed).toEqual([]);
});

test("IT5 deterministic result over one pinned snapshot", () => {
	const a = evaluateStatus(new FixtureSnapshot(base, {}), { observer: SUPPRESSED_OBSERVER });
	const b = evaluateStatus(new FixtureSnapshot(base, {}), { observer: SUPPRESSED_OBSERVER });
	expect(JSON.stringify(a.subjects)).toBe(JSON.stringify(b.subjects));
	expect(JSON.stringify({ ...a.summary, elapsedMs: 0 })).toBe(JSON.stringify({ ...b.summary, elapsedMs: 0 }));
});
