/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — typed IEBC composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the IEBC composed campaign
 * receipt (schema `IEBC01_C9_COMPOSED_QUALIFICATION_RECEIPT`, v1.0.0). It
 * derives PASS from the receipt's own recorded structure, the immutable Git
 * execution subject and the ACTUAL artifact bytes: it re-parses every phase's
 * evidence (dafny verify logs, audit log, mutant log, the frozen X roster rows,
 * the comparator and negative records, the vitest logs) instead of trusting any
 * top-level verdict.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index and never
 * asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	aggregateIebc01C9Qualification,
	compareIebc01C9Roster,
	iebc01C9MutantIsKilled,
	parseIebc01C9AuditSummary,
	parseIebc01C9MutantCampaign,
	parseIebc01C9VerifySummary,
	parseIebc01C9VitestSummary,
	IEBC01_C9_COMPOSED_ACT_ID,
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_ENTRYPOINT,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_EXPECTED_EXECUTION_COUNTS,
	IEBC01_C9_FINAL_PHASE_ID,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_MUTANT_VARIANT_COUNT,
	IEBC01_C9_PHASE_ARTIFACT_FILES,
	IEBC01_C9_X_ARTIFACT_FILES_HISTORICAL,
	IEBC01_C9_X_ROSTER_KEYS,
	IEBC01_C9_X_ROSTER_SIZE,
	type Iebc01C9ComposedPhaseId,
	type Iebc01C9PhaseResult,
} from "../verification/iebc01c9c1.composed.campaign.ts";
import { IEBC01_C9_ADVERSE_VARIANTS, IEBC01_C9_FORMAL_TARGETS } from "../verification/iebc01c9c1.composed.roster.ts";
import { IEBC01_C9_X_PRODUCER_COLLECTOR_REL } from "../verification/iebc01c9c1.composed.campaign.ts";

export {
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_FINAL_PHASE_ID,
};

export {
	aggregateIebc01C9Qualification,
	compareIebc01C9Roster,
	IEBC01_C9_EXPECTED_EXECUTION_COUNTS,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_X_ROSTER_KEYS,
};

export const IEBC01_C9_COMPOSED_BINDING_KIND =
	"iebc01-c9-composed-proof-receipt" as const;

export interface Iebc01C9ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Candidate/committed evidence view confined to the invocation root. */
export interface Iebc01C9ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Iebc01C9ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null =>
	typeof v === "string" && v.length > 0 ? v : null;
const isSha = (v: unknown): v is string =>
	typeof v === "string" && SHA256_RE.test(v);

/**
 * C9-C2 — the pinned-environment identity the shared toolchain evaluator
 * requires (component `pinned_environment`). Mirrors the incumbent composed
 * families' helper: the nixpkgs rev is read from the COMMITTED flake.lock. The
 * IEBC receipt previously recorded only the lock DIGEST, so the evaluator
 * reported TOOLCHAIN_IDENTITY_INCOMPLETE on the actual candidate acceptance.
 */
function parseFlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = json.nodes ?? {};
		const direct = nodes.nixpkgs;
		if (
			typeof direct?.locked?.rev === "string" &&
			direct.locked.rev.length > 0
		) {
			return direct.locked.rev;
		}
		for (const node of Object.values(nodes)) {
			if (
				node?.locked?.repo === "nixpkgs" &&
				typeof node.locked.rev === "string"
			) {
				return node.locked.rev;
			}
		}
		return null;
	} catch {
		return null;
	}
}

export function isConfinedIebc01C9RepoPath(root: string, child: string): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

export interface Iebc01C9ReceiptValidationOptions {
	readonly evidence: Iebc01C9ComposedEvidenceView;
	readonly provenance: Iebc01C9ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: {
		readonly commit: string;
		readonly tree: string;
	} | null;
	readonly confinedEvidenceRoot?: string;
	readonly historicalRequiredInputPaths?: readonly string[];
	/**
	 * ACT-CLINEMM-IEBC-01-C9-C3 — the EXACT historical accepted definition act
	 * (`ACT-CLINEMM-IEBC-01-C9-C2-…`) supplied ONLY from a resolved exact-tuple
	 * historical committed read context. When present, the receipt is read under
	 * the HISTORICAL C9-C2 semantics (its own definition act and its five-artifact
	 * X roster, WITHOUT the collector execution binding). It is provenance /
	 * supersession READ authority only: it is never supplied for a fresh
	 * candidate and it can never satisfy the collector-bound candidate schema.
	 */
	readonly historicalAcceptedActId?: string | null;
}

export interface Iebc01C9ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Iebc01C9ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly recordedSchemaVersion: string | null;
	readonly recordedToolPath: string | null;
	readonly scopeExclusions: readonly string[];
}

function failedParse(code: string, detail?: string): Iebc01C9ComposedParseResult {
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
		recordedSchemaVersion: null,
		recordedToolPath: null,
		scopeExclusions: [],
	};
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

