/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
 * — typed TL01 composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the TL01 composed campaign
 * receipt (schema `TWL_TL01_COMPOSED_QUALIFICATION_RECEIPT`, v1.0.0). It
 * derives PASS from the receipt's own recorded structure, the immutable Git
 * execution subject and the ACTUAL artifact bytes: it re-parses the evidence
 * (dafny verify logs, audit log, mutant log, emitted oracle rows, the real
 * producer row stream, the correspondence receipt, the vitest logs) instead of
 * trusting any top-level verdict.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index and never
 * asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	aggregateTwlTl01Qualification,
	parseTwlTl01AuditLog,
	parseTwlTl01VerifySummary,
	parseTwlTl01VitestSummary,
	TWL_TL01_COMPOSED_ACT_ID,
	TWL_TL01_COMPOSED_EVIDENCE_ROOT,
	TWL_TL01_COMPOSED_PHASE_ROSTER,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TWL_TL01_COMPOSED_SCOPE,
	TWL_TL01_COMPOSED_SOURCE_INPUTS,
	TWL_TL01_COMPOSED_SUBJECT_ID,
	TWL_TL01_EXECUTION_OWNER_ACT_ID,
	TWL_TL01_EXPECTED_EXECUTION_COUNTS,
	TWL_TL01_FINAL_PHASE_ID,
	TWL_TL01_PHASE_ARTIFACT_FILES,
	TWL_TL01_PHASE_EXPECTED_EXIT,
	type TwlTl01ComposedPhaseId,
	type TwlTl01PhaseResult,
} from "../verification/twl-tl01.composed.campaign.ts";

export const TWL_TL01_COMPOSED_BINDING_KIND =
	"twl-tl01-composed-proof-receipt" as const;

export interface TwlTl01ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Candidate/committed evidence view confined to the invocation root. */
export interface TwlTl01ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface TwlTl01ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const PINNED_FLAKE_LOCK_SHA256 =
	"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null =>
	typeof v === "string" && v.length > 0 ? v : null;
const isSha = (v: unknown): v is string =>
	typeof v === "string" && SHA256_RE.test(v);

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

export interface TwlTl01ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly TwlTl01ReceiptReason[];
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

