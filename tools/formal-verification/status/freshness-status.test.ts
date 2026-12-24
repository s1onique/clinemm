/**
 * ACT-CLINEMM-VTK-CQ-02 + ACT-CLINEMM-VTK-CQ-02-C1 — executable controls for the
 * freshness status authority.
 *
 * Frozen case set: 37 cases — the 27 CQ-02 guarantees (Q01–Q10, C01–C12,
 * IT1–IT5) PLUS the 10 C1 integrity controls (C1-01…C1-10) added by CQ-02-C1.
 *
 * Adjusted (formerly too broad) assertions, with rationale:
 *  - readiness `READY` → `REGISTERED` (C02, IT3): READY over-claimed selected-
 *    environment EXECUTION readiness from committed prerequisites alone (F4).
 *    REGISTERED states only that the registered requalification entry and its
 *    committed prerequisite files are present; `executionReadiness` is always
 *    NOT_ESTABLISHED from a read-only observation.
 *  - the synthetic kernel receipt's `act_id` is now the EXACT subject token
 *    `SYNTH` (was `SYNTH-ACT`): F2 requires exact act-id token correspondence,
 *    so a coarse substring match no longer passes.
 *
 * Controls are SYNTHETIC fixture observations layered (in memory) over the real
 * committed snapshot; no repository mutation, no external target, no receipt
 * command execution. Fixture-level results are SYNTHETIC, not live receipts.
 * The one REAL_PRODUCTION_SEAM proof is the genuine qualification receipt
 * published in the ACT evidence and selected by the accepted-receipt index.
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
	inputClosureFingerprint,
	loadAcceptedReceiptIndex,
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
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	buildRegistrations,
	ESPC02_SUBJECT_ID,
	SDT05_SUBJECT_ID,
	SDT02_SUBJECT_ID,
	OPD_TARGET_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	GATE_KERNEL_RECEIPT,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_RUNNER_PATHS,
	STATUS_POLICY_SOURCE_PATHS,
	VTK10_EVIDENCE_ROOT,
	VTK10_MANIFEST_PATH,
	VTK10_TERMINAL_REPORT_PATH,
	VTK10_UNCOMMITTED_ARTIFACT,
	VTK10_VERIFICATION_LOG_PATH,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const baseReport = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

/**
 * ACT-CLINEMM-VTK-CQ-03-C1 fixture adjustment (documented).
 *
 * `vtk-kernel.renewal-budget` now carries a GENUINE accepted successor
 * (ACC-CQ03-RENEWAL-BUDGET-4c934ed61388) in the committed accepted-receipt
 * index, so its live baseline is that successor receipt rather than the legacy
 * VTK-07 receipt family. The Q05/C01/C02/C07/IT1 controls are about the LEGACY
 * receipt family (incomplete binding must never be CURRENT), so they evaluate
 * the SAME live committed snapshot with the successor acceptance removed from
 * the EVALUATED index only. Nothing is mutated: the real committed index is
 * read and the override lives in memory. Assertion strength is unchanged.
 */
const LEGACY_INDEX_OVERRIDE: SnapshotOverride = (() => {
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) return {};
	const parsed = JSON.parse(text) as { schema: string; entries: Array<{ subjectId?: unknown }> };
	const kept = parsed.entries.filter((e) => e.subjectId !== "vtk-kernel.renewal-budget");
	return { replaceText: `${JSON.stringify({ schema: parsed.schema, entries: kept }, null, 2)}\n` };
})();
const legacyBaseReport = evaluateStatus(
	new FixtureSnapshot(base, { [ACCEPTED_RECEIPT_INDEX_PATH]: LEGACY_INDEX_OVERRIDE }),
	{ observer: SUPPRESSED_OBSERVER },
);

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
	/**
	 * CQ-03 (W1.3) — synthetic provenance seam. `commit -> {tree, files}` models
	 * an IMMUTABLE historical execution subject: the blob hashes are those the
	 * subject commit carried, independent of the evaluated snapshot's files.
	 */
	private readonly subjects: Record<string, { readonly tree: string; readonly files: Record<string, string> }>;
	constructor(
		files: Record<string, string>,
		subjects: Record<string, { readonly tree: string; readonly files: Record<string, string> }> = {},
	) {
		this.files = files;
		this.subjects = subjects;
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

interface SynthKernelOptions {
	readonly includeRunners?: boolean;
	readonly dependencies?: readonly string[];
	readonly subjectId?: string;
	readonly mutate?: (entry: Record<string, unknown>) => void;
	readonly extraFiles?: Record<string, string>;
}

/** A synthetic new-schema gate kernel whose complete binding yields CURRENT. */
function synthCompleteKernel(opts: SynthKernelOptions = {}): {
	snapshot: Snapshot;
	registration: Registration;
	files: Record<string, string>;
} {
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
		act_id: subjectId,
		// F2: exact act-id token correspondence and explicit fingerprint algorithm.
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
	};
	if (opts.includeRunners !== false) {
		const runnerIdentities: Record<string, string> = {};
		for (const r of GATE_RUNNER_PATHS) runnerIdentities[r] = sha(r);
		entry.runner_identities = runnerIdentities;
	}
	files["synth/kernel-receipt.json"] = JSON.stringify([entry]);
	if (opts.mutate !== undefined) {
		// Re-serialize the receipt entry after a targeted mutation.
		const mutated = { ...entry };
		opts.mutate(mutated);
		files["synth/kernel-receipt.json"] = JSON.stringify([mutated]);
	}
	if (opts.extraFiles !== undefined) Object.assign(files, opts.extraFiles);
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
			receiptSubjectMarker: subjectId,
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
	return { snapshot: new MemSnapshot(files), registration, files };
}

interface AcceptedKernelOptions extends SynthKernelOptions {
	readonly acceptanceId?: string;
	readonly acceptanceState?: "ACCEPTED" | "REJECTED" | "INCOMPLETE";
	readonly indexOverrides?: Record<string, unknown>;
	readonly extraAcceptedEntries?: Record<string, unknown>[];
	readonly snapshotExtraFiles?: Record<string, string>;
}

/**
 * F5 fixture: ONE new ACCEPTED receipt for the synthetic kernel, published at a
 * NEW path through the repository-owned accepted-receipt index, while the
 * historical receipt at the registration's original path stays byte-identical.
 */
function synthAcceptedKernel(opts: AcceptedKernelOptions = {}): {
	snapshot: Snapshot;
	registration: Registration;
	newReceiptPath: string;
	historicalReceiptPath: string;
	fingerprint: string | null;
	files: Record<string, string>;
	subjects: Record<string, { readonly tree: string; readonly files: Record<string, string> }>;
} {
	const baseSynth = synthCompleteKernel(opts);
	const files = { ...baseSynth.files };
	const reg = baseSynth.registration;
	const binding = reg.binding as GateKernelBinding;
	const historicalReceiptPath = binding.receiptPath;
	const newReceiptPath = `synth/accepted/${reg.subjectId}-receipt-c1.json`;
	const receiptText = files[historicalReceiptPath] as string;
	files[newReceiptPath] = receiptText;
	const requiredPaths = binding.requiredInputs.map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(files[p] as string);
	const fingerprint = inputClosureFingerprint(recorded, requiredPaths);
	const qualifiedCommit = "a".repeat(40);
	const qualifiedTree = "b".repeat(40);
	// Immutable subject snapshot: the blobs the acceptance actually qualified.
	// Later evaluated-snapshot changes must NOT re-bind provenance.
	const subjectFiles: Record<string, string> = {};
	for (const p of requiredPaths) subjectFiles[p] = files[p] as string;
	const subjects = { [qualifiedCommit]: { tree: qualifiedTree, files: subjectFiles } };
	const entry: Record<string, unknown> = {
		acceptanceId: opts.acceptanceId ?? "ACC-C1-SYNTH-001",
		subjectId: reg.subjectId,
		qualificationScope: reg.declaredScope,
		requestedScope: reg.declaredScope,
		receiptPath: newReceiptPath,
		receiptSha256: sha256Hex(receiptText),
		requiredScopes: [...binding.requiredScopes],
		inputFingerprint: fingerprint,
		acceptanceState: opts.acceptanceState ?? "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-02-C1",
		qualifiedSubjectCommit: qualifiedCommit,
		qualifiedSubjectTree: qualifiedTree,
		...(opts.indexOverrides ?? {}),
	};
	const index = {
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: [entry, ...(opts.extraAcceptedEntries ?? [])],
	};
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify(index);
	if (opts.snapshotExtraFiles !== undefined) Object.assign(files, opts.snapshotExtraFiles);
	return {
		snapshot: new MemSnapshot(files, subjects),
		registration: reg,
		newReceiptPath,
		historicalReceiptPath,
		fingerprint,
		files,
		subjects,
	};
}

