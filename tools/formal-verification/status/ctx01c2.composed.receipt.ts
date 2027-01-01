/**
 * ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01
 * — typed CTX composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the CTX composed campaign
 * receipt (schema `CTX01C2_COMPOSED_PROOF_RECEIPT`, v1.0.0). It derives
 * acceptance from the receipt's own recorded structure, the immutable Git
 * execution subject and the ACTUAL artifact bytes: every required phase artifact
 * is re-read from the confined invocation root and its digest re-checked, and
 * the recorded closure is recomputed rather than trusted.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index and never
 * asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	CTX01C2_COMPOSED_ACT_ID,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
	CTX01C2_FLAKE_LOCK_PATH,
	CTX01C2_ROSTER_PATHS,
	CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
	type Ctx01c2ComposedPhaseId,
} from "../verification/ctx01c2.composed.campaign.ts";

export const CTX01C2_COMPOSED_BINDING_KIND = "ctx01c2-composed-proof-receipt" as const;

export interface Ctx01c2ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Candidate/committed evidence view confined to the invocation root. */
export interface Ctx01c2ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Ctx01c2ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

/** Expected artifact files per required phase (relative to invocation root). */
export const CTX01C2_PHASE_ARTIFACT_FILES: Readonly<
	Record<Ctx01c2ComposedPhaseId, readonly string[]>
> = {
	MODEL_VERIFY_AUDIT: [
		"summary-model-verify-audit.json",
		"dafny-verify-model.log",
		"dafny-verify-harness.log",
		"dafny-audit.log",
		// ACT-CLINEMM-CTX-01-C4 (W1): the measured toolchain probe is a REQUIRED
		// phase artifact so the recorded identity is byte-bound, not asserted.
		"toolchain-identity.json",
		// ACT-CLINEMM-CTX-01-C4 (W3): the mandatory C1 renewal verify/audit set.
		"dafny-verify-c1-model.log",
		"dafny-verify-c1-harness.log",
		"dafny-audit-c1.log",
	],
	ORACLE_GENERATION: [
		"summary-oracle-generation.json",
		"oracle-build.log",
		"oracle-run.log",
		"c1-oracle-build.log",
		"c1-oracle-run.log",
		"oracle-artifacts.json",
	],
	CORRESPONDENCE_WITNESS: [
		"summary-correspondence-witness.json",
		"correspondence-run.log",
		"c1-correspondence-run.log",
	],
	MUTANT_ROSTER: [
		"summary-mutant-roster.json",
		"c2-mutants.json",
		"c1-production-mutants.json",
		"c1-model-mutants.json",
	],
};

export const CTX01C2_EXPECTED_EXECUTION_COUNTS: Readonly<
	Record<Ctx01c2ComposedPhaseId, number>
> = {
	MODEL_VERIFY_AUDIT: 8,
	ORACLE_GENERATION: 6,
	CORRESPONDENCE_WITNESS: 3,
	MUTANT_ROSTER: 4,
};

export const CTX01C2_ROSTER_PATHS_: readonly string[] = CTX01C2_ROSTER_PATHS;

export interface Ctx01c2ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Ctx01c2ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
}

function failedParse(code: string, detail?: string): Ctx01c2ComposedParseResult {
	return {
		parseError: code,
		acceptanceValid: false,
		acceptanceReasons: [{ code, detail }],
		executionCommit: null,
		executionTree: null,
		invocationRoot: null,
		artifactCount: 0,
		executionOwnerAct: null,
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
	};
}

export function isConfinedRepoPath(root: string, child: string): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

function closureFingerprintOf(entries: readonly Json[]): string | null {
	const lines: string[] = [];
	for (const entry of entries) {
		const path = str(entry.path);
		const sha = entry.sha256;
		if (path === null || !isSha(sha)) return null;
		lines.push(`${path}\0${sha}\n`);
	}
	return createHash("sha256").update(lines.sort().join("")).digest("hex");
}

export interface Ctx01c2ReceiptValidationOptions {
	readonly evidence: Ctx01c2ComposedEvidenceView;
	readonly provenance: Ctx01c2ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot?: string;
}

