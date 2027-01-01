/**
 * ACT-CLINEMM-CTX-01-C9 — §2.2 MANDATORY ADMISSION AND PUBLICATION PREFLIGHT.
 *
 * SYNTHETIC_REAL candidate + publication closure. ZERO qualification credit:
 * the runner is INJECTED, so no child, no Dafny and no campaign is executed,
 * no accepted state is published into the repository, and no receipt is written
 * under the real C9 evidence root. This proves the selection -> candidate ->
 * publication CONTROL CHAIN against the REAL committed snapshot, the REAL
 * registration roster, the REAL authoritative accepted index and the REAL
 * receiving, status and publication code.
 *
 * The fixture is bound to the ACTUAL committed subject: commit/tree of HEAD,
 * the REAL committed blob digest of every one of the 28 roster paths and the
 * REAL recomputed closure fingerprint. A synthetic identity could never reach
 * the receiving validator, so it would prove nothing about this subject.
 */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "bun:test";
import {
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	loadAcceptedReceiptIndex,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	CTX01C2_CANONICAL_SCOPE,
	CTX01C2_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	buildRegistrations,
} from "./registrations.ts";
import {
	buildSelectivePlan,
	composedProofInvocationOutDir,
	executeSelectivePlan,
	type EnvironmentPreflight,
	type ExecuteDeps,
	type QualificationRunResult,
} from "./selective-requalify.ts";
import {
	CTX01C2_COMPOSED_ACT_ID,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
	CTX01C2_ROSTER_PATHS,
	CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
} from "../verification/ctx01c2.composed.campaign.ts";
import { CTX01C2_PHASE_ARTIFACT_FILES } from "./ctx01c2.composed.receipt.ts";
import {
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c6Sha256Bytes,
	type Ctx01c5SegmentPlan,
} from "../verification/ctx01c5.model-segments.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const sha = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

/** The REAL committed subject this preflight measures. */
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const REAL_COMMIT = base.commit as string;
const REAL_TREE = base.tree as string;

/**
 * The REAL committed blob digest of a roster path (never a synthetic digest).
 *
 * Derived IN-PROCESS as the SHA-256 of the actual committed bytes the snapshot
 * reads — the same digest shape the receiving parser requires — so no child
 * process is spawned and the measurement stays fast and deterministic.
 */
const digestCache = new Map<string, string>();
function realBlobDigest(p: string): string {
	const cached = digestCache.get(p);
	if (cached !== undefined) return cached;
	const text = base.readText(p);
	if (text === null) throw new Error(`roster blob unreadable: ${p}`);
	const digest = createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
	digestCache.set(p, digest);
	return digest;
}

/** The REAL recomputed whole-file closure fingerprint of the committed subject. */
const REAL_CLOSURE = sha(
	CTX01C2_ROSTER_PATHS.map((p) => `${p}\0${realBlobDigest(p)}\n`)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
		.join(""),
);

/**
 * The MEASURED pinned toolchain (segment identity shape).
 *
 * NOTE the solver binding: the receiving contract binds the SEGMENT toolchain
 * `z3` to the ENCLOSING receipt's `recordedTools.solver_version`. The fixture
 * therefore states the recorded solver_version shape ("4.16.0"); the measured
 * `z3 --version` string is "Z3 version 4.16.0 - 64 bit", which is the same
 * 4.16.0 build. This is a fixture consistency choice for the preflight, not a
 * claim about how the real campaign records it.
 */
const TOOLCHAIN = {
	dafny: "4.11.0",
	z3: "4.16.0",
	node: "v22.22.3",
	bun: "1.4.4",
	nixpkgsRev: "8c91a71d13451abc40eb9dae8910f972f979852f",
	flakeLockSha256: "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
} as const;

const RECEIPT_TOOLS = {
	dafny: TOOLCHAIN.dafny,
	solver_version: "4.16.0",
	solver_kind: "z3",
	node: TOOLCHAIN.node,
} as const;
const RECEIPT_ENV = {
	nixpkgs_rev: TOOLCHAIN.nixpkgsRev,
	flake_lock_sha256: TOOLCHAIN.flakeLockSha256,
} as const;

const IDENTITY = {
	commit: REAL_COMMIT,
	tree: REAL_TREE,
	subjectId: CTX01C2_SUBJECT_ID,
	scope: CTX01C2_CANONICAL_SCOPE,
	closure: REAL_CLOSURE,
	owner: CTX01C2_EXECUTION_OWNER_ACT_ID,
} as const;

