/**
 * ACT-CLINEMM-CQ-06-C3-C1-SDT05-EXECUTABLE-COMPOSED-CAMPAIGN-01 — typed SDT-05
 * composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the SDT-05 composed campaign
 * receipt (schema `SDT05_COMPOSED_PROOF_RECEIPT`, v1.0.0). It derives PASS from
 * the receipt's own recorded structure, the immutable Git execution subject and
 * the ACTUAL artifact bytes: it re-parses the evidence (dafny verify/audit
 * logs, emitted oracle rows, the structured vitest report, the adverse control
 * logs) instead of trusting any top-level verdict.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index and never
 * asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	SDT05_ADVERSE_EXPECTATIONS,
	SDT05_COMPOSED_ACT_ID,
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_COMPOSED_RECEIPT_FILENAME,
	SDT05_COMPOSED_RECEIPT_SCHEMA,
	SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT05_COMPOSED_SCOPE,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_COMPOSED_SUBJECT_ID,
	SDT05_EXECUTION_OWNER_ACT_ID,
	SDT05_FINAL_PHASE_ID,
	SDT05_MODEL_EXPECTATIONS,
	SDT05_ORACLE_EXPECTATIONS,
	SDT05_PHASE_EXPECTED_EXIT,
	SDT05_WITNESS_FILES,
	SDT05_WITNESS_FILE_TITLES,
	SDT05_WITNESS_TOTAL,
	aggregateComposedQualification,
	parseDafnyAuditFindings,
	parseDafnyVerifySummary,
	type Sdt05ComposedPhaseId,
	type Sdt05PhaseResult,
} from "../verification/sdt05.composed.campaign.ts";

export const SDT05_COMPOSED_BINDING_KIND = "sdt05-composed-proof-receipt" as const;

export interface Sdt05ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Candidate/committed evidence view confined to the invocation root. */
export interface Sdt05ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Sdt05ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const PINNED_FLAKE_LOCK_SHA256 = "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — the pinned-environment identity recorded from the
 * EXECUTION subject's flake.lock bytes: the locked nixpkgs rev. Mirrors the
 * incumbent status authority's own resolution (nodes.nixpkgs.locked.rev, with a
 * locked.repo === "nixpkgs" fallback) so the recorded identity is comparable.
 */
function parseFlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = json.nodes ?? {};
		const direct = nodes["nixpkgs"];
		if (typeof direct?.locked?.rev === "string" && direct.locked.rev.length > 0) {
			return direct.locked.rev;
		}
		for (const [, node] of Object.entries(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && typeof node.locked.rev === "string") {
				return node.locked.rev;
			}
		}
		return null;
	} catch {
		return null;
	}
}

/** Expected artifact files per required phase (relative to invocation root). */
export const SDT05_PHASE_ARTIFACT_FILES: Readonly<Record<Sdt05ComposedPhaseId, readonly string[]>> = {
	MODEL_VERIFY_AUDIT: [
		"summary.json",
		...SDT05_MODEL_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.verify.log`, `${spec.tag}.audit.log`]),
	],
	ORACLE_GENERATION: [
		"summary.json",
		...SDT05_ORACLE_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.log`, `${spec.tag}.rows.txt`]),
	],
	CORRESPONDENCE_WITNESS: ["witness-report.json", "witness.log", "summary.json"],
	ADVERSE: ["summary.json", ...SDT05_ADVERSE_EXPECTATIONS.map((spec) => `${spec.id}.log`)],
};

export const SDT05_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Sdt05ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 10,
	ORACLE_GENERATION: 3,
	CORRESPONDENCE_WITNESS: 1,
	ADVERSE: 9,
};

export const SDT05_ROSTER_PATHS: readonly string[] = SDT05_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path);

export interface Sdt05ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Sdt05ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
}