// ACT-CLINEMM-CTX-01-C6 (B03): the 14 C1 MODEL rows must be RE-DERIVED from the
// CONTAINED SEGMENT EVIDENCE through this parser's OWN evidence view (never
// node:fs), and compared to the recorded c1-model-mutants.json. Gated on C6
// execution ownership: historical C4/C5 receipts keep their RECORDED status
// and are never promoted by this check.
import {
	ctx01c5AggregateAcceptedSegments,
	ctx01c5PlanId,
	ctx01c6ValidateSegmentEvidenceFromView,
	type Ctx01c5SegmentPlan,
	type Ctx01c6SegmentManifest,
} from "../verification/ctx01c5.model-segments.ts";

// ACT-CLINEMM-CTX-01-C7 (Q03): the fresh segment authority is the SINGLE C7
// execution identity declared by the family — never a second literal.
const CTX01C7_OWNER_ACT_FOR_RECEIPT = CTX01C2_EXECUTION_OWNER_ACT_ID;
const CTX01C7_EVIDENCE_ROOT_FOR_RECEIPT = CTX01C2_COMPOSED_EVIDENCE_ROOT;

/** Measured toolchain of the ENCLOSING receipt, used to bind segment claims. */
export interface Ctx01c7EnclosingIdentity {
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly subjectId: string | null;
	readonly scope: string | null;
	/** Recomputed whole-file closure fingerprint of the recorded sourceInputs. */
	readonly closureFingerprint: string | null;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly bunVersion: string | null;
}

/**
 * ACT-CLINEMM-CTX-01-C7 (Q02). The segment plan and every manifest must belong
 * to the SAME identity that the enclosing receipt declares: the validated
 * execution commit/tree, the recomputed whole-file closure fingerprint, the
 * subject and scope, and the MEASURED toolchain. A self-consistent but foreign
 * or stale segment set can no longer be accepted by supplying its own plan.
 */
function ctx01c7PlanIdentityReasons(
	plan: Ctx01c5SegmentPlan,
	enclosing: Ctx01c7EnclosingIdentity,
	push: (code: string, detail?: string) => void,
): void {
	if (plan.subjectId !== enclosing.subjectId) {
		push("CTX01C7_SEGMENT_PLAN_SUBJECT_MISMATCH", `${plan.subjectId}!=${String(enclosing.subjectId)}`);
	}
	if (plan.scope !== enclosing.scope) {
		push("CTX01C7_SEGMENT_PLAN_SCOPE_MISMATCH", `${plan.scope}!=${String(enclosing.scope)}`);
	}
	if (enclosing.executionCommit === null || plan.qualifyingCommit !== enclosing.executionCommit) {
		push(
			"CTX01C7_SEGMENT_PLAN_COMMIT_MISMATCH",
			`${plan.qualifyingCommit}!=${String(enclosing.executionCommit)}`,
		);
	}
	if (enclosing.executionTree === null || plan.qualifyingTree !== enclosing.executionTree) {
		push(
			"CTX01C7_SEGMENT_PLAN_TREE_MISMATCH",
			`${plan.qualifyingTree}!=${String(enclosing.executionTree)}`,
		);
	}
	if (
		enclosing.closureFingerprint === null ||
		plan.closureFingerprint !== enclosing.closureFingerprint
	) {
		push(
			"CTX01C7_SEGMENT_PLAN_CLOSURE_MISMATCH",
			`${plan.closureFingerprint}!=${String(enclosing.closureFingerprint)}`,
		);
	}
	// The plan identity is DERIVED from its exact body (never taken from the
	// supplied planId), so a re-labelled or edited plan cannot pass.
	const derivedPlanId = ctx01c5PlanId({
		executionOwnerAct: plan.executionOwnerAct,
		subjectId: plan.subjectId,
		scope: plan.scope,
		qualifyingCommit: plan.qualifyingCommit,
		qualifyingTree: plan.qualifyingTree,
		closureFingerprint: plan.closureFingerprint,
		segments: plan.segments ?? [],
	});
	if (derivedPlanId !== plan.planId) {
		push("CTX01C7_SEGMENT_PLAN_ID_UNVERIFIED", `${String(plan.planId)}!=${derivedPlanId}`);
	}
}