const AA01 = "vtk-target.vtk-aa-01-auto-approval-authority";
const KERNEL = "vtk-kernel.renewal-budget";
const VTK09 = "vtk-target.vtk-09-publication-fencing";
const VTK10 = "vtk10.elm-obligation-eligibility";

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — the LEGACY `sha256-manifest` + uncommitted compiled
 * consumer artifact registration class is PRESERVED as an explicit fixture. The
 * live VTK-10 subject now carries the narrower typed `canonical-compiled-artifact`
 * binding; the legacy class (an uncommitted gitignored artifact that is not
 * commit-bound → `unobservable` → never compiled-CURRENT) must keep working for
 * any registration that still declares it.
 */
const VTK10_LEGACY_SUBJECT = "legacy.vtk10-manifest";
function legacyVtk10ManifestRegistration(): Registration {
	return {
		subjectId: VTK10_LEGACY_SUBJECT,
		family: "VTK-10-LEGACY",
		kind: "ACT_LOCAL_QUALIFICATION",
		declaredScope: "ACT_CLINEMM_VTK_10_02_ELM_OBLIGATION_ELIGIBILITY_QUALIFICATION",
		historical: {
			disposition: "QUALIFIED",
			earnedLevel: "V3",
			scope: "VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED",
			evidenceRoot: VTK10_EVIDENCE_ROOT,
		},
		binding: {
			kind: "sha256-manifest",
			receiptPath: VTK10_MANIFEST_PATH,
			manifestSectionBases: {
				"# Production subject blob hashes (Elm closure + compiled kernel):": "apps/vscode/elm/task-work-ledger",
				"# ACT-local development-only artifacts:": "",
				"# ACT-local production-seam test:": "",
			},
			manifestExcludeSections: ["# Evidence file hashes (this directory, excluding MANIFEST.txt):"],
			uncommittedArtifacts: [VTK10_UNCOMMITTED_ARTIFACT],
			recordedToolsFixed: { dafny: "4.11.0", solver_version: "4.16.0" },
			evidenceSectionHeader: "# Evidence file hashes (this directory, excluding MANIFEST.txt):",
			evidenceSectionBase: VTK10_EVIDENCE_ROOT,
			acceptance: {
				reportPath: VTK10_TERMINAL_REPORT_PATH,
				dispositionKey: "TERMINAL_DISPOSITION",
				requiredDispositionPrefix: "D1 ",
				requiredScopeLabel: "VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED",
				verificationLogPath: VTK10_VERIFICATION_LOG_PATH,
				expectedVerify: [
					{ file: "vtk10.elm-obligation-eligibility.model.dfy", verified: 3, errors: 0 },
					{ file: "vtk10.elm-obligation-eligibility.spec.dfy", verified: 53, errors: 0 },
					{ file: "vtk10.elm-obligation-eligibility.census.dfy", verified: 5, errors: 0 },
				],
			},
		},
		dependencies: [],
		requalificationEntry:
			"bun tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts --check",
		requiredDafnyVersion: "4.11.0",
		requireSolverIdentity: true,
		selectedEnvironment: null,
		readinessPrerequisites: [
			"tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts",
			"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.model.dfy",
			"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.spec.dfy",
			"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.dfy",
		],
	};
}

/** Evaluate the SAME live committed snapshot with the legacy registration added. */
function legacyReport(
	overrides: Record<string, SnapshotOverride>,
	options: {
		readonly observer?: HostToolObservation;
		readonly observeUncommittedArtifact?: (p: string) => string | null;
	} = {},
): StatusReport {
	return runOver(overrides, {
		observer: options.observer,
		observeUncommittedArtifact: options.observeUncommittedArtifact,
		registrations: [...buildRegistrations(), legacyVtk10ManifestRegistration()],
	});
}

/**
 * ACT-CLINEMM-CQ-06-C1 fixture isolation (documented, causal).
 *
 * C05 and IT3 assert the LEGACY class property: `source matches` + an
 * UNCOMMITTED compiled consumer artifact that is NOT commit-bound ⇒ no compiled
 * CURRENT (`INCOMPLETE` freshness + `UNKNOWN` applicability). Evaluated against
 * LIVE HEAD that premise is false for a purely factual reason: the real
 * VTK-10-02 MANIFEST.txt recorded the digests of the subject it qualified, and
 * seven recorded production/ACT-local inputs have legitimately changed since
 * (Elm `src/{Codec,Domain,Transition}.elm`; `vtk10.elm-eligibility.{adapter,
 * adverse,l2-witness}.ts`; `vtk10.elm-witness.L2Witness.elm`). A proven change
 * outranks INCOMPLETE by the documented saturation, so live HEAD yields
 * `CHANGED` — correct policy, but it does not exercise the intended property.
 *
 * The isolating input is therefore the REAL recorded subject: the commit that
 * last wrote the manifest. Nothing is synthesized or mutated; the same manifest
 * bytes and the same acceptance evidence are evaluated against the immutable
 * Git tree they actually recorded, where the recorded digests DO match and the
 * uncommitted compiled artifact is the only gap. The live-HEAD verdict is
 * pinned separately by C05L so the drift can never disappear silently.
 */
const VTK10_MANIFEST_RECORDED_SUBJECT = (() => {
	const r = spawnSync("git", ["log", "-1", "--format=%H", "--", VTK10_MANIFEST_PATH], {
		cwd: REPO_ROOT,
		encoding: "utf8",
	});
	const sha = (r.stdout ?? "").trim();
	return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
})();
const legacyRecordedSubjectSnapshot =
	VTK10_MANIFEST_RECORDED_SUBJECT !== null ? new GitSnapshot(REPO_ROOT, VTK10_MANIFEST_RECORDED_SUBJECT) : null;

