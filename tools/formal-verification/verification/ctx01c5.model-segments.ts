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
export function ctx01c5ValidateSegmentManifest(
	manifest: unknown,
	plan: Ctx01c5SegmentPlan,
): Ctx01c5ValidationResult {
	const reasons: string[] = [];
	const m = manifest as Partial<Ctx01c5SegmentManifest> | null;
	if (m === null || typeof m !== "object") return { ok: false, reasons: ["NOT_OBJECT"] };
	if (m.schema !== CTX01C5_SEGMENT_MANIFEST_SCHEMA) reasons.push("SCHEMA_MISMATCH");
	if (m.schemaVersion !== CTX01C5_SEGMENT_SCHEMA_VERSION) reasons.push("SCHEMA_VERSION_MISMATCH");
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
		if (arm?.outcome !== "PROOF_DETECTED" && arm?.outcome !== "DIFFERENTIAL_DETECTED") {
			reasons.push(`ARM_NOT_DETECTED:${String(arm?.id)}:${String(arm?.outcome)}`);
		}
		if (typeof arm?.modelSha256 !== "string" || !/^[0-9a-f]{64}$/.test(arm.modelSha256)) {
			reasons.push(`ARM_MODEL_SHA_INVALID:${String(arm?.id)}`);
		}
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