/** The segment's MEASURED toolchain must agree with the enclosing receipt. */
function ctx01c7SegmentToolchainReasons(
	manifest: Ctx01c6SegmentManifest,
	enclosing: Ctx01c7EnclosingIdentity,
	push: (code: string, detail?: string) => void,
): void {
	const before = manifest.toolchainBefore;
	const after = manifest.toolchainAfter;
	if (before === undefined || before === null || after === undefined || after === null) {
		push("CTX01C7_SEGMENT_TOOLCHAIN_MISSING");
		return;
	}
	const pairs: readonly (readonly [string, string | undefined, string | undefined])[] = [
		["dafny", before.dafny, enclosing.recordedTools["dafny"]],
		["z3", before.z3, enclosing.recordedTools["solver_version"]],
		["node", before.node, enclosing.recordedTools["node"]],
		["nixpkgsRev", before.nixpkgsRev, enclosing.recordedPinnedEnv["nixpkgs_rev"]],
		["flakeLockSha256", before.flakeLockSha256, enclosing.recordedPinnedEnv["flake_lock_sha256"]],
		["bun", before.bun, enclosing.bunVersion ?? undefined],
	];
	for (const [field, claimed, expected] of pairs) {
		if (expected === undefined || claimed !== expected) {
			push(
				"CTX01C7_SEGMENT_TOOLCHAIN_MISMATCH",
				`${field}:${String(claimed)}!=${String(expected)}`,
			);
		}
	}
	// The segment must have measured the SAME identity before and after its run.
	if (
		before.dafny !== after.dafny ||
		before.z3 !== after.z3 ||
		before.node !== after.node ||
		before.bun !== after.bun ||
		before.nixpkgsRev !== after.nixpkgsRev ||
		before.flakeLockSha256 !== after.flakeLockSha256
	) {
		push("CTX01C7_SEGMENT_TOOLCHAIN_NOT_CONSERVED");
	}
}

/**
 * Re-derive the 14 C1 MODEL rows from CONTAINED SEGMENT EVIDENCE through this
 * parser's OWN view, and compare them to the RECORDED c1-model-mutants.json.
 * A segment contributes only when it validates completely through the view; a
 * missing, failed or ambiguous segment refuses the whole model roster. Nothing
 * is inferred from the existence of a JSON file or from a PLAN_ONLY artifact.
 */
function ctx01c6CheckModelSegmentEvidence(a: {
	readonly ownerAct: string | null;
	readonly view: Ctx01c2ComposedEvidenceView;
	readonly recordedModelJson: string | null;
	readonly enclosing: Ctx01c7EnclosingIdentity;
	readonly push: (code: string, detail?: string) => void;
}): void {
	// ACT-CLINEMM-CTX-01-C7 (Q03): segment evidence is REQUIRED on ALL fresh C7
	// acceptance. Only a historical (non-C7) owner is exempt, and such a receipt
	// is already refused by the owner-identity check above — an unknown owner
	// cannot bypass this gate.
	if (a.ownerAct !== CTX01C7_OWNER_ACT_FOR_RECEIPT) return;
	const prefix = `${CTX01C7_EVIDENCE_ROOT_FOR_RECEIPT}/`;
	const planText = a.view.readText(`${prefix}segment-plan.json`);
	if (planText === null) {
		a.push("CTX01C6_SEGMENT_PLAN_ABSENT");
		return;
	}
	let plan: Ctx01c5SegmentPlan;
	try {
		plan = JSON.parse(planText) as Ctx01c5SegmentPlan;
	} catch {
		a.push("CTX01C6_SEGMENT_PLAN_MALFORMED");
		return;
	}
	if (plan.executionOwnerAct !== CTX01C7_OWNER_ACT_FOR_RECEIPT) {
		a.push("CTX01C6_SEGMENT_PLAN_FOREIGN_OWNER");
		return;
	}
	// ACT-CLINEMM-CTX-01-C7 (Q02): the supplied plan must belong to the SAME
	// identity as the validated enclosing receipt (subject/scope/commit/tree,
	// recomputed closure fingerprint and the derived plan id).
	ctx01c7PlanIdentityReasons(plan, a.enclosing, a.push);
	const manifests: unknown[] = [];
	for (const seg of plan.segments ?? []) {
		let accepted = 0;
		let firstAccepted: unknown = null;
		for (const attempt of ["attempt-1", "attempt-2", "attempt-3"]) {
			const mText = a.view.readText(
				`${prefix}segments/${seg.segmentId}/${attempt}/manifest.json`,
			);
			if (mText === null) continue;
			let m: unknown;
			try {
				m = JSON.parse(mText);
			} catch {
				a.push("CTX01C6_SEGMENT_MANIFEST_MALFORMED", `${seg.segmentId}/${attempt}`);
				continue;
			}
			const v = ctx01c6ValidateSegmentEvidenceFromView(m, plan, a.view, prefix);
			if (v.ok) {
				accepted += 1;
				if (firstAccepted === null) firstAccepted = m;
			} else {
				for (const r of v.reasons) {
					a.push("CTX01C6_SEGMENT_EVIDENCE_REFUSED", `${seg.segmentId}/${attempt}:${r}`);
				}
			}
		}
		if (accepted === 0) {
			a.push("CTX01C6_SEGMENT_ABSENT", seg.segmentId);
			continue;
		}
		if (accepted > 1) {
			a.push("CTX01C6_SEGMENT_AMBIGUOUS_ATTEMPT", seg.segmentId);
			continue;
		}
		// ACT-CLINEMM-CTX-01-C7 (Q02): the segment's MEASURED toolchain must
		// agree with the toolchain the enclosing receipt recorded.
		ctx01c7SegmentToolchainReasons(
			firstAccepted as Ctx01c6SegmentManifest,
			a.enclosing,
			a.push,
		);
		manifests.push(firstAccepted);
	}
	const agg = ctx01c5AggregateAcceptedSegments(manifests, plan);
	if (!agg.ok || agg.aggregate === null) {
		for (const r of agg.reasons) a.push("CTX01C6_SEGMENT_AGGREGATE_REFUSED", r);
		return;
	}
	if (agg.aggregate.total !== 14 || agg.aggregate.detected !== 14) {
		a.push(
			"CTX01C6_SEGMENT_AGGREGATE_COUNT",
			`total=${agg.aggregate.total} detected=${agg.aggregate.detected}`,
		);
		return;
	}
	if (a.recordedModelJson === null) {
		a.push("CTX01C6_RECORDED_MODEL_ROWS_ABSENT");
		return;
	}
	let recorded: { total?: unknown; detected?: unknown };
	try {
		recorded = JSON.parse(a.recordedModelJson) as { total?: unknown; detected?: unknown };
	} catch {
		a.push("CTX01C6_RECORDED_MODEL_ROWS_MALFORMED");
		return;
	}
	if (recorded.total !== 14 || recorded.detected !== 14) {
		a.push("CTX01C6_RECORDED_MODEL_COUNTS_MISMATCH");
	}
}