function failedParse(
	code: string,
	detail?: string,
): TwlTl01ComposedParseResult {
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

export function isConfinedTwlTl01RepoPath(
	root: string,
	child: string,
): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

export interface TwlTl01ReceiptValidationOptions {
	readonly evidence: TwlTl01ComposedEvidenceView;
	readonly provenance: TwlTl01ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: {
		readonly commit: string;
		readonly tree: string;
	} | null;
	/** Exact ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot?: string;
	/** Authorized historical roster (already-accepted baselines only). */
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

export function parseTwlTl01ComposedReceipt(
	text: string,
	options: TwlTl01ReceiptValidationOptions,
): TwlTl01ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("TWL_TL01_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("TWL_TL01_RECEIPT_NOT_OBJECT");

	const reasons: TwlTl01ReceiptReason[] = [];
	const push = (code: string, detail?: string) =>
		reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	let artifactCount = 0;

	// ---- 1. Identity / schema / subject / scope -----------------------------
	if (root.schema !== TWL_TL01_COMPOSED_RECEIPT_SCHEMA) {
		push("TWL_TL01_SCHEMA_UNSUPPORTED", String(root.schema));
	}
	if (root.schemaVersion !== TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("TWL_TL01_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	if (root.act !== TWL_TL01_COMPOSED_ACT_ID)
		push("TWL_TL01_DEFINITION_ACT_MISMATCH", String(root.act));
	if (root.campaignDefinitionAct !== TWL_TL01_COMPOSED_ACT_ID) {
		push(
			"TWL_TL01_CAMPAIGN_DEFINITION_ACT_MISMATCH",
			String(root.campaignDefinitionAct),
		);
	}
	const expectedOwner =
		options.expectedExecutionOwnerAct ?? TWL_TL01_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("TWL_TL01_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) {
		push("TWL_TL01_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	}
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== TWL_TL01_COMPOSED_SUBJECT_ID) {
		push("TWL_TL01_SUBJECT_ID_MISMATCH", String(subject?.id));
	}
	if (subject === null || subject.scope !== TWL_TL01_COMPOSED_SCOPE) {
		push("TWL_TL01_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	}
	if (root.acceptedCurrentClaimed !== false)
		push("TWL_TL01_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") {
		push("TWL_TL01_EVIDENCE_LABEL_UNEXPECTED", String(root.evidenceLabel));
	}
	if (root.productionRuntimeDelta !== "NONE") {
		push(
			"TWL_TL01_PRODUCTION_RUNTIME_DELTA",
			String(root.productionRuntimeDelta),
		);
	}

	// ---- 2. Invocation / bounded argv / confined invocation root -------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	let invocationStartedMs: number | null = null;
	if (invocation === null) push("TWL_TL01_INVOCATION_MISSING");
	else {
		if (
			invocation.runner !==
			"tools/formal-verification/verification/twl-tl01.composed.campaign.ts"
		) {
			push("TWL_TL01_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		const startedAt = str(invocation.startedAt);
		invocationStartedMs = startedAt === null ? null : Date.parse(startedAt);
		if (invocationStartedMs === null || Number.isNaN(invocationStartedMs)) {
			push("TWL_TL01_INVOCATION_STARTED_AT_INVALID");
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
			push("TWL_TL01_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			const confinedRoot =
				options.confinedEvidenceRoot ?? TWL_TL01_COMPOSED_EVIDENCE_ROOT;
			if (
				rawOut.split("/").includes("..") ||
				!isConfinedTwlTl01RepoPath(confinedRoot, rawOut)
			) {
				push("TWL_TL01_INVOCATION_ROOT_UNCONFINED", rawOut);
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
		push("TWL_TL01_EXECUTION_SUBJECT_INVALID");
	}
	if (
		qs === null ||
		qs.worktreeCleanBefore !== true ||
		qs.worktreeCleanAfter !== true
	) {
		push("TWL_TL01_WORKTREE_NOT_CLEAN");
	}
	if (
		qs !== null &&
		Array.isArray(qs.unexpectedEntries) &&
		qs.unexpectedEntries.length > 0
	) {
		push("TWL_TL01_UNEXPECTED_WORKTREE_ENTRIES");
	}
	let executionCommit: string | null = head;
	let executionTree: string | null = tree;
	if (head !== null && COMMIT_RE.test(head)) {
		const resolvedTree = options.provenance.resolveTree(head);
		if (resolvedTree === null) {
			push("TWL_TL01_EXECUTION_SUBJECT_UNRESOLVABLE", head);
			executionCommit = null;
			executionTree = null;
		} else if (tree !== null && resolvedTree !== tree) {
			push("TWL_TL01_EXECUTION_TREE_MISMATCH", `${tree}!=${resolvedTree}`);
		}
	}
	if (options.expectedExecutionSubject != null) {
		if (
			head !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree
		) {
			push(
				"TWL_TL01_EXECUTION_SUBJECT_MISMATCH",
				`${String(head)}/${String(tree)}`,
			);
		}
	}
	// ---- 4. Toolchain / pinned environment identity --------------------------
	const tc = asObj(root.toolchain);
	const tool = (name: string) => (tc !== null ? asObj(tc[name]) : null);
	const dafny = tool("dafny");
	const z3 = tool("z3");
	const node = tool("node");
	const bun = tool("bun");
	const dafnyVersion = dafny !== null ? str(dafny.version) : null;
	const z3Version = z3 !== null ? str(z3.version) : null;
	const nodeVersion = node !== null ? str(node.version) : null;
	const bunVersion = bun !== null ? str(bun.version) : null;
	const bunRuntimeVersion = tc !== null ? str(tc.bunRuntimeVersion) : null;
	const flakeLockSha = tc !== null ? tc.flakeLockSha256 : null;
	if (dafnyVersion !== "4.11.0")
		push("TWL_TL01_TOOLCHAIN_DAFNY", String(dafnyVersion));
	if (z3Version === null || !/4\.16\.0/.test(z3Version))
		push("TWL_TL01_TOOLCHAIN_SOLVER", String(z3Version));
	if (nodeVersion !== "v22.22.3")
		push("TWL_TL01_TOOLCHAIN_NODE", String(nodeVersion));
	if (bunVersion === null) push("TWL_TL01_TOOLCHAIN_BUN", String(bunVersion));
	else if (bunRuntimeVersion !== null && bunRuntimeVersion !== bunVersion) {
		push("TWL_TL01_TOOLCHAIN_BUN_RUNTIME", String(bunRuntimeVersion));
	}
	for (const [name, entry] of [
		["dafny", dafny],
		["z3", z3],
	] as const) {
		const real = entry !== null ? str(entry.realPath) : null;
		if (real === null || !real.startsWith("/nix/store/"))
			push("TWL_TL01_TOOLCHAIN_NOT_PINNED_ENV", name);
	}
	if (!isSha(flakeLockSha)) push("TWL_TL01_TOOLCHAIN_FLAKE_LOCK_MISSING");
	else if (flakeLockSha !== PINNED_FLAKE_LOCK_SHA256) {
		push("TWL_TL01_TOOLCHAIN_FLAKE_LOCK_MISMATCH", flakeLockSha);
	}
	if (dafnyVersion !== null) recordedTools.dafny = dafnyVersion;
	if (z3Version !== null) {
		recordedTools.z3 = z3Version;
		const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
		if (v !== null) recordedTools.solver_version = v[1]!;
		recordedTools.solver_kind = "z3";
		if (typeof z3?.path === "string") recordedTools.z3_path = z3.path;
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
		if (lockSha === null) push("TWL_TL01_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else if (lockSha !== flakeLockSha)
			push("TWL_TL01_EXECUTION_FLAKE_LOCK_DIGEST_MISMATCH", lockSha);
		const lockText = options.provenance.readBlobText(
			executionCommit,
			"tools/formal-verification/flake.lock",
		);
		if (lockText === null) push("TWL_TL01_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		else {
			const rev = parseFlakeLockNixpkgsRev(lockText);
			if (rev === null) push("TWL_TL01_EXECUTION_NIXPKGS_REV_ABSENT");
			else recordedPinnedEnv.nixpkgs_rev = rev;
		}
	}

	// ---- 5. Source-input closure before/after -------------------------------
	const src = asObj(root.sourceInputs);
	const srcBefore =
		src !== null && Array.isArray(src.before) ? (src.before as Json[]) : null;
	const srcAfter =
		src !== null && Array.isArray(src.after) ? (src.after as Json[]) : null;
	const srcDrift =
		src !== null && Array.isArray(src.drift) ? (src.drift as unknown[]) : null;
	const srcFailures =
		src !== null && Array.isArray(src.failures)
			? (src.failures as unknown[])
			: null;
	if (srcBefore === null || srcAfter === null)
		push("TWL_TL01_SOURCE_INPUTS_ABSENT");
	if (srcDrift === null || srcDrift.length > 0)
		push("TWL_TL01_SOURCE_DRIFT_NONEMPTY");
	if (srcFailures === null || srcFailures.length > 0)
		push("TWL_TL01_SOURCE_FAILURES_NONEMPTY");
	const fpBefore = src !== null ? str(src.closureFingerprintBefore) : null;
	const fpAfter = src !== null ? str(src.closureFingerprintAfter) : null;
	if (fpBefore === null || fpAfter === null || fpBefore !== fpAfter) {
		push("TWL_TL01_SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}
	if (srcBefore !== null && srcAfter !== null) {
		const recomputed = closureFingerprintOf(srcBefore);
		if (recomputed === null || recomputed !== fpBefore) {
			push("TWL_TL01_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		}
		const beforeMap = new Map<string, string>();
		for (const entry of srcBefore) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("TWL_TL01_SOURCE_INPUT_MALFORMED");
				continue;
			}
			if (beforeMap.has(p)) push("TWL_TL01_SOURCE_INPUT_DUPLICATE", p);
			beforeMap.set(p, entry.sha256 as string);
			recordedInputs[p] = entry.sha256 as string;
		}
		const afterMap = new Map<string, string>();
		for (const entry of srcAfter) {
			const p = str(entry.path);
			if (p === null || !isSha(entry.sha256)) {
				push("TWL_TL01_SOURCE_INPUT_MALFORMED_AFTER");
				continue;
			}
			if (afterMap.has(p)) push("TWL_TL01_SOURCE_INPUT_DUPLICATE_AFTER", p);
			afterMap.set(p, entry.sha256 as string);
		}
		for (const [p, sha] of beforeMap) {
			if (afterMap.get(p) !== sha)
				push("TWL_TL01_SOURCE_BEFORE_AFTER_DIVERGENCE", p);
		}
		for (const p of afterMap.keys())
			if (!beforeMap.has(p)) push("TWL_TL01_SOURCE_AFTER_EXTRA", p);
		const rosterSet = new Set(
			options.historicalRequiredInputPaths ??
				TWL_TL01_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		);
		for (const p of rosterSet)
			if (!beforeMap.has(p)) push("TWL_TL01_SOURCE_ROSTER_ENTRY_MISSING", p);
		for (const p of beforeMap.keys())
			if (!rosterSet.has(p)) push("TWL_TL01_SOURCE_UNRECORDED_EXTRA", p);
		if (executionCommit !== null) {
			for (const [p, sha] of beforeMap) {
				const blobSha = options.provenance.readBlobSha256(executionCommit, p);
				if (blobSha === null)
					push("TWL_TL01_SOURCE_BLOB_UNRESOLVABLE_AT_SUBJECT", p);
				else if (blobSha !== sha)
					push("TWL_TL01_SOURCE_BLOB_DIGEST_MISMATCH", p);
			}
		}
	}

	// ---- 6. Required phases + independently DERIVED final verdict -----------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	if (phasesRaw === null) push("TWL_TL01_PHASES_ABSENT");
	else {
		let aggregationStatus: "PASS" | "FAIL" = "FAIL";
		try {
			const aggregation = aggregateTwlTl01Qualification(
				phasesRaw as unknown as TwlTl01PhaseResult[],
			);
			aggregationStatus = aggregation.status;
			for (const r of aggregation.reasons) push("TWL_TL01_AGGREGATION", r);
		} catch {
			push("TWL_TL01_PHASES_MALFORMED");
		}
		if (aggregationStatus !== "PASS")
			push("TWL_TL01_DERIVED_AGGREGATION_NOT_PASS");
		for (const phaseId of TWL_TL01_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			if (
				phase.executionCount !== TWL_TL01_EXPECTED_EXECUTION_COUNTS[phaseId]
			) {
				push(
					"TWL_TL01_PHASE_EXECUTION_COUNT",
					`${phaseId}:${String(phase.executionCount)}`,
				);
			}
			const commands = Array.isArray(phase.commands)
				? (phase.commands as Json[])
				: [];
			if (commands.length !== TWL_TL01_EXPECTED_EXECUTION_COUNTS[phaseId]) {
				push("TWL_TL01_PHASE_COMMAND_COUNT", `${phaseId}:${commands.length}`);
			}
			const expectedExit = TWL_TL01_PHASE_EXPECTED_EXIT[phaseId];
			for (const command of commands) {
				if (command.exit !== expectedExit) {
					push(
						"TWL_TL01_PHASE_COMMAND_EXIT",
						`${phaseId}:${String(command.exit)}`,
					);
				}
			}
			if (!Array.isArray(phase.artifacts))
				push("TWL_TL01_PHASE_ARTIFACTS_ABSENT", phaseId);
		}
	}
	const finalQ = asObj(root.finalComposedQualification);
	if (finalQ === null) push("TWL_TL01_FINAL_VERDICT_ABSENT");
	else {
		if (finalQ.phaseId !== TWL_TL01_FINAL_PHASE_ID)
			push("TWL_TL01_FINAL_PHASE_ID");
		if (finalQ.status !== "PASS") push("TWL_TL01_FINAL_STATUS_NOT_PASS");
		if (finalQ.suppliedByUser !== false)
			push("TWL_TL01_FINAL_SUPPLIED_BY_USER");
		const derived = Array.isArray(finalQ.derivedFrom)
			? (finalQ.derivedFrom as unknown[])
			: [];
		if (!sameStringArray(derived, TWL_TL01_COMPOSED_PHASE_ROSTER))
			push("TWL_TL01_FINAL_DERIVED_FROM");
		const req = Array.isArray(finalQ.requiredPhases)
			? (finalQ.requiredPhases as unknown[])
			: [];
		if (!sameStringArray(req, TWL_TL01_COMPOSED_PHASE_ROSTER))
			push("TWL_TL01_FINAL_REQUIRED_PHASES");
		const included = Array.isArray(finalQ.includedPhases)
			? (finalQ.includedPhases as unknown[])
			: [];
		const incSet = new Set(included.map(String));
		for (const id of TWL_TL01_COMPOSED_PHASE_ROSTER) {
			if (!incSet.has(id)) push("TWL_TL01_FINAL_INCLUDED_PHASE_MISSING", id);
		}
		const fr = Array.isArray(finalQ.reasons)
			? (finalQ.reasons as unknown[])
			: [];
		if (fr.length > 0) push("TWL_TL01_FINAL_REASONS_NONEMPTY");
	}
	if (root.verdict !== "COMPOSED_PASS")
		push("TWL_TL01_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	const pf = Array.isArray(root.preflightFailures)
		? (root.preflightFailures as unknown[])
		: null;
	if (pf === null || pf.length > 0)
		push("TWL_TL01_PREFLIGHT_FAILURES_NONEMPTY");

	// ---- 7. Artifact population, bytes, confinement & independent semantics --
	if (phasesRaw !== null && invocationRoot !== null) {
		const globalPaths = new Set<string>();
		for (const phaseId of TWL_TL01_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			const artifacts = Array.isArray(phase.artifacts)
				? (phase.artifacts as Json[])
				: [];
			const phasePrefix = `${invocationRoot}/phases/${phaseId}/`;
			const expectedPaths = new Set(
				TWL_TL01_PHASE_ARTIFACT_FILES[phaseId].map((f) => `${phasePrefix}${f}`),
			);
			const seen = new Map<string, string>();
			for (const raw of artifacts) {
				const a = asObj(raw);
				const p = a !== null ? str(a.path) : null;
				const sha = a !== null ? a.sha256 : null;
				if (a === null || p === null || !isSha(sha)) {
					push("TWL_TL01_ARTIFACT_MALFORMED", phaseId);
					continue;
				}
				if (
					!isConfinedTwlTl01RepoPath(invocationRoot, p) ||
					p.split("/").includes("..")
				) {
					push("TWL_TL01_ARTIFACT_UNCONFINED", p);
					continue;
				}
				if (!expectedPaths.has(p)) push("TWL_TL01_ARTIFACT_UNEXPECTED", p);
				if (seen.has(p) || globalPaths.has(p))
					push("TWL_TL01_ARTIFACT_DUPLICATE_PATH", p);
				seen.set(p, sha as string);
				globalPaths.add(p);
				const observedSha = options.evidence.sha256(p);
				if (observedSha === null) push("TWL_TL01_ARTIFACT_UNREADABLE", p);
				else if (observedSha !== sha)
					push("TWL_TL01_ARTIFACT_DIGEST_MISMATCH", p);
				artifactCount += 1;
			}
			for (const want of expectedPaths)
				if (!seen.has(want)) push("TWL_TL01_ARTIFACT_MISSING", want);
			const read = (fileName: string): string | null => {
				const p = `${phasePrefix}${fileName}`;
				if (!seen.has(p)) return null;
				return options.evidence.readText(p);
			};
			reparsePhaseArtifacts(phaseId, read, executionCommit, options, push);
		}
	} else if (phasesRaw !== null) {
		push("TWL_TL01_ARTIFACT_ROOT_UNCONFINED");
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
		recordedSchemaVersion: str(root.schemaVersion),
		recordedToolPath:
			typeof recordedTools.z3_path === "string" ? recordedTools.z3_path : null,
		scopeExclusions: [],
	};
}

/** Independently re-derive each phase's semantics from the ACTUAL bytes. */
function reparsePhaseArtifacts(
	phaseId: TwlTl01ComposedPhaseId,
	read: (fileName: string) => string | null,
	executionCommit: string | null,
	options: TwlTl01ReceiptValidationOptions,
	push: (code: string, detail?: string) => void,
): void {
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		for (const [tag, file] of [
			["model", "model.verify.log"],
			["harness", "harness.verify.log"],
		] as const) {
			const log = read(file);
			if (log === null) {
				push("TWL_TL01_VERIFY_LOG_UNREADABLE", tag);
				continue;
			}
			const summary = parseTwlTl01VerifySummary(log);
			if (summary === null) push("TWL_TL01_VERIFY_SUMMARY_ABSENT", tag);
			else {
				if (summary.errors !== 0) push("TWL_TL01_VERIFY_ERRORS", tag);
				if (summary.verified <= 0) push("TWL_TL01_VERIFY_NO_WITNESSES", tag);
			}
		}
		const auditLog = read("audit.log");
		if (auditLog === null) push("TWL_TL01_AUDIT_LOG_UNREADABLE");
		else {
			const audit = parseTwlTl01AuditLog(auditLog);
			if (audit.findings !== 0)
				push("TWL_TL01_AUDIT_FINDINGS_PRESENT", String(audit.findings));
			if (!audit.modelOk) push("TWL_TL01_AUDIT_MODEL_NOT_OK");
			if (!audit.harnessOk) push("TWL_TL01_AUDIT_HARNESS_NOT_OK");
		}
		return;
	}
	if (phaseId === "MUTATION_CAMPAIGN") {
		const log = read("mutants.log");
		if (log === null) {
			push("TWL_TL01_MUTANT_LOG_UNREADABLE");
			return;
		}
		const summary =
			/^SUMMARY\|baseline=([a-z]+)\|mutants=(\d+)\|all_killed=(true|false)\s*$/m.exec(
				log,
			);
		if (summary === null) push("TWL_TL01_MUTANT_SUMMARY_ABSENT");
		else {
			if (summary[1] !== "clean")
				push("TWL_TL01_MUTANT_BASELINE", String(summary[1]));
			if (Number(summary[2]) !== 16)
				push("TWL_TL01_MUTANT_DECLARED", String(summary[2]));
			if (summary[3] !== "true") push("TWL_TL01_MUTANT_NOT_ALL_KILLED");
		}
		const killed = (log.match(/^TL01-M\d+\|killed\|/gm) ?? []).length;
		if (killed !== 16) push("TWL_TL01_MUTANT_KILLED_ROWS", String(killed));
		return;
	}
	if (phaseId === "ORACLE_CORRESPONDENCE") {
		const oracleRows = read("oracle-rows.txt");
		if (oracleRows === null) push("TWL_TL01_ORACLE_ROWS_UNREADABLE");
		else {
			const rows = oracleRows
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.startsWith("TL01|"));
			if (rows.length !== 288)
				push("TWL_TL01_ORACLE_ROW_COUNT", String(rows.length));
			if (
				!oracleRows.includes("TL01_ROWS_BEGIN") ||
				!oracleRows.includes("TL01_ROWS_END")
			) {
				push("TWL_TL01_ORACLE_FRAMING");
			}
			if (!oracleRows.includes("TL01_TOTAL=288")) push("TWL_TL01_ORACLE_TOTAL");
			if (executionCommit !== null) {
				const blob = options.provenance.readBlobText(
					executionCommit,
					"tools/formal-verification/verification/twl-tl01.oracle-rows.txt",
				);
				if (blob === null) push("TWL_TL01_ORACLE_FROZEN_ROSTER_UNRESOLVABLE");
				else if (blob !== oracleRows)
					push("TWL_TL01_ORACLE_FROZEN_ROSTER_MISMATCH");
			}
		}
		const producerRows = read("producer-rows.txt");
		if (producerRows === null) push("TWL_TL01_PRODUCER_ROWS_UNREADABLE");
		else {
			const rows = producerRows
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.startsWith("TL01P|"));
			if (rows.length !== 150)
				push("TWL_TL01_PRODUCER_ROW_COUNT", String(rows.length));
			if (!producerRows.includes("TL01P_TOTAL=150"))
				push("TWL_TL01_PRODUCER_TOTAL");
			if (executionCommit !== null) {
				const blob = options.provenance.readBlobText(
					executionCommit,
					"tools/formal-verification/verification/twl-tl01.producer-rows.txt",
				);
				if (blob === null) push("TWL_TL01_PRODUCER_FROZEN_ROSTER_UNRESOLVABLE");
				else if (blob !== producerRows)
					push("TWL_TL01_PRODUCER_FROZEN_ROSTER_MISMATCH");
			}
		}
		const correspondenceText = read("correspondence.json");
		if (correspondenceText === null)
			push("TWL_TL01_CORRESPONDENCE_RECEIPT_UNREADABLE");
		else {
			let parsed: Json | null = null;
			try {
				parsed = asObj(JSON.parse(correspondenceText));
			} catch {
				parsed = null;
			}
			const summary = parsed !== null ? asObj(parsed.summary) : null;
			if (summary === null) push("TWL_TL01_CORRESPONDENCE_SUMMARY_ABSENT");
			else {
				if (summary.ok !== true) push("TWL_TL01_CORRESPONDENCE_NOT_OK");
				if (summary.comparedRows !== 150) {
					push(
						"TWL_TL01_CORRESPONDENCE_COMPARED",
						String(summary.comparedRows),
					);
				}
				if (summary.mismatchCount !== 0) {
					push(
						"TWL_TL01_CORRESPONDENCE_MISMATCHES",
						String(summary.mismatchCount),
					);
				}
				if (summary.controlsRequired !== 17) {
					push(
						"TWL_TL01_CORRESPONDENCE_CONTROLS_REQUIRED",
						String(summary.controlsRequired),
					);
				}
				if (summary.controlsRejected !== 17) {
					push(
						"TWL_TL01_CORRESPONDENCE_CONTROLS_REJECTED",
						String(summary.controlsRejected),
					);
				}
				if (summary.oracleDenominator !== 288) {
					push(
						"TWL_TL01_CORRESPONDENCE_ORACLE_DENOMINATOR",
						String(summary.oracleDenominator),
					);
				}
				if (summary.producerDenominator !== 150) {
					push(
						"TWL_TL01_CORRESPONDENCE_PRODUCER_DENOMINATOR",
						String(summary.producerDenominator),
					);
				}
			}
		}
		return;
	}
	if (phaseId === "CONNECTED_TESTS") {
		for (const [tag, file] of [
			["LIVENESS", "liveness.log"],
			["RECOVERY", "recovery.log"],
		] as const) {
			const log = read(file);
			if (log === null) {
				push("TWL_TL01_CONNECTED_LOG_UNREADABLE", tag);
				continue;
			}
			const summary = parseTwlTl01VitestSummary(log);
			if (summary.testsPassed === null || summary.testsPassed <= 0) {
				push("TWL_TL01_CONNECTED_NO_PASSING_TESTS", tag);
			}
			if ((summary.testsFailed ?? 0) !== 0)
				push("TWL_TL01_CONNECTED_FAILED_TESTS", tag);
			if (summary.filesPassed !== 1) {
				push(
					"TWL_TL01_CONNECTED_TEST_FILES",
					`${tag}:${String(summary.filesPassed)}`,
				);
			}
		}
		// ACT-CLINEMM-TWL-TL01-C5-R4 — the FROZEN CORPUS COVERAGE CONTRACT.
		// An aggregate count is not coverage: the observed per-file / per-test
		// identity multiset of THIS invocation must equal the independently
		// frozen roster read from the EXECUTION COMMIT (never from the candidate
		// evidence), every case must have passed, and the two mandatory receiving
		// witnesses must be present with their exact case identities.
		validateFrozenCorpus(read, executionCommit, options, push);
	}
}

/**
 * ACT-CLINEMM-TWL-TL01-C5-R4 — frozen corpus coverage validation.
 *
 * Independent of the producer: the expected roster is read from the execution
 * COMMIT blob (`twl-tl01.corpus-roster.json`), the observed roster from the
 * candidate `corpus.json` artifact of this invocation. Both sides are compared
 * as exact identity multisets (repo-relative file + full test name). A count-only
 * match, a duplicated identity, a substituted file, or any non-passed case is a
 * rejection at this semantic boundary.
 */
const TWL_TL01_CORPUS_ROSTER_PATH =
	"tools/formal-verification/verification/twl-tl01.corpus-roster.json";
const TWL_TL01_CORPUS_TEST_MARKER = "apps/vscode/src/sdk/__tests__/";

function normalizeCorpusTestPath(raw: string): string | null {
	const idx = raw.lastIndexOf(TWL_TL01_CORPUS_TEST_MARKER);
	if (idx < 0) return null;
	return raw.slice(idx);
}

export function validateFrozenCorpus(
	read: (fileName: string) => string | null,
	executionCommit: string | null,
	options: TwlTl01ReceiptValidationOptions,
	push: (code: string, detail?: string) => void,
): void {
	const corpusText = read("corpus.json");
	if (corpusText === null) {
		push("TWL_TL01_CORPUS_RECEIPT_UNREADABLE");
		return;
	}
	let observedRoot: Json | null = null;
	try {
		observedRoot = asObj(JSON.parse(corpusText));
	} catch {
		observedRoot = null;
	}
	if (observedRoot === null) {
		push("TWL_TL01_CORPUS_RECEIPT_NOT_OBJECT");
		return;
	}
	if (executionCommit === null) {
		push("TWL_TL01_CORPUS_IDENTITY_UNRESOLVED");
		return;
	}
	const rosterText = options.provenance.readBlobText(
		executionCommit,
		TWL_TL01_CORPUS_ROSTER_PATH,
	);
	if (rosterText === null) {
		push("TWL_TL01_CORPUS_ROSTER_UNRESOLVABLE");
		return;
	}
	let rosterRoot: Json | null = null;
	try {
		rosterRoot = asObj(JSON.parse(rosterText));
	} catch {
		rosterRoot = null;
	}
	if (rosterRoot === null) {
		push("TWL_TL01_CORPUS_ROSTER_NOT_OBJECT");
		return;
	}
	const rosterFiles = Array.isArray(rosterRoot.files) ? rosterRoot.files : null;
	if (rosterFiles === null) {
		push("TWL_TL01_CORPUS_ROSTER_FILES_ABSENT");
		return;
	}
	const expected = new Map<string, string[]>();
	for (const entry of rosterFiles) {
		const obj = asObj(entry);
		const path = obj !== null ? str(obj.path) : null;
		const tests = obj !== null && Array.isArray(obj.tests) ? obj.tests : null;
		if (path === null || tests === null) {
			push("TWL_TL01_CORPUS_ROSTER_MALFORMED");
			return;
		}
		if (expected.has(path)) {
			push("TWL_TL01_CORPUS_ROSTER_DUPLICATE", path);
			return;
		}
		const normalized: string[] = [];
		for (const t of tests) {
			const name = str(t);
			if (name === null) {
				push("TWL_TL01_CORPUS_ROSTER_MALFORMED", path);
				return;
			}
			normalized.push(name);
		}
		expected.set(path, normalized.slice().sort());
	}
	const rosterTotals = asObj(rosterRoot.totals);
	const expectedFiles = expected.size;
	let expectedTests = 0;
	for (const tests of expected.values()) expectedTests += tests.length;
	if (
		rosterTotals === null ||
		rosterTotals.files !== expectedFiles ||
		rosterTotals.tests !== expectedTests
	) {
		push("TWL_TL01_CORPUS_ROSTER_TOTALS_INCONSISTENT");
		return;
	}
	validateObservedCorpus(observedRoot, expected, expectedFiles, expectedTests, rosterRoot, push);
}


function validateObservedCorpus(
	observedRoot: Json,
	expected: Map<string, string[]>,
	expectedFiles: number,
	expectedTests: number,
	rosterRoot: Json,
	push: (code: string, detail?: string) => void,
): void {
	if (observedRoot.success !== true) push("TWL_TL01_CORPUS_RUN_NOT_SUCCESSFUL");
	for (const [key, code] of [
		["numFailedTests", "TWL_TL01_CORPUS_FAILED_TESTS"],
		["numPendingTests", "TWL_TL01_CORPUS_PENDING_TESTS"],
		["numTodoTests", "TWL_TL01_CORPUS_TODO_TESTS"],
	] as const) {
		const v = observedRoot[key];
		if (typeof v === "number" && v !== 0) push(code, String(v));
	}
	const results = Array.isArray(observedRoot.testResults)
		? observedRoot.testResults
		: null;
	if (results === null) {
		push("TWL_TL01_CORPUS_RESULTS_ABSENT");
		return;
	}
	const observed = new Map<string, string[]>();
	let observedTestCount = 0;
	for (const rawFile of results) {
		const file = asObj(rawFile);
		const name = file !== null ? str(file.name) : null;
		if (file === null || name === null) {
			push("TWL_TL01_CORPUS_RESULT_MALFORMED");
			return;
		}
		const relative = normalizeCorpusTestPath(name);
		if (relative === null) {
			push("TWL_TL01_CORPUS_RESULT_UNRECOGNIZED", name);
			continue;
		}
		if (observed.has(relative)) {
			push("TWL_TL01_CORPUS_FILE_DUPLICATE", relative);
			continue;
		}
		const assertions = Array.isArray(file.assertionResults)
			? file.assertionResults
			: null;
		if (assertions === null) {
			push("TWL_TL01_CORPUS_ASSERTIONS_ABSENT", relative);
			continue;
		}
		const names: string[] = [];
		for (const rawAssertion of assertions) {
			const assertion = asObj(rawAssertion);
			const fullName = assertion !== null ? str(assertion.fullName) : null;
			const status = assertion !== null ? str(assertion.status) : null;
			if (assertion === null || fullName === null) {
				push("TWL_TL01_CORPUS_ASSERTION_MALFORMED", relative);
				continue;
			}
			if (status !== "passed") {
				push(
					"TWL_TL01_CORPUS_CASE_NOT_PASSED",
					`${relative}::${fullName}:${status ?? "unknown"}`,
				);
			}
			names.push(fullName);
		}

		observedTestCount += names.length;
		observed.set(relative, names.slice().sort());
	}
	compareCorpusIdentity(
		observed,
		observedTestCount,
		observedRoot,
		expected,
		expectedFiles,
		expectedTests,
		rosterRoot,
		push,
	);
}


function compareCorpusIdentity(
	observed: Map<string, string[]>,
	observedTestCount: number,
	observedRoot: Json,
	expected: Map<string, string[]>,
	expectedFiles: number,
	expectedTests: number,
	rosterRoot: Json,
	push: (code: string, detail?: string) => void,
): void {
	if (observed.size !== expectedFiles) {
		push("TWL_TL01_CORPUS_FILE_COUNT", `${observed.size}/${expectedFiles}`);
	}
	if (observedTestCount !== expectedTests) {
		push("TWL_TL01_CORPUS_TEST_COUNT", `${observedTestCount}/${expectedTests}`);
	}
	const declaredTotal =
		typeof observedRoot.numTotalTests === "number"
			? observedRoot.numTotalTests
			: null;
	if (declaredTotal !== observedTestCount) {
		push(
			"TWL_TL01_CORPUS_DECLARED_TOTAL_MISMATCH",
			`${String(declaredTotal)}/${observedTestCount}`,
		);
	}
	const declaredPassed =
		typeof observedRoot.numPassedTests === "number"
			? observedRoot.numPassedTests
			: null;
	if (declaredPassed !== expectedTests) {
		push(
			"TWL_TL01_CORPUS_DECLARED_PASSED_MISMATCH",
			`${String(declaredPassed)}/${expectedTests}`,
		);
	}
	for (const [path, expectedNames] of expected) {
		const observedNames = observed.get(path);
		if (observedNames === undefined) {
			push("TWL_TL01_CORPUS_FILE_MISSING", path);
			continue;
		}
		if (observedNames.length !== expectedNames.length) {
			push(
				"TWL_TL01_CORPUS_FILE_TEST_COUNT",
				`${path}:${observedNames.length}/${expectedNames.length}`,
			);
			continue;
		}
		for (let i = 0; i < expectedNames.length; i++) {
			if (observedNames[i] !== expectedNames[i]) {
				push(
					"TWL_TL01_CORPUS_TEST_IDENTITY_MISMATCH",
					`${path}::${observedNames[i] ?? "absent"}`,
				);
				break;
			}
		}
	}
	for (const path of observed.keys()) {
		if (!expected.has(path)) push("TWL_TL01_CORPUS_FILE_UNEXPECTED", path);
	}
	const requiredWitnessFiles = Array.isArray(rosterRoot.requiredWitnessFiles)
		? rosterRoot.requiredWitnessFiles
		: [];
	if (requiredWitnessFiles.length === 0) {
		push("TWL_TL01_CORPUS_WITNESS_ROSTER_ABSENT");
	}
	for (const rawWitness of requiredWitnessFiles) {
		const witness = str(rawWitness);
		if (witness === null) continue;
		if (!observed.has(witness)) {
			push("TWL_TL01_CORPUS_WITNESS_MISSING", witness);
			continue;
		}
		const expectedNames = expected.get(witness);
		if (expectedNames === undefined || expectedNames.length === 0) {
			push("TWL_TL01_CORPUS_WITNESS_ROSTER_EMPTY", witness);
			continue;
		}
		const observedNames = observed.get(witness) ?? [];
		if (observedNames.length !== expectedNames.length) {
			push(
				"TWL_TL01_CORPUS_WITNESS_CASE_COUNT",
				`${witness}:${observedNames.length}/${expectedNames.length}`,
			);
		}
	}
}
