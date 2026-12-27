/**
 * ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01
 *
 * Narrow, INDEPENDENT typed parser/validator for the IWAD-01 composed campaign
 * receipt (schema `IWAD01_COMPOSED_PROOF_RECEIPT`, v1.0.0).
 *
 * It derives validity from the receipt's own recorded structure, the immutable
 * Git execution subject and the ACTUAL artifact bytes: it re-parses the dafny
 * verify/audit logs instead of trusting any recorded verdict. A semantically
 * invalid artifact is refused even when an attacker re-binds a self-consistent
 * receipt and digest.
 *
 * Final acceptance requires a semantic PASS for EVERY declared phase and the
 * whole declared scope. The C17 first-phase-only receipt is therefore honest
 * PARTIAL evidence that can be READ but can NEVER be ACCEPTED: the deferred
 * phases are NOT_EXECUTED and the derived final verdict is INCOMPLETE.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index, never enrolls a
 * route and never asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	IWAD01_COMPOSED_ACT_ID,
	IWAD01_COMPOSED_BINDING_KIND,
	IWAD01_COMPOSED_EVIDENCE_ROOT,
	IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_COMPOSED_RECEIPT_FILENAME,
	IWAD01_COMPOSED_RECEIPT_SCHEMA,
	IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IWAD01_COMPOSED_SCOPE,
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_COMPOSED_SUBJECT_ID,
	IWAD01_C18_COMMAND_ROSTER,
	IWAD01_C18_DEFERRED_PHASES,
	IWAD01_EXECUTION_OWNER_ACT_ID,
	IWAD01_EXPECTED_EXECUTION_COUNTS,
	IWAD01_FINAL_PHASE_ID,
	IWAD01_MODEL_EXPECTATIONS,
	IWAD01_PHASE_ARTIFACT_FILES,
	IWAD01_PHASE_EXPECTED_EXIT,
	aggregateIwad01ComposedQualification,
	parseIwad01DafnyAuditFindings,
	parseIwad01DafnyVerifySummary,
	type Iwad01ComposedPhaseId,
	type Iwad01PhaseResult,
} from "../verification/iwad01.composed.campaign.ts";

export const IWAD01_RECEIPT_BINDING_KIND = IWAD01_COMPOSED_BINDING_KIND;

export interface Iwad01ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Confined evidence view: repository-relative path → actual bytes. */
export interface Iwad01ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Iwad01ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
/** Pinned toolchain lock digest (tools/formal-verification/flake.lock). */
export const IWAD01_PINNED_FLAKE_LOCK_SHA256 =
	"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";
/** Pinned nixpkgs revision recorded in the locked flake.lock. */
export const IWAD01_PINNED_NIXPKGS_REV = "8c91a71d13451abc40eb9dae8910f972f979852f";

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

export const IWAD01_ROSTER_PATHS: readonly string[] = IWAD01_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path);

export interface Iwad01ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Iwad01ReceiptReason[];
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

export interface Iwad01ReceiptValidationOptions {
	readonly evidence: Iwad01ComposedEvidenceView;
	readonly provenance: Iwad01ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot?: string;
}