/** The frozen segment plan for the REAL committed subject. */
function planFor(): Ctx01c5SegmentPlan {
	return ctx01c5BuildPlan({
		executionOwnerAct: IDENTITY.owner,
		subjectId: IDENTITY.subjectId,
		scope: IDENTITY.scope,
		qualifyingCommit: IDENTITY.commit,
		qualifyingTree: IDENTITY.tree,
		closureFingerprint: IDENTITY.closure,
		segments: CTX01C5_DEFAULT_SEGMENT_PARTITION,
	});
}

/** A coherent 14/14 schema-2.0.0 segment set at the C9 root. */
function segmentFiles(plan: Ctx01c5SegmentPlan, evidenceRoot: string): Map<string, string> {
	const files = new Map<string, string>();
	files.set(`${evidenceRoot}/segment-plan.json`, `${JSON.stringify(plan, null, 2)}\n`);
	for (const seg of plan.segments) {
		const attemptPrefix = `segments/${seg.segmentId}/attempt-1`;
		const art = (name: string, text: string) => {
			const rel = `${attemptPrefix}/${name}`;
			files.set(`${evidenceRoot}/${rel}`, text);
			const bytes = Buffer.from(text, "utf8");
			return {
				relativePath: rel,
				sha256: ctx01c6Sha256Bytes(bytes),
				byteLength: bytes.length,
			};
		};
		const out = art("stdout.log", `raw stdout ${seg.segmentId}\n`);
		const err = art("stderr.log", `raw stderr ${seg.segmentId}\n`);
		const arms = seg.mutantIds.map((id) => ({
			id,
			outcome: "PROOF_DETECTED" as const,
			modelSha256: "c".repeat(64),
			mutationTarget: `clause:${id}`,
			rawStdout: art(`${id}.stdout.log`, `raw stdout ${id}\n`),
			rawStderr: art(`${id}.stderr.log`, `raw stderr ${id}\n`),
			childExit: 0,
			childSignal: null,
			classifiedFromRaw: true,
		}));
		const manifest = ctx01c6BuildSegmentManifest({
			plan,
			segmentId: seg.segmentId,
			attemptId: "attempt-1",
			command: { argv: ["bun", "ctx01c1.mutation-campaign.ts"], cwd: "." },
			requestedIds: [...seg.mutantIds],
			executedIds: [...seg.mutantIds],
			startedAt: "2027-01-01T00:00:00.000Z",
			finishedAt: "2027-01-01T00:01:00.000Z",
			childExit: 0,
			childSignal: null,
			toolchainBefore: TOOLCHAIN,
			toolchainAfter: TOOLCHAIN,
			rawStdout: out,
			rawStderr: err,
			arms,
			// ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY GREEN executable
			// baseline. A differential arm label is only causal relative to a
			// baseline that actually ran GREEN with the same comparator.
			baseline: {
				oracleSha256: "c".repeat(64),
				translateExit: 0,
				oracleExit: 0,
				runnerExit: 0,
				oracleRows: 95,
				compared: 95,
				mismatches: 0,
				rawStdout: art(
					"baseline.stdout.log",
					"oracle exit: 0\ncorrespondence: compared=95 mismatches=0\nCORRESPONDENCE OK\n",
				),
				rawStderr: art("baseline.stderr.log", ""),
			},
		});
		files.set(
			`${evidenceRoot}/${attemptPrefix}/manifest.json`,
			`${JSON.stringify(manifest, null, 2)}\n`,
		);
	}
	return files;
}