function legacyReportAtRecordedSubject(
	overrides: Record<string, SnapshotOverride>,
	options: {
		readonly observer?: HostToolObservation;
		readonly observeUncommittedArtifact?: (p: string) => string | null;
	} = {},
): StatusReport {
	if (legacyRecordedSubjectSnapshot === null) {
		throw new Error(`cannot resolve the recorded subject commit for ${VTK10_MANIFEST_PATH}`);
	}
	return evaluateStatus(new FixtureSnapshot(legacyRecordedSubjectSnapshot, overrides), {
		observer: options.observer ?? SUPPRESSED_OBSERVER,
		observeUncommittedArtifact: options.observeUncommittedArtifact,
		registrations: [...buildRegistrations(), legacyVtk10ManifestRegistration()],
	});
}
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
	const report = runOver({ [ACCEPTED_RECEIPT_INDEX_PATH]: LEGACY_INDEX_OVERRIDE }, { observer });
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
	const s = subject(legacyBaseReport, KERNEL);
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
	const report = runOver({ [ACCEPTED_RECEIPT_INDEX_PATH]: LEGACY_INDEX_OVERRIDE }, { observer });
	const s = subject(report, KERNEL);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.status).not.toBe("CHANGED");
	expect(s.toolchain.status).not.toBe("CHANGED");
	const pathComp = s.toolchain.components.find((c) => c.name === "historical_tool_path");
	expect(pathComp?.status).toBe("NOT_APPLICABLE");
	expect(pathComp?.observed).toBe("absent");
	// F4 (adjusted): committed prerequisites establish REGISTERED, never READY execution readiness.
	expect(s.readiness.status).toBe("REGISTERED");
	expect(s.readiness.executionReadiness).toBe("NOT_ESTABLISHED");
	expect(reasonCodes(s)).not.toContain("TOOLCHAIN_INPUT_CHANGED");
});

/**
 * ACT-CLINEMM-CQ-06-C1 fixture adjustment (documented, causal).
 *
 * C03 asserts that a bound toolchain input change is SURFACED (CHANGED +
 * `changed` names the lockfile) and that, with a VALID accepted baseline, it
 * invalidates applicability to STALE. It evaluated the LIVE committed index,
 * whose accepted successor for `vtk-kernel.renewal-budget`
 * (ACC-CQ03-RENEWAL-BUDGET-4c934ed61388) names execution subject b0108faa…,
 * absent from this checkout. The status authority therefore refuses STALE and
 * reports UNKNOWN with ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE plus
 * KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE — the CHANGE is still surfaced, but
 * the baseline gate withholds a STALE claim. That is intended fail-closed
 * policy, not a precedence defect.
 *
 * The isolating input is the SAME documented LEGACY_INDEX_OVERRIDE that Q05,
 * C01, C02 and C07 already use (the successor is removed from the EVALUATED
 * index only; nothing is mutated, the real committed index is read). Assertion
 * strength is UNCHANGED — and C03L below additionally pins the live-index
 * behaviour so the typed reasons can never be silently dropped.
 */
test("C03 a bound toolchain input change is surfaced despite unavailable executables", () => {
	const report = runOver({
		[ACCEPTED_RECEIPT_INDEX_PATH]: LEGACY_INDEX_OVERRIDE,
		[GATE_LOCKFILE_PATH]: { replaceText: "changed-lockfile\n" },
	});
	const s = subject(report, KERNEL);
	expect(s.observerEnvironment.dafny).toBeNull();
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(GATE_LOCKFILE_PATH);
	expect(s.applicability.status).toBe("STALE");
});

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 fixture correction (documented, causal).
 *
 * C03L pins the baseline-unavailable discrimination for a changed bound input.
 * The prior fixture ran against the LIVE renewal acceptance, whose recorded
 * execution commit happened to resolve in this checkout, so its baseline was
 * VALID and the correct verdict was STALE — not the UNKNOWN the fixture assumed.
 * The premise (unavailable qualifying-subject provenance) must therefore be
 * CONTROLLED, not inferred from checkout object availability.
 *
 * Both cases are exercised over the SAME synthetic accepted-kernel subject
 * (`synthAcceptedKernel`) with a changed required bound input:
 *  - provenance UNAVAILABLE (no synthetic subject map) ⇒ CHANGED, UNKNOWN,
 *    baseline invalid, typed unavailable + input-mismatch reasons conserved,
 *    never STALE/CURRENT (the prior C03 discrimination);
 *  - provenance ESTABLISHED ⇒ CHANGED, STALE, never CURRENT.
 * The change to the subject's bound input is identical in both, so the ONLY
 * difference is qualifying-subject provenance availability. Assertion strength
 * is unchanged and independent of any Git object presence in the checkout.
 */
const CHANGED_LOCKFILE = "changed-lockfile\n";

test("C03L unavailable qualifying-subject provenance: changed input never yields STALE/CURRENT", () => {
	const a = synthAcceptedKernel();
	// Evaluated snapshot: same files, bound lockfile input changed. Provenance
	// seam intentionally empty ⇒ qualifying-subject provenance is UNAVAILABLE.
	const evaluatedFiles = { ...a.files, [GATE_LOCKFILE_PATH]: CHANGED_LOCKFILE };
	const unavailable = new MemSnapshot(evaluatedFiles);
	const report = evaluateStatus(unavailable, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [a.registration],
	});
	const s = subject(report, a.registration.subjectId);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(GATE_LOCKFILE_PATH);
	expect(s.baseline.valid).toBe(false);
	expect(reasonCodes(s)).toContain("ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE");
	expect(reasonCodes(s)).toContain("KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE");
	expect(reasonCodes(s)).toContain("INPUT_CHANGED");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("STALE");
	expect(s.applicability.status).not.toBe("CURRENT");
});

test("C03L established qualifying-subject provenance: same change yields STALE, never CURRENT", () => {
	const a = synthAcceptedKernel();
	// Identical evaluated-snapshot change; provenance seam ESTABLISHED (the
	// synthetic accepted subject resolves), so the baseline stays valid.
	const evaluatedFiles = { ...a.files, [GATE_LOCKFILE_PATH]: CHANGED_LOCKFILE };
	const established = new MemSnapshot(evaluatedFiles, a.subjects);
	const report = evaluateStatus(established, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [a.registration],
	});
	const s = subject(report, a.registration.subjectId);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed).toContain(GATE_LOCKFILE_PATH);
	expect(s.baseline.valid).toBe(true);
	expect(reasonCodes(s)).toContain("INPUT_CHANGED");
	expect(reasonCodes(s)).not.toContain("ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE");
	expect(s.applicability.status).toBe("STALE");
	expect(s.applicability.status).not.toBe("CURRENT");
});

test("C04 legacy manifest: hashes match but acceptance evidence missing / wrong scope is not CURRENT", () => {
	const missing = legacyReport({ [VTK10_TERMINAL_REPORT_PATH]: { delete: true } });
	const s1 = subject(missing, VTK10_LEGACY_SUBJECT);
	expect(s1.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s1.baseline.valid).toBe(false);
	expect(reasonCodes(s1)).toContain("ACCEPTANCE_REPORT_MISSING");
	expect(s1.applicability.status).toBe("UNKNOWN");

	const wrong = legacyReport({
		[VTK10_TERMINAL_REPORT_PATH]: {
			transformText: (t) => t.replace("TERMINAL_DISPOSITION=D1 ", "TERMINAL_DISPOSITION=D2 "),
		},
	});
	const s2 = subject(wrong, VTK10_LEGACY_SUBJECT);
	expect(s2.baseline.valid).toBe(false);
	expect(reasonCodes(s2)).toContain("ACCEPTANCE_DISPOSITION_MISMATCH");
	expect(s2.applicability.status).toBe("UNKNOWN");
});

test("C05 legacy manifest: source matches but uncommitted compiled artifact not commit-bound -> no compiled CURRENT", () => {
	const recordedSha =
		subject(legacyReportAtRecordedSubject({}), VTK10_LEGACY_SUBJECT).artifactBinding[0]?.recordedSha256 ?? null;
	expect(recordedSha).not.toBeNull();
	const report = legacyReportAtRecordedSubject(
		{},
		{
			observeUncommittedArtifact: (p) => (p === VTK10_UNCOMMITTED_ARTIFACT ? recordedSha : null),
		},
	);
	const s = subject(report, VTK10_LEGACY_SUBJECT);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.unobservable).toContain(VTK10_UNCOMMITTED_ARTIFACT);
	expect(s.artifactBinding[0]?.commitBound).toBe(false);
	expect(s.artifactBinding[0]?.workingTreeObservation).toBe("matches-recorded");
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.status).not.toBe("CURRENT");
});