function failedParse(code: string, detail?: string): Iwad01ComposedParseResult {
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

function sameStringArray(a: readonly unknown[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

const RUNNER_REL = "tools/formal-verification/verification/iwad01.composed.campaign.ts";

/** Resolve the locked nixpkgs rev from the execution subject's flake.lock text. */
export function parseIwad01FlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = json.nodes ?? {};
		const direct = nodes["nixpkgs"];
		if (typeof direct?.locked?.rev === "string" && direct.locked.rev.length > 0) return direct.locked.rev;
		for (const [, node] of Object.entries(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && typeof node.locked.rev === "string") return node.locked.rev;
		}
		return null;
	} catch {
		return null;
	}
}

/** Expected fixed argv shape per executed phase (the observed argv must satisfy it). */
export function commandPopulationFailures(
	phaseId: Iwad01ComposedPhaseId,
	commands: readonly Json[],
): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const expected = IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId];
	if (commands.length !== expected) {
		out.push({ code: "PHASE_COMMAND_POPULATION", detail: `${phaseId}:${commands.length}:expected=${expected}` });
	}
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		// Each declared model, verify THEN audit, in the fixed roster order.
		const want: string[] = [];
		for (const spec of IWAD01_MODEL_EXPECTATIONS) {
			want.push(`verify:${spec.modelRel}`);
			want.push(`audit:${spec.modelRel}`);
		}
		const got = commands.map((c) => {
			const argv = Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : [];
			return `${argv[1]}:${argv[2]}`;
		});
		if (!sameStringArray(got, want)) out.push({ code: "PHASE_COMMAND_ROSTER", detail: "MODEL_VERIFY_AUDIT" });
		return out;
	}
	const declared = IWAD01_C18_COMMAND_ROSTER[phaseId];
	if (declared.length === 0) {
		if (expected > 0) out.push({ code: "PHASE_COMMAND_ROSTER_UNDECLARED", detail: phaseId });
		return out;
	}
	// Exact ordered roster of the ACTUAL argv shapes (first arg + last-arg basename).
	const got2 = commands.map((c) => {
		const argv = Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : [];
		const first = argv[1] ?? "";
		const last = argv.length > 0 ? argv[argv.length - 1]!.split("/").pop()! : "";
		return `${first}|${last}`;
	});
	const want2 = declared.map(([a, b]) => `${a}|${b}`);
	if (!sameStringArray(got2, want2)) {
		out.push({ code: "PHASE_COMMAND_ROSTER", detail: `${phaseId}:${got2.length}` });
	}
	return out;
}

/** Confine + digest every declared artifact of one phase against actual bytes. */
export function artifactPopulationFailures(
	phaseId: Iwad01ComposedPhaseId,
	invocationRoot: string,
	artifacts: readonly Json[],
	evidence: Iwad01ComposedEvidenceView,
): { readonly failures: readonly Iwad01ReceiptReason[]; readonly byFile: ReadonlyMap<string, string> } {
	const failures: Iwad01ReceiptReason[] = [];
	const prefix = `${invocationRoot}/phases/${phaseId}/`;
	const expectedFiles = [...IWAD01_PHASE_ARTIFACT_FILES[phaseId]];
	const seenFiles = new Set<string>();
	const byFile = new Map<string, string>();
	const seenPaths = new Set<string>();
	for (const artifact of artifacts) {
		const path = str(artifact.path);
		const digest = artifact.sha256;
		if (path === null || !isSha(digest)) {
			failures.push({ code: "ARTIFACT_MALFORMED_ENTRY", detail: phaseId });
			continue;
		}
		if (seenPaths.has(path)) failures.push({ code: "ARTIFACT_DUPLICATE_PATH", detail: path });
		seenPaths.add(path);
		if (!isConfinedRepoPath(prefix.slice(0, -1), path)) {
			failures.push({ code: "ARTIFACT_PATH_NOT_CONFINED", detail: path });
			continue;
		}
		const fileName = path.slice(prefix.length);
		if (fileName.includes("/") || fileName.length === 0) {
			failures.push({ code: "ARTIFACT_PATH_NOT_FLAT", detail: path });
			continue;
		}
		if (seenFiles.has(fileName)) failures.push({ code: "ARTIFACT_DUPLICATE_FILE", detail: path });
		seenFiles.add(fileName);
		const actual = evidence.sha256(path);
		if (actual === null) failures.push({ code: "ARTIFACT_BYTES_ABSENT", detail: path });
		else if (actual !== digest) failures.push({ code: "ARTIFACT_DIGEST_MISMATCH", detail: path });
		byFile.set(fileName, path);
	}
	for (const file of expectedFiles) {
		if (!seenFiles.has(file)) failures.push({ code: "ARTIFACT_DECLARED_FILE_ABSENT", detail: `${phaseId}:${file}` });
	}
	for (const file of seenFiles) {
		if (!expectedFiles.includes(file)) failures.push({ code: "ARTIFACT_UNDECLARED_FILE", detail: `${phaseId}:${file}` });
	}
	return { failures, byFile };
}

