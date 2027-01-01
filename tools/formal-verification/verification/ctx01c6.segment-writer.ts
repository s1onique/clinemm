/**
 * ACT-CLINEMM-CTX-01-C6 — SOURCE-BOUND C1 MODEL SEGMENT WRITER.
 *
 * The ONLY producer of a 2.x segment manifest. It runs the COMMITTED C1 model
 * subset runner inside the admitted pinned devShell, retains the ACTUAL raw
 * bytes of the real process, and writes the manifest atomically ONLY after a
 * real exit 0 with complete, re-readable evidence. A failure, a timeout or an
 * interrupted run produces NO successful manifest and earns NO credit.
 *
 * It never fabricates a hash, never derives a row from a C4/C5 report and never
 * hand-authors a successful manifest. There is no fallback to the full
 * synchronous roster.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c5AggregateAcceptedSegments,
	ctx01c5ValidatePlanCoverage,
	ctx01c6ValidateSegmentEvidenceFromDisk,
	type Ctx01c5SegmentPlan,
	type Ctx01c6ArtifactBinding,
	type Ctx01c6SegmentArmEvidence,
	type Ctx01c6ToolchainIdentity,
} from "./ctx01c5.model-segments.ts";
import {
	ctx01c2ClosureFingerprint,
	ctx01c2MeasureToolchainIdentity,
	ctx01c2ReadClosure,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	type Ctx01c2MeasuredToolchain,
} from "./ctx01c2.composed.campaign.ts";
import { verifierErrors } from "./ctx01c1.mutation-campaign.ts";

// ---------------------------------------------------------------------------
// FRESH C7 EXECUTION IDENTITY — READ from the single family declaration.
//
// ACT-CLINEMM-CTX-01-C7 (Q03): the writer, the frozen plan, the manifests, the
// runner, the receiving validator, the registration and the selector must name
// ONE fresh execution identity. These accessors READ the family constants at
// CALL time (the campaign module imports this one, so a module-init constant
// alias would be a circular-initialisation hazard); they are never a second
// inconsistent literal.
// ---------------------------------------------------------------------------
export function ctx01c6ExecutionOwnerAct(): string {
	return CTX01C2_EXECUTION_OWNER_ACT_ID;
}
export function ctx01c6EvidenceRoot(): string {
	return CTX01C2_COMPOSED_EVIDENCE_ROOT;
}
export function ctx01c6SubjectId(): string {
	return CTX01C2_COMPOSED_SUBJECT_ID;
}
export function ctx01c6Scope(): string {
	return CTX01C2_COMPOSED_SCOPE;
}

/** The committed runner this writer is allowed to invoke. */
export const CTX01C6_C1_RUNNER =
	"tools/formal-verification/verification/ctx01c1.mutation-campaign.ts" as const;

function gitOut(repoRoot: string, args: readonly string[]): string | null {
	const r = spawnSync("git", [...args], { cwd: repoRoot, encoding: "utf8" });
	if (r.status !== 0) return null;
	return (r.stdout ?? "").trim();
}