test("C05L legacy manifest evaluated against LIVE HEAD: recorded input drift stays visible and never compiles CURRENT", () => {
	// Causal discriminator for C05/IT3: the recorded digests belong to the subject
	// the manifest qualified, so on live HEAD the legitimately changed recorded
	// inputs MUST surface as CHANGED (never silently reused), while the
	// uncommitted compiled artifact is still unobservable and never commit-bound.
	const recordedSha = subject(legacyReport({}), VTK10_LEGACY_SUBJECT).artifactBinding[0]?.recordedSha256 ?? null;
	expect(recordedSha).not.toBeNull();
	const report = legacyReport(
		{},
		{
			observeUncommittedArtifact: (p) => (p === VTK10_UNCOMMITTED_ARTIFACT ? recordedSha : null),
		},
	);
	const s = subject(report, VTK10_LEGACY_SUBJECT);
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.changed.length).toBeGreaterThan(0);
	expect(s.sourceFreshness.unobservable).toContain(VTK10_UNCOMMITTED_ARTIFACT);
	expect(s.artifactBinding[0]?.commitBound).toBe(false);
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
	const malformed = runOver({
		[ACCEPTED_RECEIPT_INDEX_PATH]: LEGACY_INDEX_OVERRIDE,
		[GATE_KERNEL_RECEIPT]: { replaceText: "{ not json" },
	});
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
	const s = subject(legacyBaseReport, KERNEL);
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

test("IT3 legacy manifest registration: real VTK-10-02 manifest + accepted qualification evidence", () => {
	// Isolated to the subject the manifest actually recorded (see the C05 fixture
	// isolation note): there the recorded digests DO match, the acceptance
	// evidence is intact, and the uncommitted compiled artifact is the only gap.
	const s = subject(legacyReportAtRecordedSubject({}), VTK10_LEGACY_SUBJECT);
	expect(s.historicalAssurance.disposition).toBe("QUALIFIED");
	expect(s.baseline.valid).toBe(true);
	expect(s.sourceFreshness.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.unobservable).toContain(VTK10_UNCOMMITTED_ARTIFACT);
	expect(s.artifactBinding.length).toBe(1);
	expect(s.artifactBinding[0]?.commitBound).toBe(false);
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.readiness.status).toBe("REGISTERED");
});

/**
 * ACT-CLINEMM-OPD-01-C5-C2 fixture adjustment (documented).
 *
 * The live inventory now reports the canonical OPD native target
 * (`vtk-target.opd01-canonical-adversarial-gate`, derived from OPD_TARGET) as a
 * GATE_TARGET that is explicitly UNBOUND (binding {kind:none}, historical
 * NOT_QUALIFIED) — visible to CQ discovery, never CURRENT. The 21-subject CQ-01
 * census is HISTORICAL frozen evidence and is NOT edited; the new OPD subject is
 * the single expected `added` reconciliation entry, and counts move 21→22 with
 * NOT_QUALIFIED 1→2. Assertion strength is unchanged (the census itself still
 * reconciles with exactly one added subject and no removals).
 *
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 fixture adjustment (documented).
 *
 * The incumbent registration now enrolls the genuinely executed ESPC-02 composed
 * subject (`espc02.epistemic-progress-authority`) with its typed binding; its
 * historical disposition is PARTIAL (the predecessor execution exists but is NOT
 * accepted CURRENT and its receipt is deliberately refused by the typed parser).
 * The 21-subject CQ-01 census stays frozen; the second `added` reconciliation
 * entry is the ESPC subject, and counts move 22→23 with PARTIAL 2→3. The added
 * list is asserted as an exact set (no order sensitivity). Assertion strength is
 * unchanged: the census still reconciles with exactly the two expected added
 * subjects and no removals.
 */
const OPD_ADDED = OPD_TARGET_SUBJECT_ID;
const ESPC02_ADDED = ESPC02_SUBJECT_ID;
/**
 * ACT-CLINEMM-CQ-06-C3-C2 fixture adjustment (documented).
 *
 * The incumbent registration now ALSO enrolls the SDT-05 composed subject
 * (`sdt05.exact-content-search`) with its own typed composed binding; its
 * historical disposition is PARTIAL (a real source-qualified predecessor exists
 * but it is DIAGNOSTIC ONLY and is never accepted CURRENT). The 21-subject
 * CQ-01 census stays frozen; the third `added` reconciliation entry is the SDT-05
 * subject, and counts move 23→24 with PARTIAL 3→4. The added list is asserted as
 * an exact set (no order sensitivity). Assertion strength is unchanged.
 */
const SDT05_ADDED = SDT05_SUBJECT_ID;
/**
 * ACT-CLINEMM-CQ-06-C4-C1 — the SDT-02 composed subject was enrolled and
 * accepted CURRENT by the parent cohort ACT, so the live inventory now reports
 * the FOURTH discovery `added` entry (SDT-02) and counts moved 24→25 with
 * PARTIAL 4→5. The 21-subject CQ-01 census stays frozen; the added list is
 * asserted as an exact set (no order sensitivity). Assertion strength unchanged.
 */
const SDT02_ADDED = SDT02_SUBJECT_ID;
const EXPECTED_ADDED: readonly string[] = [OPD_ADDED, ESPC02_ADDED, SDT05_ADDED, SDT02_ADDED].sort();

test("IT4 live inventory reconciles the 21-subject CQ-01 census (+OPD +ESPC +SDT05 +SDT02 discovery subjects)", () => {
	expect(baseReport.summary.subjectCount).toBe(25);
	expect(baseReport.summary.historical).toEqual({ QUALIFIED: 14, PARTIAL: 5, NOT_QUALIFIED: 2, UNKNOWN: 4 });
	expect(baseReport.baselineReconciliation).not.toBeNull();
	expect(baseReport.baselineReconciliation?.censusSubjectCount).toBe(21);
	expect([...(baseReport.baselineReconciliation?.added ?? [])].sort()).toEqual([...EXPECTED_ADDED]);
	expect(baseReport.baselineReconciliation?.removed).toEqual([]);
});

test("OPD-CQ-01 the canonical OPD target appears exactly once in discovery and is never CURRENT", () => {
	const opd = buildRegistrations().filter((r) => r.subjectId === OPD_TARGET_SUBJECT_ID);
	expect(opd.length).toBe(1);
	expect(opd[0]!.kind).toBe("GATE_TARGET");
	expect(opd[0]!.binding?.kind).toBe("none");
	expect(opd[0]!.requalificationEntry).toBe("tools/formal-verification/qualify.sh --target opd01-canonical-adversarial-gate");
	const s = subject(baseReport, OPD_ADDED);
	expect(s.applicability.status).toBe("NOT_QUALIFIED");
	expect(s.applicability.status).not.toBe("CURRENT");
	expect(s.applicability.reasons.map((r) => r.code)).toContain("NO_FRESHNESS_BINDING");
});

test("OPD-CQ-02 an absent/stale/incomplete receipt never yields CURRENT for the unbound OPD subject", () => {
	// The unbound OPD registration carries no freshness binding, so the status
	// adapter can never award CURRENT regardless of any receipt presence.
	const before = subject(baseReport, OPD_ADDED);
	expect(before.baseline.valid).toBe(false);
	expect(before.sourceFreshness.completeness).toBe("NONE");
	// A stale/changed prerequisite view does not turn it CURRENT either.
	const changed = runOver({ "tools/formal-verification/verification/opd01c5c3.correspondence.manifest.json": { replaceText: "{}\n" } });
	expect(subject(changed, OPD_ADDED).applicability.status).not.toBe("CURRENT");
	expect(subject(changed, OPD_ADDED).applicability.status).toBe("NOT_QUALIFIED");
});

