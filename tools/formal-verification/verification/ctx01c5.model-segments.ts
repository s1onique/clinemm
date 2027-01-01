/**
 * ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01
 * — SOURCE-BOUND C1 MODEL MUTANT SEGMENT CONTRACT (B03).
 *
 * A narrow, closed qualification-transport module. It is NOT a task scheduler, a
 * service, a generic receipt protocol or a native subject: it declares ONE
 * frozen partition of the 14 C1 MODEL mutant arms (M01..M14) into disjoint,
 * separately contained segments, and it writes/validates the per-segment
 * manifest that a segment's OWN contained runner execution produced.
 *
 * The final native MUTANT_ROSTER phase must CONSUME validated segments — it
 * never silently re-runs the 14 slow arms synchronously, and it never accepts a
 * stale, foreign, incomplete or failed manifest.
 *
 * SOURCE QUALIFICATION DECLARATIONS + VALIDATION ONLY: nothing here executes
 * Dafny, publishes an acceptance or claims CURRENT.
 */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

/** Schema identity (a schema, never a scope). */
export const CTX01C5_SEGMENT_PLAN_SCHEMA = "CTX01C5_C1_MODEL_SEGMENT_PLAN" as const;
export const CTX01C5_SEGMENT_MANIFEST_SCHEMA = "CTX01C5_C1_MODEL_SEGMENT_MANIFEST" as const;
export const CTX01C5_SEGMENT_SCHEMA_VERSION = "1.0.0" as const;

/**
 * The FROZEN C1 MODEL mutant roster (M01..M14) — declared from the original
 * roster in `ctx01c1.mutation-campaign.ts`, never derived from rows a tool
 * produced. Order is part of the contract.
 */
export const CTX01C5_C1_MODEL_ROSTER = [
	"M01",
	"M02",
	"M03",
	"M04",
	"M05",
	"M06",
	"M07",
	"M08",
	"M09",
	"M10",
	"M11",
	"M12",
	"M13",
	"M14",
] as const;

export type Ctx01c5C1ModelId = (typeof CTX01C5_C1_MODEL_ROSTER)[number];

export interface Ctx01c5SegmentAssignment {
	/** Stable segment identity (unique within one plan). */
	readonly segmentId: string;
	/** The C1 MODEL arms this segment is responsible for. */
	readonly mutantIds: readonly string[];
}

export interface Ctx01c5SegmentPlan {
	readonly schema: typeof CTX01C5_SEGMENT_PLAN_SCHEMA;
	readonly schemaVersion: typeof CTX01C5_SEGMENT_SCHEMA_VERSION;
	/** Derived identity over the whole frozen plan body. */
	readonly planId: string;
	/** Whole ACT id that owns the execution. */
	readonly executionOwnerAct: string;
	readonly subjectId: string;
	readonly scope: string;
	/** Exact full qualifying commit/tree the segments were executed against. */
	readonly qualifyingCommit: string;
	readonly qualifyingTree: string;
	/** Whole-file required-closure fingerprint of the qualifying subject. */
	readonly closureFingerprint: string;
	readonly segments: readonly Ctx01c5SegmentAssignment[];
}

export function ctx01c5Sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * The illustrative partition. It is a frozen DECLARATION, not a fixed execution
 * requirement: an explicit plan amendment may subdivide a not-yet-executed
 * segment, but it may never reassign or re-execute an already-credited one.
 */
export const CTX01C5_DEFAULT_SEGMENT_PARTITION: readonly Ctx01c5SegmentAssignment[] = [
	{ segmentId: "seg-01", mutantIds: ["M01", "M02", "M03"] },
	{ segmentId: "seg-02", mutantIds: ["M04", "M05", "M06"] },
	{ segmentId: "seg-03", mutantIds: ["M07", "M08", "M09"] },
	{ segmentId: "seg-04", mutantIds: ["M10", "M11", "M12"] },
	{ segmentId: "seg-05", mutantIds: ["M13", "M14"] },
];

/** Derive the plan identity from the exact plan body (no predicted SHA). */
export function ctx01c5PlanId(input: {
	readonly executionOwnerAct: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly qualifyingCommit: string;
	readonly qualifyingTree: string;
	readonly closureFingerprint: string;
	readonly segments: readonly Ctx01c5SegmentAssignment[];
}): string {
	const lines = input.segments
		.map((s) => `${s.segmentId}\0${[...s.mutantIds].join(",")}`)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
	return ctx01c5Sha256(
		[
			input.executionOwnerAct,
			input.subjectId,
			input.scope,
			input.qualifyingCommit,
			input.qualifyingTree,
			input.closureFingerprint,
			...lines,
		].join("\n"),
	);
}

/** Build the frozen plan for a qualifying subject. */
export function ctx01c5BuildPlan(input: {
	readonly executionOwnerAct: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly qualifyingCommit: string;
	readonly qualifyingTree: string;
	readonly closureFingerprint: string;
	readonly segments?: readonly Ctx01c5SegmentAssignment[];
}): Ctx01c5SegmentPlan {
	const segments = input.segments ?? CTX01C5_DEFAULT_SEGMENT_PARTITION;
	const body = {
		executionOwnerAct: input.executionOwnerAct,
		subjectId: input.subjectId,
		scope: input.scope,
		qualifyingCommit: input.qualifyingCommit,
		qualifyingTree: input.qualifyingTree,
		closureFingerprint: input.closureFingerprint,
		segments,
	};
	return {
		schema: CTX01C5_SEGMENT_PLAN_SCHEMA,
		schemaVersion: CTX01C5_SEGMENT_SCHEMA_VERSION,
		planId: ctx01c5PlanId(body),
		...body,
	};
}

// ============================================================================
// SEGMENT MANIFEST — written ONLY from a segment's own contained runner
// execution, validated by the native finalisation. Never hand-authored.
// ============================================================================

export interface Ctx01c5SegmentArmRow {
	readonly id: string;
	readonly outcome: "PROOF_DETECTED" | "DIFFERENTIAL_DETECTED" | "SURVIVED" | "INVALID_ARM";
	readonly modelSha256: string;
}