/**
 * INDEPENDENT semantic re-parse of every declared artifact's ACTUAL bytes. A
 * consistent attacker-rebound digest cannot survive here: the content itself
 * must satisfy the family's verified expectations.
 */
export function semanticArtifactFailures(
	byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>,
	evidence: Iwad01ComposedEvidenceView,
): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const read = (phase: Iwad01ComposedPhaseId, file: string): string | null => {
		const path = byPhase.get(phase)?.get(file);
		if (path === undefined) return null;
		return evidence.readText(path);
	};
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		const verifyText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.verify.log`);
		const summary = verifyText === null ? null : parseIwad01DafnyVerifySummary(verifyText);
		if (summary === null) out.push({ code: "VERIFY_SUMMARY_ABSENT", detail: spec.tag });
		else {
			if (summary.errors !== 0) out.push({ code: "VERIFY_ERRORS", detail: `${spec.tag}:${summary.errors}` });
			if (summary.timeouts !== 0) out.push({ code: "VERIFY_TIMEOUTS", detail: `${spec.tag}:${summary.timeouts}` });
			if (summary.verified !== spec.verified) {
				out.push({
					code: "VERIFY_COUNT_MISMATCH",
					detail: `${spec.tag}:${summary.verified}:expected=${spec.verified}`,
				});
			}
		}
		const auditText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`);
		const findings = auditText === null ? null : parseIwad01DafnyAuditFindings(auditText);
		if (findings === null) out.push({ code: "AUDIT_SUMMARY_ABSENT", detail: spec.tag });
		else if (findings !== 0) out.push({ code: "AUDIT_FINDINGS", detail: `${spec.tag}:${findings}` });
		if (auditText !== null && /^Warning:/m.test(auditText)) out.push({ code: "AUDIT_WARNING", detail: spec.tag });
	}
	const summaryText = read("MODEL_VERIFY_AUDIT", "summary.json");
	if (summaryText === null) out.push({ code: "PHASE_SUMMARY_ABSENT", detail: "MODEL_VERIFY_AUDIT" });
	else {
		let parsed: Json | null = null;
		try {
			parsed = asObj(JSON.parse(summaryText));
		} catch {
			parsed = null;
		}
		if (parsed === null) out.push({ code: "PHASE_SUMMARY_MALFORMED", detail: "MODEL_VERIFY_AUDIT" });
		else {
			if (parsed.status !== "PASS") out.push({ code: "PHASE_SUMMARY_NOT_PASS", detail: String(parsed.status) });
			if (Array.isArray(parsed.failures) && (parsed.failures as unknown[]).length !== 0) {
				out.push({ code: "PHASE_SUMMARY_FAILURES_RECORDED", detail: "MODEL_VERIFY_AUDIT" });
			}
		}
	}
	return out;
}

// ============================================================================
// TYPED RECEIPT PARSER (fail-closed)
// ============================================================================