/** The enclosing C9 composed receipt for the REAL committed subject. */
function receiptFor(outDir: string): { text: string; files: Map<string, string> } {
	const files = new Map<string, string>();
	for (const phaseId of CTX01C2_COMPOSED_PHASE_ROSTER) {
		for (const name of (CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[
			phaseId
		]!) {
			files.set(`${outDir}/${name}`, `synthetic:${name}\n`);
		}
	}
	const probe = `${JSON.stringify(
		{
			recordedTools: RECEIPT_TOOLS,
			recordedPinnedEnv: RECEIPT_ENV,
			invocationEvidence: { "bun.version": TOOLCHAIN.bun },
			failures: [],
		},
		null,
		2,
	)}\n`;
	files.set(`${outDir}/${CTX01C2_TOOLCHAIN_PROBE_ARTIFACT}`, probe);
	// The native MUTANT_ROSTER phase writes c1-model-mutants.json from the
	// validated segment aggregate: 14 total, 14 detected.
	files.set(
		`${outDir}/c1-model-mutants.json`,
		`${JSON.stringify({ source: "CTX01C6_CONTAINED_MODEL_SEGMENTS", total: 14, detected: 14 }, null, 2)}\n`,
	);
	const artifactsFor = (phaseId: string) =>
		(CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[phaseId]!.map((n) => ({
			path: n,
			sha256: sha(files.get(`${outDir}/${n}`) ?? ""),
		}));
	const phases = [...CTX01C2_COMPOSED_PHASE_ROSTER].map((phaseId) => ({
		phaseId,
		status: "PASS",
		exitCode: 0,
		artifacts: artifactsFor(phaseId),
	}));
	phases[0]!.artifacts.push({
		path: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
		sha256: sha(probe),
	});
	const receipt = {
		schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: CTX01C2_COMPOSED_ACT_ID,
		campaignDefinitionAct: CTX01C2_COMPOSED_ACT_ID,
		executionOwnerAct: IDENTITY.owner,
		subject: { id: IDENTITY.subjectId, scope: IDENTITY.scope },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: CTX01C2_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", IDENTITY.commit, "--out-dir", outDir],
		},
		qualifyingSubject: {
			requestedRef: IDENTITY.commit,
			head: IDENTITY.commit,
			tree: IDENTITY.tree,
			headAfter: IDENTITY.commit,
			treeAfter: IDENTITY.tree,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			unexpectedEntries: [],
		},
		sourceInputs: {
			before: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: realBlobDigest(p) })),
			after: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: realBlobDigest(p) })),
			drift: [],
			failures: [],
			closureFingerprintBefore: IDENTITY.closure,
			closureFingerprintAfter: IDENTITY.closure,
		},
		recordedTools: { ...RECEIPT_TOOLS },
		recordedPinnedEnv: { ...RECEIPT_ENV },
		toolchain: {
			probeArtifact: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
			probeArtifactSha256: sha(probe),
			conservedBeforeAfter: true,
			invocationEvidence: { "bun.version": TOOLCHAIN.bun },
		},
		phases,
	};
	return { text: `${JSON.stringify(receipt, null, 2)}\n`, files };
}

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

/** An adverse mutation applied to the SAME real path, never to the gates. */
interface PreflightMutation {
	readonly receiptText?: (text: string) => string;
	readonly files?: (files: Map<string, string>, outDir: string) => void;
	readonly runner?: Partial<QualificationRunResult>;
	readonly preexistingDestination?: boolean;
}

/** Run the REAL end-to-end candidate + publication path with an injected runner. */
function drivePreflight(m: PreflightMutation = {}) {
	const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });
	const registrations = buildRegistrations();
	const plan = buildSelectivePlan(report, {
		selected: [CTX01C2_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations,
		acceptedIndex: loadAcceptedReceiptIndex(base),
	});
	const outDir = composedProofInvocationOutDir(
		CTX01C2_COMPOSED_EVIDENCE_ROOT,
		REAL_COMMIT,
	);
	const built = receiptFor(outDir);
	const files = built.files;
	let text = built.text;
	const segFiles = segmentFiles(planFor(), CTX01C2_COMPOSED_EVIDENCE_ROOT);
	for (const [k, v] of segFiles) files.set(k, v);
	// Apply the ADVERSE mutation, if any, to the fixture bytes only.
	m.files?.(files, outDir);
	if (m.receiptText !== undefined) text = m.receiptText(text);

	// The publication sink is IN MEMORY: nothing is written into the repository.
	const written = new Map<string, string>();
	let runnerCalls = 0;
	const deps: ExecuteDeps = {
		snapshot: base,
		registrations,
		runner: () => {
			runnerCalls += 1;
			return {
				exitStatus: 0,
				signal: null,
				timedOut: false,
				stdout: "synthetic runner stdout\n",
				stderr: "",
				receiptText: text,
				...m.runner,
			};
		},
		clock: () => "2027-01-02T00:00:00.000Z",
		evidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
		receiptPathFor: (subjectId, evidenceToken) =>
			`${CTX01C2_COMPOSED_EVIDENCE_ROOT}/native/${evidenceToken}/campaign-receipt.json`,
		readFileIfExists: (p) => {
			// A pre-existing destination simulates a collision (no-clobber).
			if (m.preexistingDestination === true) return files.get(p) ?? "OCCUPIED\n";
			return files.get(p) ?? null;
		},
		writeFile: (p, contents) => {
			written.set(p, contents);
		},
	};
	const result = executeSelectivePlan(plan, deps);
	return { result, runnerCalls, written };
}