function sameStringArray(a: readonly unknown[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

/** Shared parse state handed to the later stages of the validator. */
interface Iebc01C9ParseState {
	readonly root: Json;
	readonly reasons: Iebc01C9ReceiptReason[];
	readonly push: (code: string, detail?: string) => void;
	readonly options: Iebc01C9ReceiptValidationOptions;
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly recordedInputs: Record<string, string>;
	readonly recordedTools: Record<string, string>;
	readonly recordedPinnedEnv: Record<string, string>;
	readonly executionOwnerAct: string | null;
	readonly artifactCount: number;
	/** C9-C3 — true only on an exact-tuple HISTORICAL accepted read. */
	readonly historicalAccepted: boolean;
}

export function parseIebc01C9ComposedReceipt(
	text: string,
	options: Iebc01C9ReceiptValidationOptions,
): Iebc01C9ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("IEBC01_C9_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("IEBC01_C9_RECEIPT_NOT_OBJECT");

	const reasons: Iebc01C9ReceiptReason[] = [];
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};

	if (root.schema !== IEBC01_C9_COMPOSED_RECEIPT_SCHEMA) {
		push("IEBC01_C9_SCHEMA_UNSUPPORTED", String(root.schema));
	}
	if (root.schemaVersion !== IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("IEBC01_C9_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	// C9-C3 — the definition act this receipt is read under. A fresh candidate
	// and a fresh post-acceptance validation always use THIS act; only an
	// exact-tuple HISTORICAL accepted read of the C9-C2 predecessor uses its own
	// historical definition act.
	const historicalAcceptedActId = options.historicalAcceptedActId ?? null;
	const definitionAct = historicalAcceptedActId ?? IEBC01_C9_COMPOSED_ACT_ID;
	if (root.act !== definitionAct) {
		push("IEBC01_C9_DEFINITION_ACT_MISMATCH", String(root.act));
	}
	if (root.campaignDefinitionAct !== definitionAct) {
		push(
			"IEBC01_C9_CAMPAIGN_DEFINITION_ACT_MISMATCH",
			String(root.campaignDefinitionAct),
		);
	}
	const expectedOwner =
		options.expectedExecutionOwnerAct ?? IEBC01_C9_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("IEBC01_C9_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) {
		push("IEBC01_C9_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	}
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== IEBC01_C9_COMPOSED_SUBJECT_ID) {
		push("IEBC01_C9_SUBJECT_ID_MISMATCH", String(subject?.id));
	}
	if (subject === null || subject.scope !== IEBC01_C9_COMPOSED_SCOPE) {
		push("IEBC01_C9_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	}
	if (root.acceptedCurrentClaimed !== false) {
		push("IEBC01_C9_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	}
	if (root.evidenceLabel !== "SYNTHETIC_REAL") {
		push("IEBC01_C9_EVIDENCE_LABEL_UNEXPECTED", String(root.evidenceLabel));
	}
	if (root.productionRuntimeDelta !== "NONE") {
		push("IEBC01_C9_PRODUCTION_RUNTIME_DELTA", String(root.productionRuntimeDelta));
	}

	// ---- 2. Invocation / bounded argv / confined invocation root -------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	if (invocation === null) push("IEBC01_C9_INVOCATION_MISSING");
	else {
		if (invocation.runner !== IEBC01_C9_COMPOSED_ENTRYPOINT) {
			push("IEBC01_C9_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		const startedAt = str(invocation.startedAt);
		const startedMs = startedAt === null ? null : Date.parse(startedAt);
		if (startedMs === null || Number.isNaN(startedMs)) {
			push("IEBC01_C9_INVOCATION_STARTED_AT_INVALID");
		}
		const argv = Array.isArray(invocation.argv)
			? (invocation.argv as unknown[])
			: null;
		if (
			argv === null ||
			argv.length !== 4 ||
			argv[0] !== "--ref" ||
			typeof argv[1] !== "string" ||
			!COMMIT_RE.test(argv[1]) ||
			argv[2] !== "--out-dir" ||
			typeof argv[3] !== "string"
		) {
			push("IEBC01_C9_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			const confinedRoot =
				options.confinedEvidenceRoot ?? IEBC01_C9_COMPOSED_EVIDENCE_ROOT;
			if (
				rawOut.split("/").includes("..") ||
				!isConfinedIebc01C9RepoPath(confinedRoot, rawOut)
			) {
				push("IEBC01_C9_INVOCATION_ROOT_UNCONFINED", rawOut);
			} else invocationRoot = rawOut;
		}
	}

	return continueIebc01C9Parse({
		root,
		reasons,
		push,
		options,
		executionCommit: null,
		executionTree: null,
		invocationRoot,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		executionOwnerAct,
		artifactCount: 0,
		historicalAccepted: historicalAcceptedActId !== null,
	});
}

function continueIebc01C9Parse(
	state: Iebc01C9ParseState,
): Iebc01C9ComposedParseResult {
	const { root, push, options } = state;
	const recordedInputs = state.recordedInputs;
	const recordedTools = state.recordedTools;
	const recordedPinnedEnv = state.recordedPinnedEnv;
	let executionCommit = state.executionCommit;
	let executionTree = state.executionTree;
	let artifactCount = state.artifactCount;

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
		push("IEBC01_C9_EXECUTION_SUBJECT_INVALID");
	}
	if (qs === null || qs.worktreeCleanBefore !== true || qs.worktreeCleanAfter !== true) {
		push("IEBC01_C9_WORKTREE_NOT_CLEAN");
	}
	if (
		qs !== null &&
		Array.isArray(qs.unexpectedEntries) &&
		qs.unexpectedEntries.length > 0
	) {
		push("IEBC01_C9_UNEXPECTED_WORKTREE_ENTRIES");
	}
	executionCommit = head;
	executionTree = tree;
	if (head !== null && COMMIT_RE.test(head)) {
		const resolvedTree = options.provenance.resolveTree(head);
		if (resolvedTree === null) {
			push("IEBC01_C9_EXECUTION_SUBJECT_UNRESOLVABLE", head);
			executionCommit = null;
			executionTree = null;
		} else if (tree !== null && resolvedTree !== tree) {
			push("IEBC01_C9_EXECUTION_TREE_MISMATCH", `${tree}!=${resolvedTree}`);
		}
	}
	if (options.expectedExecutionSubject != null) {
		if (
			head !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree
		) {
			push(
				"IEBC01_C9_EXECUTION_SUBJECT_MISMATCH",
				`${String(head)}/${String(tree)}`,
			);
		}
	}

	// ---- 4. Toolchain / pinned environment identity --------------------------
	const tc = asObj(root.toolchain);
	const tool = (name: string) => (tc !== null ? asObj(tc[name]) : null);
	const toolVersion = (name: string): string | null => {
		const entry = tool(name);
		return entry !== null ? str(entry.version) : null;
	};
	const dafnyVersion = toolVersion("dafny");
	const z3Version = toolVersion("z3");
	const nodeVersion = toolVersion("node");
	const bunVersion = toolVersion("bun");
	const flakeLockSha = tc !== null ? tc.flakeLockSha256 : null;
	if (dafnyVersion !== "4.11.0") push("IEBC01_C9_TOOLCHAIN_DAFNY", String(dafnyVersion));
	if (z3Version === null || !/4\.16\.0/.test(z3Version)) {
		push("IEBC01_C9_TOOLCHAIN_SOLVER", String(z3Version));
	}
	if (nodeVersion !== "v22.22.3") push("IEBC01_C9_TOOLCHAIN_NODE", String(nodeVersion));
	if (bunVersion === null) push("IEBC01_C9_TOOLCHAIN_BUN", String(bunVersion));
	if (!isSha(flakeLockSha)) push("IEBC01_C9_TOOLCHAIN_FLAKE_LOCK_MISSING");
	if (dafnyVersion !== null) recordedTools.dafny = dafnyVersion;
	if (z3Version !== null) {
		recordedTools.z3 = z3Version;
		// C9-C2: the shared toolchain evaluator reads the established solver
		// identity from `solver_version` / `z3_version`; recording it only as `z3`
		// left the solver component INCOMPLETE (TOOLCHAIN_IDENTITY_INCOMPLETE,
		// observed on the actual acceptance of the C9-C2 candidate) even though
		// the receipt itself already pins z3 to 4.16.0 above.
		recordedTools.z3_version = z3Version;
		recordedTools.solver_kind = "z3";
	}
	if (nodeVersion !== null) recordedTools.node = nodeVersion;
	if (bunVersion !== null) recordedTools.bun = bunVersion;
	recordedPinnedEnv.flake_lock_sha256 =
		typeof flakeLockSha === "string" ? flakeLockSha : "";
	if (executionCommit !== null) {
		const lockSha = options.provenance.readBlobSha256(
			executionCommit,
			"tools/formal-verification/flake.lock",
		);
		if (lockSha === null) push("IEBC01_C9_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else if (lockSha !== flakeLockSha) {
			push("IEBC01_C9_EXECUTION_FLAKE_LOCK_DIGEST_MISMATCH", lockSha);
		}
		// C9-C2: record the pinned nixpkgs identity from the COMMITTED lock, so the
		// shared toolchain evaluator can establish the pinned environment exactly as
		// it does for the incumbent composed families.
		const lockText = options.provenance.readBlobText(
			executionCommit,
			"tools/formal-verification/flake.lock",
		);
		if (lockText === null) push("IEBC01_C9_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else {
			const rev = parseFlakeLockNixpkgsRev(lockText);
			if (rev === null) push("IEBC01_C9_EXECUTION_NIXPKGS_REV_ABSENT");
			else recordedPinnedEnv.nixpkgs_rev = rev;
		}
	}

	return continueIebc01C9Parse2(state, executionCommit, executionTree, artifactCount);
}

function continueIebc01C9Parse2(
	state: Iebc01C9ParseState,
	executionCommit: string | null,
	executionTree: string | null,
	artifactCountIn: number,
): Iebc01C9ComposedParseResult {
	const { root, push, options } = state;
	const recordedInputs = state.recordedInputs;
	const recordedTools = state.recordedTools;
	const recordedPinnedEnv = state.recordedPinnedEnv;
	let artifactCount = artifactCountIn;

	// ---- 5. Source-input closure before/after --------------------------------
	const src = asObj(root.sourceInputs);
	const srcBefore = src !== null && Array.isArray(src.before) ? (src.before as Json[]) : null;
	const srcAfter = src !== null && Array.isArray(src.after) ? (src.after as Json[]) : null;
	const srcDrift = src !== null && Array.isArray(src.drift) ? (src.drift as unknown[]) : null;
	const srcFailures =
		src !== null && Array.isArray(src.failures) ? (src.failures as unknown[]) : null;
	if (srcBefore === null || srcAfter === null) push("IEBC01_C9_SOURCE_INPUTS_ABSENT");
	if (srcDrift === null || srcDrift.length > 0) push("IEBC01_C9_SOURCE_DRIFT_NONEMPTY");
	if (srcFailures === null || srcFailures.length > 0) {
		push("IEBC01_C9_SOURCE_FAILURES_NONEMPTY");
	}
	const fpBefore = src !== null ? str(src.closureFingerprintBefore) : null;
	const fpAfter = src !== null ? str(src.closureFingerprintAfter) : null;
	if (fpBefore === null || fpAfter === null || fpBefore !== fpAfter) {
		push("IEBC01_C9_SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}
	if (srcBefore !== null && srcAfter !== null) {
		const recomputed = closureFingerprintOf(srcBefore);
		if (recomputed === null || recomputed !== fpBefore) {
			push("IEBC01_C9_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		}
		const beforeMap = new Map<string, string>();
		for (const entry of srcBefore) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("IEBC01_C9_SOURCE_INPUT_MALFORMED");
				continue;
			}
			if (beforeMap.has(p)) push("IEBC01_C9_SOURCE_INPUT_DUPLICATE", p);
			beforeMap.set(p, entry.sha256 as string);
			recordedInputs[p] = entry.sha256 as string;
		}
		const afterMap = new Map<string, string>();
		for (const entry of srcAfter) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("IEBC01_C9_SOURCE_INPUT_MALFORMED_AFTER");
				continue;
			}
			afterMap.set(p, entry.sha256 as string);
		}
		for (const [p, sha] of beforeMap) {
			if (afterMap.get(p) !== sha) {
				push("IEBC01_C9_SOURCE_BEFORE_AFTER_DIVERGENCE", p);
			}
		}
		for (const p of afterMap.keys()) {
			if (!beforeMap.has(p)) push("IEBC01_C9_SOURCE_AFTER_EXTRA", p);
		}
		if (executionCommit !== null) {
			for (const [p, sha] of beforeMap) {
				const blobSha = options.provenance.readBlobSha256(executionCommit, p);
				if (blobSha === null) {
					push("IEBC01_C9_SOURCE_BLOB_UNRESOLVABLE_AT_SUBJECT", p);
				} else if (blobSha !== sha) {
					push("IEBC01_C9_SOURCE_BLOB_DIGEST_MISMATCH", p);
				}
			}
		}
	}

	// ---- 6. Required phases + independently DERIVED final verdict ------------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	if (phasesRaw === null) push("IEBC01_C9_PHASES_ABSENT");
	else {
		let aggregationStatus: "PASS" | "FAIL" = "FAIL";
		try {
			const aggregation = aggregateIebc01C9Qualification(
				phasesRaw as unknown as Iebc01C9PhaseResult[],
			);
			aggregationStatus = aggregation.status;
			for (const r of aggregation.reasons) push("IEBC01_C9_AGGREGATION", r);
		} catch {
			push("IEBC01_C9_PHASES_MALFORMED");
		}
		if (aggregationStatus !== "PASS") push("IEBC01_C9_DERIVED_AGGREGATION_NOT_PASS");
		for (const phaseId of IEBC01_C9_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			if (phase.executionCount !== IEBC01_C9_EXPECTED_EXECUTION_COUNTS[phaseId]) {
				push(
					"IEBC01_C9_PHASE_EXECUTION_COUNT",
					`${phaseId}:${String(phase.executionCount)}`,
				);
			}
			if (!Array.isArray(phase.artifacts)) {
				push("IEBC01_C9_PHASE_ARTIFACTS_ABSENT", phaseId);
			}
		}
	}
	const finalQ = asObj(root.finalComposedQualification);
	if (finalQ === null) push("IEBC01_C9_FINAL_VERDICT_ABSENT");
	else {
		if (finalQ.phaseId !== IEBC01_C9_FINAL_PHASE_ID) push("IEBC01_C9_FINAL_PHASE_ID");
		if (finalQ.status !== "PASS") push("IEBC01_C9_FINAL_STATUS_NOT_PASS");
		if (finalQ.suppliedByUser !== false) push("IEBC01_C9_FINAL_SUPPLIED_BY_USER");
		const derived = Array.isArray(finalQ.derivedFrom) ? (finalQ.derivedFrom as unknown[]) : [];
		if (!sameStringArray(derived, IEBC01_C9_COMPOSED_PHASE_ROSTER)) {
			push("IEBC01_C9_FINAL_DERIVED_FROM");
		}
		const req = Array.isArray(finalQ.requiredPhases)
			? (finalQ.requiredPhases as unknown[])
			: [];
		if (!sameStringArray(req, IEBC01_C9_COMPOSED_PHASE_ROSTER)) {
			push("IEBC01_C9_FINAL_REQUIRED_PHASES");
		}
		const included = Array.isArray(finalQ.includedPhases)
			? (finalQ.includedPhases as unknown[])
			: [];
		const incSet = new Set(included.map(String));
		for (const id of IEBC01_C9_COMPOSED_PHASE_ROSTER) {
			if (!incSet.has(id)) push("IEBC01_C9_FINAL_INCLUDED_PHASE_MISSING", id);
		}
		const fr = Array.isArray(finalQ.reasons) ? (finalQ.reasons as unknown[]) : [];
		if (fr.length > 0) push("IEBC01_C9_FINAL_REASONS_NONEMPTY");
	}
	if (root.verdict !== "COMPOSED_PASS") {
		push("IEBC01_C9_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	}
	const pf = Array.isArray(root.preflightFailures)
		? (root.preflightFailures as unknown[])
		: null;
	if (pf === null || pf.length > 0) push("IEBC01_C9_PREFLIGHT_FAILURES_NONEMPTY");

	return continueIebc01C9Parse3(state, executionCommit, executionTree, artifactCount);
}

function continueIebc01C9Parse3(
	state: Iebc01C9ParseState,
	executionCommit: string | null,
	executionTree: string | null,
	artifactCountIn: number,
): Iebc01C9ComposedParseResult {
	const { root, push, options } = state;
	let artifactCount = artifactCountIn;
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;

	if (phasesRaw !== null && state.invocationRoot !== null) {
		const globalPaths = new Set<string>();
		for (const phaseId of IEBC01_C9_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const phasePrefix = `${state.invocationRoot}/phases/${phaseId}/`;
			const expectedPaths = new Set(
				(state.historicalAccepted && phaseId === "X"
					? IEBC01_C9_X_ARTIFACT_FILES_HISTORICAL
					: IEBC01_C9_PHASE_ARTIFACT_FILES[phaseId]
				).map((f) => `${phasePrefix}${f}`),
			);
			const seen = new Map<string, string>();
			for (const raw of artifacts) {
				const a = asObj(raw);
				const p = a !== null ? str(a.path) : null;
				const sha = a !== null ? a.sha256 : null;
				if (a === null || p === null || !isSha(sha)) {
					push("IEBC01_C9_ARTIFACT_MALFORMED", phaseId);
					continue;
				}
				if (
					!isConfinedIebc01C9RepoPath(state.invocationRoot, p) ||
					p.split("/").includes("..")
				) {
					push("IEBC01_C9_ARTIFACT_UNCONFINED", p);
					continue;
				}
				if (!expectedPaths.has(p)) push("IEBC01_C9_ARTIFACT_UNEXPECTED", p);
				if (seen.has(p) || globalPaths.has(p)) {
					push("IEBC01_C9_ARTIFACT_DUPLICATE_PATH", p);
				}
				seen.set(p, sha as string);
				globalPaths.add(p);
				const observedSha = options.evidence.sha256(p);
				if (observedSha === null) push("IEBC01_C9_ARTIFACT_UNREADABLE", p);
				else if (observedSha !== sha) {
					push("IEBC01_C9_ARTIFACT_DIGEST_MISMATCH", p);
				}
				artifactCount += 1;
			}
			for (const want of expectedPaths) {
				if (!seen.has(want)) push("IEBC01_C9_ARTIFACT_MISSING", want);
			}
			const read = (fileName: string): string | null => {
				const p = `${phasePrefix}${fileName}`;
				if (!seen.has(p)) return null;
				return options.evidence.readText(p);
			};
			reparseIebc01C9PhaseArtifacts(
				phaseId as Iebc01C9ComposedPhaseId,
				read,
				push,
				{
					commands: Array.isArray(phase.commands)
						? (phase.commands as Json[])
						: [],
					invocationRoot: state.invocationRoot,
					historicalAccepted: state.historicalAccepted,
				},
			);
		}
	} else if (phasesRaw !== null) {
		push("IEBC01_C9_ARTIFACT_ROOT_UNCONFINED");
	}

	return {
		parseError: null,
		acceptanceValid: state.reasons.length === 0,
		acceptanceReasons: state.reasons,
		executionCommit: state.reasons.length === 0 ? executionCommit : null,
		executionTree: state.reasons.length === 0 ? executionTree : null,
		invocationRoot: state.invocationRoot,
		artifactCount,
		executionOwnerAct: state.executionOwnerAct,
		recordedInputs: state.recordedInputs,
		recordedTools: state.recordedTools,
		recordedPinnedEnv: state.recordedPinnedEnv,
		recordedSchemaVersion: str(root.schemaVersion),
		recordedToolPath: null,
		scopeExclusions: [],
	};
}

/** Per-phase parse context handed to the independent re-derivation. */
interface Iebc01C9PhaseParseContext {
	readonly commands: readonly Json[];
	readonly invocationRoot: string | null;
	/** C9-C3 — true only on an exact-tuple HISTORICAL accepted read. */
	readonly historicalAccepted: boolean;
}

/** Independently re-derive each phase's semantics from the ACTUAL bytes. */
function reparseIebc01C9PhaseArtifacts(
	phaseId: Iebc01C9ComposedPhaseId,
	read: (fileName: string) => string | null,
	push: (code: string, detail?: string) => void,
	ctx: Iebc01C9PhaseParseContext,
): void {
	if (phaseId === "Q") {
		for (let index = 0; index < IEBC01_C9_EXPECTED_EXECUTION_COUNTS.Q; index++) {
			const log = read(`suite-${index}.log`);
			if (log === null) {
				push("IEBC01_C9_Q_LOG_UNREADABLE", String(index));
				continue;
			}
			const summary = parseIebc01C9VitestSummary(log);
			if (summary.testsPassed === null || summary.testsPassed <= 0) {
				push("IEBC01_C9_Q_NO_PASSING_TESTS", String(index));
			}
			if ((summary.testsFailed ?? 0) !== 0) {
				push("IEBC01_C9_Q_FAILED_TESTS", String(index));
			}
			if (summary.filesFailed !== 0) {
				push("IEBC01_C9_Q_FAILED_FILES", String(index));
			}
		}
		return;
	}
	if (phaseId === "F") {
		for (const [tag, file] of [
			["model", "model.verify.log"],
			["model-import", "model-import.verify.log"],
			["harness-c6", "harness-c6.verify.log"],
			["harness-c7", "harness-c7.verify.log"],
		] as const) {
			const log = read(file);
			if (log === null) {
				push("IEBC01_C9_VERIFY_LOG_UNREADABLE", tag);
				continue;
			}
			const summary = parseIebc01C9VerifySummary(log);
			if (summary === null) push("IEBC01_C9_VERIFY_SUMMARY_ABSENT", tag);
			else {
				if (summary.errors !== 0) push("IEBC01_C9_VERIFY_ERRORS", tag);
				if (summary.verified <= 0) push("IEBC01_C9_VERIFY_NO_WITNESSES", tag);
			}
		}
		const auditLog = read("audit.log");
		if (auditLog === null) push("IEBC01_C9_AUDIT_LOG_UNREADABLE");
		else {
			const audit = parseIebc01C9AuditSummary(auditLog);
			if (audit.findings !== 0) {
				push("IEBC01_C9_AUDIT_FINDINGS_PRESENT", String(audit.findings));
			}
		}
		return;
	}
	if (phaseId === "M") {
		const log = read("mutants.log");
		if (log === null) {
			push("IEBC01_C9_MUTANT_LOG_UNREADABLE");
			return;
		}
		const parsed = parseIebc01C9MutantCampaign(log);
		for (const error of parsed.errors) {
			push("IEBC01_C9_MUTANT_PARSE", error);
		}
		let killed = 0;
		for (const record of parsed.records) {
			if (iebc01C9MutantIsKilled(record)) killed += 1;
			else {
				push(
					"IEBC01_C9_MUTANT_NOT_KILLED",
					`${record.variant}:${String(record.result)}`,
				);
			}
		}
		if (parsed.baselineExit !== 0 || parsed.baselineVerdict !== "PASS") {
			push(
				"IEBC01_C9_MUTANT_BASELINE_NOT_PASS",
				`${String(parsed.baselineExit)}:${String(parsed.baselineVerdict)}`,
			);
		}
		if (parsed.baselineC3Exit !== 0) {
			push("IEBC01_C9_MUTANT_BASELINE_C3_NOT_PASS", String(parsed.baselineC3Exit));
		}
		if (parsed.restoredExit !== 0 || parsed.restoredVerdict !== "PASS") {
			push(
				"IEBC01_C9_MUTANT_RESTORED_NOT_PASS",
				`${String(parsed.restoredExit)}:${String(parsed.restoredVerdict)}`,
			);
		}
		if (parsed.restoredC3Exit !== 0) {
			push("IEBC01_C9_MUTANT_RESTORED_C3_NOT_PASS", String(parsed.restoredC3Exit));
		}
		if (parsed.canonicalUnchanged !== "YES") {
			push(
				"IEBC01_C9_MUTANT_CANONICAL_CHANGED",
				String(parsed.canonicalUnchanged),
			);
		}
		if (
			parsed.killedCount !==
			`${IEBC01_C9_MUTANT_VARIANT_COUNT}/${IEBC01_C9_MUTANT_VARIANT_COUNT}`
		) {
			push("IEBC01_C9_MUTANT_KILLED_COUNT_LINE", String(parsed.killedCount));
		}
		if (parsed.survivors !== "NONE") {
			push("IEBC01_C9_MUTANT_SURVIVORS", String(parsed.survivors));
		}
		if (parsed.campaignVerdict !== "PASS") {
			push("IEBC01_C9_MUTANT_CAMPAIGN_VERDICT", String(parsed.campaignVerdict));
		}
		if (killed !== IEBC01_C9_MUTANT_VARIANT_COUNT) {
			push(
				"IEBC01_C9_MUTANT_KILL_COUNT",
				`${killed}/${IEBC01_C9_MUTANT_VARIANT_COUNT}`,
			);
		}
		return;
	}
	if (phaseId === "X") {
		reparseIebc01C9XArtifacts(read, push, ctx);
		return;
	}
	if (phaseId === "ADVERSE") {
		const log = read("adverse.json");
		if (log === null) {
			push("IEBC01_C9_ADVERSE_LOG_UNREADABLE");
			return;
		}
		const summary = parseIebc01C9VitestSummary(log);
		if (summary.testsPassed === null || summary.testsPassed <= 0) {
			push("IEBC01_C9_ADVERSE_NO_PASSING_TESTS");
		}
		if ((summary.testsFailed ?? 0) !== 0) push("IEBC01_C9_ADVERSE_FAILED_TESTS");
		reparseIebc01C9AdverseArtifacts(read, push);
	}
}

/**
 * INDEPENDENT ADVERSE RE-DERIVATION (R06).
 *
 * The validator does not trust the vitest pass count or a summary assertion. It
 * re-reads `variants.json` (the REGENERATED per-variant receipts, a lossless raw
 * sequence) and requires EXACTLY the three frozen variants, each UNIQUE, each
 * with rejected===true, canonicalUnchanged===true, canonicalShaBefore===
 * canonicalShaAfter===the top-level canonicalSha256, a 64-hex mutant digest that
 * DIFFERS from the canonical digest (the mutation really happened), a 64-hex
 * oracle argv digest, and an oracle decision that a strict anchored parser
 * re-derives as exact=false. `summary.json` must AGREE with those rows.
 */
function reparseIebc01C9AdverseArtifacts(
	read: (fileName: string) => string | null,
	push: (code: string, detail?: string) => void,
): void {
	const text = read("variants.json");
	if (text === null) {
		push("IEBC01_C9_ADVERSE_VARIANTS_UNREADABLE");
		return;
	}
	let parsed: unknown = null;
	try {
		parsed = JSON.parse(text);
	} catch {
		push("IEBC01_C9_ADVERSE_VARIANTS_MALFORMED");
		return;
	}
	const obj = asObj(parsed);
	if (obj === null) {
		push("IEBC01_C9_ADVERSE_VARIANTS_NOT_OBJECT");
		return;
	}
	const canonicalSha = obj.canonicalSha256;
	if (!isSha(canonicalSha)) {
		push("IEBC01_C9_ADVERSE_CANONICAL_SHA_ABSENT");
	}
	if (obj.canonicalUnchanged !== true) {
		push("IEBC01_C9_ADVERSE_CANONICAL_NOT_UNCHANGED");
	}
	const rows = Array.isArray(obj.rows) ? (obj.rows as unknown[]) : null;
	if (rows === null) {
		push("IEBC01_C9_ADVERSE_ROWS_NOT_A_SEQUENCE");
		return;
	}
	const expected = new Set<string>(IEBC01_C9_ADVERSE_VARIANTS.map((v) => v.variant));
	const seen = new Set<string>();
	for (const rawRow of rows) {
		const row = asObj(rawRow);
		const variant = row !== null ? str(row.variant) : null;
		if (variant === null) {
			push("IEBC01_C9_ADVERSE_VARIANT_MALFORMED");
			continue;
		}
		if (seen.has(variant)) push("IEBC01_C9_ADVERSE_VARIANT_DUPLICATE", variant);
		seen.add(variant);
		if (!expected.has(variant)) push("IEBC01_C9_ADVERSE_VARIANT_UNEXPECTED", variant);
		if (row!.rejected !== true) push("IEBC01_C9_ADVERSE_VARIANT_NOT_REJECTED", variant);
		if (row!.canonicalUnchanged !== true) {
			push("IEBC01_C9_ADVERSE_VARIANT_CANONICAL_CHANGED", variant);
		}
		if (
			!isSha(row!.canonicalShaBefore) ||
			!isSha(row!.canonicalShaAfter) ||
			row!.canonicalShaBefore !== row!.canonicalShaAfter
		) {
			push("IEBC01_C9_ADVERSE_VARIANT_CANONICAL_SHA_DRIFT", variant);
		} else if (isSha(canonicalSha) && row!.canonicalShaAfter !== canonicalSha) {
			push("IEBC01_C9_ADVERSE_VARIANT_CANONICAL_SHA_MISMATCH", variant);
		}
		const mutantSha = row!.mutantSha256;
		if (!isSha(mutantSha)) {
			push("IEBC01_C9_ADVERSE_VARIANT_MUTANT_SHA_ABSENT", variant);
		} else if (isSha(canonicalSha) && mutantSha === canonicalSha) {
			push("IEBC01_C9_ADVERSE_VARIANT_MUTANT_EQUALS_CANONICAL", variant);
		}
		if (!isSha(row!.oracleArgvSha256)) {
			push("IEBC01_C9_ADVERSE_VARIANT_ORACLE_ARGV_SHA_ABSENT", variant);
		}
		const decision = str(row!.oracleDecision);
		if (decision === null) {
			push("IEBC01_C9_ADVERSE_VARIANT_DECISION_ABSENT", variant);
		} else {
			const m =
				/^inventoryKnown=(true|false)\|evictionSucceeded=(true|false)\|entries=(\d+)\|verifiedSum=(\d+)\|exact=(true|false)$/.exec(
					decision,
				);
			if (m === null) push("IEBC01_C9_ADVERSE_VARIANT_DECISION_MALFORMED", variant);
			else if (m[5] !== "false") {
				push("IEBC01_C9_ADVERSE_VARIANT_DECISION_NOT_REJECTING", variant);
			}
		}
	}
	for (const variant of expected) {
		if (!seen.has(variant)) push("IEBC01_C9_ADVERSE_VARIANT_MISSING", variant);
	}
	if (rows.length !== expected.size) {
		push("IEBC01_C9_ADVERSE_VARIANT_COUNT", `${rows.length}/${expected.size}`);
	}
	// summary.json MUST AGREE with the regenerated rows.
	const summaryText = read("summary.json");
	if (summaryText === null) {
		push("IEBC01_C9_ADVERSE_SUMMARY_UNREADABLE");
	} else {
		let summaryParsed: unknown = null;
		try {
			summaryParsed = JSON.parse(summaryText);
		} catch {
			push("IEBC01_C9_ADVERSE_SUMMARY_MALFORMED");
		}
		const summaryObj = asObj(summaryParsed);
		if (summaryObj !== null) {
			const listed = Array.isArray(summaryObj.variants)
				? (summaryObj.variants as unknown[]).map((v) => String(v))
				: null;
			if (listed === null || listed.length !== expected.size) {
				push("IEBC01_C9_ADVERSE_SUMMARY_VARIANTS_DISAGREE");
			} else {
				for (const variant of expected) {
					if (!listed.includes(variant)) {
						push("IEBC01_C9_ADVERSE_SUMMARY_VARIANT_ABSENT", variant);
					}
				}
			}
			if (summaryObj.regenerated !== true) {
				push("IEBC01_C9_ADVERSE_SUMMARY_NOT_REGENERATED");
			}
			if (isSha(canonicalSha) && summaryObj.canonicalSha256 !== canonicalSha) {
				push("IEBC01_C9_ADVERSE_SUMMARY_CANONICAL_SHA_DISAGREE");
			}
		}
	}
}

const hexSha256 = (value: string): string =>
	createHash("sha256").update(value).digest("hex");

/** C9-C3 — R01: strict string argv. NO `map(String)` coercion of non-strings. */
const isStrictStringArray = (v: readonly unknown[]): v is readonly string[] =>
	v.every((x) => typeof x === "string");

/** The ONE frozen family prefix of a frozen X key (`F01-absent` -> `F01`). */
const xFamilyOfKey = (key: string): string => key.split("-")[0] ?? "";

/** The frozen per-family distribution derived from the closed 27-key roster. */
const IEBC01_C9_X_FAMILY_DISTRIBUTION: Readonly<Record<string, number>> = (() => {
	const counts: Record<string, number> = {};
	for (const key of IEBC01_C9_X_ROSTER_KEYS) {
		const family = xFamilyOfKey(key);
		counts[family] = (counts[family] ?? 0) + 1;
	}
	return counts;
})();

const IEBC01_C9_X_ORACLE_FRAMING = "IEBC01C7_ORACLE_V1" as const;
const IEBC01_C9_X_COLLECTOR_ARTIFACT_NAME = "producer-collector.json" as const;
const IEBC01_C9_X_COLLECTOR_TEST_REL = IEBC01_C9_X_PRODUCER_COLLECTOR_REL.replace(
	/^apps\/vscode\//,
	"",
);
const IEBC01_C9_X_ORACLE_BUILD_SUFFIX = "/phases/X/oracle-build/oracle";

function readXJson(
	read: (fileName: string) => string | null,
	file: string,
	push: (code: string, detail?: string) => void,
): Json | null {
	const text = read(file);
	if (text === null) {
		push("IEBC01_C9_X_ARTIFACT_UNREADABLE", file);
		return null;
	}
	let parsed: unknown = null;
	try {
		parsed = JSON.parse(text);
	} catch {
		push("IEBC01_C9_X_ARTIFACT_MALFORMED", file);
		return null;
	}
	const obj = asObj(parsed);
	if (obj === null) push("IEBC01_C9_X_ARTIFACT_NOT_OBJECT", file);
	return obj;
}

/**
 * INDEPENDENT X CORRESPONDENCE RE-DERIVATION (R02).
 *
 * The validator does not trust `comparator.json.ok`, the declared counts, the
 * candidate phase PASS or any top-level summary. It re-reads the ACTUAL producer
 * and oracle artifact bytes as LOSSLESS RAW SEQUENCES, independently recomputes
 * the exact argv digest of every oracle row, runs the SAME strict raw-sequence
 * comparator over the two streams, and then requires every recorded summary to
 * AGREE with the recomputation. A digest-consistent tamper of producer, oracle,
 * comparator, negatives or summary is refused.
 */
function reparseIebc01C9XArtifacts(
	read: (fileName: string) => string | null,
	push: (code: string, detail?: string) => void,
	ctx: Iebc01C9PhaseParseContext,
): void {
	const oracle = readXJson(read, "oracle.json", push);
	const producer = readXJson(read, "producer.json", push);
	const comparator = readXJson(read, "comparator.json", push);
	const negatives = readXJson(read, "negatives.json", push);
	const summary = readXJson(read, "summary.json", push);

	const oracleSeq =
		oracle !== null && Array.isArray(oracle.rows) ? (oracle.rows as unknown[]) : null;
	const producerSeq =
		producer !== null && Array.isArray(producer.rows) ? (producer.rows as unknown[]) : null;
	if (oracle !== null && oracleSeq === null) {
		push("IEBC01_C9_X_ORACLE_ROWS_NOT_A_SEQUENCE");
	}
	if (producer !== null && producerSeq === null) {
		push("IEBC01_C9_X_PRODUCER_ROWS_NOT_A_SEQUENCE");
	}

	const oracleRaw: Array<{ key: string; decision: string }> = [];
	const oracleKeyOrder: string[] = [];
	const oracleBindingByKey = new Map<
		string,
		{ argv: readonly string[]; argvSha256: string; decision: string }
	>();
	for (const rawRow of oracleSeq ?? []) {
		const row = asObj(rawRow);
		const key = row !== null ? str(row.key) : null;
		const decision = row !== null ? str(row.decision) : null;
		const argv = row !== null && Array.isArray(row.argv) ? (row.argv as unknown[]) : null;
		const argvSha = row !== null ? row.argvSha256 : null;
		if (key === null || decision === null) {
			push("IEBC01_C9_X_ORACLE_ROW_MALFORMED", String(key));
			continue;
		}
		if (argv === null || argv.length === 0) {
			push("IEBC01_C9_X_ORACLE_ARGV_ABSENT", key);
			continue;
		}
		// C9-C3 — R01: strict string argv. A non-string element is refused, never
		// coerced with `map(String)` into an apparently valid digest.
		if (!isStrictStringArray(argv)) {
			push("IEBC01_C9_X_ORACLE_ARGV_NON_STRING", key);
			continue;
		}
		if (!isSha(argvSha)) {
			push("IEBC01_C9_X_ORACLE_ARGV_DIGEST_ABSENT", key);
			continue;
		}
		if (hexSha256(JSON.stringify(argv)) !== argvSha) {
			push("IEBC01_C9_X_ORACLE_ARGV_DIGEST_MISMATCH", key);
		}
		oracleRaw.push({ key, decision });
		oracleKeyOrder.push(key);
		if (!oracleBindingByKey.has(key)) {
			oracleBindingByKey.set(key, {
				argv,
				argvSha256: argvSha as string,
				decision,
			});
		}
	}

	const producerRaw: Array<{ key: string; decision: string }> = [];
	for (const rawRow of producerSeq ?? []) {
		const row = asObj(rawRow);
		const key = row !== null ? str(row.key) : null;
		const decision = row !== null ? str(row.decision) : null;
		if (key === null || decision === null) {
			push("IEBC01_C9_X_PRODUCER_ROW_MALFORMED", String(key));
			continue;
		}
		producerRaw.push({ key, decision });
	}

	const recomputed = compareIebc01C9Roster(oracleRaw, producerRaw);
	for (const error of recomputed.errors) push("IEBC01_C9_X_RECOMPUTED", error);
	if (!recomputed.ok) push("IEBC01_C9_X_RECOMPUTED_NOT_OK");
	if (recomputed.compared !== IEBC01_C9_X_ROSTER_SIZE) {
		push("IEBC01_C9_X_RECOMPUTED_COMPARED", String(recomputed.compared));
	}
	if (recomputed.oracleRawRows !== IEBC01_C9_X_ROSTER_SIZE) {
		push("IEBC01_C9_X_ORACLE_RAW_ROWS", String(recomputed.oracleRawRows));
	}
	if (recomputed.producerRawRows !== IEBC01_C9_X_ROSTER_SIZE) {
		push("IEBC01_C9_X_PRODUCER_RAW_ROWS", String(recomputed.producerRawRows));
	}

	// Recorded comparator MUST AGREE with the independent recomputation.
	if (comparator === null) {
		push("IEBC01_C9_X_COMPARATOR_ABSENT");
	} else {
		if (comparator.ok !== recomputed.ok) {
			push(
				"IEBC01_C9_X_COMPARATOR_OK_DISAGREES",
				`recorded=${String(comparator.ok)} recomputed=${recomputed.ok}`,
			);
		}
		if (comparator.compared !== recomputed.compared) {
			push(
				"IEBC01_C9_X_COMPARATOR_COMPARED_DISAGREES",
				`recorded=${String(comparator.compared)} recomputed=${recomputed.compared}`,
			);
		}
		const recordedErrors = Array.isArray(comparator.errors)
			? (comparator.errors as unknown[]).map(String)
			: null;
		if (recordedErrors === null) {
			push("IEBC01_C9_X_COMPARATOR_ERRORS_ABSENT");
		} else if (
			recordedErrors.length !== recomputed.errors.length ||
			recordedErrors.some((e, i) => e !== recomputed.errors[i])
		) {
			push("IEBC01_C9_X_COMPARATOR_ERRORS_DISAGREE");
		}
	}

	// Recorded negatives MUST be present and every one MUST be rejected.
	if (negatives === null) {
		push("IEBC01_C9_X_NEGATIVES_ABSENT");
	} else {
		const list = Array.isArray(negatives.negatives)
			? (negatives.negatives as unknown[])
			: null;
		if (list === null || list.length === 0) {
			push("IEBC01_C9_X_NEGATIVES_EMPTY");
		} else {
			const seen = new Set<string>();
			for (const rawNeg of list) {
				const neg = asObj(rawNeg);
				const name = neg !== null ? str(neg.name) : null;
				if (name === null) {
					push("IEBC01_C9_X_NEGATIVE_MALFORMED");
					continue;
				}
				if (seen.has(name)) push("IEBC01_C9_X_NEGATIVE_DUPLICATE", name);
				seen.add(name);
				if (neg!.rejected !== true) {
					push("IEBC01_C9_X_NEGATIVE_NOT_REJECTED", name);
				}
			}
			for (const required of [
				"missing-row",
				"extra-row",
				"wrong-outcome",
				"malformed-empty-row",
				"duplicate-oracle-row",
				"duplicate-producer-row",
			]) {
				if (!seen.has(required)) {
					push("IEBC01_C9_X_NEGATIVE_REQUIRED_ABSENT", required);
				}
			}
		}
	}

	// Recorded summary MUST AGREE with the recomputation.
	if (summary === null) {
		push("IEBC01_C9_X_SUMMARY_ABSENT");
	} else {
		if (summary.compared !== recomputed.compared) {
			push(
				"IEBC01_C9_X_SUMMARY_COMPARED_DISAGREES",
				`recorded=${String(summary.compared)} recomputed=${recomputed.compared}`,
			);
		}
		if (summary.oracleRows !== recomputed.oracleRawRows) {
			push(
				"IEBC01_C9_X_SUMMARY_ORACLE_ROWS_DISAGREES",
				`recorded=${String(summary.oracleRows)} recomputed=${recomputed.oracleRawRows}`,
			);
		}
		if (summary.producerRows !== recomputed.producerRawRows) {
			push(
				"IEBC01_C9_X_SUMMARY_PRODUCER_ROWS_DISAGREES",
				`recorded=${String(summary.producerRows)} recomputed=${recomputed.producerRawRows}`,
			);
		}
		if (summary.compared === 0 && recomputed.ok) {
			push("IEBC01_C9_X_SUMMARY_ZERO_COMPARED");
		}
	}

	// C9-C3 — the collector execution binding is the FRESH candidate contract.
	// An exact-tuple HISTORICAL accepted read of the C9-C2 predecessor is
	// provenance/supersession READ authority only and predates the collector
	// artifact; it therefore never enters the binding rule and can never satisfy
	// it (its own definition act + five-artifact X roster already refuse it as a
	// fresh candidate, and its recorded input closure no longer matches).
	if (!ctx.historicalAccepted) {
		reparseIebc01C9XExecutionBinding(
			read,
			push,
			ctx,
			summary,
			oracleKeyOrder,
			oracleBindingByKey,
			producerRaw,
		);
	}
}

/**
 * INDEPENDENT COLLECTOR -> COMMAND -> ORACLE -> STDOUT EXECUTION BINDING (R01).
 *
 * The R01 defect was that the receiver bound the oracle row to its OWN declared
 * argv digest and to the projected producer decision, but never to the measured
 * collector row, to the recorded oracle subprocess invocation, or to the recorded
 * child stdout. An internally consistent aggregate could therefore be sealed
 * over a row whose oracle argv never matched the argv the oracle actually ran
 * with. This rule closes exactly that class of input/output/occurrence edge:
 *
 *  1. the FRESH collector artifact is a declared, hash-bound X artifact and the
 *     typed association names it, its sealed digest and its command occurrence;
 *  2. collector.argv === oracle.argv === recorded oracle invocation argv for ONE
 *     and the SAME key/occurrence (exact order, exact cardinality 27, no missing,
 *     extra, repeated, aliased or swapped occurrence);
 *  3. collector.decision === projected producer.decision === oracle.decision, the
 *     recorded argv/decision digests recompute from the actual bytes, and the
 *     recorded child stdout digest equals the exact compiled-oracle framing.
 */
function reparseIebc01C9XExecutionBinding(
	read: (fileName: string) => string | null,
	push: (code: string, detail?: string) => void,
	ctx: Iebc01C9PhaseParseContext,
	summary: Json | null,
	oracleKeyOrder: readonly string[],
	oracleBindingByKey: ReadonlyMap<
		string,
		{ argv: readonly string[]; argvSha256: string; decision: string }
	>,
	producerRaw: ReadonlyArray<{ key: string; decision: string }>,
): void {
	const invocationRoot = ctx.invocationRoot;
	if (invocationRoot === null) {
		push("IEBC01_C9_X_BINDING_ROOT_UNCONFINED");
		return;
	}
	const binding = summary !== null ? asObj(summary.executionBinding) : null;
	if (binding === null) {
		push("IEBC01_C9_X_EXECUTION_BINDING_ABSENT");
		return;
	}
	if (binding.collectorArtifact !== IEBC01_C9_X_COLLECTOR_ARTIFACT_NAME) {
		push(
			"IEBC01_C9_X_BINDING_COLLECTOR_ARTIFACT_NAME",
			String(binding.collectorArtifact),
		);
	}
	if (binding.oracleDecisionFraming !== IEBC01_C9_X_ORACLE_FRAMING) {
		push("IEBC01_C9_X_BINDING_FRAMING", String(binding.oracleDecisionFraming));
	}
	const collectorSha = binding.collectorArtifactSha256;
	const collectorShaAtSeal = binding.collectorArtifactSha256AtSeal;
	if (!isSha(collectorSha)) push("IEBC01_C9_X_BINDING_COLLECTOR_SHA_ABSENT");
	if (!isSha(collectorShaAtSeal)) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_SEAL_SHA_ABSENT");
	} else if (isSha(collectorSha) && collectorShaAtSeal !== collectorSha) {
		push(
			"IEBC01_C9_X_BINDING_COLLECTOR_SEAL_DRIFT",
			`${collectorSha}!=${collectorShaAtSeal}`,
		);
	}

	// ---- 1. the FRESH collector artifact bytes -------------------------------
	const collectorText = read(IEBC01_C9_X_COLLECTOR_ARTIFACT_NAME);
	if (collectorText === null) {
		push("IEBC01_C9_X_COLLECTOR_ARTIFACT_UNREADABLE");
		return;
	}
	if (isSha(collectorSha) && hexSha256(collectorText) !== collectorSha) {
		push(
			"IEBC01_C9_X_BINDING_COLLECTOR_SHA_MISMATCH",
			hexSha256(collectorText),
		);
	}
	let collectorParsed: unknown = null;
	try {
		collectorParsed = JSON.parse(collectorText);
	} catch {
		push("IEBC01_C9_X_COLLECTOR_MALFORMED");
		return;
	}
	const collectorObj = asObj(collectorParsed);
	if (collectorObj === null) {
		push("IEBC01_C9_X_COLLECTOR_NOT_OBJECT");
		return;
	}
	const rowsRaw = Array.isArray(collectorObj.rows)
		? (collectorObj.rows as unknown[])
		: null;
	if (rowsRaw === null) {
		push("IEBC01_C9_X_COLLECTOR_ROWS_NOT_A_SEQUENCE");
		return;
	}
	if (rowsRaw.length !== IEBC01_C9_X_ROSTER_SIZE) {
		push("IEBC01_C9_X_COLLECTOR_RAW_ROWS", String(rowsRaw.length));
	}
	const expectedKeys = new Set<string>(IEBC01_C9_X_ROSTER_KEYS);
	const seenKeys = new Set<string>();
	const collectorKeyOrder: string[] = [];
	const collectorByKey = new Map<
		string,
		{
			argv: readonly string[];
			argvSha256: string;
			decision: string;
			decisionSha256: string;
			family: string;
		}
	>();
	const familyCounts: Record<string, number> = {};
	for (const rawRow of rowsRaw) {
		const row = asObj(rawRow);
		const key = row !== null ? str(row.key) : null;
		if (row === null || key === null) {
			push("IEBC01_C9_X_COLLECTOR_ROW_MALFORMED");
			continue;
		}
		// Uniqueness and cardinality FIRST, before any Map indexing.
		if (seenKeys.has(key)) {
			push("IEBC01_C9_X_COLLECTOR_DUPLICATE_KEY", key);
			continue;
		}
		seenKeys.add(key);
		if (!expectedKeys.has(key)) {
			push("IEBC01_C9_X_COLLECTOR_KEY_UNEXPECTED", key);
			continue;
		}
		const family = str(row.family);
		if (family === null) {
			push("IEBC01_C9_X_COLLECTOR_FAMILY_ABSENT", key);
			continue;
		}
		if (family !== xFamilyOfKey(key)) {
			push("IEBC01_C9_X_COLLECTOR_FAMILY_MISMATCH", `${key}:${family}`);
		}
		familyCounts[family] = (familyCounts[family] ?? 0) + 1;
		const argvRaw = Array.isArray(row.argv) ? (row.argv as unknown[]) : null;
		if (argvRaw === null || argvRaw.length === 0) {
			push("IEBC01_C9_X_COLLECTOR_ARGV_ABSENT", key);
			continue;
		}
		const argvStrict: readonly string[] | null = argvRaw.every(
			(x) => typeof x === "string",
		)
			? (argvRaw as readonly string[])
			: null;
		if (argvStrict === null) {
			push("IEBC01_C9_X_COLLECTOR_ARGV_NON_STRING", key);
			continue;
		}
		if (argvStrict.some((s) => s.length === 0 || s.trim() !== s)) {
			push("IEBC01_C9_X_COLLECTOR_ARGV_UNNORMALIZED", key);
			continue;
		}
		const decision = str(row.decision);
		if (decision === null || decision.trim() !== decision) {
			push("IEBC01_C9_X_COLLECTOR_DECISION_MALFORMED", key);
			continue;
		}
		const argvSha = row.argvSha256;
		const decisionSha = row.decisionSha256;
		if (!isSha(argvSha)) {
			push("IEBC01_C9_X_COLLECTOR_ARGV_DIGEST_ABSENT", key);
			continue;
		}
		if (!isSha(decisionSha)) {
			push("IEBC01_C9_X_COLLECTOR_DECISION_DIGEST_ABSENT", key);
			continue;
		}
		if (hexSha256(JSON.stringify(argvRaw)) !== argvSha) {
			push("IEBC01_C9_X_COLLECTOR_ARGV_DIGEST_MISMATCH", key);
		}
		if (hexSha256(decision) !== decisionSha) {
			push("IEBC01_C9_X_COLLECTOR_DECISION_DIGEST_MISMATCH", key);
		}
		const measured = asObj(row.measured);
		if (measured === null || Object.keys(measured).length === 0) {
			push("IEBC01_C9_X_COLLECTOR_MEASURED_ABSENT", key);
			continue;
		}
		collectorKeyOrder.push(key);
		collectorByKey.set(key, {
			argv: argvStrict,
			argvSha256: argvSha as string,
			decision,
			decisionSha256: decisionSha as string,
			family,
		});
	}
	for (const key of IEBC01_C9_X_ROSTER_KEYS) {
		if (!seenKeys.has(key)) push("IEBC01_C9_X_COLLECTOR_KEY_MISSING", key);
	}
	for (const [family, expectedCount] of Object.entries(
		IEBC01_C9_X_FAMILY_DISTRIBUTION,
	)) {
		const observed = familyCounts[family] ?? 0;
		if (observed !== expectedCount) {
			push(
				"IEBC01_C9_X_COLLECTOR_FAMILY_DISTRIBUTION",
				`${family}:${observed}/${expectedCount}`,
			);
		}
	}
	// ---- 2. per-row joins to the oracle rows and the projected producer ------
	if (collectorKeyOrder.length !== oracleKeyOrder.length) {
		push(
			"IEBC01_C9_X_COLLECTOR_ORACLE_ROW_COUNT",
			`${collectorKeyOrder.length}/${oracleKeyOrder.length}`,
		);
	} else {
		for (let i = 0; i < collectorKeyOrder.length; i++) {
			if (collectorKeyOrder[i] !== oracleKeyOrder[i]) {
				push(
					"IEBC01_C9_X_COLLECTOR_ORACLE_ORDER_MISMATCH",
					`${String(i)}:${String(collectorKeyOrder[i])}!=${String(oracleKeyOrder[i])}`,
				);
			}
		}
	}
	const producerDecisionByKey = new Map<string, string>();
	for (const row of producerRaw) producerDecisionByKey.set(row.key, row.decision);
	for (const key of collectorKeyOrder) {
		const c = collectorByKey.get(key)!;
		const o = oracleBindingByKey.get(key);
		const p = producerDecisionByKey.get(key);
		if (o === undefined) {
			push("IEBC01_C9_X_BINDING_ORACLE_ROW_MISSING", key);
			continue;
		}
		if (p === undefined) {
			push("IEBC01_C9_X_BINDING_PRODUCER_ROW_MISSING", key);
			continue;
		}
		if (c.argvSha256 !== o.argvSha256) {
			push("IEBC01_C9_X_BINDING_ARGV_DIGEST_DRIFT", key);
		}
		if (
			c.argv.length !== o.argv.length ||
			c.argv.some((s, i) => s !== o.argv[i])
		) {
			push("IEBC01_C9_X_BINDING_ARGV_DRIFT", key);
		}
		if (c.decision !== o.decision) {
			push("IEBC01_C9_X_BINDING_ORACLE_DECISION_DRIFT", key);
		}
		if (c.decision !== p) {
			push("IEBC01_C9_X_BINDING_PRODUCER_DECISION_DRIFT", key);
		}
	}

	// ---- 3. the recorded X child-command occurrences -------------------------
	const commands = ctx.commands;
	const expectedCount = IEBC01_C9_EXPECTED_EXECUTION_COUNTS.X;
	if (commands.length !== expectedCount) {
		push(
			"IEBC01_C9_X_BINDING_COMMAND_COUNT",
			`${commands.length}/${expectedCount}`,
		);
	}
	const commandOk = (c: Json | null): boolean => {
		if (c === null) return false;
		if (
			c.exit !== 0 ||
			c.signal !== null ||
			c.timedOut !== false ||
			c.spawnFailed !== false
		) {
			return false;
		}
		if (typeof c.cwd !== "string" || c.cwd.length === 0) return false;
		if (!isSha(c.stdoutSha256)) return false;
		const argv = Array.isArray(c.argv) ? (c.argv as unknown[]) : null;
		return argv !== null && isStrictStringArray(argv);
	};
	// 3a — the fixed compiled-oracle build occurrence (ordinal 0).
	if (binding.oracleBuildCommandOrdinal !== 0) {
		push(
			"IEBC01_C9_X_BINDING_BUILD_ORDINAL",
			String(binding.oracleBuildCommandOrdinal),
		);
	}
	const buildCommand = commands.length > 0 ? asObj(commands[0]!) : null;
	if (buildCommand === null || !commandOk(buildCommand)) {
		push("IEBC01_C9_X_BINDING_BUILD_COMMAND_INVALID");
		return;
	}
	const buildArgv = buildCommand.argv as string[];
	const buildSuffix = `/${invocationRoot}${IEBC01_C9_X_ORACLE_BUILD_SUFFIX}`;
	let repoRoot: string | null = null;
	if (
		buildArgv.length !== 5 ||
		buildArgv[1] !== "build" ||
		buildArgv[2] !== "--target:py" ||
		buildArgv[4] !== IEBC01_C9_FORMAL_TARGETS.harnessC7 ||
		!(buildArgv[3] ?? "").startsWith("--output:")
	) {
		push("IEBC01_C9_X_BINDING_BUILD_ARGV_UNEXPECTED");
	} else {
		const buildOutput = (buildArgv[3] ?? "").slice("--output:".length);
		if (!buildOutput.endsWith(buildSuffix)) {
			push("IEBC01_C9_X_BINDING_BUILD_OUTPUT_UNCONFINED", buildOutput);
		} else {
			repoRoot = buildOutput.slice(0, buildOutput.length - buildSuffix.length);
			if (repoRoot.length === 0 || !repoRoot.startsWith("/")) {
				push("IEBC01_C9_X_BINDING_REPO_ROOT", repoRoot);
				repoRoot = null;
			}
		}
	}
	if (repoRoot !== null && buildCommand.cwd !== repoRoot) {
		push("IEBC01_C9_X_BINDING_BUILD_CWD", String(buildCommand.cwd));
	}
	// 3b — the ONE fixed real-seam collector occurrence.
	const collectorOrdinal = binding.collectorCommandOrdinal;
	if (
		typeof collectorOrdinal !== "number" ||
		!Number.isInteger(collectorOrdinal) ||
		collectorOrdinal < 1 ||
		collectorOrdinal >= commands.length
	) {
		push(
			"IEBC01_C9_X_BINDING_COLLECTOR_ORDINAL_INVALID",
			String(collectorOrdinal),
		);
		return;
	}
	if (collectorOrdinal !== 1) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_ORDINAL", String(collectorOrdinal));
	}
	const collectorCommand = asObj(commands[collectorOrdinal]!);
	if (collectorCommand === null || !commandOk(collectorCommand)) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_COMMAND_INVALID");
		return;
	}
	const collectorArgv = collectorCommand.argv as string[];
	const bunPath = collectorArgv[0] ?? "";
	if (
		collectorArgv.length !== 5 ||
		!bunPath.startsWith("/") ||
		!bunPath.endsWith("/bun") ||
		collectorArgv[1] !== "x" ||
		collectorArgv[2] !== "vitest" ||
		collectorArgv[3] !== "run" ||
		collectorArgv[4] !== IEBC01_C9_X_COLLECTOR_TEST_REL
	) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_ARGV_UNEXPECTED");
	}
	if (repoRoot !== null && collectorCommand.cwd !== `${repoRoot}/apps/vscode`) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_CWD", String(collectorCommand.cwd));
	}
	// 3c — ONE oracle occurrence per measured collector row, in exact order.
	const oracleExecutable =
		typeof binding.oracleExecutable === "string" ? binding.oracleExecutable : null;
	if (oracleExecutable === null || oracleExecutable.length === 0) {
		push("IEBC01_C9_X_BINDING_ORACLE_EXECUTABLE_ABSENT");
	}
	const expectedOracleExecutable =
		repoRoot !== null
			? `${repoRoot}/${invocationRoot}/phases/X/oracle-build/oracle-py`
			: null;
	if (
		oracleExecutable !== null &&
		expectedOracleExecutable !== null &&
		oracleExecutable !== expectedOracleExecutable
	) {
		push("IEBC01_C9_X_BINDING_ORACLE_EXECUTABLE_MISMATCH", oracleExecutable);
	}
	const firstOracleOrdinal = collectorOrdinal + 1;
	if (commands.length !== firstOracleOrdinal + IEBC01_C9_X_ROSTER_SIZE) {
		push("IEBC01_C9_X_BINDING_ORACLE_COMMAND_TOTAL", String(commands.length));
	}
	const collectorFinished =
		typeof collectorCommand.finishedAt === "string"
			? Date.parse(collectorCommand.finishedAt)
			: Number.NaN;
	if (!Number.isFinite(collectorFinished)) {
		push("IEBC01_C9_X_BINDING_COLLECTOR_TIME_INVALID");
	}
	for (let i = 0; i < collectorKeyOrder.length; i++) {
		const key = collectorKeyOrder[i]!;
		const c = collectorByKey.get(key)!;
		const ordinal = firstOracleOrdinal + i;
		const cmd = ordinal < commands.length ? asObj(commands[ordinal]!) : null;
		if (cmd === null || !commandOk(cmd)) {
			push("IEBC01_C9_X_BINDING_ORACLE_COMMAND_INVALID", `${key}@${ordinal}`);
			continue;
		}
		const argv = cmd.argv as string[];
		if (
			argv.length !== 2 + c.argv.length ||
			argv[0] !== "python3" ||
			argv[1] !== oracleExecutable
		) {
			push("IEBC01_C9_X_BINDING_ORACLE_ARGV_PREFIX", `${key}@${ordinal}`);
		} else {
			for (let j = 0; j < c.argv.length; j++) {
				if (argv[2 + j] !== c.argv[j]) {
					push("IEBC01_C9_X_BINDING_ORACLE_ARGV_MISMATCH", `${key}@${ordinal}`);
					break;
				}
			}
		}
		if (repoRoot !== null && cmd.cwd !== repoRoot) {
			push("IEBC01_C9_X_BINDING_ORACLE_CWD", `${key}@${ordinal}`);
		}
		// The recorded child stdout digest must equal the exact compiled-oracle
		// framing of THIS row's decision. A new hash is never manufactured in
		// place of the recorded child result.
		const expectedStdout = hexSha256(
			`${IEBC01_C9_X_ORACLE_FRAMING}\n${c.decision}\n`,
		);
		if (cmd.stdoutSha256 !== expectedStdout) {
			push("IEBC01_C9_X_BINDING_ORACLE_STDOUT_DIGEST", `${key}@${ordinal}`);
		}
		const started =
			typeof cmd.startedAt === "string" ? Date.parse(cmd.startedAt) : Number.NaN;
		if (
			Number.isFinite(collectorFinished) &&
			(!Number.isFinite(started) || started < collectorFinished)
		) {
			push("IEBC01_C9_X_BINDING_CHRONOLOGY", `${key}@${ordinal}`);
		}
	}
}