export function parseIwad01ComposedReceipt(
	text: string,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("RECEIPT_MALFORMED_JSON");
	}
	if (root === null) return failedParse("RECEIPT_NOT_OBJECT");
	const reasons: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 1. family identity ---------------------------------------------------
	if (root.schema !== IWAD01_COMPOSED_RECEIPT_SCHEMA) refuse("RECEIPT_SCHEMA_MISMATCH");
	if (root.schemaVersion !== IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION) refuse("RECEIPT_SCHEMA_VERSION_MISMATCH");
	if (root.act !== IWAD01_COMPOSED_ACT_ID) refuse("RECEIPT_DEFINITION_ACT_MISMATCH");
	if (root.campaignDefinitionAct !== IWAD01_COMPOSED_ACT_ID) refuse("RECEIPT_CAMPAIGN_DEFINITION_ACT_MISMATCH");
	const owner = str(root.executionOwnerAct);
	const expectedOwner = options.expectedExecutionOwnerAct ?? IWAD01_EXECUTION_OWNER_ACT_ID;
	if (owner === null) refuse("RECEIPT_EXECUTION_OWNER_ACT_ABSENT");
	else if (owner !== expectedOwner) refuse("RECEIPT_EXECUTION_OWNER_ACT_MISMATCH", owner);
	if (root.bindingKind !== IWAD01_RECEIPT_BINDING_KIND) refuse("RECEIPT_BINDING_KIND_MISMATCH");
	const subject = asObj(root.subject);
	if (subject === null) refuse("RECEIPT_SUBJECT_ABSENT");
	else {
		if (subject.id !== IWAD01_COMPOSED_SUBJECT_ID) refuse("RECEIPT_SUBJECT_ID_MISMATCH");
		if (subject.scope !== IWAD01_COMPOSED_SCOPE) refuse("RECEIPT_SUBJECT_SCOPE_MISMATCH");
	}
	if (root.acceptedCurrentClaimed !== false) refuse("RECEIPT_MUST_NOT_CLAIM_ACCEPTED_CURRENT");
	if (root.productionRuntimeDelta !== "NONE") refuse("RECEIPT_PRODUCTION_RUNTIME_DELTA_NOT_NONE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") refuse("RECEIPT_EVIDENCE_LABEL_MISMATCH");
	// The declared roster and the deferred-phase declaration must be conserved
	// EXACTLY: a receipt can never narrow the registered qualification scope.
	if (
		!Array.isArray(root.declaredPhaseRoster) ||
		!sameStringArray(root.declaredPhaseRoster as unknown[], [...IWAD01_COMPOSED_PHASE_ROSTER])
	) {
		refuse("RECEIPT_DECLARED_PHASE_ROSTER_MISMATCH");
	}
	if (
		!Array.isArray(root.c18DeferredPhases) ||
		!sameStringArray(root.c18DeferredPhases as unknown[], [...IWAD01_C18_DEFERRED_PHASES])
	) {
		refuse("RECEIPT_DEFERRED_PHASE_DECLARATION_MISMATCH");
	}

	// ---- 2. invocation + confined invocation root ------------------------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	if (invocation === null) refuse("RECEIPT_INVOCATION_ABSENT");
	else {
		if (invocation.runner !== RUNNER_REL) refuse("RECEIPT_RUNNER_PATH_MISMATCH", String(invocation.runner));
		const argv = Array.isArray(invocation.argv) ? (invocation.argv as unknown[]).map((x) => String(x)) : [];
		const argvRef = argv[0] === "--ref" ? argv[1] : null;
		const argvOut = argv[2] === "--out-dir" ? argv[3] : null;
		if (argv.length !== 4 || argvRef === null || argvOut === null) refuse("RECEIPT_INVOCATION_ARGV_MALFORMED");
		if (argvOut !== null) {
			const confinedRoot = options.confinedEvidenceRoot ?? IWAD01_COMPOSED_EVIDENCE_ROOT;
			if (isConfinedRepoPath(confinedRoot, argvOut)) invocationRoot = argvOut;
			else refuse("RECEIPT_INVOCATION_ROOT_NOT_CONFINED", argvOut);
		}
		if (typeof invocation.executionCount !== "number") refuse("RECEIPT_INVOCATION_EXECUTION_COUNT_ABSENT");
	}

	// ---- 3. execution subject + independent Git provenance ---------------------
	const qs = asObj(root.qualifyingSubject);
	const head = qs === null ? null : str(qs.head);
	const tree = qs === null ? null : str(qs.tree);
	if (qs === null || head === null || tree === null) refuse("RECEIPT_EXECUTION_SUBJECT_ABSENT");
	else {
		if (!COMMIT_RE.test(head)) refuse("RECEIPT_EXECUTION_COMMIT_MALFORMED", head);
		if (!COMMIT_RE.test(tree)) refuse("RECEIPT_EXECUTION_TREE_MALFORMED", tree);
		if (qs.requestedRef !== head) refuse("RECEIPT_REQUESTED_REF_HEAD_MISMATCH");
		if (qs.headAfter !== head) refuse("RECEIPT_SUBJECT_HEAD_DRIFT");
		if (qs.treeAfter !== tree) refuse("RECEIPT_SUBJECT_TREE_DRIFT");
		if (qs.worktreeCleanBefore !== true) refuse("RECEIPT_WORKTREE_NOT_CLEAN_BEFORE");
		if (qs.worktreeCleanAfter !== true) refuse("RECEIPT_WORKTREE_NOT_CLEAN_AFTER");
		if (COMMIT_RE.test(head)) {
			const resolvedTree = options.provenance.resolveTree(head);
			if (resolvedTree === null) refuse("RECEIPT_EXECUTION_COMMIT_UNRESOLVED", head);
			else if (resolvedTree !== tree) refuse("RECEIPT_EXECUTION_TREE_MISMATCH", `${resolvedTree}:recorded=${tree}`);
			if (options.expectedExecutionSubject != null) {
				if (head !== options.expectedExecutionSubject.commit || tree !== options.expectedExecutionSubject.tree) {
					refuse("RECEIPT_EXECUTION_SUBJECT_MISMATCH");
				}
			}
			if (Array.isArray(invocation?.argv)) {
				const argv = (invocation?.argv as unknown[]).map((x) => String(x));
				if (argv[0] === "--ref" && argv[1] !== head) refuse("RECEIPT_CLI_REF_SUBJECT_MISMATCH");
			}
		}
	}
	return finishIwad01Receipt(root, reasons, head, tree, invocationRoot, owner, options);
}