test("IT5 deterministic result over one pinned snapshot", () => {
	const a = evaluateStatus(new FixtureSnapshot(base, {}), { observer: SUPPRESSED_OBSERVER });
	const b = evaluateStatus(new FixtureSnapshot(base, {}), { observer: SUPPRESSED_OBSERVER });
	expect(JSON.stringify(a.subjects)).toBe(JSON.stringify(b.subjects));
	expect(JSON.stringify({ ...a.summary, elapsedMs: 0 })).toBe(JSON.stringify({ ...b.summary, elapsedMs: 0 }));
});

// ------------------------------------------------------- C1-01 – C1-10 (CQ-02-C1)

test("C1-01 complete matching, independently validated toolchain and environment may be CURRENT", () => {
	const { snapshot, registration } = synthCompleteKernel();
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [registration] });
	const s = subject(report, "synth.kernel");
	expect(s.toolchain.status).toBe("MATCHED");
	// Every load-bearing component is asserted with its own status: no silent N/A.
	const comp = (name: string) => s.toolchain.components.find((c) => c.name === name);
	expect(comp("dafny")?.status).toBe("MATCHED");
	expect(comp("solver")?.status).toBe("MATCHED");
	expect(comp("pinned_environment")?.status).toBe("MATCHED");
	expect(comp("pinned_environment_lock")?.status).toBe("MATCHED");
	expect(comp("node")?.status).toBe("MATCHED");
	expect(comp("lemmascript")?.status).toBe("MATCHED");
	expect(s.sourceFreshness.completeness).toBe("COMPLETE_WHOLE_FILE");
	expect(s.baseline.valid).toBe(true);
	expect(s.applicability.status).toBe("CURRENT");

	// Scoped v2 kernel receipt: the EXECUTABLE scope carries its required results
	// and the FINAL_COMPOSED scope declares its composition excluded by an explicit
	// SCOPED_* reason (the incumbent gate contract for a kernel-scoped run). The
	// exclusion is RECORDED, never inferred as qualified; an unexplained skip is
	// rejected instead.
	const baseSynth = synthCompleteKernel();
	const files = { ...baseSynth.files };
	const single = JSON.parse(files["synth/kernel-receipt.json"] as string, (k, v) =>
		k === "__proto__" ? v : v,
	) as Record<string, unknown>[];
	const first = single[0] as Record<string, unknown>;
	const execEntry = {
		...first,
		scope: "EXECUTABLE_QUALIFICATION",
		executables: {
			"differential:synth.overlay": { sections: [], identities: {} },
			domain_rejections: 7,
			conservation: "CONSERVATION cases=10 mismatches=0",
			normalization_campaign: "NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0",
			correspondence: { id: "synth.corr", cases: 3 },
			bwa_correspondence: { id: "bwa02.structured-join-authority", cases: 3 },
		},
	};
	const composedOk = {
		...first,
		scope: "FINAL_COMPOSED_QUALIFICATION",
		executables: {
			composition: {
				qualified: false,
				skipped: true,
				reason: "SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS: synth",
			},
		},
	};
	const scopedBinding = {
		...(baseSynth.registration.binding as GateKernelBinding),
		requiredScopes: ["BASE_PROOF_QUALIFICATION", "EXECUTABLE_QUALIFICATION", "FINAL_COMPOSED_QUALIFICATION"],
	};
	const scopedReg: Registration = { ...baseSynth.registration, binding: scopedBinding };
	files["synth/kernel-receipt.json"] = JSON.stringify([first, execEntry, composedOk]);
	const scoped = subject(
		evaluateStatus(new MemSnapshot(files), {
			observer: SUPPRESSED_OBSERVER,
			registrations: [scopedReg],
		}),
		"synth.kernel",
	);
	expect(scoped.baseline.valid).toBe(true);
	expect(
		scoped.baseline.scopeExclusions.some((e) =>
			e.startsWith("FINAL_COMPOSED_QUALIFICATION:composition:SCOPED_"),
		),
	).toBe(true);
	expect(scoped.applicability.status).toBe("CURRENT");

	const filesBad = { ...files };
	filesBad["synth/kernel-receipt.json"] = JSON.stringify([
		first,
		execEntry,
		{
			...first,
			scope: "FINAL_COMPOSED_QUALIFICATION",
			executables: { composition: { qualified: false, skipped: true, reason: "NOT_RUN" } },
		},
	]);
	const bad = subject(
		evaluateStatus(new MemSnapshot(filesBad), {
			observer: SUPPRESSED_OBSERVER,
			registrations: [scopedReg],
		}),
		"synth.kernel",
	);
	expect(bad.baseline.valid).toBe(false);
	expect(bad.baseline.reasons.map((r) => r.code)).toContain("COMPOSITION_NOT_QUALIFIED");
	expect(bad.applicability.status).toBe("UNKNOWN");
});

test("C1-02 missing, invalid or unestablished load-bearing identity is never CURRENT (precise cause)", () => {
	// (a) solver version unrecorded -> INCOMPLETE with the solver component named.
	const noSolver = synthCompleteKernel({
		mutate: (e) => {
			const eff = e.effective_tool_identities as Record<string, unknown>;
			eff.z3_version = "unrecorded";
			(eff.solver as Record<string, unknown>).version = "unrecorded";
			e.z3_version = "unrecorded";
		},
	});
	const a = subject(
		evaluateStatus(noSolver.snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: [noSolver.registration],
		}),
		"synth.kernel",
	);
	expect(a.toolchain.status).toBe("INCOMPLETE");
	expect(a.toolchain.components.find((c) => c.name === "solver")?.status).toBe("INCOMPLETE");
	expect(reasonCodes(a)).toContain("TOOLCHAIN_IDENTITY_INCOMPLETE");
	expect(a.applicability.status).toBe("UNKNOWN");
	expect(a.applicability.status).not.toBe("CURRENT");

	// (b) pinned environment rev unrecorded -> INCOMPLETE.
	const noEnv = synthCompleteKernel({
		mutate: (e) => {
			const eff = e.effective_tool_identities as Record<string, unknown>;
			const env = eff.environment as Record<string, unknown>;
			delete env.nixpkgs_rev;
		},
	});
	const b = subject(
		evaluateStatus(noEnv.snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: [noEnv.registration],
		}),
		"synth.kernel",
	);
	expect(b.toolchain.components.find((c) => c.name === "pinned_environment")?.status).toBe("INCOMPLETE");
	expect(b.applicability.status).not.toBe("CURRENT");

	// (c) malformed digest in the receipt -> rejected acceptance, never CURRENT.
	const badDigest = synthCompleteKernel({
		mutate: (e) => {
			e.lockfile_sha256 = "deadbeef";
		},
	});
	const c = subject(
		evaluateStatus(badDigest.snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: [badDigest.registration],
		}),
		"synth.kernel",
	);
	expect(c.baseline.valid).toBe(false);
	expect(c.baseline.reasons.map((r) => r.code)).toContain("RECEIPT_INPUT_DIGEST_MALFORMED");
	expect(c.applicability.status).toBe("UNKNOWN");
});

