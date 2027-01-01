/**
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 * — typed ALM-05 typed-policy-refusal composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the ALM-05 composed campaign
 * receipt (schema `ALM05_COMPOSED_PROOF_RECEIPT`, v1.0.0). It derives acceptance
 * from the receipt's own recorded structure, the immutable Git execution subject
 * and the ACTUAL artifact bytes: every required phase artifact is re-read from
 * the confined invocation root and its digest re-checked, the source-input
 * closure is recomputed rather than trusted, the 13 D oracle subkeys and the 14
 * intended mutation diagnostics are re-checked for exact population and cause,
 * and the required adverse-control set must be present and refusing.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index and never
 * asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_ACT_ID,
	ALM05_COMPOSED_BINDING_KIND,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SOURCE_INPUTS,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_FINAL_PHASE_ID,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_ROSTER_PATHS,
	type Alm05ComposedPhaseId,
} from "../verification/alm05.composed.campaign.ts";
import { validateAlm05ReceiptContent } from "./alm05.composed.content.ts";

export const ALM05_RECEIPT_BINDING_KIND = ALM05_COMPOSED_BINDING_KIND;

/** The frozen semantic model source the content re-validation reads through provenance. */
const ALM05_MODEL_SOURCE_PATH =
	"tools/formal-verification/verification/alm05.typed-policy-refusal.dfy";

export interface Alm05ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Confined evidence view: repository-relative path → actual bytes. */
export interface Alm05ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Alm05ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

export interface Alm05ReceiptValidationOptions {
	readonly evidence: Alm05ComposedEvidenceView;
	readonly provenance: Alm05ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	readonly confinedEvidenceRoot?: string;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

export const ALM05_ROSTER_PATHS_ = ALM05_ROSTER_PATHS;

export interface Alm05ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Alm05ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
}

function failedParse(code: string, detail?: string): Alm05ComposedParseResult {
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

/** True when `child` is strictly inside the `root` directory (no traversal). */
export function isAlm05ConfinedRepoPath(root: string, child: string): boolean {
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
		lines.push(`${sha}  ${path}`);
	}
	lines.sort();
	return createHash("sha256").update(lines.join("\n")).digest("hex");
}

/**
 * The strict ALM-05 receipt parser. Derives validity from structure + the
 * actual artifact bytes; never trusts a recorded verdict.
 */