function finishIwad01Receipt(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedTools: Record<string, string> = {};
	const recordedInputs: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};

	// ---- 4. effective toolchain identity --------------------------------------
	const tc = asObj(root.toolchain);
	if (tc === null) refuse("RECEIPT_TOOLCHAIN_ABSENT");
	else {
		const dafny = asObj(tc.dafny);
		const z3 = asObj(tc.z3);
		const node = asObj(tc.node);
		const bun = asObj(tc.bun);
		if (dafny?.version !== "4.11.0") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `dafny:${String(dafny?.version)}`);
		if (bun?.version !== "1.4.4") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `bun:${String(bun?.version)}`);
		if (tc.bunRuntimeVersion !== "1.4.4") refuse("RECEIPT_BUN_RUNTIME_MISMATCH", String(tc.bunRuntimeVersion));
		const dafnyReal = dafny === null ? null : str(dafny.realPath);
		if (dafnyReal === null || !dafnyReal.startsWith("/nix/store/")) {
			refuse("RECEIPT_SOLVER_NOT_PINNED_ENVIRONMENT", `dafny:${String(dafnyReal)}`);
		}
		for (const [name, tool] of [["z3", z3], ["node", node]] as const) {
			if (tool === null) continue;
			const realPath = str(tool.realPath);
			if (realPath !== null && !realPath.startsWith("/nix/store/")) {
				refuse("RECEIPT_TOOL_NOT_PINNED_ENVIRONMENT", `${name}:${realPath}`);
			}
		}
		if (tc.flakeLockSha256 !== IWAD01_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_DIGEST_MISMATCH");
		if (head !== null && COMMIT_RE.test(head)) {
			const lockSha = options.provenance.readBlobSha256(head, "tools/formal-verification/flake.lock");
			const lockText = options.provenance.readBlobText(head, "tools/formal-verification/flake.lock");
			const rev = lockText === null ? null : parseIwad01FlakeLockNixpkgsRev(lockText);
			if (lockSha !== IWAD01_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_SUBJECT_MISMATCH", String(lockSha));
			if (rev !== IWAD01_PINNED_NIXPKGS_REV) refuse("RECEIPT_NIXPKGS_REV_MISMATCH", String(rev));
			if (tc.flakeLockSha256 !== lockSha) refuse("RECEIPT_FLAKE_LOCK_RECORDED_VS_SUBJECT");
			recordedPinnedEnv.nixpkgsRev = rev ?? "";
			recordedPinnedEnv.flakeLockSha256 = lockSha ?? "";
			recordedPinnedEnv.nixpkgs_rev = rev ?? "";
			if (typeof lockSha === "string" && SHA256_RE.test(lockSha)) recordedPinnedEnv.flake_lock_sha256 = lockSha;
		} else {
			refuse("RECEIPT_FLAKE_LOCK_UNVERIFIABLE");
		}
		for (const [name, tool] of [
			["dafny", dafny],
			["z3", z3],
			["node", node],
			["bun", bun],
		] as const) {
			const v = tool === null ? null : str(tool.version);
			if (v !== null) recordedTools[name] = v;
		}
		const z3Version = z3 === null ? null : str(z3.version);
		if (z3Version !== null) {
			const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
			if (v !== null) recordedTools.solver_version = v[1]!;
			recordedTools.solver_kind = "z3";
			const z3Real = str(z3.realPath);
			if (z3Real !== null) recordedTools.z3_path = z3Real;
		}
	}
	return finishIwad01ReceiptSource(root, reasons, head, tree, invocationRoot, owner, recordedInputs, recordedTools, recordedPinnedEnv, options);
}