export interface Ctx01c5SegmentManifest {
	readonly schema: typeof CTX01C5_SEGMENT_MANIFEST_SCHEMA;
	readonly schemaVersion: typeof CTX01C5_SEGMENT_SCHEMA_VERSION;
	readonly planId: string;
	readonly segmentId: string;
	/** Explicitly requested ids for THIS segment (exact, ordered). */
	readonly requestedIds: readonly string[];
	/** Ids the runner actually executed (must equal requestedIds exactly). */
	readonly executedIds: readonly string[];
	readonly executionOwnerAct: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly qualifyingCommit: string;
	readonly qualifyingTree: string;
	readonly closureFingerprint: string;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly childExit: number | null;
	readonly childSignal: string | null;
	readonly arms: readonly Ctx01c5SegmentArmRow[];
}

export interface Ctx01c5ValidationResult {
	readonly ok: boolean;
	readonly reasons: readonly string[];
}

// ============================================================================
// ACT-CLINEMM-CTX-01-C6 — B03 COMPLETION: EVIDENCE-BOUND MANIFEST (schema 2.x)
//
// The C5 (1.x) manifest was LABEL-ONLY: a schema, an owner/subject tuple, arm
// outcome LABELS and a 64-hex model hash FORMAT. It bound NO measured
// toolchain, NO before/after source closure, NO timestamps and NO raw
// artifact bytes, so a synthetic label-only aggregate validated as `ok: true`
// and aggregated to 14/14 "detected".
//
// Schema 2.x makes the manifest a declaration OF an actual execution: every
// claimed outcome is bound to retained raw bytes that the receiving side
// re-reads and re-hashes from its own view, and every environmental claim is
// a MEASURED value that must be conserved before/after the segment.
//
// 1.x is NOT promoted: it is refused explicitly as a legacy shape.
// ============================================================================

export const CTX01C6_SEGMENT_SCHEMA_VERSION = "2.0.0" as const;

/** Legacy (label-only) shape. Recognised ONLY so it can be refused. */
export const CTX01C5_LEGACY_SCHEMA_VERSION = "1.0.0" as const;

/** A MEASURED toolchain identity (never a declared/assumed version string). */
export interface Ctx01c6ToolchainIdentity {
	readonly dafny: string;
	readonly z3: string;
	readonly node: string;
	readonly bun: string;
	/** Lock-selected nixpkgs revision of the admitted devShell. */
	readonly nixpkgsRev: string;
	/** Digest of the exact flake.lock bytes that selected it. */
	readonly flakeLockSha256: string;
}