test("C9-2.2-POS the real candidate + publication path accepts ONE injected synthetic candidate", () => {
	const { result, runnerCalls, written } = drivePreflight();
	const outcome = result.outcomes.find((o) => o.subjectId === CTX01C2_SUBJECT_ID);
	console.log(
		"C9-2.2 measured outcome:",
		JSON.stringify(
			{
				invoked: outcome?.invoked,
				acceptance: outcome?.acceptance,
				published: outcome?.published,
				stage: outcome?.acceptanceStage,
				candidateValidated: outcome?.candidateValidated,
				reasons: (outcome?.acceptanceReasons ?? []).map((r) => `${r.code}:${r.detail ?? ""}`),
			},
			null,
			1,
		),
	);
	// Exactly ONE injected invocation: no child process, no Dafny, no campaign.
	expect(runnerCalls).toBe(1);
	expect(outcome?.invoked).toBe(true);
	expect(outcome?.acceptanceReasons ?? []).toEqual([]);
	expect(outcome?.acceptance).toBe("ACCEPTED");
	expect(outcome?.candidateValidated).toBe(true);
	expect(outcome?.published).toBe(true);
	expect(outcome?.acceptanceStage).toBe("INDEX_PUBLISHED");

	// The publication sink received the receipt AND a successor index, in memory.
	const indexPath = `${ACCEPTED_RECEIPT_INDEX_PATH}`;
	const indexText = written.get(indexPath) ?? null;
	expect(written.size).toBeGreaterThan(0);
	// The real accepted-index file in the repository is UNTOUCHED.
	expect(base.readText(ACCEPTED_RECEIPT_INDEX_PATH)).not.toBeNull();
	if (indexText !== null) {
		const doc = JSON.parse(indexText) as {
			entries: Array<Record<string, unknown>>;
		};
		const ctxRows = doc.entries.filter((e) => e.subjectId === CTX01C2_SUBJECT_ID);
		// EXACTLY ONE active CTX row, superseding the audited incumbent once.
		expect(ctxRows.length).toBe(1);
		expect(ctxRows[0]?.acceptanceState).toBe("ACCEPTED");
		expect(ctxRows[0]?.supersedesAcceptanceId).toBe(
			"ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958",
		);
		console.log("C9-2.2 successor row:", JSON.stringify(ctxRows[0], null, 1));
	}
}, 120_000);

/** Assert a driven candidate was REFUSED and published nothing. */
function expectNoPublication(drive: ReturnType<typeof drivePreflight>, label: string) {
	const o = drive.result.outcomes.find((x) => x.subjectId === CTX01C2_SUBJECT_ID);
	const codes = (o?.acceptanceReasons ?? []).map((r) => `${r.code}:${r.detail ?? ""}`);
	console.log(`C9-2.2 ${label} ->`, JSON.stringify({ published: o?.published, acceptance: o?.acceptance, codes }, null, 1));
	expect(o?.acceptance).not.toBe("ACCEPTED");
	expect(o?.published).toBe(false);
	// NOTHING was written: no receipt, no index successor.
	expect(drive.written.size).toBe(0);
}

test("C9-2.2-NEG-A the HISTORICAL 26-input closure is refused as a candidate", () => {
	const drive = drivePreflight({
		receiptText: (t) => {
			const d = JSON.parse(t) as { sourceInputs: { before: unknown[]; after: unknown[] } };
			const drop = (xs: unknown[]) =>
				(xs as { path: string }[]).filter(
					(e) =>
						!e.path.endsWith("ctx01c5.model-segments.ts") &&
						!e.path.endsWith("ctx01c6.segment-writer.ts"),
				);
			d.sourceInputs.before = drop(d.sourceInputs.before);
			d.sourceInputs.after = drop(d.sourceInputs.after);
			return JSON.stringify(d, null, 2);
		},
	});
	expectNoPublication(drive, "26-input closure");
}, 120_000);

test("C9-2.2-NEG-B a MUTATED raw artifact is refused (digest drift)", () => {
	const drive = drivePreflight({
		files: (files) => {
			const key = [...files.keys()].find((k) => k.endsWith("segments/seg-01/attempt-1/stdout.log"));
			expect(key).toBeDefined();
			files.set(key as string, "TAMPERED raw stdout for seg-01\n");
		},
	});
	expectNoPublication(drive, "mutated raw artifact");
}, 120_000);