test("C1-03 confirmed load-bearing identity change with another unknown observation conserves the change", () => {
	const changed = synthCompleteKernel({
		mutate: (e) => {
			const eff = e.effective_tool_identities as Record<string, unknown>;
			eff.z3_version = "unrecorded";
			(eff.solver as Record<string, unknown>).version = "unrecorded";
			e.z3_version = "unrecorded";
		},
		extraFiles: {
			// The committed lock file identity changes (rev unchanged, bytes differ).
			[GATE_FLAKE_LOCK_PATH]: JSON.stringify({
				nodes: { nixpkgs: { locked: { rev: "rev-abc", repo: "nixpkgs" } } },
				root: "nixpkgs",
			}),
		},
	});
	const files = { ...changed.files, "synth/contract.md": undefined as unknown as string };
	delete files["synth/contract.md"];
	const s = subject(
		evaluateStatus(new MemSnapshot(files), {
			observer: SUPPRESSED_OBSERVER,
			registrations: [changed.registration],
		}),
		"synth.kernel",
	);
	// The confirmed change is conserved AND outranks the unknowns at the reason
	// level; the unknowns remain visible on the components/inputs axes.
	expect(s.toolchain.status).toBe("CHANGED");
	expect(s.toolchain.components.find((c) => c.name === "pinned_environment_lock")?.status).toBe("CHANGED");
	expect(s.toolchain.components.find((c) => c.name === "solver")?.status).toBe("INCOMPLETE");
	expect(s.sourceFreshness.status).toBe("CHANGED");
	expect(s.sourceFreshness.missing).toContain("synth/contract.md");
	expect(reasonCodes(s)).toContain("TOOLCHAIN_INPUT_CHANGED");
	expect(reasonCodes(s)).toContain("INPUT_MISSING");
	expect(s.applicability.status).toBe("STALE");
	expect(s.applicability.status).not.toBe("CURRENT");
});


test("C1-04 relocated historical tool path with agreeing effective identity is no semantic mismatch", () => {
	const { snapshot, registration } = synthCompleteKernel({
		mutate: (e) => {
			e.z3_path = "/nix/store/old-location/bin/z3";
		},
	});
	const observer: HostToolObservation = {
		dafny: null,
		node: null,
		bun: null,
		recordedToolPath: { path: "/nix/store/new-location/bin/z3", observed: "present" },
		probeErrors: [],
	};
	const report = evaluateStatus(snapshot, { observer, registrations: [registration] });
	const s = subject(report, "synth.kernel");
	const pathComp = s.toolchain.components.find((c) => c.name === "historical_tool_path");
	expect(pathComp?.status).toBe("NOT_APPLICABLE");
	expect(pathComp?.recorded).toBe("/nix/store/old-location/bin/z3");
	expect(s.toolchain.status).toBe("MATCHED");
	expect(reasonCodes(s)).not.toContain("TOOLCHAIN_INPUT_CHANGED");
	expect(s.applicability.status).toBe("CURRENT");
});

test("C1-05 invalid, ambiguous, incomplete or mismatched receipt/evidence is never CURRENT", () => {
	// (a) duplicated scope identity in the acceptance receipt -> ambiguous, refused.
	const dupScope = synthCompleteKernel();
	{
		const files = { ...dupScope.files };
		const single = JSON.parse(files["synth/kernel-receipt.json"] as string) as unknown[];
		files["synth/kernel-receipt.json"] = JSON.stringify([...single, single[0]]);
		const s = subject(
			evaluateStatus(new MemSnapshot(files), {
				observer: SUPPRESSED_OBSERVER,
				registrations: [dupScope.registration],
			}),
			"synth.kernel",
		);
		expect(s.baseline.valid).toBe(false);
		expect(s.baseline.reasons.map((r) => r.code)).toContain("RECEIPT_DUPLICATE_SCOPE");
		expect(s.applicability.status).toBe("UNKNOWN");
	}

	// (b) a verdict for a DIFFERENT scope cannot substitute for the required scope.
	const wrongScope = synthCompleteKernel({
		mutate: (e) => {
			e.scope = "SOME_OTHER_QUALIFICATION";
		},
	});
	const b = subject(
		evaluateStatus(wrongScope.snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: [wrongScope.registration],
		}),
		"synth.kernel",
	);
	expect(b.baseline.reasons.map((r) => r.code)).toContain("RECEIPT_SCOPE_MISSING");
	expect(b.applicability.status).toBe("UNKNOWN");

	// (c) the legacy acceptance evidence is no longer integrity-bound to the manifest.
	const tampered = legacyReport({
		[VTK10_TERMINAL_REPORT_PATH]: { transformText: (t) => `${t}\nAPPENDED-AFTER-HASHING\n` },
	});
	const c = subject(tampered, VTK10_LEGACY_SUBJECT);
	expect(c.baseline.valid).toBe(false);
	expect(c.baseline.reasons.map((r) => r.code)).toContain("ACCEPTANCE_EVIDENCE_INTEGRITY_MISMATCH");
	expect(c.applicability.status).toBe("UNKNOWN");
	expect(c.applicability.status).not.toBe("CURRENT");
});

test("C1-06 registration/policy snapshot mismatch declines applicability for the mixed subject", () => {
	const report = runOver({
		"tools/formal-verification/status/registrations.ts": { replaceText: "// diverged roster\n" },
	});
	expect(report.registrationPolicy.established).toBe(false);
	expect(report.registrationPolicy.reasons.map((r) => r.code)).toContain(
		"REGISTRATION_POLICY_SNAPSHOT_MISMATCH",
	);
	for (const s of report.subjects) expect(s.applicability.status).not.toBe("CURRENT");
	const s = subject(report, KERNEL);
	expect(s.applicability.status).toBe("UNKNOWN");
	expect(s.applicability.reasons.map((r) => r.code)).toContain("REGISTRATION_POLICY_SNAPSHOT_MISMATCH");
});

test("C1-07 committed readiness prerequisites are REGISTERED, never confirmed execution readiness", () => {
	const s = subject(baseReport, KERNEL);
	expect(s.readiness.status).toBe("REGISTERED");
	expect(s.readiness.executionReadiness).toBe("NOT_ESTABLISHED");
	expect(s.readiness.reasons.map((r) => r.code)).toContain(
		"SELECTED_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED",
	);

	// Remove a committed readiness prerequisite from the snapshot -> BLOCKED.
	const blocked = synthCompleteKernel();
	const files = { ...blocked.files };
	delete files["tools/formal-verification/flake.nix"];
	const b = subject(
		evaluateStatus(new MemSnapshot(files), {
			observer: SUPPRESSED_OBSERVER,
			registrations: [blocked.registration],
		}),
		"synth.kernel",
	);
	expect(b.readiness.status).toBe("BLOCKED");
	expect(b.readiness.reasons.map((r) => r.code)).toContain("READINESS_PREREQUISITE_MISSING");
	expect(b.readiness.executionReadiness).toBe("NOT_ESTABLISHED");
});


test("C1-08 a new valid accepted receipt is selected deterministically without mutating history", () => {
	const acc = synthAcceptedKernel();
	expect(acc.fingerprint).not.toBeNull();
	const report = evaluateStatus(acc.snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [acc.registration],
	});
	const s = subject(report, "synth.kernel");
	expect(s.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(s.baseline.selection.acceptanceId).toBe("ACC-C1-SYNTH-001");
	expect(s.baseline.selectedReceiptPath).toBe(acc.newReceiptPath);
	expect(s.baseline.receiptPath).toBe(acc.historicalReceiptPath);
	expect(s.baseline.valid).toBe(true);
	expect(s.applicability.status).toBe("CURRENT");

	const again = subject(
		evaluateStatus(acc.snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [acc.registration] }),
		"synth.kernel",
	);
	expect(JSON.stringify(again.baseline.selection)).toBe(JSON.stringify(s.baseline.selection));
	// Historical receipt bytes are untouched and still present at the original path.
	expect(acc.files[acc.historicalReceiptPath]).toBe(acc.files[acc.newReceiptPath]);
});