export function parseAlm05ComposedReceipt(
	text: string,
	options: Alm05ReceiptValidationOptions,
): Alm05ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("ALM05_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("ALM05_RECEIPT_NOT_OBJECT");

	const reasons: Alm05ReceiptReason[] = [];
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	let artifactCount = 0;

	// ---- 1. Identity / schema / subject / scope ----------------------------
	if (root.schema !== ALM05_COMPOSED_RECEIPT_SCHEMA) {
		push("ALM05_SCHEMA_UNSUPPORTED", String(root.schema));
	}
	if (root.schemaVersion !== ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("ALM05_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	if (root.act !== ALM05_COMPOSED_ACT_ID) push("ALM05_DEFINITION_ACT_MISMATCH", String(root.act));
	const expectedOwner = options.expectedExecutionOwnerAct ?? ALM05_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("ALM05_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) {
		push("ALM05_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	}
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== ALM05_COMPOSED_SUBJECT_ID) {
		push("ALM05_SUBJECT_ID_MISMATCH", String(subject?.id));
	}
	if (subject === null || subject.scope !== ALM05_COMPOSED_SCOPE) {
		push("ALM05_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	}
	if (root.acceptedCurrentClaimed !== false) push("ALM05_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	if (root.productionRuntimeDelta !== "NONE") {
		push("ALM05_PRODUCTION_RUNTIME_DELTA", String(root.productionRuntimeDelta));
	}

	// ---- 2. Invocation / bounded argv / confined invocation root ------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	if (invocation === null) push("ALM05_INVOCATION_MISSING");
	else {
		if (invocation.runner !== "tools/formal-verification/verification/alm05.composed.campaign.ts") {
			push("ALM05_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		const startedAt = str(invocation.startedAt);
		if (startedAt === null || Number.isNaN(Date.parse(startedAt))) {
			push("ALM05_INVOCATION_STARTED_AT_INVALID");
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
			push("ALM05_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			if (
				rawOut.split("/").includes("..") ||
				!isAlm05ConfinedRepoPath(
					options.confinedEvidenceRoot ?? ALM05_COMPOSED_EVIDENCE_ROOT,
					rawOut,
				)
			) {
				push("ALM05_INVOCATION_ROOT_UNCONFINED", rawOut);
			} else invocationRoot = rawOut;
		}
	}

	// ---- 3. Execution subject + independent Git provenance ------------------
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
		headAfter === null ||
		treeAfter === null ||
		!COMMIT_RE.test(requestedRef) ||
		!COMMIT_RE.test(head) ||
		!COMMIT_RE.test(tree) ||
		!COMMIT_RE.test(headAfter) ||
		!COMMIT_RE.test(treeAfter) ||
		requestedRef !== head ||
		head !== headAfter ||
		tree !== treeAfter ||
		qs?.worktreeCleanBefore !== true ||
		qs?.worktreeCleanAfter !== true
	) {
		push("ALM05_EXECUTION_SUBJECT_INVALID");
	}
	const executionCommit = head;
	const executionTree = tree;

	// Independent Git provenance: the resolved tree must equal the recorded tree.
	if (executionCommit !== null && executionTree !== null) {
		const actualTree = options.provenance.resolveTree(executionCommit);
		if (actualTree === null) {
			push("ALM05_EXECUTION_SUBJECT_UNRESOLVABLE", executionCommit);
		} else if (actualTree !== executionTree) {
			push("ALM05_EXECUTION_TREE_MISMATCH", `${executionTree}!=${actualTree}`);
		}
	}
	if (options.expectedExecutionSubject) {
		if (
			executionCommit !== options.expectedExecutionSubject.commit ||
			executionTree !== options.expectedExecutionSubject.tree
		) {
			push("ALM05_EXECUTION_SUBJECT_MISMATCH");
		}
	}

	// ---- 4. Source-input closure --------------------------------------------
	const sourceInputs = asObj(root.sourceInputs);
	if (sourceInputs === null) {
		push("ALM05_SOURCE_INPUTS_ABSENT");
	} else {
		const closure = Array.isArray(sourceInputs.closure) ? (sourceInputs.closure as unknown[]) : [];
		const byPath = new Map<string, string>();
		for (const raw of closure) {
			const entry = asObj(raw);
			const path = entry !== null ? str(entry.path) : null;
			const sha = entry !== null ? entry.sha256 : null;
			if (path === null || !isSha(sha)) {
				push("ALM05_SOURCE_INPUT_ENTRY_MALFORMED");
				continue;
			}
			if (byPath.has(path)) {
				push("ALM05_SOURCE_INPUT_DUPLICATE", path);
				continue;
			}
			byPath.set(path, sha);
			recordedInputs[path] = sha;
		}
		for (const required of ALM05_ROSTER_PATHS) {
			if (!byPath.has(required)) {
				push("ALM05_SOURCE_INPUT_REQUIRED_MISSING", required);
			}
		}
		const recomputed = closureFingerprintOf(
			[...byPath.entries()].map(([path, sha256]) => ({ path, sha256 })),
		);
		const recordedFp = isSha(sourceInputs.closureFingerprint)
			? sourceInputs.closureFingerprint
			: null;
		const recordedFpAfter = isSha(sourceInputs.closureFingerprintAfter)
			? sourceInputs.closureFingerprintAfter
			: null;
		if (recomputed === null) push("ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		else {
			if (recordedFp !== recomputed) push("ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
			if (recordedFpAfter !== null && recordedFpAfter !== recordedFp) {
				push("ALM05_SOURCE_CLOSURE_DRIFT_BEFORE_AFTER");
			}
		}
		if (executionCommit !== null) {
			for (const [path, sha] of byPath) {
				const actual = options.provenance.readBlobSha256(executionCommit, path);
				if (actual === null) {
					push("ALM05_SOURCE_INPUT_BLOB_UNRESOLVABLE", path);
				} else if (actual !== sha) {
					push("ALM05_SOURCE_INPUT_CHANGED_LOAD_BEARING_FILE", `${path}:${sha}!=${actual}`);
				}
			}
		}
	}

	// ---- 5. Required phase roster + per-phase artifact digests ---------------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as unknown[]) : null;
	if (phasesRaw === null) {
		push("ALM05_PHASES_ABSENT");
	} else {
		const phaseById = new Map<string, Json>();
		for (const raw of phasesRaw) {
			const phase = asObj(raw);
			const id = phase !== null ? str(phase.phaseId) : null;
			if (phase === null || id === null) {
				push("ALM05_PHASE_MALFORMED");
				continue;
			}
			if (phaseById.has(id)) {
				push("ALM05_PHASE_DUPLICATE", id);
				continue;
			}
			phaseById.set(id, phase);
		}
		for (const required of ALM05_COMPOSED_PHASE_ROSTER) {
			if (!phaseById.has(required)) push("ALM05_PHASE_REQUIRED_MISSING", required);
		}
		for (const [id, phase] of phaseById) {
			if (!(ALM05_COMPOSED_PHASE_ROSTER as readonly string[]).includes(id)) {
				push("ALM05_PHASE_FOREIGN", id);
				continue;
			}
			const phaseId = id as Alm05ComposedPhaseId;
			if (phase.status !== "PASS") push("ALM05_PHASE_NOT_PASS", `${id}:${String(phase.status)}`);
			if (phase.exit !== 0) push("ALM05_PHASE_NONZERO_EXIT", `${id}:${String(phase.exit)}`);
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as unknown[]) : [];
			const artifactByPath = new Map<string, string>();
			for (const raw of artifacts) {
				const a = asObj(raw);
				const p = a !== null ? str(a.path) : null;
				const sha = a !== null ? a.sha256 : null;
				if (p === null || !isSha(sha)) {
					push("ALM05_PHASE_ARTIFACT_MALFORMED", id);
					continue;
				}
				if (artifactByPath.has(p)) {
					push("ALM05_PHASE_ARTIFACT_DUPLICATE", `${id}:${p}`);
					continue;
				}
				artifactByPath.set(p, sha);
				artifactCount += 1;
			}
			for (const requiredFile of ALM05_PHASE_ARTIFACT_FILES[phaseId]) {
				if (!artifactByPath.has(requiredFile)) {
					push("ALM05_PHASE_ARTIFACT_REQUIRED_MISSING", `${id}:${requiredFile}`);
				}
			}
			if (invocationRoot !== null) {
				for (const [rel, sha] of artifactByPath) {
					const actual = options.evidence.sha256(`${invocationRoot}/${rel}`);
					if (actual === null) {
						push("ALM05_PHASE_ARTIFACT_UNREADABLE", `${id}:${rel}`);
					} else if (actual !== sha) {
						push("ALM05_OUTPUT_DIGEST_INVALID", `${id}:${rel}`);
					}
				}
			}
		}
	}

	// ---- 6. Oracle subkeys (13 exact, each once) ----------------------------
	const oracle = asObj(root.oracle);
	const oracleSubkeys =
		oracle !== null && Array.isArray(oracle.subkeys) ? (oracle.subkeys as unknown[]) : null;
	if (oracleSubkeys === null) {
		push("ALM05_ORACLE_SUBKEYS_ABSENT");
	} else {
		const seen = new Set<string>();
		for (const raw of oracleSubkeys) {
			const row = asObj(raw);
			const key = row !== null ? str(row.key) : null;
			if (key === null) {
				push("ALM05_ORACLE_SUBKEY_MALFORMED");
				continue;
			}
			if (seen.has(key)) {
				push("ALM05_ORACLE_SUBKEY_DUPLICATE", key);
				continue;
			}
			seen.add(key);
			if (!(ALM05_ORACLE_SUBKEYS as readonly string[]).includes(key)) {
				push("ALM05_ORACLE_SUBKEY_FOREIGN", key);
			}
			if (row?.emitted !== true) push("ALM05_ORACLE_SUBKEY_NOT_EMITTED", key);
		}
		for (const required of ALM05_ORACLE_SUBKEYS) {
			if (!seen.has(required)) push("ALM05_ORACLE_SUBKEY_REQUIRED_MISSING", required);
		}
	}

	// ---- 7. 14 intended semantic mutation diagnostics -----------------------
	const mutants = Array.isArray(root.mutations) ? (root.mutations as unknown[]) : null;
	if (mutants === null) {
		push("ALM05_MUTATIONS_ABSENT");
	} else {
		const seen = new Set<string>();
		for (const raw of mutants) {
			const m = asObj(raw);
			const id = m !== null ? str(m.id) : null;
			if (id === null) {
				push("ALM05_MUTATION_MALFORMED");
				continue;
			}
			if (seen.has(id)) {
				push("ALM05_MUTATION_DUPLICATE", id);
				continue;
			}
			seen.add(id);
			if (!(ALM05_MUTATION_IDS as readonly string[]).includes(id)) {
				push("ALM05_MUTATION_FOREIGN", id);
				continue;
			}
			const intended = ALM05_MUTATION_OBLIGATIONS[id];
			if (str(m?.intendedObligation) !== intended) {
				push("ALM05_MUTATION_WRONG_INTENDED_CAUSE", `${id}:${String(m?.intendedObligation)}`);
			}
			if (m?.killed !== true) push("ALM05_MUTATION_NOT_KILLED", id);
			if (m?.cause !== "postcondition") {
				push("ALM05_MUTATION_NON_POSTCONDITION_CAUSE", `${id}:${String(m?.cause)}`);
			}
			if (m?.restored !== true) push("ALM05_MUTATION_RESTORE_INCOMPLETE", id);
		}
		for (const required of ALM05_MUTATION_IDS) {
			if (!seen.has(required)) push("ALM05_MUTATION_REQUIRED_MISSING", required);
		}
	}

	// ---- 8. Required adverse controls ---------------------------------------
	const adverse = Array.isArray(root.adverseControls) ? (root.adverseControls as unknown[]) : null;
	if (adverse === null) {
		push("ALM05_ADVERSE_CONTROLS_ABSENT");
	} else {
		const seen = new Set<string>();
		for (const raw of adverse) {
			const a = asObj(raw);
			const id = a !== null ? str(a.id) : null;
			if (id === null) {
				push("ALM05_ADVERSE_CONTROL_MALFORMED");
				continue;
			}
			if (seen.has(id)) {
				push("ALM05_ADVERSE_CONTROL_DUPLICATE", id);
				continue;
			}
			seen.add(id);
			if (!(ALM05_ADVERSE_CONTROL_IDS as readonly string[]).includes(id)) {
				push("ALM05_ADVERSE_CONTROL_FOREIGN", id);
			}
			if (a?.refused !== true) push("ALM05_ADVERSE_CONTROL_NOT_REFUSED", id);
			if (a?.cause !== "intended") push("ALM05_ADVERSE_CONTROL_WRONG_CAUSE", id);
		}
		for (const required of ALM05_ADVERSE_CONTROL_IDS) {
			if (!seen.has(required)) push("ALM05_ADVERSE_CONTROL_REQUIRED_MISSING", required);
		}
	}

	// ---- 9. False verified/accepted metadata must never be trusted -----------
	const verifiedClaimed = root.verified === true;
	const acceptedClaimed = root.accepted === true;
	if (verifiedClaimed && reasons.length > 0) push("ALM05_FALSE_VERIFIED_METADATA");
	if (acceptedClaimed && reasons.length > 0) push("ALM05_FALSE_ACCEPTED_METADATA");

	// ---- 10. Derived final phase identity -----------------------------------
	if (root.finalPhaseId !== undefined && root.finalPhaseId !== ALM05_FINAL_PHASE_ID) {
		push("ALM05_FINAL_PHASE_ID_MISMATCH", String(root.finalPhaseId));
	}

	// ---- 11. INDEPENDENT content re-validation (C10/W1b) --------------------
	// Structure + digest equality proves BYTE INTEGRITY, never meaning. The same
	// confined evidence reader re-reads every bound artifact and the immutable
	// model blob is read through the independent Git provenance, so a
	// digest-correct but empty/failing/foreign/forged artifact is refused here —
	// producer success and a structurally complete receipt never bypass this.
	if (invocationRoot === null) {
		push("ALM05_CONTENT_INVOCATION_ROOT_UNRESOLVED");
	} else {
		const contentVerdict = validateAlm05ReceiptContent({
			receipt: root,
			readArtifact: (name) => options.evidence.readText(`${invocationRoot}/${name}`),
			readModelSource: () =>
				executionCommit !== null
					? options.provenance.readBlobText(executionCommit, ALM05_MODEL_SOURCE_PATH)
					: null,
		});
		for (const reason of contentVerdict.reasons) {
			push(`ALM05_CONTENT_REFUSED:${reason.code}`, reason.detail);
		}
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