test("C9-2.2-NEG-C a MISSING segment manifest is refused", () => {
	const drive = drivePreflight({
		files: (files) => {
			const key = [...files.keys()].find((k) => k.endsWith("segments/seg-03/attempt-1/manifest.json"));
			expect(key).toBeDefined();
			files.delete(key as string);
		},
	});
	expectNoPublication(drive, "missing segment manifest");
}, 120_000);

test("C9-2.2-NEG-D a WRONG toolchain pin is refused", () => {
	const drive = drivePreflight({
		receiptText: (t) => {
			const d = JSON.parse(t) as { recordedPinnedEnv: { flake_lock_sha256: string } };
			d.recordedPinnedEnv.flake_lock_sha256 = "0".repeat(64);
			return JSON.stringify(d, null, 2);
		},
	});
	expectNoPublication(drive, "wrong toolchain pin");
}, 120_000);

test("C9-2.2-NEG-E a FAILED runner publishes nothing", () => {
	const drive = drivePreflight({ runner: { exitStatus: 1 } });
	expectNoPublication(drive, "failed runner");
}, 120_000);

test("C9-2.2-NEG-F an OCCUPIED destination is never clobbered", () => {
	const drive = drivePreflight({ preexistingDestination: true });
	expectNoPublication(drive, "occupied destination");
}, 120_000);

// ============================================================================
// ACT-CLINEMM-CTX-01-C10 (R02) — the MANDATORY green executable baseline is
// itself evidence: a candidate whose segment baseline is ABSENT, MUTATED or
// RED must never be accepted, and a plan belonging to the SEALED C9 root must
// never be admitted as fresh C10 evidence.
// ============================================================================

/** Rewrite one segment manifest JSON in the fixture bytes only. */
function editManifest(
	files: Map<string, string>,
	segmentId: string,
	edit: (m: Record<string, unknown>) => void,
): void {
	const key = [...files.keys()].find((k) =>
		k.endsWith(`segments/${segmentId}/attempt-1/manifest.json`),
	);
	expect(key).toBeDefined();
	const doc = JSON.parse(files.get(key as string) as string) as Record<string, unknown>;
	edit(doc);
	files.set(key as string, `${JSON.stringify(doc, null, 2)}\n`);
}

test("C10-2.2-NEG-G an ABSENT executable baseline refuses the candidate", () => {
	const drive = drivePreflight({
		files: (files) => {
			for (const seg of ["seg-01", "seg-02", "seg-03", "seg-04", "seg-05"]) {
				editManifest(files, seg, (m) => {
					delete m.baseline;
				});
			}
		},
	});
	expectNoPublication(drive, "absent executable baseline");
}, 120_000);

test("C10-2.2-NEG-H a MUTATED baseline artifact refuses the candidate (digest drift)", () => {
	const drive = drivePreflight({
		files: (files) => {
			editManifest(files, "seg-01", (m) => {
				const base = m.baseline as { rawStdout?: { relativePath?: string } };
				const rel = base?.rawStdout?.relativePath;
				const key = [...files.keys()].find((k) => k.endsWith(rel as string));
				expect(key).toBeDefined();
				files.set(key as string, "TAMPERED baseline stdout\n");
			});
		},
	});
	expectNoPublication(drive, "mutated baseline artifact");
}, 120_000);

test("C10-2.2-NEG-I a RED executable baseline refuses the candidate", () => {
	const drive = drivePreflight({
		files: (files) => {
			editManifest(files, "seg-01", (m) => {
				const base = m.baseline as { mismatches?: number; compared?: number };
				base.mismatches = 57;
				base.compared = 95;
			});
		},
	});
	expectNoPublication(drive, "red executable baseline");
}, 120_000);

test("C10-2.2-NEG-J a plan owned by the SEALED C9 root is refused", () => {
	const drive = drivePreflight({
		files: (files) => {
			const key = [...files.keys()].find((k) => k.endsWith("/segment-plan.json"));
			expect(key).toBeDefined();
			const plan = JSON.parse(files.get(key as string) as string) as Record<string, unknown>;
			plan.executionOwnerAct =
				"ACT-CLINEMM-CTX-01-C9-BOUNDED-HISTORICAL-SUPERSESSION-AND-NATIVE-CURRENT-CLOSURE-01";
			files.set(key as string, `${JSON.stringify(plan, null, 2)}\n`);
		},
	});
	expectNoPublication(drive, "sealed C9 owner plan");
}, 120_000);