/** SHA-256 of ACTUAL bytes. */
function shaBytes(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Derive the FROZEN plan from the actual committed subject. Every input is
 * measured from the repository - the plan identity is recomputed over the
 * canonical body, never taken from a supplied id.
 */
export function ctx01c6BuildFrozenPlan(repoRoot: string): {
	readonly plan: Ctx01c5SegmentPlan | null;
	readonly reasons: readonly string[];
} {
	const reasons: string[] = [];
	const commit = gitOut(repoRoot, ["rev-parse", "HEAD"]);
	const tree = gitOut(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	if (commit === null || !/^[0-9a-f]{40}$/.test(commit)) reasons.push("QUALIFYING_COMMIT_UNESTABLISHED");
	if (tree === null || !/^[0-9a-f]{40}$/.test(tree)) reasons.push("QUALIFYING_TREE_UNESTABLISHED");
	const closure = ctx01c2ReadClosure(repoRoot);
	if (closure.failures.length > 0) {
		reasons.push(`CLOSURE_INPUT_ABSENT:${closure.failures.join(",")}`);
	}
	if (reasons.length > 0) return { plan: null, reasons };
	const plan = ctx01c5BuildPlan({
		executionOwnerAct: ctx01c6ExecutionOwnerAct(),
		subjectId: ctx01c6SubjectId(),
		scope: ctx01c6Scope(),
		qualifyingCommit: commit as string,
		qualifyingTree: tree as string,
		closureFingerprint: ctx01c2ClosureFingerprint(closure.entries),
		segments: CTX01C5_DEFAULT_SEGMENT_PARTITION,
	});
	const coverage = ctx01c5ValidatePlanCoverage(plan);
	if (!coverage.ok) return { plan: null, reasons: coverage.reasons };
	return { plan, reasons: [] };
}

/** Project the C4 measured toolchain onto the 2.x measured identity. */
export function ctx01c6ToolchainFromMeasurement(
	m: Ctx01c2MeasuredToolchain,
): Ctx01c6ToolchainIdentity {
	return {
		dafny: m.recordedTools["dafny"] ?? "",
		z3: m.recordedTools["solver_version"] ?? "",
		node: m.recordedTools["node"] ?? "",
		bun: m.invocationEvidence["bun.version"] ?? "",
		nixpkgsRev: m.recordedPinnedEnv["nixpkgs_rev"] ?? "",
		flakeLockSha256: m.recordedPinnedEnv["flake_lock_sha256"] ?? "",
	};
}

/** Bind a retained file by the SHA-256 of its ACTUAL bytes. */
function bindFile(evidenceRoot: string, relPath: string): Ctx01c6ArtifactBinding | null {
	const abs = join(evidenceRoot, relPath);
	if (!existsSync(abs)) return null;
	const bytes = readFileSync(abs);
	return { relativePath: relPath, sha256: shaBytes(bytes), byteLength: bytes.length };
}

/**
 * Read one arm's RETAINED raw bytes and RE-DERIVE its classification here, in
 * the writer, from those bytes. Nothing is taken from a label the child
 * printed: a nonzero exit, a timeout or a tool error is never a detection.
 */
function armEvidenceFromRaw(
	evidenceRoot: string,
	segmentId: string,
	attemptId: string,
	armId: string,
	outRow: { target?: unknown; clause?: unknown; modelSha256?: unknown } | undefined,
): Ctx01c6SegmentArmEvidence | null {
	const prefix = `segments/${segmentId}/${attemptId}/raw/${armId}`;
	const raw = (name: string) => {
		const rel = `${prefix}/${name}.bin`;
		const abs = join(evidenceRoot, rel);
		return existsSync(abs) ? { rel, text: readFileSync(abs, "utf8") } : null;
	};
	const verifyOut = raw("verify.stdout");
	const verifyErr = raw("verify.stderr");
	const runOut = raw("runner.stdout");
	const runErr = raw("runner.stderr");

	let outcome: Ctx01c6SegmentArmEvidence["outcome"] = "INVALID_ARM";
	let stdoutFile = verifyOut;
	let stderrFile = verifyErr;
	let classifiedFromRaw = false;

	// PROOF-DETECTED requires a SUBSTANTIVE verifier error count in the raw
	// verifier bytes - attributable to the semantic mutation.
	const verifyText = `${verifyOut?.text ?? ""}${verifyErr?.text ?? ""}`;
	const errors = verifyText.length > 0 ? verifierErrors(verifyText) : null;
	if (errors !== null && errors > 0) {
		outcome = "PROOF_DETECTED";
		classifiedFromRaw = true;
	} else {
		// DIFFERENTIAL-DETECTED requires the comparator's own reported counts
		// AND actual MISMATCH rows in the raw runner bytes.
		const runText = `${runOut?.text ?? ""}${runErr?.text ?? ""}`;
		const compared = /compared=(\d+)/.exec(runText);
		const mismatches = /mismatches=(\d+)/.exec(runText);
		const hasRows = /^MISMATCH /m.test(runText);
		const gateFailed = /ORACLE GATE FAILED/.test(runText);
		if (compared !== null && mismatches !== null && Number(compared[1]) > 0) {
			stdoutFile = runOut;
			stderrFile = runErr;
			if (!gateFailed && Number(mismatches[1]) > 0 && hasRows) {
				outcome = "DIFFERENTIAL_DETECTED";
				classifiedFromRaw = true;
			}
		}
	}

	if (stdoutFile === null || stderrFile === null) return null;
	const rawStdout = bindFile(evidenceRoot, stdoutFile.rel);
	const rawStderr = bindFile(evidenceRoot, stderrFile.rel);
	if (rawStdout === null || rawStderr === null) return null;

	return {
		id: armId,
		outcome,
		modelSha256: typeof outRow?.modelSha256 === "string" ? outRow.modelSha256 : "",
		mutationTarget:
			typeof outRow?.clause === "string"
				? `${String(outRow?.target ?? "")}${outRow?.clause}`
				: "",
		rawStdout,
		rawStderr,
		childExit: 0,
		childSignal: null,
		classifiedFromRaw,
	};
}

export interface Ctx01c6SegmentRunResult {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	readonly manifestRelativePath: string | null;
	readonly planId: string | null;
	readonly elapsedMs: number | null;
}

/**
 * RUN one contained segment and write its evidence.
 *
 * Preconditions are enforced FAIL-CLOSED: a clean committed subject, a frozen
 * plan, a fresh attempt directory, a measured toolchain and a conserved source
 * closure. Only a real exit 0 with complete, re-readable raw evidence produces
 * a manifest; the manifest is finalised atomically by rename.
 */
export function ctx01c6RunSegment(input: {
	readonly repoRoot: string;
	readonly evidenceRootAbs: string;
	readonly segmentId: string;
	readonly attemptId: string;
	readonly spawn?: typeof spawnSync;
}): Ctx01c6SegmentRunResult {
	const { repoRoot, evidenceRootAbs, segmentId, attemptId } = input;
	const spawn = input.spawn ?? spawnSync;
	const fail = (reasons: readonly string[]): Ctx01c6SegmentRunResult => ({
		ok: false,
		reasons,
		manifestRelativePath: null,
		planId: null,
		elapsedMs: null,
	});

	// The subject must be a CLEAN committed tree: evidence is bound to a commit.
	// The ACT-OWNED evidence root is untracked BY DESIGN, so it is excluded
	// here - and ONLY it. Any other dirt (a bound-source edit after the freeze,
	// or a foreign change) still refuses the segment.
	const dirt = gitOut(repoRoot, ["status", "--porcelain"]);
	if (dirt === null) return fail(["SUBJECT_STATUS_UNREADABLE"]);
	const foreignDirt = dirt
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
		.filter((line) => {
			const path = line.slice(3);
			return !(
				path === ctx01c6EvidenceRoot() ||
				path.startsWith(`${ctx01c6EvidenceRoot()}/`)
			);
		});
	if (foreignDirt.length > 0) return fail(["SUBJECT_DIRTY", ...foreignDirt.slice(0, 8)]);

	const frozen = ctx01c6BuildFrozenPlan(repoRoot);
	if (frozen.plan === null) return fail(frozen.reasons);
	const plan = frozen.plan;

	const assignment = plan.segments.find((s) => s.segmentId === segmentId);
	if (assignment === undefined) return fail([`UNREGISTERED_SEGMENT:${segmentId}`]);

	// The frozen plan is written ONCE and must never be silently replaced.
	const planAbs = join(evidenceRootAbs, "segment-plan.json");
	mkdirSync(evidenceRootAbs, { recursive: true });
	if (existsSync(planAbs)) {
		const existing = JSON.parse(readFileSync(planAbs, "utf8")) as { planId?: unknown };
		if (existing.planId !== plan.planId) return fail(["FROZEN_PLAN_ID_CONFLICT"]);
	} else {
		writeFileSync(planAbs, `${JSON.stringify(plan, null, 2)}\n`);
	}

	// Attempt identities are FRESH: a retry is a new attempt, never reuse.
	const attemptRel = `segments/${segmentId}/${attemptId}`;
	const attemptAbs = join(evidenceRootAbs, attemptRel);
	if (existsSync(attemptAbs)) return fail([`ATTEMPT_ALREADY_EXISTS:${segmentId}/${attemptId}`]);
	const rawAbs = join(attemptAbs, "raw");
	mkdirSync(rawAbs, { recursive: true });

	const toolchainBeforeMeasured = ctx01c2MeasureToolchainIdentity(repoRoot);
	if (toolchainBeforeMeasured.failures.length > 0) {
		return fail(toolchainBeforeMeasured.failures.map((f) => `TOOLCHAIN_BEFORE:${f}`));
	}
	const closureBefore = ctx01c2ReadClosure(repoRoot);
	const closureBeforeFp = ctx01c2ClosureFingerprint(closureBefore.entries);

	// The REAL child: the committed C1 model subset runner, registered ids only.
	const outAbs = join(evidenceRootAbs, `${attemptRel}/runner-out.json`);
	const argv = [process.execPath, CTX01C6_C1_RUNNER, outAbs, assignment.mutantIds.join(",")];
	const startedAt = new Date().toISOString();
	const child = spawn(argv[0] as string, argv.slice(1), {
		cwd: repoRoot,
		encoding: "utf8",
		env: {
			...process.env,
			CTX01C6_RAW_DIR: rawAbs,
			NODE_PATH: join(repoRoot, "tools/formal-verification/node_modules"),
		},
	});
	const finishedAt = new Date().toISOString();

	writeFileSync(join(attemptAbs, "campaign.stdout.bin"), child.stdout ?? "");
	writeFileSync(join(attemptAbs, "campaign.stderr.bin"), child.stderr ?? "");
	void rmSync;

	const reasons: string[] = [];
	if (child.signal !== null && child.signal !== undefined) reasons.push("CHILD_SIGNALLED");
	if (child.status !== 0) reasons.push(`CHILD_EXIT_NONZERO:${String(child.status)}`);

	const afterMeasured = ctx01c2MeasureToolchainIdentity(repoRoot);
	if (afterMeasured.failures.length > 0) {
		for (const f of afterMeasured.failures) reasons.push(`TOOLCHAIN_AFTER:${f}`);
	}
	const closureAfter = ctx01c2ReadClosure(repoRoot);
	const closureAfterFp = ctx01c2ClosureFingerprint(closureAfter.entries);
	if (closureAfterFp !== closureBeforeFp) reasons.push("CLOSURE_DRIFTED_DURING_SEGMENT");

	// No successful manifest on failure - and no partial credit.
	if (reasons.length > 0) return fail(reasons);

	return ctx01c6FinalizeSegment({
		evidenceRootAbs,
		plan,
		segmentId,
		attemptId,
		attemptRel,
		assignment,
		argv,
		repoRoot,
		startedAt,
		finishedAt,
		childStatus: child.status,
		childSignal: child.signal ?? null,
		toolchainBefore: ctx01c6ToolchainFromMeasurement(toolchainBeforeMeasured),
		toolchainAfter: ctx01c6ToolchainFromMeasurement(afterMeasured),
		closureBeforeFp,
		closureAfterFp,
	});
}

/**
 * ACT-CLINEMM-CTX-01-C10 (R02) — build the segment's GREEN EXECUTABLE BASELINE
 * evidence from the ACTUAL retained baseline bytes. The facts are RE-DERIVED
 * here from those bytes (rows counted from the oracle stdout, counts parsed from
 * the comparator's own stdout); the child exit codes come from the facts the
 * running campaign recorded for the SAME invocation. Nothing is taken from a
 * label, and an absent/red/short baseline yields null so the segment is refused.
 */
function ctx01c6BaselineEvidenceFromRaw(
	evidenceRoot: string,
	segmentId: string,
	attemptId: string,
): Ctx01c6BaselineEvidence | null {
	const prefix = `segments/${segmentId}/${attemptId}/raw/BASELINE`;
	const runOut = bindFile(evidenceRoot, `${prefix}/runner.stdout.bin`);
	const runErr = bindFile(evidenceRoot, `${prefix}/runner.stderr.bin`);
	const oracleOutPath = `${prefix}/oracle.stdout.bin`;
	if (runOut === null || runErr === null || !existsSync(join(evidenceRoot, oracleOutPath))) {
		return null;
	}
	const runnerText = `${readFileSync(join(evidenceRoot, `${prefix}/runner.stdout.bin`), "utf8")}${readFileSync(join(evidenceRoot, `${prefix}/runner.stderr.bin`), "utf8")}`;
	const oracleRows = readFileSync(join(evidenceRoot, oracleOutPath), "utf8")
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0).length;
	const compared = /compared=(\d+)/.exec(runnerText);
	const mismatches = /mismatches=(\d+)/.exec(runnerText);
	const factsPath = join(evidenceRoot, `${prefix}/baseline-facts.json`);
	if (!existsSync(factsPath)) return null;
	const facts = JSON.parse(readFileSync(factsPath, "utf8")) as {
		oracleSha256?: unknown;
		translateExit?: unknown;
		oracleExit?: unknown;
		runnerExit?: unknown;
	};
	return {
		oracleSha256: typeof facts.oracleSha256 === "string" ? facts.oracleSha256 : "",
		translateExit: typeof facts.translateExit === "number" ? facts.translateExit : null,
		oracleExit: typeof facts.oracleExit === "number" ? facts.oracleExit : null,
		runnerExit: typeof facts.runnerExit === "number" ? facts.runnerExit : null,
		oracleRows,
		compared: compared === null ? null : Number(compared[1]),
		mismatches: mismatches === null ? null : Number(mismatches[1]),
		rawStdout: runOut,
		rawStderr: runErr,
	};
}

/**
 * FINALISE: derive every arm's outcome from its RETAINED raw bytes, build the
 * 2.x manifest, refuse it through the shared receiving seam if it would not
 * validate, and only then publish it atomically.
 */
function ctx01c6FinalizeSegment(a: {
	readonly evidenceRootAbs: string;
	readonly plan: Ctx01c5SegmentPlan;
	readonly segmentId: string;
	readonly attemptId: string;
	readonly attemptRel: string;
	readonly assignment: { readonly mutantIds: readonly string[] };
	readonly argv: readonly string[];
	readonly repoRoot: string;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly childStatus: number | null;
	readonly childSignal: string | null;
	readonly toolchainBefore: Ctx01c6ToolchainIdentity;
	readonly toolchainAfter: Ctx01c6ToolchainIdentity;
	readonly closureBeforeFp: string;
	readonly closureAfterFp: string;
}): Ctx01c6SegmentRunResult {
	const fail = (reasons: readonly string[]): Ctx01c6SegmentRunResult => ({
		ok: false,
		reasons,
		manifestRelativePath: null,
		planId: null,
		elapsedMs: null,
	});

	const outAbs = join(a.evidenceRootAbs, `${a.attemptRel}/runner-out.json`);
	if (!existsSync(outAbs)) return fail(["RUNNER_OUTPUT_ABSENT"]);
	const parsed = JSON.parse(readFileSync(outAbs, "utf8")) as { rows?: unknown[] };
	const outRows = Array.isArray(parsed.rows) ? parsed.rows : [];

	const arms: Ctx01c6SegmentArmEvidence[] = [];
	for (const id of a.assignment.mutantIds) {
		const row = outRows.find((r) => (r as { id?: unknown })?.id === id) as
			| { target?: unknown; clause?: unknown; modelSha256?: unknown }
			| undefined;
		const arm = armEvidenceFromRaw(a.evidenceRootAbs, a.segmentId, a.attemptId, id, row);
		if (arm === null) return fail([`ARM_RAW_EVIDENCE_ABSENT:${id}`]);
		arms.push(arm);
	}

	const rawStdout = bindFile(a.evidenceRootAbs, `${a.attemptRel}/campaign.stdout.bin`);
	const rawStderr = bindFile(a.evidenceRootAbs, `${a.attemptRel}/campaign.stderr.bin`);
	if (rawStdout === null || rawStderr === null) return fail(["SEGMENT_RAW_OUTPUT_ABSENT"]);

	// ACT-CLINEMM-CTX-01-C10 (R02): the segment's GREEN EXECUTABLE BASELINE is
	// mandatory evidence. No green baseline -> no manifest -> no credit.
	const baseline = ctx01c6BaselineEvidenceFromRaw(
		a.evidenceRootAbs,
		a.segmentId,
		a.attemptId,
	);
	if (baseline === null) return fail(["BASELINE_RAW_EVIDENCE_ABSENT"]);

	const manifest = ctx01c6BuildSegmentManifest({
		plan: a.plan,
		segmentId: a.segmentId,
		attemptId: a.attemptId,
		command: { argv: a.argv, cwd: a.repoRoot },
		requestedIds: [...a.assignment.mutantIds],
		executedIds: [...a.assignment.mutantIds],
		startedAt: a.startedAt,
		finishedAt: a.finishedAt,
		childExit: a.childStatus,
		childSignal: a.childSignal,
		toolchainBefore: a.toolchainBefore,
		toolchainAfter: a.toolchainAfter,
		sourceClosureBefore: a.closureBeforeFp,
		sourceClosureAfter: a.closureAfterFp,
		rawStdout,
		rawStderr,
		arms,
		baseline,
	});

	// The writer validates its OWN output through the receiving seam it shares
	// with the native consumer: it cannot publish evidence it would refuse.
	const verdict = ctx01c6ValidateSegmentEvidenceFromDisk(manifest, a.plan, a.evidenceRootAbs);
	if (!verdict.ok) return fail(verdict.reasons);

	const attemptAbs = join(a.evidenceRootAbs, a.attemptRel);
	const manifestAbs = join(attemptAbs, "manifest.json");
	writeFileSync(`${manifestAbs}.tmp`, `${JSON.stringify(manifest, null, 2)}\n`);
	renameSync(`${manifestAbs}.tmp`, manifestAbs);

	return {
		ok: true,
		reasons: [],
		manifestRelativePath: `${a.attemptRel}/manifest.json`,
		planId: a.plan.planId,
		elapsedMs: Date.parse(a.finishedAt) - Date.parse(a.startedAt),
	};
}

/**
 * CONSUME the validated C1 model segments for the native MUTANT_ROSTER phase.
 *
 * Every manifest is re-read and every bound artifact re-hashed from the
 * RECEIVING view. A segment contributes only when it validates completely; a
 * segment with no completed attempt, with more than one completed attempt
 * (ambiguous - never best-of) or with a failed attempt contributes NOTHING.
 * The aggregate is derived ONLY from validated segments. There is NO fallback
 * to a synchronous full-roster run.
 */
export function ctx01c6ConsumeModelSegments(repoRoot: string): {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	readonly json: string | null;
	readonly total: number | null;
	readonly detected: number | null;
} {
	const evidenceRootAbs = join(repoRoot, ctx01c6EvidenceRoot());
	const frozen = ctx01c6BuildFrozenPlan(repoRoot);
	if (frozen.plan === null) {
		return { ok: false, reasons: frozen.reasons, json: null, total: null, detected: null };
	}
	const plan = frozen.plan;
	const reasons: string[] = [];
	const manifests: unknown[] = [];

	for (const seg of plan.segments) {
		const segDir = join(evidenceRootAbs, "segments", seg.segmentId);
		if (!existsSync(segDir)) {
			reasons.push(`SEGMENT_ABSENT:${seg.segmentId}`);
			continue;
		}
		const completed: unknown[] = [];
		for (const attempt of readdirSync(segDir).sort()) {
			const manifestAbs = join(segDir, attempt, "manifest.json");
			if (!existsSync(manifestAbs)) continue;
			let manifest: unknown;
			try {
				manifest = JSON.parse(readFileSync(manifestAbs, "utf8"));
			} catch {
				reasons.push(`MANIFEST_MALFORMED:${seg.segmentId}/${attempt}`);
				continue;
			}
			const verdict = ctx01c6ValidateSegmentEvidenceFromDisk(manifest, plan, evidenceRootAbs);
			if (verdict.ok) completed.push(manifest);
			else for (const r of verdict.reasons) reasons.push(`${seg.segmentId}/${attempt}:${r}`);
		}
		if (completed.length === 0) {
			reasons.push(`NO_COMPLETED_ATTEMPT:${seg.segmentId}`);
			continue;
		}
		if (completed.length > 1) {
			reasons.push(`AMBIGUOUS_COMPLETED_ATTEMPT:${seg.segmentId}`);
			continue;
		}
		manifests.push(completed[0]);
	}

	const agg = ctx01c5AggregateAcceptedSegments(manifests, plan);
	if (!agg.ok || agg.aggregate === null) {
		for (const r of agg.reasons) reasons.push(`AGGREGATE:${r}`);
		return { ok: false, reasons, json: null, total: null, detected: null };
	}
	if (reasons.length > 0) {
		return { ok: false, reasons, json: null, total: null, detected: null };
	}
	return {
		ok: true,
		reasons: [],
		json: JSON.stringify(
			{
				source: "CTX01C6_CONTAINED_MODEL_SEGMENTS",
				planId: plan.planId,
				total: agg.aggregate.total,
				detected: agg.aggregate.detected,
				invalid: agg.aggregate.invalid,
				rows: agg.aggregate.rows,
			},
			null,
			2,
		),
		total: agg.aggregate.total,
		detected: agg.aggregate.detected,
	};
}

if (import.meta.main) {
	const evidenceRootAbs = process.argv[2];
	const segmentId = process.argv[3];
	const attemptId = process.argv[4];
	if (!evidenceRootAbs || !segmentId || !attemptId) {
		console.error("usage: <evidenceRootAbs> <segmentId> <attemptId>");
		process.exitCode = 64;
	} else {
		const r = ctx01c6RunSegment({
			repoRoot: process.cwd(),
			evidenceRootAbs,
			segmentId,
			attemptId,
		});
		console.log(JSON.stringify(r, null, 2));
		process.exitCode = r.ok ? 0 : 1;
	}
}