function failedParse(code: string, detail?: string): Sdt05ComposedParseResult {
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

export interface Sdt05ReceiptValidationOptions {
	readonly evidence: Sdt05ComposedEvidenceView;
	readonly provenance: Sdt05ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	/**
	 * ACT-CLINEMM-CQ-06-C3-C2 — the ACT-owned evidence root the recorded
	 * invocation root is confined to. Defaults to the HISTORICAL source-closure
	 * root so the original receipt keeps verifying under its historical
	 * qualifying source semantics; a fresh execution owner supplies ITS OWN root
	 * and the new root is never substituted into the historical receipt.
	 */
	readonly confinedEvidenceRoot?: string;
	/**
	 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the EXACT historical source-input roster
	 * this baseline was originally qualified over, resolved from the ACTUAL
	 * committed accepted-index selection's authorized historical read context.
	 *
	 * Present ONLY on an authorized historical committed READ of an already
	 * accepted baseline: the prior receipt then stays a valid historical
	 * qualification under its own exact prior closure instead of degrading into
	 * an incomplete-roster refusal when the current roster grows. It is NEVER
	 * receipt-supplied, NEVER derived from argv/env or a merely matching evidence
	 * root, and NEVER used for a fresh candidate preparation or a fresh
	 * post-acceptance validation — those always use the full CURRENT roster.
	 */
	readonly historicalRequiredInputPaths?: readonly string[];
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

function rowKey(row: string): string {
	return row.split("|")[1] ?? row;
}

export function parseSdt05ComposedReceipt(
	text: string,
	options: Sdt05ReceiptValidationOptions,
): Sdt05ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("SDT05_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("SDT05_RECEIPT_NOT_OBJECT");

	const reasons: Sdt05ReceiptReason[] = [];
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	let artifactCount = 0;

	// ---- 1. Identity / schema / subject / scope -----------------------------
	if (root.schema !== SDT05_COMPOSED_RECEIPT_SCHEMA) push("SDT05_SCHEMA_UNSUPPORTED", String(root.schema));
	if (root.schemaVersion !== SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("SDT05_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	if (root.act !== SDT05_COMPOSED_ACT_ID) push("SDT05_DEFINITION_ACT_MISMATCH", String(root.act));
	if (root.campaignDefinitionAct !== SDT05_COMPOSED_ACT_ID) {
		push("SDT05_CAMPAIGN_DEFINITION_ACT_MISMATCH", String(root.campaignDefinitionAct));
	}
	const expectedOwner = options.expectedExecutionOwnerAct ?? SDT05_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("SDT05_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) push("SDT05_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== SDT05_COMPOSED_SUBJECT_ID) push("SDT05_SUBJECT_ID_MISMATCH", String(subject?.id));
	if (subject === null || subject.scope !== SDT05_COMPOSED_SCOPE) push("SDT05_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	if (root.acceptedCurrentClaimed !== false) push("SDT05_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") push("SDT05_EVIDENCE_LABEL_UNEXPECTED", String(root.evidenceLabel));
	if (root.productionRuntimeDelta !== "NONE") push("SDT05_PRODUCTION_RUNTIME_DELTA", String(root.productionRuntimeDelta));

	// ---- 2. Invocation / bounded argv / confined invocation root -------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	let invocationStartedMs: number | null = null;
	if (invocation === null) push("SDT05_INVOCATION_MISSING");
	else {
		if (invocation.runner !== "tools/formal-verification/verification/sdt05.composed.campaign.ts") {
			push("SDT05_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		const startedAt = str(invocation.startedAt);
		invocationStartedMs = startedAt === null ? null : Date.parse(startedAt);
		if (invocationStartedMs === null || Number.isNaN(invocationStartedMs)) {
			push("SDT05_INVOCATION_STARTED_AT_INVALID");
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
			push("SDT05_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			if (
				rawOut.split("/").includes("..") ||
				!isConfinedRepoPath(options.confinedEvidenceRoot ?? SDT05_COMPOSED_EVIDENCE_ROOT, rawOut)
			) {
				push("SDT05_INVOCATION_ROOT_UNCONFINED", rawOut);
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
		push("SDT05_EXECUTION_SUBJECT_INVALID");
	}
	if (qs === null || qs.worktreeCleanBefore !== true || qs.worktreeCleanAfter !== true) {
		push("SDT05_WORKTREE_NOT_CLEAN");
	}
	if (qs !== null && Array.isArray(qs.unexpectedEntries) && qs.unexpectedEntries.length > 0) {
		push("SDT05_UNEXPECTED_WORKTREE_ENTRIES");
	}
	let executionCommit: string | null = head;
	let executionTree: string | null = tree;
	if (head !== null && COMMIT_RE.test(head)) {
		const resolvedTree = options.provenance.resolveTree(head);
		if (resolvedTree === null) {
			push("SDT05_EXECUTION_SUBJECT_UNRESOLVABLE", head);
			executionCommit = null;
			executionTree = null;
		} else if (tree !== null && resolvedTree !== tree) {
			push("SDT05_EXECUTION_TREE_MISMATCH", `${tree}!=${resolvedTree}`);
		}
	}
	if (options.expectedExecutionSubject != null) {
		if (head !== options.expectedExecutionSubject.commit || tree !== options.expectedExecutionSubject.tree) {
			push("SDT05_EXECUTION_SUBJECT_MISMATCH", `${String(head)}/${String(tree)}`);
		}
	}

	// ---- 4. Toolchain / pinned environment identity --------------------------
	const tc = asObj(root.toolchain);
	const tool = (name: string) => (tc !== null ? asObj(tc[name]) : null);
	const dafny = tool("dafny");
	const z3 = tool("z3");
	const node = tool("node");
	const bun = tool("bun");
	const python3 = tool("python3");
	const dafnyVersion = dafny !== null ? str(dafny.version) : null;
	const z3Version = z3 !== null ? str(z3.version) : null;
	const nodeVersion = node !== null ? str(node.version) : null;
	const bunVersion = bun !== null ? str(bun.version) : null;
	const pythonVersion = python3 !== null ? str(python3.version) : null;
	const bunRuntimeVersion = tc !== null ? str(tc.bunRuntimeVersion) : null;
	const flakeLockSha = tc !== null ? tc.flakeLockSha256 : null;
	if (dafnyVersion !== "4.11.0") push("SDT05_TOOLCHAIN_DAFNY", String(dafnyVersion));
	if (z3Version === null || !/4\.16\.0/.test(z3Version)) push("SDT05_TOOLCHAIN_SOLVER", String(z3Version));
	if (nodeVersion !== "v22.22.3") push("SDT05_TOOLCHAIN_NODE", String(nodeVersion));
	if (bunVersion !== "1.4.4") push("SDT05_TOOLCHAIN_BUN", String(bunVersion));
	if (pythonVersion === null || !/Python 3\./.test(pythonVersion)) push("SDT05_TOOLCHAIN_PYTHON", String(pythonVersion));
	if (bunRuntimeVersion !== "1.4.4") push("SDT05_TOOLCHAIN_BUN_RUNTIME", String(bunRuntimeVersion));
	for (const [name, entry] of [["dafny", dafny], ["z3", z3]] as const) {
		const real = entry !== null ? str(entry.realPath) : null;
		if (real === null || !real.startsWith("/nix/store/")) push("SDT05_TOOLCHAIN_NOT_PINNED_ENV", name);
	}
	if (!isSha(flakeLockSha)) push("SDT05_TOOLCHAIN_FLAKE_LOCK_MISSING");
	else if (flakeLockSha !== PINNED_FLAKE_LOCK_SHA256) push("SDT05_TOOLCHAIN_FLAKE_LOCK_MISMATCH", flakeLockSha);
	if (dafnyVersion !== null) recordedTools.dafny = dafnyVersion;
	if (z3Version !== null) {
		// ACT-CLINEMM-CQ-06-C3-C2 — record the effective SOLVER IDENTITY in the
		// shape the incumbent status authority reads (normalized version + kind,
		// the historical path is informational only). The raw recorded value is
		// conserved under `z3`. No check is weakened: the receipt's z3 identity
		// was already validated above; this only stops the identity hiding from
		// the toolchain completeness observation.
		recordedTools.z3 = z3Version;
		const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
		if (v !== null) recordedTools.solver_version = v[1]!;
		recordedTools.solver_kind = "z3";
		if (typeof z3?.path === "string") recordedTools.z3_path = z3.path;
	}
	if (nodeVersion !== null) recordedTools.node = nodeVersion;
	if (bunVersion !== null) recordedTools.bun = bunVersion;
	recordedPinnedEnv.flake_lock_sha256 = typeof flakeLockSha === "string" ? flakeLockSha : "";
	if (executionCommit !== null) {
		const lockSha = options.provenance.readBlobSha256(executionCommit, "tools/formal-verification/flake.lock");
		if (lockSha === null) push("SDT05_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else if (lockSha !== flakeLockSha) push("SDT05_EXECUTION_FLAKE_LOCK_DIGEST_MISMATCH", lockSha);
		// ACT-CLINEMM-CQ-06-C3-C2 — derive the pinned-environment identity (the
		// flake.lock nixpkgs rev) from the EXECUTION subject's flake.lock blob
		// through independent Git-object resolution, never from a mutable view.
		const lockText = options.provenance.readBlobText(executionCommit, "tools/formal-verification/flake.lock");
		if (lockText === null) push("SDT05_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else {
			const rev = parseFlakeLockNixpkgsRev(lockText);
			if (rev === null) push("SDT05_EXECUTION_NIXPKGS_REV_ABSENT");
			else recordedPinnedEnv.nixpkgs_rev = rev;
		}
	}

	// ---- 5. Source-input closure before/after -------------------------------
	const src = asObj(root.sourceInputs);
	const srcBefore = src !== null && Array.isArray(src.before) ? (src.before as Json[]) : null;
	const srcAfter = src !== null && Array.isArray(src.after) ? (src.after as Json[]) : null;
	const srcDrift = src !== null && Array.isArray(src.drift) ? (src.drift as unknown[]) : null;
	const srcFailures = src !== null && Array.isArray(src.failures) ? (src.failures as unknown[]) : null;
	if (srcBefore === null || srcAfter === null) push("SDT05_SOURCE_INPUTS_ABSENT");
	if (srcDrift === null || srcDrift.length > 0) push("SDT05_SOURCE_DRIFT_NONEMPTY");
	if (srcFailures === null || srcFailures.length > 0) push("SDT05_SOURCE_FAILURES_NONEMPTY");
	const fpBefore = src !== null ? str(src.closureFingerprintBefore) : null;
	const fpAfter = src !== null ? str(src.closureFingerprintAfter) : null;
	if (fpBefore === null || fpAfter === null || fpBefore !== fpAfter) {
		push("SDT05_SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}
	if (srcBefore !== null && srcAfter !== null) {
		const recomputed = closureFingerprintOf(srcBefore);
		if (recomputed === null || recomputed !== fpBefore) push("SDT05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		const beforeMap = new Map<string, string>();
		for (const entry of srcBefore) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("SDT05_SOURCE_INPUT_MALFORMED");
				continue;
			}
			if (beforeMap.has(p)) push("SDT05_SOURCE_INPUT_DUPLICATE", p);
			beforeMap.set(p, entry.sha256 as string);
			recordedInputs[p] = entry.sha256 as string;
		}
		const afterMap = new Map<string, string>();
		for (const entry of srcAfter) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("SDT05_SOURCE_INPUT_MALFORMED_AFTER");
				continue;
			}
			if (afterMap.has(p)) push("SDT05_SOURCE_INPUT_DUPLICATE_AFTER", p);
			afterMap.set(p, entry.sha256 as string);
		}
		for (const [p, sha] of beforeMap) if (afterMap.get(p) !== sha) push("SDT05_SOURCE_BEFORE_AFTER_DIVERGENCE", p);
		for (const p of afterMap.keys()) if (!beforeMap.has(p)) push("SDT05_SOURCE_AFTER_EXTRA", p);
		// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the roster this baseline is validated
		// against is the FULL CURRENT canonical roster, EXCEPT on an authorized
		// historical committed read where the exact prior roster is supplied by
		// the trusted accepted read context. Both facts stay separate: the prior
		// qualification must be complete over ITS OWN closure, while current
		// applicability is decided elsewhere over the full current roster.
		const rosterSet = new Set(options.historicalRequiredInputPaths ?? SDT05_ROSTER_PATHS);
		for (const p of rosterSet) if (!beforeMap.has(p)) push("SDT05_SOURCE_ROSTER_ENTRY_MISSING", p);
		for (const p of beforeMap.keys()) if (!rosterSet.has(p)) push("SDT05_SOURCE_UNRECORDED_EXTRA", p);
		if (executionCommit !== null) {
			for (const [p, sha] of beforeMap) {
				const blobSha = options.provenance.readBlobSha256(executionCommit, p);
				if (blobSha === null) push("SDT05_SOURCE_BLOB_UNRESOLVABLE_AT_SUBJECT", p);
				else if (blobSha !== sha) push("SDT05_SOURCE_BLOB_DIGEST_MISMATCH", p);
			}
		}
	}

	// ---- 6. Frozen custody ---------------------------------------------------
	const custody = Array.isArray(root.frozenCustody) ? (root.frozenCustody as Json[]) : null;
	if (custody === null || custody.length === 0) push("SDT05_FROZEN_CUSTODY_ABSENT");
	else {
		for (const report of custody) {
			const rootPath = str(report.root);
			const failures = Array.isArray(report.failures) ? (report.failures as unknown[]) : null;
			if (rootPath === null || failures === null || failures.length > 0) {
				push("SDT05_FROZEN_CUSTODY_FAILURE", String(rootPath));
			}
		}
	}

	// ---- 7. Required phases + independently DERIVED final verdict -----------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	if (phasesRaw === null) push("SDT05_PHASES_ABSENT");
	else {
		let aggregationStatus: "PASS" | "FAIL" = "FAIL";
		try {
			const aggregation = aggregateComposedQualification(phasesRaw as unknown as Sdt05PhaseResult[]);
			aggregationStatus = aggregation.status;
			for (const r of aggregation.reasons) push("SDT05_AGGREGATION", r);
		} catch {
			push("SDT05_PHASES_MALFORMED");
		}
		if (aggregationStatus !== "PASS") push("SDT05_DERIVED_AGGREGATION_NOT_PASS");
		for (const phaseId of SDT05_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			if (phase.executionCount !== SDT05_EXPECTED_EXECUTION_COUNTS[phaseId]) {
				push("SDT05_PHASE_EXECUTION_COUNT", `${phaseId}:${String(phase.executionCount)}`);
			}
			const commands = Array.isArray(phase.commands) ? (phase.commands as Json[]) : [];
			if (commands.length !== SDT05_EXPECTED_EXECUTION_COUNTS[phaseId]) {
				push("SDT05_PHASE_COMMAND_COUNT", `${phaseId}:${commands.length}`);
			}
			const expectedExit = SDT05_PHASE_EXPECTED_EXIT[phaseId];
			for (const command of commands) {
				if (command.exit !== expectedExit) push("SDT05_PHASE_COMMAND_EXIT", `${phaseId}:${String(command.exit)}`);
			}
			if (!Array.isArray(phase.artifacts)) push("SDT05_PHASE_ARTIFACTS_ABSENT", phaseId);
		}
	}
	const finalQ = asObj(root.finalComposedQualification);
	if (finalQ === null) push("SDT05_FINAL_VERDICT_ABSENT");
	else {
		if (finalQ.phaseId !== SDT05_FINAL_PHASE_ID) push("SDT05_FINAL_PHASE_ID");
		if (finalQ.status !== "PASS") push("SDT05_FINAL_STATUS_NOT_PASS");
		if (finalQ.suppliedByUser !== false) push("SDT05_FINAL_SUPPLIED_BY_USER");
		const derived = Array.isArray(finalQ.derivedFrom) ? (finalQ.derivedFrom as unknown[]) : [];
		if (!sameStringArray(derived, SDT05_COMPOSED_PHASE_ROSTER)) push("SDT05_FINAL_DERIVED_FROM");
		const req = Array.isArray(finalQ.requiredPhases) ? (finalQ.requiredPhases as unknown[]) : [];
		if (!sameStringArray(req, SDT05_COMPOSED_PHASE_ROSTER)) push("SDT05_FINAL_REQUIRED_PHASES");
		const included = Array.isArray(finalQ.includedPhases) ? (finalQ.includedPhases as unknown[]) : [];
		const incSet = new Set(included.map(String));
		for (const id of SDT05_COMPOSED_PHASE_ROSTER) if (!incSet.has(id)) push("SDT05_FINAL_INCLUDED_PHASE_MISSING", id);
		const fr = Array.isArray(finalQ.reasons) ? (finalQ.reasons as unknown[]) : [];
		if (fr.length > 0) push("SDT05_FINAL_REASONS_NONEMPTY");
	}
	if (root.verdict !== "COMPOSED_PASS") push("SDT05_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	const pf = Array.isArray(root.preflightFailures) ? (root.preflightFailures as unknown[]) : null;
	if (pf === null || pf.length > 0) push("SDT05_PREFLIGHT_FAILURES_NONEMPTY");

	// ---- 8. Artifact population, bytes, confinement & independent semantics --
	if (phasesRaw !== null && invocationRoot !== null) {
		const globalPaths = new Set<string>();
		for (const phaseId of SDT05_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const phasePrefix = `${invocationRoot}/phases/${phaseId}/`;
			const expectedPaths = new Set(SDT05_PHASE_ARTIFACT_FILES[phaseId].map((f) => `${phasePrefix}${f}`));
			const seen = new Map<string, string>();
			for (const raw of artifacts) {
				const a = asObj(raw);
				const p = a !== null ? str(a.path) : null;
				const sha = a !== null ? a.sha256 : null;
				if (a === null || p === null || !isSha(sha)) {
					push("SDT05_ARTIFACT_MALFORMED", phaseId);
					continue;
				}
				if (!isConfinedRepoPath(invocationRoot, p) || p.split("/").includes("..")) {
					push("SDT05_ARTIFACT_UNCONFINED", p);
					continue;
				}
				if (!expectedPaths.has(p)) push("SDT05_ARTIFACT_UNEXPECTED", p);
				if (seen.has(p) || globalPaths.has(p)) push("SDT05_ARTIFACT_DUPLICATE_PATH", p);
				seen.set(p, sha as string);
				globalPaths.add(p);
				const observedSha = options.evidence.sha256(p);
				if (observedSha === null) push("SDT05_ARTIFACT_UNREADABLE", p);
				else if (observedSha !== sha) push("SDT05_ARTIFACT_DIGEST_MISMATCH", p);
				artifactCount += 1;
			}
			for (const want of expectedPaths) if (!seen.has(want)) push("SDT05_ARTIFACT_MISSING", want);
			const read = (fileName: string): string | null => {
				const p = `${phasePrefix}${fileName}`;
				if (!seen.has(p)) return null;
				return options.evidence.readText(p);
			};
			reparsePhaseArtifacts(phaseId, read, executionCommit, options, invocationStartedMs, push);
		}
	} else if (phasesRaw !== null) {
		push("SDT05_ARTIFACT_ROOT_UNCONFINED");
	}

	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		executionCommit: reasons.length === 0 ? executionCommit : null,
		executionTree: reasons.length === 0 ? executionTree : null,
		invocationRoot,
		artifactCount,
		executionOwnerAct,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
	};
}

/** Independently re-derive each phase's semantics from the ACTUAL bytes. */
function reparsePhaseArtifacts(
	phaseId: Sdt05ComposedPhaseId,
	read: (fileName: string) => string | null,
	executionCommit: string | null,
	options: Sdt05ReceiptValidationOptions,
	invocationStartedMs: number | null,
	push: (code: string, detail?: string) => void,
): void {
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		for (const spec of SDT05_MODEL_EXPECTATIONS) {
			const verifyLog = read(`${spec.tag}.verify.log`);
			const auditLog = read(`${spec.tag}.audit.log`);
			if (verifyLog === null) {
				push("SDT05_ARTIFACT_VERIFY_LOG_UNREADABLE", spec.tag);
				continue;
			}
			const summary = parseDafnyVerifySummary(verifyLog);
			if (summary === null) push("SDT05_VERIFY_SUMMARY_ABSENT", spec.tag);
			else {
				if (summary.verified !== spec.verified) push("SDT05_VERIFY_COUNT_MISMATCH", `${spec.tag}:${summary.verified}`);
				if (summary.errors !== 0) push("SDT05_VERIFY_ERRORS", spec.tag);
				if (summary.timeouts !== 0) push("SDT05_VERIFY_TIMEOUTS", spec.tag);
			}
			if (auditLog === null) {
				push("SDT05_ARTIFACT_AUDIT_LOG_UNREADABLE", spec.tag);
				continue;
			}
			const findings = parseDafnyAuditFindings(auditLog);
			if (findings === null) push("SDT05_AUDIT_SUMMARY_ABSENT", spec.tag);
			else if (findings !== 0) push("SDT05_AUDIT_FINDINGS_PRESENT", `${spec.tag}:${findings}`);
		}
		return;
	}
	if (phaseId === "ORACLE_GENERATION") {
		for (const spec of SDT05_ORACLE_EXPECTATIONS) {
			const rowsText = read(`${spec.tag}.rows.txt`);
			if (rowsText === null) {
				push("SDT05_ARTIFACT_ORACLE_ROWS_UNREADABLE", spec.tag);
				continue;
			}
			const emitted = rowsText
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.startsWith(spec.rowPrefix));
			if (emitted.length !== spec.rowCount) push("SDT05_ORACLE_ROW_COUNT_MISMATCH", `${spec.tag}:${emitted.length}`);
			const fixtureText =
				executionCommit === null ? null : options.provenance.readBlobText(executionCommit, spec.fixtureRel);
			if (fixtureText === null) {
				push("SDT05_ORACLE_FIXTURE_UNRESOLVABLE", spec.tag);
				continue;
			}
			const fixtureRows = fixtureText
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.startsWith(spec.rowPrefix));
			if (fixtureRows.length !== spec.rowCount) {
				push("SDT05_ORACLE_FIXTURE_COUNT_MISMATCH", `${spec.tag}:${fixtureRows.length}`);
			}
			const emittedMap = new Map(emitted.map((row) => [rowKey(row), row] as const));
			const fixtureMap = new Map(fixtureRows.map((row) => [rowKey(row), row] as const));
			if (emittedMap.size !== emitted.length) push("SDT05_ORACLE_DUPLICATE_ROWS", spec.tag);
			for (const [key, row] of fixtureMap) {
				const got = emittedMap.get(key);
				if (got === undefined) push("SDT05_ORACLE_ROW_MISSING", `${spec.tag}:${key}`);
				else if (got !== row) push("SDT05_ORACLE_ROW_MISMATCH", `${spec.tag}:${key}`);
			}
			for (const key of emittedMap.keys()) {
				if (!fixtureMap.has(key)) push("SDT05_ORACLE_ROW_EXTRA", `${spec.tag}:${key}`);
			}
		}
		return;
	}
	if (phaseId === "CORRESPONDENCE_WITNESS") {
		const reportText = read("witness-report.json");
		if (reportText === null) {
			push("SDT05_ARTIFACT_WITNESS_REPORT_UNREADABLE");
			return;
		}
		let report: Json | null = null;
		try {
			report = asObj(JSON.parse(reportText));
		} catch {
			push("SDT05_ARTIFACT_WITNESS_REPORT_MALFORMED");
			return;
		}
		if (report === null) {
			push("SDT05_ARTIFACT_WITNESS_REPORT_NOT_OBJECT");
			return;
		}
		if (report.success !== true) push("SDT05_WITNESS_SUCCESS_NOT_TRUE");
		if (report.numFailedTests !== 0) push("SDT05_WITNESS_FAILED_TESTS");
		if (report.numPendingTests !== 0) push("SDT05_WITNESS_PENDING_TESTS");
		if (report.numTodoTests !== 0) push("SDT05_WITNESS_TODO_TESTS");
		if (report.numTotalTests !== SDT05_WITNESS_TOTAL) push("SDT05_WITNESS_TOTAL_TESTS", String(report.numTotalTests));
		if (report.numPassedTests !== SDT05_WITNESS_TOTAL) push("SDT05_WITNESS_PASSED_TESTS", String(report.numPassedTests));
		if (typeof report.startTime !== "number" || invocationStartedMs === null || report.startTime < invocationStartedMs - 5_000) {
			push("SDT05_WITNESS_REPORT_NOT_FRESH", String(report.startTime));
		}
		const testResults = Array.isArray(report.testResults) ? (report.testResults as Json[]) : [];
		const matched = new Set<string>();
		for (const entry of testResults) {
			const name = typeof entry.name === "string" ? entry.name : "";
			const rel = SDT05_WITNESS_FILES.find((candidate) => name.endsWith(`/${candidate}`));
			if (rel === undefined) {
				push("SDT05_WITNESS_FOREIGN_REPORT_FILE", name);
				continue;
			}
			if (matched.has(rel)) {
				push("SDT05_WITNESS_DUPLICATE_REPORT_FILE", rel);
				continue;
			}
			matched.add(rel);
			const expectedTitles = SDT05_WITNESS_FILE_TITLES[rel] ?? [];
			const assertions = Array.isArray(entry.assertionResults) ? (entry.assertionResults as Json[]) : [];
			for (const assertion of assertions) {
				if (assertion.status !== "passed") push("SDT05_WITNESS_TEST_NOT_PASSED", `${rel}:${String(assertion.title)}`);
			}
			for (const title of expectedTitles) {
				const found = assertions.find((assertion) => assertion.title === title);
				if (found === undefined || found.status !== "passed") push("SDT05_WITNESS_NAMED_TEST_MISSING", `${rel}:${title}`);
			}
			for (const assertion of assertions) {
				const title = typeof assertion.title === "string" ? assertion.title : "";
				if (!expectedTitles.includes(title)) push("SDT05_WITNESS_NAMED_TEST_UNEXPECTED", `${rel}:${title}`);
			}
			if (assertions.length !== expectedTitles.length) {
				push("SDT05_WITNESS_ASSERTION_COUNT", `${rel}:${assertions.length}`);
			}
		}
		for (const rel of SDT05_WITNESS_FILES) {
			if (!matched.has(rel)) push("SDT05_WITNESS_EXPECTED_FILE_ABSENT", rel);
		}
		return;
	}
	if (phaseId === "ADVERSE") {
		for (const spec of SDT05_ADVERSE_EXPECTATIONS) {
			const log = read(`${spec.id}.log`);
			if (log === null) {
				push("SDT05_ARTIFACT_ADVERSE_LOG_UNREADABLE", spec.id);
				continue;
			}
			if (!log.includes(`CORRESPONDENCE_MISMATCH_DETECTED ${spec.tag} `)) {
				push("SDT05_ADVERSE_MISMATCH_MARKER_ABSENT", spec.id);
			}
			if (!log.includes(spec.oracleMarker)) push("SDT05_ADVERSE_ORACLE_MARKER_ABSENT", spec.id);
			if (!log.includes(spec.mutantMarker)) push("SDT05_ADVERSE_MUTANT_MARKER_ABSENT", spec.id);
			if (log.includes("NEGATIVE_CONTROL_NOT_DISCRIMINATING")) push("SDT05_ADVERSE_NOT_DISCRIMINATING", spec.id);
			if (/mutation anchor matched/.test(log)) push("SDT05_ADVERSE_ANCHOR_ERROR", spec.id);
			if (/Bun v\d/.test(log)) push("SDT05_ADVERSE_UNEXPECTED_EXCEPTION", spec.id);
		}
	}
}