test("C1-09 invalid, ambiguous or incomplete successor evidence yields no new CURRENT", () => {
	const run = (opts: AcceptedKernelOptions) => {
		const acc = synthAcceptedKernel(opts);
		const s = subject(
			evaluateStatus(acc.snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [acc.registration] }),
			"synth.kernel",
		);
		return { s, acc };
	};

	// (a) receipt identity mismatch.
	const badId = run({ indexOverrides: { receiptSha256: "0".repeat(64) } });
	expect(badId.s.baseline.selection.source).toBe("REFUSED");
	expect(badId.s.baseline.reasons.map((r) => r.code)).toContain("ACCEPTED_RECEIPT_IDENTITY_MISMATCH");
	expect(badId.s.applicability.status).not.toBe("CURRENT");

	// (b) rejected successor.
	const rejected = run({ acceptanceState: "REJECTED" });
	expect(rejected.s.baseline.selection.source).toBe("REFUSED");
	expect(rejected.s.baseline.reasons.map((r) => r.code)).toContain("ACCEPTED_RECEIPT_NOT_ACCEPTED");
	expect(rejected.s.applicability.status).not.toBe("CURRENT");

	// (c) ambiguous duplicate accepted entries.
	const ambiguous = run({
		extraAcceptedEntries: [
			{
				acceptanceId: "ACC-C1-SYNTH-002",
				subjectId: "synth.kernel",
				qualificationScope: "synth.scope",
				requestedScope: "synth.scope",
				receiptPath: "synth/accepted/synth.kernel-receipt-c1.json",
				receiptSha256: "1".repeat(64),
				requiredScopes: ["BASE_PROOF_QUALIFICATION"],
				inputFingerprint: "2".repeat(64),
				acceptanceState: "ACCEPTED",
				acceptedByAct: "ACT-CLINEMM-VTK-CQ-02-C1",
				qualifiedSubjectCommit: "a".repeat(40),
				qualifiedSubjectTree: "b".repeat(40),
			},
		],
	});
	expect(ambiguous.s.baseline.selection.source).toBe("REFUSED");
	expect(ambiguous.s.baseline.reasons.map((r) => r.code)).toContain("AMBIGUOUS_ACCEPTED_RECEIPT_SELECTION");
	expect(ambiguous.s.applicability.status).not.toBe("CURRENT");

	// (d) input-closure fingerprint mismatch.
	const badFp = run({ indexOverrides: { inputFingerprint: "3".repeat(64) } });
	expect(badFp.s.baseline.selection.source).toBe("REFUSED");
	expect(badFp.s.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_INPUT_FINGERPRINT_MISMATCH",
	);
	expect(badFp.s.applicability.status).not.toBe("CURRENT");

	// (e) scope not declared by the registration.
	const badScope = run({ indexOverrides: { qualificationScope: "some.other.scope" } });
	expect(badScope.s.baseline.selection.source).toBe("REFUSED");
	expect(badScope.s.baseline.reasons.map((r) => r.code)).toContain("ACCEPTED_RECEIPT_SCOPE_NOT_DECLARED");
	expect(badScope.s.applicability.status).not.toBe("CURRENT");
});

test("C1-10 unrelated snapshot change reuses the accepted scope; a relevant change is detected", () => {
	const acc = synthAcceptedKernel({ snapshotExtraFiles: { "docs/unrelated-c1-fixture.txt": "unrelated\n" } });
	const reused = subject(
		evaluateStatus(acc.snapshot, { observer: SUPPRESSED_OBSERVER, registrations: [acc.registration] }),
		"synth.kernel",
	);
	expect(reused.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(reused.applicability.status).toBe("CURRENT");

	// Relevant immutably-bound input change -> applicability no longer CURRENT.
	const files = { ...acc.files };
	files["synth/prod.ts"] = "prod-bytes-CHANGED";
	const changed = subject(
		evaluateStatus(new MemSnapshot(files, acc.subjects), {
			observer: SUPPRESSED_OBSERVER,
			registrations: [acc.registration],
		}),
		"synth.kernel",
	);
	expect(changed.sourceFreshness.status).toBe("CHANGED");
	expect(changed.sourceFreshness.changed).toContain("synth/prod.ts");
	expect(changed.applicability.status).toBe("STALE");
	expect(changed.applicability.status).not.toBe("CURRENT");
});

// ------------------------------- CQ-03 W1: scope conservation & provenance (C01–C03)

const CQ03_SCOPES = [
	"BASE_PROOF_QUALIFICATION",
	"EXECUTABLE_QUALIFICATION",
	"FINAL_COMPOSED_QUALIFICATION",
] as const;

interface Cq03KernelOptions {
	readonly registrationScopes?: readonly string[];
	readonly receiptScopes?: readonly string[];
	readonly indexRequiredScopes?: readonly string[];
	readonly indexOverrides?: Record<string, unknown>;
	readonly treeInIndex?: string;
	readonly commitInIndex?: string;
	readonly subjectOverride?: Record<string, string>;
}

function cq03ExecEntry(first: Record<string, unknown>): Record<string, unknown> {
	return {
		...first,
		scope: "EXECUTABLE_QUALIFICATION",
		executables: {
			"differential:synth.overlay": { sections: [], identities: {} },
			domain_rejections: 7,
			conservation: "CONSERVATION cases=10 mismatches=0",
			normalization_campaign: "NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0",
			correspondence: { id: "synth.corr", cases: 3 },
			bwa_correspondence: { id: "bwa02.structured-join-authority", cases: 3 },
		},
	};
}

function cq03ComposedEntry(first: Record<string, unknown>): Record<string, unknown> {
	return {
		...first,
		scope: "FINAL_COMPOSED_QUALIFICATION",
		executables: {
			composition: {
				qualified: false,
				skipped: true,
				reason: "SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS: synth",
			},
		},
	};
}

/**
 * CQ-03 W1 fixture: a scoped three-scope kernel whose accepted receipt is
 * published through the accepted-receipt index, with independently controllable
 * registration scope set, receipt scope set, index scope set and provenance.
 */
function cq03ScopedAcceptedKernel(opts: Cq03KernelOptions = {}): {
	snapshot: Snapshot;
	registration: Registration;
	commit: string;
	tree: string;
} {
	const regScopes = opts.registrationScopes ?? [...CQ03_SCOPES];
	const receiptScopes = opts.receiptScopes ?? [...CQ03_SCOPES];
	const indexScopes = opts.indexRequiredScopes ?? [...CQ03_SCOPES];
	const baseSynth = synthCompleteKernel();
	const files = { ...baseSynth.files };
	const single = JSON.parse(files["synth/kernel-receipt.json"] as string) as Record<string, unknown>[];
	const first = single[0] as Record<string, unknown>;
	const entries: Record<string, unknown>[] = [first];
	if (receiptScopes.includes("EXECUTABLE_QUALIFICATION")) entries.push(cq03ExecEntry(first));
	if (receiptScopes.includes("FINAL_COMPOSED_QUALIFICATION")) entries.push(cq03ComposedEntry(first));
	files["synth/kernel-receipt.json"] = JSON.stringify(entries);
	const newReceiptPath = "synth/accepted/synth.kernel-cq03-multiscope.json";
	files[newReceiptPath] = files["synth/kernel-receipt.json"] as string;
	const binding = baseSynth.registration.binding as GateKernelBinding;
	const requiredPaths = binding.requiredInputs.map((r) => r.path);
	const recorded: Record<string, string> = {};
	for (const p of requiredPaths) recorded[p] = sha256Hex(files[p] as string);
	const fingerprint = inputClosureFingerprint(recorded, requiredPaths);
	const commit = "c".repeat(40);
	const subjectTree = "d".repeat(40);
	const subjectFiles: Record<string, string> = {};
	for (const p of requiredPaths) subjectFiles[p] = files[p] as string;
	if (opts.subjectOverride !== undefined) Object.assign(subjectFiles, opts.subjectOverride);
	const subjects = { [commit]: { tree: subjectTree, files: subjectFiles } };
	const entry: Record<string, unknown> = {
		acceptanceId: "ACC-CQ03-SCOPED-001",
		subjectId: "synth.kernel",
		qualificationScope: "synth.scope",
		requestedScope: "synth.scope",
		receiptPath: newReceiptPath,
		receiptSha256: sha256Hex(files[newReceiptPath] as string),
		requiredScopes: [...indexScopes],
		inputFingerprint: fingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03",
		qualifiedSubjectCommit: opts.commitInIndex ?? commit,
		qualifiedSubjectTree: opts.treeInIndex ?? subjectTree,
		...(opts.indexOverrides ?? {}),
	};
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify({
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: [entry],
	});
	const scopedReg: Registration = {
		...baseSynth.registration,
		binding: { ...binding, requiredScopes: [...regScopes] },
	};
	return { snapshot: new MemSnapshot(files, subjects), registration: scopedReg, commit, tree: subjectTree };
}

function cq03Status(fixture: { snapshot: Snapshot; registration: Registration }): SubjectObservation {
	return subject(
		evaluateStatus(fixture.snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: [fixture.registration],
		}),
		"synth.kernel",
	);
}