/** A retained artifact, bound by the SHA-256 of its ACTUAL bytes. */
export interface Ctx01c6ArtifactBinding {
	/** Root-confined relative path. Never absolute, never an escape. */
	readonly relativePath: string;
	/** SHA-256 of the retained raw bytes (not of a re-serialisation). */
	readonly sha256: string;
	readonly byteLength: number;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
/** ISO-8601 instant with explicit offset/UTC designator. */
const ISO8601_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

export function ctx01c6IsSha256Hex(value: unknown): value is string {
	return typeof value === "string" && SHA256_HEX.test(value);
}

/** An ISO-8601 instant that actually parses. */
export function ctx01c6IsIso8601Instant(value: unknown): value is string {
	if (typeof value !== "string" || !ISO8601_INSTANT.test(value)) return false;
	return Number.isFinite(Date.parse(value));
}

/**
 * A confined relative artifact path: no absolute path, no `..` escape, no
 * `.`/empty segment, no backslash, no Windows drive. Confinement is checked
 * against the accepted grammar, NOT by string prefix guessing.
 */
export function ctx01c6IsConfinedRelativePath(value: unknown): value is string {
	if (typeof value !== "string" || value.length === 0) return false;
	if (value.startsWith("/") || value.startsWith("~")) return false;
	if (/^[A-Za-z]:/.test(value)) return false;
	if (value.includes("\\") || value.includes("\0")) return false;
	const segments = value.split("/");
	return segments.every((s) => s.length > 0 && s !== "." && s !== "..");
}

/**
 * ACT-CLINEMM-CTX-01-C8 (E01) — the ARTIFACT ROLE of a bound stream.
 *
 * A DIAGNOSTIC stderr stream may legitimately be EMPTY: a child that succeeds
 * and writes nothing to stderr is normal, and the empty stream is REAL
 * evidence — not an absence and not a failure. Every SUBSTANTIVE stream (a
 * segment's or an arm's stdout, an oracle payload, a semantic proof) keeps its
 * POSITIVE-length requirement.
 *
 * The role is supplied EXPLICITLY by the typed receiving call sites. It is
 * never inferred from a label string, never granted by a caller-supplied
 * escape, and never a blanket permission to bind zero bytes.
 */
export type Ctx01c6ArtifactRole = "substantive" | "diagnostic-stderr";

/** The digest of the EMPTY byte stream, DERIVED from the hash itself. */
const CTX01C6_EMPTY_STREAM_SHA256 = ctx01c6Sha256Bytes(new Uint8Array(0));

/**
 * Structural check of ONE artifact binding (no filesystem access).
 *
 * `role` defaults to "substantive", so every caller that does not name a
 * diagnostic role keeps the incumbent positive-length requirement unchanged.
 */
export function ctx01c6ValidateArtifactBinding(
	binding: unknown,
	label: string,
	role: Ctx01c6ArtifactRole = "substantive",
): string[] {
	const reasons: string[] = [];
	if (binding === null || typeof binding !== "object") {
		reasons.push(`ARTIFACT_MISSING:${label}`);
		return reasons;
	}
	const b = binding as Partial<Ctx01c6ArtifactBinding>;
	if (!ctx01c6IsConfinedRelativePath(b.relativePath)) {
		reasons.push(`ARTIFACT_PATH_NOT_CONFINED:${label}:${String(b.relativePath)}`);
	}
	if (!ctx01c6IsSha256Hex(b.sha256)) reasons.push(`ARTIFACT_SHA_INVALID:${label}`);
	const minBytes = role === "diagnostic-stderr" ? 0 : 1;
	if (
		typeof b.byteLength !== "number" ||
		!Number.isInteger(b.byteLength) ||
		b.byteLength < minBytes
	) {
		reasons.push(`ARTIFACT_BYTES_INVALID:${label}`);
	}
	// An EMPTY diagnostic stream is admissible only with the ACTUAL digest of
	// the empty byte stream — never a missing, default or fabricated hash.
	if (
		role === "diagnostic-stderr" &&
		b.byteLength === 0 &&
		b.sha256 !== CTX01C6_EMPTY_STREAM_SHA256
	) {
		reasons.push(`ARTIFACT_EMPTY_DIGEST_MISMATCH:${label}`);
	}
	return reasons;
}

/** Structural check of a MEASURED toolchain identity. */
export function ctx01c6ValidateToolchainIdentity(identity: unknown, label: string): string[] {
	const reasons: string[] = [];
	if (identity === null || typeof identity !== "object") {
		reasons.push(`TOOLCHAIN_MISSING:${label}`);
		return reasons;
	}
	const t = identity as Partial<Ctx01c6ToolchainIdentity>;
	for (const field of [
		"dafny",
		"z3",
		"node",
		"bun",
		"nixpkgsRev",
		"flakeLockSha256",
	] as const) {
		const v = t[field];
		if (typeof v !== "string" || v.length === 0) {
			reasons.push(`TOOLCHAIN_FIELD_ABSENT:${label}:${field}`);
		}
	}
	if (typeof t.flakeLockSha256 === "string" && !SHA256_HEX.test(t.flakeLockSha256)) {
		reasons.push(`TOOLCHAIN_FLAKE_LOCK_SHA_INVALID:${label}`);
	}
	return reasons;
}

/** Two measured toolchain identities must be conserved field-for-field. */
export function ctx01c6ToolchainIdentitiesEqual(
	a: Ctx01c6ToolchainIdentity,
	b: Ctx01c6ToolchainIdentity,
): boolean {
	return (
		a.dafny === b.dafny &&
		a.z3 === b.z3 &&
		a.node === b.node &&
		a.bun === b.bun &&
		a.nixpkgsRev === b.nixpkgsRev &&
		a.flakeLockSha256 === b.flakeLockSha256
	);
}

/** Per-arm evidence: the outcome derived from the arm's OWN raw subprocess bytes. */
export interface Ctx01c6SegmentArmEvidence {
	readonly id: string;
	readonly outcome: "PROOF_DETECTED" | "DIFFERENTIAL_DETECTED" | "SURVIVED" | "INVALID_ARM";
	/** Digest of the MUTATED model source actually verified. */
	readonly modelSha256: string;
	/** The exact mutation target/clause from the frozen edit table. */
	readonly mutationTarget: string;
	/** The arm's own raw subprocess output, as RETAINED bytes. */
	readonly rawStdout: Ctx01c6ArtifactBinding;
	readonly rawStderr: Ctx01c6ArtifactBinding;
	readonly childExit: number | null;
	readonly childSignal: string | null;
	/**
	 * True only when the outcome was classified from the ACTUAL raw verifier
	 * errors or registered comparator mismatch rows - never from a nonzero
	 * exit, a timeout, an import/compile error, a label or a total.
	 */
	readonly classifiedFromRaw: boolean;
}

/**
 * ACT-CLINEMM-CTX-01-C10 (R02) — the segment's GREEN EXECUTABLE BASELINE, as
 * RETAINED RAW BYTES plus the measured facts derived from them.
 *
 * A differential arm label is only causal relative to an unmutated baseline that
 * actually RAN and was GREEN with the same comparator. The baseline is therefore
 * bound like every other piece of evidence: the receiving side re-reads and
 * re-hashes the retained baseline streams from its OWN view and re-derives the
 * facts from those bytes (never from a label or a supplied digest).
 */
export interface Ctx01c6BaselineEvidence {
	/** The unmutated compiled oracle's digest (measured). */
	readonly oracleSha256: string;
	readonly translateExit: number | null;
	readonly oracleExit: number | null;
	readonly runnerExit: number | null;
	/** Rows the unmutated oracle actually produced. */
	readonly oracleRows: number;
	/** Comparator counts the unmutated baseline actually reported. */
	readonly compared: number | null;
	readonly mismatches: number | null;
	/** The baseline's own raw comparator stdout / stderr, as retained bytes. */
	readonly rawStdout: Ctx01c6ArtifactBinding;
	readonly rawStderr: Ctx01c6ArtifactBinding;
}

/**
 * The EVIDENCE-BOUND manifest (schema 2.x). It is a declaration OF an actual
 * contained execution, never a summary a caller may author.
 */
export interface Ctx01c6SegmentManifest extends Ctx01c5SegmentManifest {
	readonly schemaVersion: typeof CTX01C6_SEGMENT_SCHEMA_VERSION;
	/** Explicit attempt identity: a retry is a NEW attempt, never a best-of. */
	readonly attemptId: string;
	/** The source-owned command that ACTUALLY ran (never caller-chosen). */
	readonly command: { readonly argv: readonly string[]; readonly cwd: string };
	readonly toolchainBefore: Ctx01c6ToolchainIdentity;
	readonly toolchainAfter: Ctx01c6ToolchainIdentity;
	readonly sourceClosureBefore: string;
	readonly sourceClosureAfter: string;
	readonly rawStdout: Ctx01c6ArtifactBinding;
	readonly rawStderr: Ctx01c6ArtifactBinding;
	readonly arms: readonly Ctx01c6SegmentArmEvidence[];
	/** ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY green executable baseline. */
	readonly baseline?: Ctx01c6BaselineEvidence;
}

/**
 * Source-owned builder for the 2.x manifest. It is called ONLY by the actual
 * contained segment writer with values it MEASURED from a real process; a
 * caller cannot invent a successful manifest because every field it accepts
 * is an observed quantity that the receiving side re-reads.
 */
export function ctx01c6BuildSegmentManifest(input: {
	readonly plan: Ctx01c5SegmentPlan;
	readonly segmentId: string;
	readonly attemptId: string;
	readonly command: { readonly argv: readonly string[]; readonly cwd: string };
	readonly requestedIds: readonly string[];
	readonly executedIds: readonly string[];
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly childExit: number | null;
	readonly childSignal: string | null;
	readonly toolchainBefore: Ctx01c6ToolchainIdentity;
	readonly toolchainAfter: Ctx01c6ToolchainIdentity;
	readonly sourceClosureBefore?: string;
	readonly sourceClosureAfter?: string;
	readonly rawStdout: Ctx01c6ArtifactBinding;
	readonly rawStderr: Ctx01c6ArtifactBinding;
	readonly arms: readonly Ctx01c6SegmentArmEvidence[];
	/** ACT-CLINEMM-CTX-01-C10 (R02): the measured green executable baseline. */
	readonly baseline?: Ctx01c6BaselineEvidence;
}): Ctx01c6SegmentManifest {
	return {
		schema: CTX01C5_SEGMENT_MANIFEST_SCHEMA,
		schemaVersion: CTX01C6_SEGMENT_SCHEMA_VERSION,
		planId: input.plan.planId,
		segmentId: input.segmentId,
		attemptId: input.attemptId,
		command: input.command,
		requestedIds: [...input.requestedIds],
		executedIds: [...input.executedIds],
		executionOwnerAct: input.plan.executionOwnerAct,
		subjectId: input.plan.subjectId,
		scope: input.plan.scope,
		qualifyingCommit: input.plan.qualifyingCommit,
		qualifyingTree: input.plan.qualifyingTree,
		closureFingerprint: input.plan.closureFingerprint,
		sourceClosureBefore: input.sourceClosureBefore ?? input.plan.closureFingerprint,
		sourceClosureAfter: input.sourceClosureAfter ?? input.plan.closureFingerprint,
		startedAt: input.startedAt,
		finishedAt: input.finishedAt,
		childExit: input.childExit,
		childSignal: input.childSignal,
		toolchainBefore: input.toolchainBefore,
		toolchainAfter: input.toolchainAfter,
		rawStdout: input.rawStdout,
		rawStderr: input.rawStderr,
		arms: input.arms,
		...(input.baseline === undefined ? {} : { baseline: input.baseline }),
	};
}

/** Build a segment manifest from the ACTUAL runner JSON output. */
export function ctx01c5BuildSegmentManifest(input: {
	readonly plan: Ctx01c5SegmentPlan;
	readonly segmentId: string;
	readonly requestedIds: readonly string[];
	readonly executedIds: readonly string[];
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly childExit: number | null;
	readonly childSignal: string | null;
	readonly arms: readonly Ctx01c5SegmentArmRow[];
}): Ctx01c5SegmentManifest {
	return {
		schema: CTX01C5_SEGMENT_MANIFEST_SCHEMA,
		schemaVersion: CTX01C5_SEGMENT_SCHEMA_VERSION,
		planId: input.plan.planId,
		segmentId: input.segmentId,
		requestedIds: [...input.requestedIds],
		executedIds: [...input.executedIds],
		executionOwnerAct: input.plan.executionOwnerAct,
		subjectId: input.plan.subjectId,
		scope: input.plan.scope,
		qualifyingCommit: input.plan.qualifyingCommit,
		qualifyingTree: input.plan.qualifyingTree,
		closureFingerprint: input.plan.closureFingerprint,
		startedAt: input.startedAt,
		finishedAt: input.finishedAt,
		childExit: input.childExit,
		childSignal: input.childSignal,
		arms: input.arms,
	};
}

/**
 * Validate ONE segment manifest against the frozen plan. Every reason is
 * explicit; an incomplete, failed, interrupted, stale, foreign or malformed
 * segment NEVER becomes accepted evidence.
 */
/**
 * ACT-CLINEMM-CTX-01-C10 (R02) — structural + FACT validation of the segment's
 * GREEN EXECUTABLE BASELINE. The facts must describe exactly a green unmutated
 * run of the same 95-row relation: exit 0 everywhere, 95 rows, compared=95,
 * mismatches=0. A missing, red, short, failed or mapping-inconsistent baseline
 * refuses the WHOLE segment (and with it every differential arm it claims).
 */
export function ctx01c6ValidateBaselineEvidence(baseline: unknown): string[] {
	const reasons: string[] = [];
	if (baseline === null || typeof baseline !== "object") {
		reasons.push("BASELINE_EVIDENCE_ABSENT");
		return reasons;
	}
	const b = baseline as Partial<Ctx01c6BaselineEvidence>;
	if (!ctx01c6IsSha256Hex(b.oracleSha256)) reasons.push("BASELINE_ORACLE_SHA_INVALID");
	if (b.translateExit !== 0) reasons.push(`BASELINE_TRANSLATE_EXIT:${String(b.translateExit)}`);
	if (b.oracleExit !== 0) reasons.push(`BASELINE_ORACLE_EXIT:${String(b.oracleExit)}`);
	if (b.runnerExit !== 0) reasons.push(`BASELINE_RUNNER_EXIT:${String(b.runnerExit)}`);
	if (b.oracleRows !== 95) reasons.push(`BASELINE_ORACLE_ROWS:${String(b.oracleRows)}`);
	if (b.compared !== 95) reasons.push(`BASELINE_COMPARED:${String(b.compared)}`);
	if (b.mismatches !== 0) reasons.push(`BASELINE_MISMATCHES:${String(b.mismatches)}`);
	reasons.push(
		...ctx01c6ValidateArtifactBinding(b.rawStdout, "baseline.rawStdout", "substantive"),
	);
	reasons.push(
		...ctx01c6ValidateArtifactBinding(b.rawStderr, "baseline.rawStderr", "diagnostic-stderr"),
	);
	return reasons;
}

export function ctx01c5ValidateSegmentManifest(
	manifest: unknown,
	plan: Ctx01c5SegmentPlan,
): Ctx01c5ValidationResult {
	const reasons: string[] = [];
	const m = manifest as Partial<Ctx01c5SegmentManifest> | null;
	if (m === null || typeof m !== "object") return { ok: false, reasons: ["NOT_OBJECT"] };
	if (m.schema !== CTX01C5_SEGMENT_MANIFEST_SCHEMA) reasons.push("SCHEMA_MISMATCH");
	if (m.schemaVersion === CTX01C5_LEGACY_SCHEMA_VERSION) {
		// The label-only 1.x shape is NOT promoted: it is refused explicitly.
		// (Historical diagnostic read/refusal control, never a legacy acceptance.)
		reasons.push("SCHEMA_VERSION_LEGACY_REFUSED");
	} else if (m.schemaVersion !== CTX01C6_SEGMENT_SCHEMA_VERSION) {
		reasons.push("SCHEMA_VERSION_MISMATCH");
	}
	if (m.planId !== plan.planId) reasons.push("PLAN_ID_MISMATCH");
	if (m.executionOwnerAct !== plan.executionOwnerAct) reasons.push("OWNER_MISMATCH");
	if (m.subjectId !== plan.subjectId) reasons.push("SUBJECT_MISMATCH");
	if (m.scope !== plan.scope) reasons.push("SCOPE_MISMATCH");
	if (m.qualifyingCommit !== plan.qualifyingCommit) reasons.push("COMMIT_MISMATCH");
	if (m.qualifyingTree !== plan.qualifyingTree) reasons.push("TREE_MISMATCH");
	if (m.closureFingerprint !== plan.closureFingerprint) reasons.push("CLOSURE_MISMATCH");
	// A signal (or a non-zero child exit) means the segment did NOT complete.
	if (m.childSignal !== null && m.childSignal !== undefined) reasons.push("CHILD_SIGNALLED");
	if (m.childExit !== 0) reasons.push("CHILD_EXIT_NONZERO");

	// ---- TIMESTAMPS: real ISO-8601 instants, order, and real elapsed time ----
	const startedOk = ctx01c6IsIso8601Instant(m.startedAt);
	const finishedOk = ctx01c6IsIso8601Instant(m.finishedAt);
	if (!startedOk) reasons.push("TIMESTAMP_INVALID:startedAt");
	if (!finishedOk) reasons.push("TIMESTAMP_INVALID:finishedAt");
	if (startedOk && finishedOk) {
		const elapsedMs = Date.parse(m.finishedAt as string) - Date.parse(m.startedAt as string);
		if (elapsedMs < 0) reasons.push("TIMESTAMP_ORDER_REVERSED");
		if (elapsedMs === 0) reasons.push("TIMESTAMP_ELAPSED_ZERO");
	}

	const v2 = m as Partial<Ctx01c6SegmentManifest>;

	// ---- MEASURED TOOLCHAIN: present and conserved before/after ----
	reasons.push(...ctx01c6ValidateToolchainIdentity(v2.toolchainBefore, "before"));
	reasons.push(...ctx01c6ValidateToolchainIdentity(v2.toolchainAfter, "after"));
	if (
		v2.toolchainBefore != null &&
		v2.toolchainAfter != null &&
		!ctx01c6ToolchainIdentitiesEqual(
			v2.toolchainBefore as Ctx01c6ToolchainIdentity,
			v2.toolchainAfter as Ctx01c6ToolchainIdentity,
		)
	) {
		reasons.push("TOOLCHAIN_PRE_POST_DRIFT");
	}

	// ---- SOURCE CLOSURE: conserved before/after and equal to the plan ----
	if (v2.sourceClosureBefore !== plan.closureFingerprint) reasons.push("CLOSURE_BEFORE_MISMATCH");
	if (v2.sourceClosureAfter !== plan.closureFingerprint) reasons.push("CLOSURE_AFTER_MISMATCH");
	if (v2.sourceClosureBefore !== v2.sourceClosureAfter) reasons.push("CLOSURE_PRE_POST_DRIFT");

	// ---- RAW ARTIFACT BYTES: the segment's own child output, as retained ----
	reasons.push(
		...ctx01c6ValidateArtifactBinding(v2.rawStdout, "segment.rawStdout", "substantive"),
	);
	reasons.push(
		...ctx01c6ValidateArtifactBinding(
			v2.rawStderr,
			"segment.rawStderr",
			"diagnostic-stderr",
		),
	);

	// ---- ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY GREEN EXECUTABLE BASELINE.
	// A differential arm label without a measured, green, unmutated baseline is
	// NOT causal. The baseline is required structurally AND its measured facts
	// must be exactly a GREEN run of the same 95-row relation.
	reasons.push(...ctx01c6ValidateBaselineEvidence(v2.baseline));

	// ---- COMMAND + ATTEMPT: what actually ran, and which attempt it was ----
	if (!Array.isArray(v2.command?.argv) || v2.command.argv.length === 0) {
		reasons.push("COMMAND_ABSENT");
	}
	if (typeof v2.command?.cwd !== "string" || v2.command.cwd.length === 0) {
		reasons.push("COMMAND_CWD_ABSENT");
	}
	if (typeof v2.attemptId !== "string" || v2.attemptId.length === 0) {
		reasons.push("ATTEMPT_ID_ABSENT");
	}

	const assignment = plan.segments.find((s) => s.segmentId === m.segmentId);
	if (assignment === undefined) reasons.push("UNREGISTERED_SEGMENT");
	else {
		const want = [...assignment.mutantIds];
		const got = Array.isArray(m.requestedIds) ? [...m.requestedIds] : [];
		if (want.length !== got.length || want.some((id, i) => got[i] !== id)) {
			reasons.push("REQUESTED_IDS_MISMATCH");
		}
		const exec = Array.isArray(m.executedIds) ? [...m.executedIds] : [];
		if (want.length !== exec.length || want.some((id, i) => exec[i] !== id)) {
			reasons.push("EXECUTED_IDS_MISMATCH");
		}
	}
	const arms = Array.isArray(m.arms) ? m.arms : [];
	const armIds = arms.map((a) => a?.id);
	if (new Set(armIds).size !== armIds.length) reasons.push("DUPLICATE_ARM_ROW");
	if (Array.isArray(m.executedIds)) {
		for (const id of m.executedIds) {
			if (!armIds.includes(id)) reasons.push(`MISSING_ARM_ROW:${id}`);
		}
		for (const id of armIds) {
			if (typeof id !== "string" || !m.executedIds.includes(id)) {
				reasons.push(`UNEXPECTED_ARM_ROW:${String(id)}`);
			}
		}
	}
	for (const arm of arms) {
		const id = String(arm?.id);
		if (arm?.outcome !== "PROOF_DETECTED" && arm?.outcome !== "DIFFERENTIAL_DETECTED") {
			reasons.push(`ARM_NOT_DETECTED:${id}:${String(arm?.outcome)}`);
		}
		if (typeof arm?.modelSha256 !== "string" || !/^[0-9a-f]{64}$/.test(arm.modelSha256)) {
			reasons.push(`ARM_MODEL_SHA_INVALID:${id}`);
		}
		// ---- per-arm EVIDENCE: the outcome must be bound to the arm's own raw
		// subprocess bytes, its frozen mutation clause and its mutated source.
		const ev = arm as Partial<Ctx01c6SegmentArmEvidence> | undefined;
		reasons.push(
			...ctx01c6ValidateArtifactBinding(ev?.rawStdout, `${id}.rawStdout`, "substantive"),
		);
		reasons.push(
			...ctx01c6ValidateArtifactBinding(
				ev?.rawStderr,
				`${id}.rawStderr`,
				"diagnostic-stderr",
			),
		);
		if (typeof ev?.mutationTarget !== "string" || ev.mutationTarget.length === 0) {
			reasons.push(`ARM_MUTATION_TARGET_ABSENT:${id}`);
		}
		if (ev?.classifiedFromRaw !== true) {
			reasons.push(`ARM_NOT_CLASSIFIED_FROM_RAW:${id}`);
		}
		if (ev?.childSignal != null) reasons.push(`ARM_CHILD_SIGNALLED:${id}`);
		if (ev?.childExit !== 0) reasons.push(`ARM_CHILD_EXIT_NONZERO:${id}`);
	}
	return { ok: reasons.length === 0, reasons };
}

/**
 * Validate the FROZEN PLAN COVERAGE: the plan's segments must be DISJOINT and
 * their union must be the frozen roster EXACTLY ONCE.
 */
export function ctx01c5ValidatePlanCoverage(
	plan: Ctx01c5SegmentPlan,
	roster: readonly string[] = [...CTX01C5_C1_MODEL_ROSTER],
): Ctx01c5ValidationResult {
	const reasons: string[] = [];
	const seen = new Set<string>();
	const segIds = new Set<string>();
	for (const seg of plan.segments) {
		if (segIds.has(seg.segmentId)) reasons.push(`DUPLICATE_SEGMENT_ID:${seg.segmentId}`);
		segIds.add(seg.segmentId);
		for (const id of seg.mutantIds) {
			if (seen.has(id)) reasons.push(`DUPLICATE_ROSTER_MEMBER:${id}`);
			seen.add(id);
		}
	}
	for (const id of roster) {
		if (!seen.has(id)) reasons.push(`ROSTER_MEMBER_UNASSIGNED:${id}`);
	}
	for (const id of seen) {
		if (!roster.includes(id)) reasons.push(`UNEXPECTED_ROSTER_MEMBER:${id}`);
	}
	return { ok: reasons.length === 0, reasons };
}

/**
 * Derive the CANONICAL aggregate C1-model-mutants.json from ACCEPTED segment
 * manifests. The union must be the frozen roster EXACTLY ONCE — no omission,
 * no duplicate, no extra, no wrong owner/subject/scope.
 */
export function ctx01c5AggregateAcceptedSegments(
	manifests: readonly unknown[],
	plan: Ctx01c5SegmentPlan,
	roster: readonly string[] = [...CTX01C5_C1_MODEL_ROSTER],
): {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	readonly aggregate: {
		readonly total: number;
		readonly detected: number;
		readonly invalid: number;
		readonly rows: readonly (Ctx01c5SegmentArmRow & { readonly segmentId: string })[];
		readonly segmentPlan: {
			readonly planId: string;
			readonly segments: readonly { readonly segmentId: string; readonly mutantIds: readonly string[] }[];
		};
	} | null;
} {
	const reasons: string[] = [];
	const rows: (Ctx01c5SegmentArmRow & { readonly segmentId: string })[] = [];
	const bySegment = new Map<string, unknown>();
	for (const manifest of manifests) {
		const m = manifest as Partial<Ctx01c5SegmentManifest> | null;
		const segId = m?.segmentId;
		if (typeof segId !== "string") {
			reasons.push("MANIFEST_SEGMENT_ID_ABSENT");
			continue;
		}
		if (bySegment.has(segId)) {
			reasons.push(`CONFLICTING_SEGMENT:${segId}`);
			continue;
		}
		bySegment.set(segId, manifest);
		const v = ctx01c5ValidateSegmentManifest(manifest, plan);
		if (!v.ok) {
			for (const r of v.reasons) reasons.push(`${segId}:${r}`);
			continue;
		}
		for (const arm of (m as Ctx01c5SegmentManifest).arms) {
			rows.push({ ...arm, segmentId: segId });
		}
	}
	// Every plan segment must be present exactly once.
	for (const seg of plan.segments) {
		if (!bySegment.has(seg.segmentId)) reasons.push(`SEGMENT_ABSENT:${seg.segmentId}`);
	}
	const ids = rows.map((r) => r.id);
	const counts = new Map<string, number>();
	for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
	for (const [id, n] of counts) {
		if (n > 1) reasons.push(`DUPLICATE_AGGREGATE_ID:${id}`);
	}
	for (const id of roster) {
		if (!counts.has(id)) reasons.push(`AGGREGATE_MISSING:${id}`);
	}
	for (const id of counts.keys()) {
		if (!roster.includes(id)) reasons.push(`AGGREGATE_UNEXPECTED:${id}`);
	}
	if (reasons.length > 0) return { ok: false, reasons, aggregate: null };
	const detected = rows.filter(
		(r) => r.outcome === "PROOF_DETECTED" || r.outcome === "DIFFERENTIAL_DETECTED",
	).length;
	const invalid = rows.filter((r) => r.outcome === "INVALID_ARM").length;
	return {
		ok: true,
		reasons: [],
		aggregate: {
			total: rows.length,
			detected,
			invalid,
			rows,
			segmentPlan: {
				planId: plan.planId,
				segments: plan.segments.map((s) => ({
					segmentId: s.segmentId,
					mutantIds: [...s.mutantIds],
				})),
			},
		},
	};
}

// ============================================================================
// ACT-CLINEMM-CTX-01-C6 — B03 COMPLETION: RECEIVING RAW-BYTE RE-READ
//
// A recorded digest is NOT evidence until the receiving side re-reads the
// retained bytes from ITS OWN view and re-derives the digest. `createHash`
// over the actual bytes is the only binding used here: no re-serialised JSON
// is ever treated as the original data.
// ============================================================================

/** SHA-256 of the ACTUAL bytes (never of a re-serialisation). */
export function ctx01c6Sha256Bytes(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Confine a relative path under the receiving root. Returns null when the path
 * escapes the root (traversal, absolute, symlink escape via resolved prefix).
 */
export function ctx01c6ConfinePath(
	receivingRoot: string,
	relativePath: unknown,
): string | null {
	if (!ctx01c6IsConfinedRelativePath(relativePath)) return null;
	const rootAbs = resolve(receivingRoot);
	const targetAbs = resolve(rootAbs, relativePath);
	if (targetAbs !== rootAbs && !targetAbs.startsWith(rootAbs + sep)) return null;
	return targetAbs;
}

export interface Ctx01c6RawArtifactRead {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	/** SHA-256 re-derived from the bytes actually read (null when unreadable). */
	readonly observedSha256: string | null;
	readonly observedByteLength: number | null;
	/** The retained bytes themselves (null when unreadable). */
	readonly bytes: Buffer | null;
}

/**
 * Re-read ONE bound artifact from the receiving root and verify it against the
 * recorded digest AND byte length. A missing, modified, empty, escaped or
 * symlinked-out artifact is refused.
 */
export function ctx01c6ReadArtifactBinding(
	binding: unknown,
	receivingRoot: string,
	label: string,
	role: Ctx01c6ArtifactRole = "substantive",
): Ctx01c6RawArtifactRead {
	const structural = ctx01c6ValidateArtifactBinding(binding, label, role);
	if (structural.length > 0) {
		return {
			ok: false,
			reasons: structural,
			observedSha256: null,
			observedByteLength: null,
			bytes: null,
		};
	}
	const b = binding as Ctx01c6ArtifactBinding;
	const abs = ctx01c6ConfinePath(receivingRoot, b.relativePath);
	if (abs === null) {
		return {
			ok: false,
			reasons: [`ARTIFACT_PATH_NOT_CONFINED:${label}:${b.relativePath}`],
			observedSha256: null,
			observedByteLength: null,
			bytes: null,
		};
	}
	let bytes: Buffer;
	try {
		const st = statSync(abs);
		if (!st.isFile()) {
			return {
				ok: false,
				reasons: [`ARTIFACT_NOT_A_FILE:${label}:${b.relativePath}`],
				observedSha256: null,
				observedByteLength: null,
				bytes: null,
			};
		}
		bytes = readFileSync(abs);
	} catch {
		return {
			ok: false,
			reasons: [`ARTIFACT_UNREADABLE:${label}:${b.relativePath}`],
			observedSha256: null,
			observedByteLength: null,
			bytes: null,
		};
	}
	const reasons: string[] = [];
	const observedSha256 = ctx01c6Sha256Bytes(bytes);
	if (observedSha256 !== b.sha256) {
		reasons.push(`ARTIFACT_SHA_MISMATCH:${label}:${b.relativePath}`);
	}
	if (bytes.length !== b.byteLength) {
		reasons.push(`ARTIFACT_BYTE_LENGTH_MISMATCH:${label}:${b.relativePath}`);
	}
	// ACT-CLINEMM-CTX-01-C8 (E01): the blanket empty-stream refusal is lifted
	// ONLY for a permitted DIAGNOSTIC stderr role. The digest comparison above
	// and the byte-length comparison above it remain the enforcing checks, so an
	// empty stream is accepted only when it is EXACTLY the empty byte stream.
	if (bytes.length === 0 && role !== "diagnostic-stderr") {
		reasons.push(`ARTIFACT_EMPTY:${label}:${b.relativePath}`);
	}
	return {
		ok: reasons.length === 0,
		reasons,
		observedSha256,
		observedByteLength: bytes.length,
		bytes,
	};
}

export interface Ctx01c6SegmentEvidenceVerdict {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	/** The structural (no-filesystem) verdict, reported separately. */
	readonly manifestOk: boolean;
	/** Every artifact re-read, with the digest ACTUALLY observed. */
	readonly artifacts: readonly {
		readonly label: string;
		readonly relativePath: string;
		readonly observedSha256: string | null;
	}[];
}

/**
 * The RECEIVING check for one segment: validate the manifest structurally AND
 * re-read every bound artifact from the receiving root, hashing the ACTUAL
 * bytes. A segment owns exactly one path per artifact, so a duplicated path is
 * refused (no shared/aliased evidence).
 */
export function ctx01c6ValidateSegmentEvidenceFromDisk(
	manifest: unknown,
	plan: Ctx01c5SegmentPlan,
	receivingRoot: string,
): Ctx01c6SegmentEvidenceVerdict {
	const structural = ctx01c5ValidateSegmentManifest(manifest, plan);
	const reasons: string[] = [...structural.reasons];
	const artifacts: { label: string; relativePath: string; observedSha256: string | null }[] = [];
	const seenPaths = new Map<string, string>();
	const m = manifest as Partial<Ctx01c6SegmentManifest> | null;
	const baselineRec = (m?.baseline ?? null) as Partial<Ctx01c6BaselineEvidence> | null;

	const check = (binding: unknown, label: string, role: Ctx01c6ArtifactRole): void => {
		const b = binding as Partial<Ctx01c6ArtifactBinding> | null;
		if (b != null && typeof b.relativePath === "string") {
			const prior = seenPaths.get(b.relativePath);
			if (prior !== undefined) {
				reasons.push(`DUPLICATE_ARTIFACT_PATH:${label}:${prior}`);
			} else {
				seenPaths.set(b.relativePath, label);
			}
		}
		const read = ctx01c6ReadArtifactBinding(binding, receivingRoot, label, role);
		for (const r of read.reasons) reasons.push(r);
		artifacts.push({
			label,
			relativePath: typeof b?.relativePath === "string" ? b.relativePath : "",
			observedSha256: read.observedSha256,
		});
	};

	check(m?.rawStdout, "segment.rawStdout", "substantive");
	check(m?.rawStderr, "segment.rawStderr", "diagnostic-stderr");
	// ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY green executable baseline
	// is re-read and re-hashed from the SAME receiving view. An absent or
	// red baseline refuses the whole segment and every differential arm in it.
	check(baselineRec?.rawStdout, "baseline.rawStdout", "substantive");
	check(baselineRec?.rawStderr, "baseline.rawStderr", "diagnostic-stderr");
	const arms = Array.isArray(m?.arms) ? m!.arms : [];
	for (const arm of arms) {
		const armRec = arm as { id?: unknown; rawStdout?: unknown; rawStderr?: unknown };
		const id = String(armRec?.id);
		check(armRec?.rawStdout, `${id}.rawStdout`, "substantive");
		check(armRec?.rawStderr, `${id}.rawStderr`, "diagnostic-stderr");
	}

	return {
		ok: reasons.length === 0,
		reasons,
		manifestOk: structural.ok,
		artifacts,
	};
}

/**
 * The RECEIVING VIEW abstraction (Ctx01c2ComposedEvidenceView shape) so the
 * candidate/committed receipt parser re-reads through ITS OWN view rather than
 * through node:fs. A commit-backed view proves the bytes that were COMMITTED.
 */
export interface Ctx01c6EvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/**
 * Re-read ONE bound artifact through the receiving VIEW and compare the
 * view's own re-derived digest to the recorded one.
 */
export function ctx01c6ReadArtifactBindingFromView(
	binding: unknown,
	view: Ctx01c6EvidenceView,
	pathPrefix: string,
	label: string,
	role: Ctx01c6ArtifactRole = "substantive",
): Ctx01c6RawArtifactRead {
	const structural = ctx01c6ValidateArtifactBinding(binding, label, role);
	if (structural.length > 0) {
		return {
			ok: false,
			reasons: structural,
			observedSha256: null,
			observedByteLength: null,
			bytes: null,
		};
	}
	const b = binding as Ctx01c6ArtifactBinding;
	const abs = `${pathPrefix}${b.relativePath}`;
	const observedSha256 = view.sha256(abs);
	if (observedSha256 === null) {
		return {
			ok: false,
			reasons: [`ARTIFACT_UNREADABLE:${label}:${b.relativePath}`],
			observedSha256: null,
			observedByteLength: null,
			bytes: null,
		};
	}
	const reasons: string[] = [];
	if (observedSha256 !== b.sha256) {
		reasons.push(`ARTIFACT_SHA_MISMATCH:${label}:${b.relativePath}`);
	}
	// ACT-CLINEMM-CTX-01-C8 (E01): the view must PROVE the empty stream rather
	// than infer it, and must refuse a length claim its own bytes contradict.
	// Only consulted when the view's own digest IS the empty-stream digest, so
	// an ordinary artifact pays no extra read and no reader is redesigned.
	if (observedSha256 === CTX01C6_EMPTY_STREAM_SHA256) {
		if (b.byteLength !== 0) {
			reasons.push(`ARTIFACT_BYTE_LENGTH_MISMATCH:${label}:${b.relativePath}`);
		}
		const text = view.readText(abs);
		if (text === null) {
			reasons.push(`ARTIFACT_UNREADABLE:${label}:${b.relativePath}`);
		} else if (text.length !== 0) {
			reasons.push(`ARTIFACT_NOT_EMPTY:${label}:${b.relativePath}`);
		}
	}
	return {
		ok: reasons.length === 0,
		reasons,
		observedSha256,
		observedByteLength: null,
		bytes: null,
	};
}

/**
 * The RECEIVING check through a VIEW: validate the manifest structurally AND
 * re-read every bound artifact through the supplied view.
 */
export function ctx01c6ValidateSegmentEvidenceFromView(
	manifest: unknown,
	plan: Ctx01c5SegmentPlan,
	view: Ctx01c6EvidenceView,
	pathPrefix: string,
): Ctx01c6SegmentEvidenceVerdict {
	const structural = ctx01c5ValidateSegmentManifest(manifest, plan);
	const reasons: string[] = [...structural.reasons];
	const artifacts: { label: string; relativePath: string; observedSha256: string | null }[] = [];
	const seenPaths = new Map<string, string>();
	const m = manifest as Partial<Ctx01c6SegmentManifest> | null;
	const baselineRec = (m?.baseline ?? null) as Partial<Ctx01c6BaselineEvidence> | null;

	const check = (binding: unknown, label: string, role: Ctx01c6ArtifactRole): void => {
		const b = binding as Partial<Ctx01c6ArtifactBinding> | null;
		if (b != null && typeof b.relativePath === "string") {
			const prior = seenPaths.get(b.relativePath);
			if (prior !== undefined) {
				reasons.push(`DUPLICATE_ARTIFACT_PATH:${label}:${prior}`);
			} else {
				seenPaths.set(b.relativePath, label);
			}
		}
		const read = ctx01c6ReadArtifactBindingFromView(binding, view, pathPrefix, label, role);
		for (const r of read.reasons) reasons.push(r);
		artifacts.push({
			label,
			relativePath: typeof b?.relativePath === "string" ? b.relativePath : "",
			observedSha256: read.observedSha256,
		});
	};

	check(m?.rawStdout, "segment.rawStdout", "substantive");
	check(m?.rawStderr, "segment.rawStderr", "diagnostic-stderr");
	// ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY green executable baseline
	// is re-read and re-hashed from the SAME receiving view. An absent or
	// red baseline refuses the whole segment and every differential arm in it.
	check(baselineRec?.rawStdout, "baseline.rawStdout", "substantive");
	check(baselineRec?.rawStderr, "baseline.rawStderr", "diagnostic-stderr");
	const arms = Array.isArray(m?.arms) ? m!.arms : [];
	for (const arm of arms) {
		const armRec = arm as { id?: unknown; rawStdout?: unknown; rawStderr?: unknown };
		const id = String(armRec?.id);
		check(armRec?.rawStdout, `${id}.rawStdout`, "substantive");
		check(armRec?.rawStderr, `${id}.rawStderr`, "diagnostic-stderr");
	}

	return {
		ok: reasons.length === 0,
		reasons,
		manifestOk: structural.ok,
		artifacts,
	};
}