function finishIwad01ReceiptSource(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 5. source-input closure ---------------------------------------------
	const si = asObj(root.sourceInputs);
	if (si === null) refuse("RECEIPT_SOURCE_INPUTS_ABSENT");
	else {
		const roster = Array.isArray(si.closureRoster) ? (si.closureRoster as unknown[]) : [];
		if (!sameStringArray(roster, IWAD01_ROSTER_PATHS)) refuse("RECEIPT_ROSTER_MISMATCH");
		const before = Array.isArray(si.before) ? (si.before as Json[]) : null;
		const after = Array.isArray(si.after) ? (si.after as Json[]) : null;
		if (before === null || after === null) refuse("RECEIPT_SOURCE_INPUT_MEASUREMENT_ABSENT");
		else {
			if (before.length !== IWAD01_COMPOSED_SOURCE_INPUTS.length) refuse("RECEIPT_SOURCE_INPUT_POPULATION");
			const roleByPath = new Map(IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => [s.path, s.role] as const));
			const seen = new Set<string>();
			for (const entry of before) {
				const p = str(entry.path);
				const sha = entry.sha256;
				if (p === null || !isSha(sha) || !roleByPath.has(p)) {
					refuse("RECEIPT_SOURCE_INPUT_MALFORMED", String(p));
					continue;
				}
				if (seen.has(p)) refuse("RECEIPT_SOURCE_INPUT_DUPLICATE", p);
				seen.add(p);
				if (entry.role !== roleByPath.get(p)) refuse("RECEIPT_SOURCE_INPUT_ROLE_MISMATCH", p);
				recordedInputs[p] = sha;
			}
			for (const p of IWAD01_ROSTER_PATHS) {
				if (!seen.has(p)) refuse("RECEIPT_SOURCE_INPUT_MISSING", p);
			}
			const afterMap = new Map<string, unknown>();
			for (const entry of after) {
				const p = str(entry.path);
				if (p !== null) afterMap.set(p, entry.sha256);
			}
			for (const entry of before) {
				const p = str(entry.path);
				if (p === null) continue;
				if (!afterMap.has(p)) refuse("RECEIPT_SOURCE_INPUT_VANISHED", p);
				else if (afterMap.get(p) !== entry.sha256) refuse("RECEIPT_SOURCE_INPUT_DRIFT", p);
			}
			const drift = Array.isArray(si.drift) ? (si.drift as unknown[]) : [];
			if (drift.length !== 0) refuse("RECEIPT_SOURCE_INPUT_DRIFT_RECORDED");
			const failures = Array.isArray(si.failures) ? (si.failures as unknown[]) : [];
			if (failures.length !== 0) refuse("RECEIPT_SOURCE_INPUT_FAILURES_RECORDED");
			const recomputed = closureFingerprintOf(before);
			if (recomputed === null) refuse("RECEIPT_SOURCE_INPUT_FINGERPRINT_MALFORMED");
			else {
				if (si.closureFingerprintBefore !== recomputed) refuse("RECEIPT_SOURCE_FINGERPRINT_BEFORE_MISMATCH");
				if (si.closureFingerprintAfter !== recomputed) refuse("RECEIPT_SOURCE_FINGERPRINT_AFTER_MISMATCH");
			}
			if (head !== null && COMMIT_RE.test(head)) {
				for (const entry of before) {
					const p = str(entry.path);
					const sha = entry.sha256;
					if (p === null || !isSha(sha)) continue;
					const blobSha = options.provenance.readBlobSha256(head, p);
					if (blobSha === null) refuse("RECEIPT_ROSTER_PATH_NOT_TRACKED_AT_SUBJECT", p);
					else if (blobSha !== sha) refuse("RECEIPT_ROSTER_DIGEST_VS_SUBJECT_MISMATCH", p);
				}
			} else {
				refuse("RECEIPT_ROSTER_SUBJECT_BINDING_UNVERIFIABLE");
			}
		}
	}
	return finishIwad01ReceiptPhases(
		root,
		reasons,
		head,
		tree,
		invocationRoot,
		owner,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		options,
	);
}