export function parseCtx01c2ComposedReceipt(
	text: string,
	options: Ctx01c2ReceiptValidationOptions,
): Ctx01c2ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("CTX01C2_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("CTX01C2_RECEIPT_NOT_OBJECT");

	const reasons: Ctx01c2ReceiptReason[] = [];
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	let artifactCount = 0;

	// ---- 1. Identity / schema / subject / scope -----------------------------
	if (root.schema !== CTX01C2_COMPOSED_RECEIPT_SCHEMA) {
		push("CTX01C2_SCHEMA_UNSUPPORTED", String(root.schema));
	}
	if (root.schemaVersion !== CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("CTX01C2_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	if (root.act !== CTX01C2_COMPOSED_ACT_ID) push("CTX01C2_DEFINITION_ACT_MISMATCH", String(root.act));
	if (root.campaignDefinitionAct !== CTX01C2_COMPOSED_ACT_ID) {
		push("CTX01C2_CAMPAIGN_DEFINITION_ACT_MISMATCH", String(root.campaignDefinitionAct));
	}
	const expectedOwner = options.expectedExecutionOwnerAct ?? CTX01C2_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("CTX01C2_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) {
		push("CTX01C2_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	}
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== CTX01C2_COMPOSED_SUBJECT_ID) {
		push("CTX01C2_SUBJECT_ID_MISMATCH", String(subject?.id));
	}
	if (subject === null || subject.scope !== CTX01C2_COMPOSED_SCOPE) {
		push("CTX01C2_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	}
	if (root.acceptedCurrentClaimed !== false) push("CTX01C2_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	if (root.productionRuntimeDelta !== "NONE") {
		push("CTX01C2_PRODUCTION_RUNTIME_DELTA", String(root.productionRuntimeDelta));
	}

	// ---- 2. Invocation / bounded argv / confined invocation root -------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	if (invocation === null) push("CTX01C2_INVOCATION_MISSING");
	else {
		if (invocation.runner !== "tools/formal-verification/verification/ctx01c2.composed.campaign.ts") {
			push("CTX01C2_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		const startedAt = str(invocation.startedAt);
		if (startedAt === null || Number.isNaN(Date.parse(startedAt))) {
			push("CTX01C2_INVOCATION_STARTED_AT_INVALID");
		}
		const argv = Array.isArray(invocation.argv) ? (invocation.argv as unknown[]) : null;
		if (
			argv === null ||
			argv.length !== 4 ||
			argv[0] !== "--ref" ||
			typeof argv[1] !== "string" ||
			!COMMIT_RE.test(argv[1]) ||
			argv[2] !== "--out-dir" ||
			typeof argv[3] !== "string"
		) {
			push("CTX01C2_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			if (
				rawOut.split("/").includes("..") ||
				!isConfinedRepoPath(options.confinedEvidenceRoot ?? CTX01C2_COMPOSED_EVIDENCE_ROOT, rawOut)
			) {
				push("CTX01C2_INVOCATION_ROOT_UNCONFINED", rawOut);
			} else invocationRoot = rawOut;
		}
	}

	// ---- 3. Execution subject + independent Git provenance -------------------
	const qs = asObj(root.qualifyingSubject);
	const requestedRef = qs !== null ? str(qs.requestedRef) : null;
	const head = qs !== null ? str(qs.head) : null;
	const tree = qs !== null ? str(qs.tree) : null;
	const headAfter = qs !== null ? str(qs.headAfter) : null;
	const treeAfter = qs !== null ? str(qs.treeAfter) : null;
	if (
		requestedRef === null ||
		head === null ||
		tree === null ||
		!COMMIT_RE.test(requestedRef) ||
		!COMMIT_RE.test(head) ||
		!COMMIT_RE.test(tree) ||
		requestedRef !== head ||
		headAfter !== head ||
		treeAfter !== tree
	) {
		push("CTX01C2_EXECUTION_SUBJECT_INVALID");
	}
	if (qs === null || qs.worktreeCleanBefore !== true || qs.worktreeCleanAfter !== true) {
		push("CTX01C2_WORKTREE_NOT_CLEAN");
	}
	let executionCommit: string | null = head;
	let executionTree: string | null = tree;
	if (head !== null && COMMIT_RE.test(head)) {
		const resolvedTree = options.provenance.resolveTree(head);
		if (resolvedTree === null) {
			push("CTX01C2_EXECUTION_SUBJECT_UNRESOLVABLE", head);
			executionCommit = null;
			executionTree = null;
		} else if (tree !== null && resolvedTree !== tree) {
			push("CTX01C2_EXECUTION_TREE_MISMATCH", `${tree}!=${resolvedTree}`);
		}
	}
	if (options.expectedExecutionSubject != null) {
		if (
			head !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree
		) {
			push("CTX01C2_EXECUTION_SUBJECT_MISMATCH", `${String(head)}/${String(tree)}`);
		}
	}

	// ---- 4. Source-input closure before/after -------------------------------
	const src = asObj(root.sourceInputs);
	const srcBefore = src !== null && Array.isArray(src.before) ? (src.before as Json[]) : null;
	const srcAfter = src !== null && Array.isArray(src.after) ? (src.after as Json[]) : null;
	const srcDrift = src !== null && Array.isArray(src.drift) ? (src.drift as unknown[]) : null;
	const srcFailures =
		src !== null && Array.isArray(src.failures) ? (src.failures as unknown[]) : null;
	if (srcBefore === null || srcAfter === null) push("CTX01C2_SOURCE_INPUTS_ABSENT");
	if (srcDrift === null || srcDrift.length > 0) push("CTX01C2_SOURCE_DRIFT_NONEMPTY");
	if (srcFailures === null || srcFailures.length > 0) push("CTX01C2_SOURCE_FAILURES_NONEMPTY");
	const fpBefore = src !== null ? str(src.closureFingerprintBefore) : null;
	const fpAfter = src !== null ? str(src.closureFingerprintAfter) : null;
	if (fpBefore === null || fpAfter === null || fpBefore !== fpAfter) {
		push("CTX01C2_SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}
	let recomputedClosureFingerprint: string | null = null;
	if (srcBefore !== null && srcAfter !== null) {
		const recomputed = closureFingerprintOf(srcBefore);
		recomputedClosureFingerprint = recomputed;
		if (recomputed === null || recomputed !== fpBefore) {
			push("CTX01C2_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		}
		const seen = new Set<string>();
		for (const entry of srcBefore) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("CTX01C2_SOURCE_INPUT_MALFORMED");
				continue;
			}
			if (seen.has(p)) push("CTX01C2_SOURCE_INPUT_DUPLICATE", p);
			seen.add(p);
			recordedInputs[p] = entry.sha256;
		}
		for (const requiredPath of CTX01C2_ROSTER_PATHS) {
			const recorded = recordedInputs[requiredPath];
			if (recorded === undefined) {
				push("CTX01C2_SOURCE_INPUT_REQUIRED_MISSING", requiredPath);
				continue;
			}
			if (executionCommit !== null) {
				const blobSha = options.provenance.readBlobSha256(executionCommit, requiredPath);
				if (blobSha === null) push("CTX01C2_SOURCE_INPUT_UNRESOLVABLE", requiredPath);
				else if (blobSha !== recorded) push("CTX01C2_SOURCE_INPUT_DIGEST_MISMATCH", requiredPath);
			}
		}
		for (const p of Object.keys(recordedInputs)) {
			if (!CTX01C2_ROSTER_PATHS.includes(p)) push("CTX01C2_SOURCE_INPUT_UNREGISTERED", p);
		}
		// AFTER side must conserve the pre-execution closure exactly.
		const afterMap = new Map<string, string>();
		for (const entry of srcAfter) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("CTX01C2_SOURCE_INPUT_MALFORMED_AFTER");
				continue;
			}
			afterMap.set(p, entry.sha256);
		}
		if (afterMap.size !== seen.size) push("CTX01C2_SOURCE_CLOSURE_AFTER_SIZE_MISMATCH");
		// Compare the ACTUAL BEFORE path→digest pairs. (Iterating the path SET
		// with a destructure would yield string characters, not pairs.)
		for (const [p, sha] of Object.entries(recordedInputs)) {
			if (afterMap.get(p) !== sha) push("CTX01C2_SOURCE_CLOSURE_AFTER_DRIFT", p);
		}
	}

	// ---- 5. Required phase roster + recorded execution ----------------------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	if (phasesRaw === null) push("CTX01C2_PHASES_ABSENT");
	const phaseById = new Map<string, Json>();
	if (phasesRaw !== null) {
		for (const entry of phasesRaw) {
			const id = str(entry.phaseId);
			if (id === null) {
				push("CTX01C2_PHASE_ID_MISSING");
				continue;
			}
			if (phaseById.has(id)) push("CTX01C2_PHASE_DUPLICATE", id);
			phaseById.set(id, entry);
		}
		for (const id of phaseById.keys()) {
			if (!(CTX01C2_COMPOSED_PHASE_ROSTER as readonly string[]).includes(id)) {
				push("CTX01C2_PHASE_UNREGISTERED", id);
			}
		}
	}
	for (const phaseId of CTX01C2_COMPOSED_PHASE_ROSTER) {
		const entry = phaseById.get(phaseId);
		if (entry === undefined) {
			push("CTX01C2_PHASE_MISSING", phaseId);
			continue;
		}
		if (entry.status !== "PASS") push("CTX01C2_PHASE_NOT_PASS", `${phaseId}:${String(entry.status)}`);
		if (entry.exitCode !== 0) {
			push("CTX01C2_PHASE_EXIT_NONZERO", `${phaseId}:${String(entry.exitCode)}`);
		}
		const artifacts = Array.isArray(entry.artifacts) ? (entry.artifacts as Json[]) : null;
		if (artifacts === null) {
			push("CTX01C2_PHASE_ARTIFACTS_ABSENT", phaseId);
			continue;
		}
		const recordedArtifacts = new Map<string, string>();
		for (const art of artifacts) {
			const p = str(art.path);
			const sha = art.sha256;
			if (p === null || !isSha(sha)) {
				push("CTX01C2_PHASE_ARTIFACT_MALFORMED", phaseId);
				continue;
			}
			recordedArtifacts.set(p, sha);
		}
		for (const requiredFile of CTX01C2_PHASE_ARTIFACT_FILES[phaseId]) {
			const sha = recordedArtifacts.get(requiredFile);
			if (sha === undefined) {
				push("CTX01C2_PHASE_ARTIFACT_REQUIRED_MISSING", `${phaseId}:${requiredFile}`);
				continue;
			}
			artifactCount += 1;
			// Re-read the ACTUAL bytes from the confined invocation root: the
			// recorded digest is never trusted on its own.
			if (invocationRoot !== null) {
				const viewSha = options.evidence.sha256(`${invocationRoot}/${requiredFile}`);
				if (viewSha === null) {
					push("CTX01C2_PHASE_ARTIFACT_UNREADABLE", `${phaseId}:${requiredFile}`);
				} else if (viewSha !== sha) {
					push("CTX01C2_PHASE_ARTIFACT_DIGEST_MISMATCH", `${phaseId}:${requiredFile}`);
				}
			}
		}
	}

	// ---- 6. MEASURED toolchain + pinned-environment identity (QD01) --------
	// ACT-CLINEMM-CTX-01-C4. The status authority's `evaluateToolchain` reads
	// these two maps out of the receipt. They must be PRESENT, well-formed and
	// bound to the recorded probe artifact and the ACTUAL committed lock bytes.
	// The parser never inserts a constant, never defaults to the required pin
	// and never reads the host to fill a missing historical field.
	const DECISIVE_TOOL_FIELDS = [
		["dafny", /^\d+\.\d+\.\d+$/],
		["solver_version", /^\d+\.\d+\.\d+$/],
		["solver_kind", /^[a-z][a-z0-9_]*$/],
		["node", /^v?\d+\.\d+\.\d+$/],
	] as const;
	const DECISIVE_ENV_FIELDS = [
		["nixpkgs_rev", /^[0-9a-f]{40}$/],
		["flake_lock_sha256", /^[0-9a-f]{64}$/],
	] as const;

	const toolsRaw = asObj(root.recordedTools);
	const envRaw = asObj(root.recordedPinnedEnv);
	if (toolsRaw === null) push("CTX01C2_RECEIPT_TOOLCHAIN_TOOLS_MISSING");
	if (envRaw === null) push("CTX01C2_RECEIPT_TOOLCHAIN_PINNED_ENV_MISSING");
	if (toolsRaw !== null) {
		for (const [key, re] of DECISIVE_TOOL_FIELDS) {
			const v = str(toolsRaw[key]);
			if (v === null) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING", `recordedTools.${key}`);
				continue;
			}
			if (!re.test(v)) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MALFORMED", `recordedTools.${key}=${v}`);
				continue;
			}
			recordedTools[key] = v;
		}
		// Any non-canonical extra field is REFUSED, never silently propagated.
		for (const key of Object.keys(toolsRaw)) {
			if (!DECISIVE_TOOL_FIELDS.some(([k]) => k === key)) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_UNREGISTERED", `recordedTools.${key}`);
			}
		}
	}
	if (envRaw !== null) {
		for (const [key, re] of DECISIVE_ENV_FIELDS) {
			const v = str(envRaw[key]);
			if (v === null) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING", `recordedPinnedEnv.${key}`);
				continue;
			}
			if (!re.test(v)) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MALFORMED", `recordedPinnedEnv.${key}=${v}`);
				continue;
			}
			recordedPinnedEnv[key] = v;
		}
		for (const key of Object.keys(envRaw)) {
			if (!DECISIVE_ENV_FIELDS.some(([k]) => k === key)) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_UNREGISTERED", `recordedPinnedEnv.${key}`);
			}
		}
	}

	// 6a. The recorded lock identity must equal the ACTUAL committed lock bytes.
	const recordedLockSha = recordedPinnedEnv["flake_lock_sha256"];
	if (recordedLockSha !== undefined) {
		if (executionCommit === null) {
			push("CTX01C2_RECEIPT_LOCK_DIGEST_UNVERIFIABLE");
		} else {
			const actualLockSha = options.provenance.readBlobSha256(
				executionCommit,
				CTX01C2_FLAKE_LOCK_PATH,
			);
			if (actualLockSha === null) {
				push("CTX01C2_RECEIPT_LOCK_BLOB_UNRESOLVABLE", CTX01C2_FLAKE_LOCK_PATH);
			} else if (actualLockSha !== recordedLockSha) {
				push(
					"CTX01C2_RECEIPT_LOCK_DIGEST_MISMATCH",
					`${recordedLockSha}!=${actualLockSha}`,
				);
			}
		}
	}

	// 6b. The probe artifact must be present in the invocation root and its
	// measured maps must be the recorded maps: a receipt-only edit cannot forge
	// an identity that the measured probe did not produce.
	const toolchainBlock = asObj(root.toolchain);
	if (toolchainBlock === null) {
		push("CTX01C2_RECEIPT_TOOLCHAIN_BLOCK_MISSING");
	} else {
		if (toolchainBlock.conservedBeforeAfter !== true) {
			push("CTX01C2_RECEIPT_TOOLCHAIN_NOT_CONSERVED", String(toolchainBlock.conservedBeforeAfter));
		}
		if (toolchainBlock.probeArtifact !== CTX01C2_TOOLCHAIN_PROBE_ARTIFACT) {
			push(
				"CTX01C2_RECEIPT_TOOLCHAIN_PROBE_ARTIFACT_MISMATCH",
				String(toolchainBlock.probeArtifact),
			);
		}
	}
	if (invocationRoot !== null) {
		const probeText = options.evidence.readText(
			`${invocationRoot}/${CTX01C2_TOOLCHAIN_PROBE_ARTIFACT}`,
		);
		if (probeText === null) {
			push("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_UNREADABLE", CTX01C2_TOOLCHAIN_PROBE_ARTIFACT);
		} else {
			let probe: Json | null = null;
			try {
				probe = asObj(JSON.parse(probeText));
			} catch {
				probe = null;
			}
			if (probe === null) {
				push("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_MALFORMED");
			} else {
				const probeTools = asObj(probe.recordedTools);
				const probeEnv = asObj(probe.recordedPinnedEnv);
				const probeFailures = Array.isArray(probe.failures)
					? (probe.failures as unknown[])
					: null;
				if (probeFailures === null || probeFailures.length > 0) {
					push("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_REPORTED_FAILURE");
				}
				for (const [key] of DECISIVE_TOOL_FIELDS) {
					const recorded = recordedTools[key];
					const fromProbe =
						probeTools !== null && typeof probeTools[key] === "string"
							? (probeTools[key] as string)
							: null;
					if (recorded !== undefined && fromProbe !== recorded) {
						push(
							"CTX01C2_RECEIPT_TOOLCHAIN_PROBE_MISMATCH",
							`recordedTools.${key}:${String(fromProbe)}!=${recorded}`,
						);
					}
				}
				for (const [key] of DECISIVE_ENV_FIELDS) {
					const recorded = recordedPinnedEnv[key];
					const fromProbe =
						probeEnv !== null && typeof probeEnv[key] === "string"
							? (probeEnv[key] as string)
							: null;
					if (recorded !== undefined && fromProbe !== recorded) {
						push(
							"CTX01C2_RECEIPT_TOOLCHAIN_PROBE_MISMATCH",
							`recordedPinnedEnv.${key}:${String(fromProbe)}!=${recorded}`,
						);
					}
				}
			}
		}
	}

	// ---- 6c. C1 MODEL rows re-derived from CONTAINED SEGMENT EVIDENCE -------
	// ACT-CLINEMM-CTX-01-C6 (B03) + ACT-CLINEMM-CTX-01-C7 (Q02/Q03). This runs
	// AFTER section 6 so the ENCLOSING measured toolchain maps are populated:
	// the segment plan/manifests must belong to the SAME identity as the
	// validated enclosing receipt. Only a historical (non-C7) owner is exempt —
	// and such a receipt is refused by the owner-identity check above, so no
	// unknown owner can bypass this gate.
	ctx01c6CheckModelSegmentEvidence({
		ownerAct: executionOwnerAct,
		view: options.evidence,
		recordedModelJson:
			invocationRoot === null
				? null
				: options.evidence.readText(`${invocationRoot}/c1-model-mutants.json`),
		enclosing: {
			executionCommit,
			executionTree,
			subjectId: subject === null ? null : str(subject.id),
			scope: subject === null ? null : str(subject.scope),
			closureFingerprint: recomputedClosureFingerprint,
			recordedTools,
			recordedPinnedEnv,
			bunVersion: (() => {
				const tb = asObj(root.toolchain);
				const ie = tb === null ? null : asObj(tb.invocationEvidence);
				return ie === null ? null : str(ie["bun.version"]);
			})(),
		},
		push: (code, detail) => push(code as never, detail),
	});

	// ---- 7. Derived final phase identity ------------------------------------
	if (root.finalPhaseId !== undefined && root.finalPhaseId !== CTX01C2_FINAL_PHASE_ID) {
		push("CTX01C2_FINAL_PHASE_ID_MISMATCH", String(root.finalPhaseId));
	}

	const acceptanceValid = reasons.length === 0;
	return {
		parseError: null,
		acceptanceValid,
		acceptanceReasons: reasons,
		executionCommit,
		executionTree,
		invocationRoot,
		artifactCount,
		executionOwnerAct,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
	};
}