test("CQ03-C01 exact registration-required scope set (W1.1) — RED before repair", () => {
	// Complete set: accepted (exact set conservation, ordering-independent).
	const ok = cq03ScopedAcceptedKernel();
	const okSubject = cq03Status(ok);
	expect(okSubject.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(okSubject.baseline.valid).toBe(true);
	expect(okSubject.applicability.status).toBe("CURRENT");

	// Missing mandatory scope: index narrows policy -> refused, never CURRENT.
	const missing = cq03ScopedAcceptedKernel({ indexRequiredScopes: ["BASE_PROOF_QUALIFICATION"] });
	const missingSubject = cq03Status(missing);
	expect(missingSubject.baseline.selection.source).toBe("REFUSED");
	expect(missingSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_REQUIRED_SCOPE_SET_NOT_CONSERVED",
	);
	expect(missingSubject.applicability.status).not.toBe("CURRENT");

	// Duplicate scope in the entry: refused.
	const dup = cq03ScopedAcceptedKernel({
		indexRequiredScopes: [
			"BASE_PROOF_QUALIFICATION",
			"BASE_PROOF_QUALIFICATION",
			"EXECUTABLE_QUALIFICATION",
			"FINAL_COMPOSED_QUALIFICATION",
		],
	});
	const dupSubject = cq03Status(dup);
	expect(dupSubject.baseline.selection.source).toBe("REFUSED");
	expect(dupSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_REQUIRED_SCOPE_DUPLICATE",
	);
	expect(dupSubject.applicability.status).not.toBe("CURRENT");

	// Unregistered scope in the entry: refused.
	const unreg = cq03ScopedAcceptedKernel({
		indexRequiredScopes: [...CQ03_SCOPES, "SOME_UNREGISTERED_SCOPE"],
	});
	const unregSubject = cq03Status(unreg);
	expect(unregSubject.baseline.selection.source).toBe("REFUSED");
	expect(unregSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_REQUIRED_SCOPE_NOT_DECLARED",
	);
	expect(unregSubject.applicability.status).not.toBe("CURRENT");
});

test("CQ03-C02 execution-subject provenance (W1.3) — resolved commit/tree + input binding", () => {
	// Agreeing provenance -> accepted and CURRENT.
	const ok = cq03ScopedAcceptedKernel();
	const okSubject = cq03Status(ok);
	expect(okSubject.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(okSubject.applicability.status).toBe("CURRENT");

	// Tree disagrees with the commit's resolved tree -> refused.
	const treeMismatch = cq03ScopedAcceptedKernel({ treeInIndex: "e".repeat(40) });
	const treeSubject = cq03Status(treeMismatch);
	expect(treeSubject.baseline.selection.source).toBe("REFUSED");
	expect(treeSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_SUBJECT_TREE_MISMATCH",
	);
	expect(treeSubject.applicability.status).not.toBe("CURRENT");

	// Commit cannot be resolved (missing provenance) -> refused, no false CURRENT.
	const unresolved = cq03ScopedAcceptedKernel({ commitInIndex: "f".repeat(40) });
	const unresolvedSubject = cq03Status(unresolved);
	expect(unresolvedSubject.baseline.selection.source).toBe("REFUSED");
	expect(unresolvedSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
	);
	expect(unresolvedSubject.applicability.status).not.toBe("CURRENT");

	// A receipt whose recorded required-input hash differs from the immutable
	// subject blob is not bound to that subject -> refused.
	const inputMismatch = cq03ScopedAcceptedKernel({
		subjectOverride: { "synth/prod.ts": "prod-bytes-DIFFERENT-AT-SUBJECT" },
	});
	const inputSubject = cq03Status(inputMismatch);
	expect(inputSubject.baseline.selection.source).toBe("REFUSED");
	expect(inputSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_INPUT_NOT_BOUND_TO_SUBJECT",
	);
	expect(inputSubject.applicability.status).not.toBe("CURRENT");
});

test("CQ03-C03 requested/declared scope correspondence (W1.2) — scoped exclusion does not enlarge claims", () => {
	// requestedScope must agree with the registration's declared scope.
	const mismatch = cq03ScopedAcceptedKernel({
		indexOverrides: { requestedScope: "some.other.scope" },
	});
	const mismatchSubject = cq03Status(mismatch);
	expect(mismatchSubject.baseline.selection.source).toBe("REFUSED");
	expect(mismatchSubject.baseline.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_REQUESTED_SCOPE_MISMATCH",
	);
	expect(mismatchSubject.applicability.status).not.toBe("CURRENT");

	// A gate-authorized scoped composition exclusion stays INSIDE its qualified
	// scope: it is recorded as an explicit exclusion, the applicability scope is
	// not enlarged, and the mandatory FINAL_COMPOSED scope check is retained.
	const scoped = cq03ScopedAcceptedKernel();
	const scopedSubject = cq03Status(scoped);
	expect(scopedSubject.baseline.valid).toBe(true);
	expect(
		scopedSubject.baseline.scopeExclusions.some((e) =>
			e.startsWith("FINAL_COMPOSED_QUALIFICATION:composition:SCOPED_"),
		),
	).toBe(true);
	expect(scopedSubject.applicability.scope).toBe("synth.scope");
	expect(scopedSubject.applicability.status).toBe("CURRENT");
	// Dropping the receipt's FINAL_COMPOSED entry while keeping the registered
	// three-scope requirement must NOT be accepted by any policy narrowing: the
	// parser still requires the registered scope set and reports it missing.
	const receiptMissingFinal = cq03ScopedAcceptedKernel({
		receiptScopes: ["BASE_PROOF_QUALIFICATION", "EXECUTABLE_QUALIFICATION"],
	});
	const receiptSubject = cq03Status(receiptMissingFinal);
	expect(receiptSubject.baseline.valid).toBe(false);
	expect(receiptSubject.baseline.reasons.map((r) => r.code)).toContain("RECEIPT_SCOPE_MISSING");
	expect(receiptSubject.applicability.status).not.toBe("CURRENT");
});