function finishIwad01ReceiptPhases(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });
	const rosterKnown = IWAD01_COMPOSED_PHASE_ROSTER as readonly string[];
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	let artifactCount = 0;
	if (phasesRaw === null) refuse("RECEIPT_PHASES_ABSENT");
	else if (invocationRoot === null) refuse("RECEIPT_INVOCATION_ROOT_UNRESOLVED");
	else {
		const byPhase = new Map<Iwad01ComposedPhaseId, Map<string, string>>();
		const phaseResults: Iwad01PhaseResult[] = [];
		const seenIds = new Set<string>();
		for (const phase of phasesRaw) {
			const idRaw = str(phase.phaseId);
			if (idRaw === IWAD01_FINAL_PHASE_ID) {
				refuse("USER_SUPPLIED_FINAL_VERDICT_REFUSED", idRaw);
				continue;
			}
			if (idRaw === null || !rosterKnown.includes(idRaw)) {
				refuse("PHASE_UNKNOWN_OR_MISSING", String(phase.phaseId));
				continue;
			}
			const id = idRaw as Iwad01ComposedPhaseId;
			if (seenIds.has(id)) {
				refuse("PHASE_DUPLICATE", id);
				continue;
			}
			seenIds.add(id);
			if (phase.required !== true) refuse("PHASE_NOT_REQUIRED", id);
			const commands = Array.isArray(phase.commands) ? (phase.commands as Json[]) : [];
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const deferredPhase = phase.status === "NOT_EXECUTED";
			if (deferredPhase) {
				// A phase that claims NOT_EXECUTED must carry ZERO commands/artifacts and
				// ZERO execution count: it can never smuggle partial evidence.
				if (commands.length !== 0 || artifacts.length !== 0 || phase.executionCount !== 0) {
					refuse("PHASE_NOT_EXECUTED_WITH_EVIDENCE", id);
				}
			} else {
				for (const f of commandPopulationFailures(id, commands)) refuse(f.code, f.detail);
				for (const c of commands) {
					if (c.timedOut === true) refuse("PHASE_COMMAND_TIMED_OUT", id);
					if (c.spawnFailed === true) refuse("PHASE_COMMAND_SPAWN_FAILED", id);
					if (c.exit !== IWAD01_PHASE_EXPECTED_EXIT[id]) refuse("PHASE_COMMAND_EXIT", `${id}:${String(c.exit)}`);
				}
				const pop = artifactPopulationFailures(id, invocationRoot, artifacts, options.evidence);
				for (const f of pop.failures) refuse(f.code, f.detail);
				byPhase.set(id, new Map(pop.byFile));
				if (phase.executionCount !== IWAD01_EXPECTED_EXECUTION_COUNTS[id]) {
					refuse("PHASE_EXECUTION_COUNT", `${id}:${String(phase.executionCount)}`);
				}
			}
			artifactCount += artifacts.length;
			const phaseStatus =
				phase.status === "PASS" ? "PASS" : phase.status === "FAIL" ? "FAIL" : "NOT_EXECUTED";
			if (id === "MODEL_VERIFY_AUDIT" && phaseStatus !== "PASS") {
				refuse("PHASE_FIRST_PHASE_NOT_PASS", String(phase.status));
			}
			phaseResults.push({
				phaseId: id,
				required: phase.required === true,
				status: phaseStatus,
				commands: commands.map((c) => ({
					argv: Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : [],
					cwd: typeof c.cwd === "string" ? c.cwd : null,
					exit: typeof c.exit === "number" ? c.exit : null,
					signal: typeof c.signal === "string" ? c.signal : null,
					timedOut: c.timedOut === true,
					spawnFailed: c.spawnFailed === true,
					startedAt: typeof c.startedAt === "string" ? c.startedAt : "",
					finishedAt: typeof c.finishedAt === "string" ? c.finishedAt : "",
					durationMs: typeof c.durationMs === "number" ? c.durationMs : 0,
					stdoutSha256: typeof c.stdoutSha256 === "string" ? c.stdoutSha256 : "",
					stderrSha256: typeof c.stderrSha256 === "string" ? c.stderrSha256 : "",
				})),
				executionCount: typeof phase.executionCount === "number" ? phase.executionCount : 0,
				expected: {},
				actual: {},
				artifacts: [],
				failureReasons: Array.isArray(phase.failureReasons)
					? (phase.failureReasons as unknown[]).map((x) => String(x))
					: [],
			});
		}
		for (const id of IWAD01_COMPOSED_PHASE_ROSTER) {
			if (!seenIds.has(id)) refuse("PHASE_MISSING", id);
		}
		const agg = aggregateIwad01ComposedQualification(phaseResults);
		if (agg.status !== "PASS") refuse("COMPOSED_AGGREGATION_NOT_PASS", agg.reasons[0]);
		for (const f of semanticArtifactFailures(byPhase, options.evidence)) refuse(f.code, f.detail);
	}

	// ---- 7. derived FINAL verdict + top-level verdict -------------------------
	const final = asObj(root.finalComposedQualification);
	if (final === null) refuse("RECEIPT_FINAL_VERDICT_ABSENT");
	else {
		if (final.phaseId !== IWAD01_FINAL_PHASE_ID) refuse("RECEIPT_FINAL_PHASE_ID_MISMATCH");
		if (final.suppliedByUser !== false) refuse("FINAL_VERDICT_CALLER_SUPPLIED");
		if (final.status !== "PASS") refuse("FINAL_VERDICT_NOT_PASS", String(final.status));
		if (Array.isArray(final.reasons) && final.reasons.length !== 0) refuse("FINAL_VERDICT_REASONS_PRESENT");
		const derivedFrom = Array.isArray(final.derivedFrom) ? final.derivedFrom : [];
		if (!sameStringArray(derivedFrom, [...IWAD01_COMPOSED_PHASE_ROSTER])) refuse("FINAL_DERIVATION_ROSTER_MISMATCH");
	}
	if (root.verdict !== "COMPOSED_PASS") refuse("RECEIPT_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	if (Array.isArray(root.preflightFailures) && root.preflightFailures.length !== 0) {
		refuse("RECEIPT_PREFLIGHT_FAILURES_RECORDED");
	}

	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		executionCommit: head,
		executionTree: tree,
		invocationRoot,
		artifactCount,
		executionOwnerAct: owner,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		recordedToolPath: recordedTools.z3_path ?? recordedTools.dafny ?? null,
		scopeExclusions: [],
	};
}
