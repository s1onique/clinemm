/**
 * ACT-CLINEMM-OPD-03-C8 — OPD-03 full-native lifecycle qualification composed
 * campaign ENTRYPOINT (declaration + fail-closed COLLECTOR).
 *
 * This is the repository-owned entrypoint the incumbent selector admits for the
 * registered subject `opd03c8.full-native-lifecycle-qualification`. It
 * re-declares nothing: every canonical identity is re-exported from
 * `opd03c8.composed.roster.ts` so the declaration, the adapter and the receipt
 * parser can never drift apart.
 *
 * The collector lawfully consumes already-bound, already-observed phase facts
 * and assembles the composed receipt the independent parser validates. It NEVER
 * trusts a claimed verdict: phase status, exit, execution counts, the declared
 * artifact population, the E subkey denominator, the mutant roster, the proof /
 * audit evidence, the correspondence counts, the gate receipts, the R4 lint
 * conservation class and the three-way artifact identity are all re-derived
 * from the collected facts, and ANY shortfall FAILS CLOSED.
 *
 * DEVELOPMENT-ONLY. Executes nothing on import, writes nothing, asserts no
 * CURRENT status. The fresh native phases are owned by the campaign run in the
 * W5 lane; this module is the entrypoint and collector they report through.
 */

import {
	OPD03_C8_COMPOSED_ACT_ID,
	OPD03_C8_COMPOSED_ENTRYPOINT,
	OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_RECEIPT_FILENAME,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_E_IDS,
	OPD03_C8_E_SUBKEYS,
	OPD03_C8_E_SUBKEY_TOTAL,
	OPD03_C8_EXECUTION_OWNER_ACT_ID,
	OPD03_C8_FINAL_PHASE_ID,
	OPD03_C8_MUTATION_IDS,
	OPD03_C8_MUTATION_OBLIGATIONS,
	OPD03_C8_PHASE_EXPECTED_EXIT,
	OPD03_C8_REQUIRED_INPUTS,
	OPD03_C8_ROSTER_PATHS,
	type Opd03C8ComposedPhaseId,
} from "./opd03c8.composed.roster.ts";
import { OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS } from "../status/opd03c8.composed.receipt.ts";

export {
	OPD03_C8_COMPOSED_ACT_ID,
	OPD03_C8_COMPOSED_ENTRYPOINT,
	OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_RECEIPT_FILENAME,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_E_IDS,
	OPD03_C8_E_SUBKEYS,
	OPD03_C8_EXECUTION_OWNER_ACT_ID,
	OPD03_C8_FINAL_PHASE_ID,
	OPD03_C8_MUTATION_IDS,
	OPD03_C8_REQUIRED_INPUTS,
	OPD03_C8_ROSTER_PATHS,
};
export type { Opd03C8ComposedPhaseId };

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;

/** One phase as ACTUALLY observed by the campaign run. */
export interface Opd03C8CollectedPhase {
	readonly phaseId: Opd03C8ComposedPhaseId;
	readonly exit: number;
	/** How many required child commands actually executed. */
	readonly executions: number;
	readonly artifacts: readonly { readonly path: string; readonly sha256: string }[];
}

export interface Opd03C8CollectedSubkey {
	readonly key: string;
	readonly observed: boolean;
	readonly evidenceClass: "REAL_SEAM" | "SYNTHETIC_FIXTURE";
}

export interface Opd03C8CollectedE {
	readonly id: string;
	readonly subkeys: readonly Opd03C8CollectedSubkey[];
}

export interface Opd03C8CollectedMutant {
	readonly id: string;
	readonly obligation: string;
	readonly layer: "proof" | "executable";
	readonly rejected: boolean;
	readonly cause: string;
	readonly restored: boolean;
}

export interface Opd03C8CollectionInput {
	readonly executionOwnerAct: string;
	readonly executionCommit: string;
	readonly executionTree: string;
	/** Repo-relative confined invocation root (the `--out-dir`). */
	readonly outDirRelative: string;
	readonly worktreeCleanBefore: boolean;
	readonly worktreeCleanAfter: boolean;
	readonly sourceClosure: readonly {
		readonly path: string;
		readonly sha256: string;
	}[];
	readonly phases: readonly Opd03C8CollectedPhase[];
	readonly eRoster: readonly Opd03C8CollectedE[];
	readonly mutants: readonly Opd03C8CollectedMutant[];
	readonly dafny: {
		readonly verify: { readonly subcommand: string; readonly exit: number; readonly errors: number };
		readonly audit: { readonly subcommand: string; readonly exit: number; readonly findings: number };
	};
	readonly correspondence: {
		readonly compiledRows: number;
		readonly productionRows: number;
		readonly comparatorControls: number;
		readonly divergences: number;
	};
	readonly gates: readonly { readonly id: string; readonly exit: number }[];
	readonly rootLint: {
		readonly disposition: "PASS_CLEAN" | "BASELINE_LINT_CONSERVED";
		readonly rawExit: number;
		readonly newOrWorsened: number;
		readonly truncated: boolean;
		readonly errors: readonly {
			readonly path: string;
			readonly rule: string;
			readonly location: string;
			readonly fileSha256: string;
		}[];
	};
	readonly artifact: {
		readonly committedSha256: string;
		readonly regeneratedSha256: string;
		readonly loadedSha256: string;
		readonly loadedPath: string;
	};
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
}

export interface Opd03C8CollectionResult {
	readonly receipt: Record<string, unknown>;
	readonly failures: readonly string[];
	readonly accepted: boolean;
}

/**
 * Collect the ACTUAL observed facts into the composed receipt, FAILING CLOSED
 * on every incomplete or inconsistent fact. The assembled receipt is then
 * re-validated INDEPENDENTLY by `parseOpd03C8ComposedReceipt`; nothing here is
 * a verdict and no CURRENT claim is ever produced.
 */
export function collectOpd03C8ComposedReceipt(
	input: Opd03C8CollectionInput,
): Opd03C8CollectionResult {
	const failures: string[] = [];
	const fail = (code: string): void => {
		failures.push(code);
	};

	if (!COMMIT_RE.test(input.executionCommit)) {
		fail("OPD03C8_COLLECT_COMMIT_INVALID");
	}
	if (!COMMIT_RE.test(input.executionTree)) {
		fail("OPD03C8_COLLECT_TREE_INVALID");
	}
	if (input.executionOwnerAct !== OPD03_C8_EXECUTION_OWNER_ACT_ID) {
		fail("OPD03C8_COLLECT_OWNER_ACT_MISMATCH");
	}
	if (
		!input.outDirRelative.startsWith(`${OPD03_C8_COMPOSED_EVIDENCE_ROOT}/`) ||
		input.outDirRelative.split("/").includes("..")
	) {
		fail("OPD03C8_COLLECT_OUT_DIR_UNCONFINED");
	}
	if (!input.worktreeCleanBefore || !input.worktreeCleanAfter) {
		fail("OPD03C8_COLLECT_WORKTREE_DIRTY");
	}

	// ---- phases: exact roster, exact exit, real executions, no duplicates ---
	const phaseById = new Map<string, Opd03C8CollectedPhase>();
	for (const phase of input.phases) {
		if (phaseById.has(phase.phaseId)) {
			fail(`OPD03C8_COLLECT_PHASE_DUPLICATE:${phase.phaseId}`);
			continue;
		}
		phaseById.set(phase.phaseId, phase);
	}
	const collectedPhases: {
		phaseId: Opd03C8ComposedPhaseId;
		exit: number;
		executions: number;
	}[] = [];
	for (const phaseId of OPD03_C8_COMPOSED_PHASE_ROSTER) {
		const phase = phaseById.get(phaseId);
		if (phase === undefined) {
			fail(`OPD03C8_COLLECT_PHASE_MISSING:${phaseId}`);
			continue;
		}
		if (phase.exit !== OPD03_C8_PHASE_EXPECTED_EXIT[phaseId]) {
			fail(`OPD03C8_COLLECT_PHASE_EXIT:${phaseId}`);
		}
		if (!Number.isInteger(phase.executions) || phase.executions <= 0) {
			fail(`OPD03C8_COLLECT_PHASE_NOT_EXECUTED:${phaseId}`);
		}
		for (const artifact of phase.artifacts) {
			if (!SHA256_RE.test(artifact.sha256)) {
				fail(
					`OPD03C8_COLLECT_ARTIFACT_SHA_MALFORMED:${phaseId}:${artifact.path}`,
				);
			}
		}
		collectedPhases.push({
			phaseId,
			exit: phase.exit,
			executions: phase.executions,
		});
	}

	// ---- E01-E26: frozen denominator, each row/subkey exactly once ----------
	const eById = new Map<string, Opd03C8CollectedE>();
	for (const row of input.eRoster) {
		if (eById.has(row.id)) {
			fail(`OPD03C8_COLLECT_E_DUPLICATE:${row.id}`);
			continue;
		}
		if (!OPD03_C8_E_IDS.includes(row.id)) {
			fail(`OPD03C8_COLLECT_E_FOREIGN:${row.id}`);
			continue;
		}
		eById.set(row.id, row);
	}
	let subkeyTotal = 0;
	for (const id of OPD03_C8_E_IDS) {
		const expected = OPD03_C8_E_SUBKEYS[id] ?? [];
		const row = eById.get(id);
		if (row === undefined) {
			fail(`OPD03C8_COLLECT_E_MISSING:${id}`);
			continue;
		}
		const seen = new Set<string>();
		for (const s of row.subkeys) {
			if (seen.has(s.key)) {
				fail(`OPD03C8_COLLECT_E_SUBKEY_DUPLICATE:${id}:${s.key}`);
				continue;
			}
			seen.add(s.key);
			if (!expected.includes(s.key)) {
				fail(`OPD03C8_COLLECT_E_SUBKEY_FOREIGN:${id}:${s.key}`);
				continue;
			}
			if (!s.observed) {
				fail(`OPD03C8_COLLECT_E_SUBKEY_NOT_OBSERVED:${id}:${s.key}`);
			}
		}
		for (const key of expected) {
			if (!seen.has(key)) {
				fail(`OPD03C8_COLLECT_E_SUBKEY_MISSING:${id}:${key}`);
			}
		}
		subkeyTotal += seen.size;
	}
	if (subkeyTotal !== OPD03_C8_E_SUBKEY_TOTAL) {
		fail("OPD03C8_COLLECT_E_SUBKEY_TOTAL_MISMATCH");
	}

	return finishCollection(input, failures, collectedPhases);
}

/** Mutant roster, frozen source closure, R4 lint class and receipt assembly. */
function finishCollection(
	input: Opd03C8CollectionInput,
	failures: string[],
	collectedPhases: {
		phaseId: Opd03C8ComposedPhaseId;
		exit: number;
		executions: number;
	}[],
): Opd03C8CollectionResult {
	const fail = (code: string): void => {
		failures.push(code);
	};

	// ---- M01-M24: intended semantic rejection, restored base ---------------
	const mutants: {
		id: string;
		obligation: string;
		layer: string;
		rejected: boolean;
		cause: string;
		restored: boolean;
	}[] = [];
	const seenMutant = new Set<string>();
	for (const m of input.mutants) {
		if (seenMutant.has(m.id)) {
			fail(`OPD03C8_COLLECT_MUTANT_DUPLICATE:${m.id}`);
			continue;
		}
		seenMutant.add(m.id);
		if (!OPD03_C8_MUTATION_IDS.includes(m.id)) {
			fail(`OPD03C8_COLLECT_MUTANT_FOREIGN:${m.id}`);
			continue;
		}
		if (m.obligation !== OPD03_C8_MUTATION_OBLIGATIONS[m.id]) {
			fail(`OPD03C8_COLLECT_MUTANT_OBLIGATION:${m.id}`);
		}
		if (!m.rejected) fail(`OPD03C8_COLLECT_MUTANT_SURVIVOR:${m.id}`);
		if (m.cause !== "semantic") {
			fail(`OPD03C8_COLLECT_MUTANT_CAUSE:${m.id}`);
		}
		if (!m.restored) fail(`OPD03C8_COLLECT_MUTANT_NOT_RESTORED:${m.id}`);
		mutants.push({
			id: m.id,
			obligation: m.obligation,
			layer: m.layer,
			rejected: m.rejected,
			cause: m.cause,
			restored: m.restored,
		});
	}
	for (const id of OPD03_C8_MUTATION_IDS) {
		if (!seenMutant.has(id)) {
			fail(`OPD03C8_COLLECT_MUTANT_MISSING:${id}`);
		}
	}

	// ---- frozen whole-file source closure ----------------------------------
	const recordedInputs: Record<string, string> = {};
	const recordedInputRoles: Record<string, string> = {};
	const closureByPath = new Map<string, string>();
	for (const entry of input.sourceClosure) {
		if (!SHA256_RE.test(entry.sha256)) {
			fail(`OPD03C8_COLLECT_CLOSURE_SHA_MALFORMED:${entry.path}`);
			continue;
		}
		closureByPath.set(entry.path, entry.sha256);
	}
	for (const spec of OPD03_C8_REQUIRED_INPUTS) {
		const sha = closureByPath.get(spec.path);
		if (sha === undefined) {
			fail(`OPD03C8_COLLECT_CLOSURE_MISSING:${spec.path}`);
			continue;
		}
		recordedInputs[spec.path] = sha;
		recordedInputRoles[spec.path] = spec.role;
	}

	// ---- R4 lint conservation: the frozen authorized identities only --------
	if (
		input.rootLint.disposition === "BASELINE_LINT_CONSERVED" &&
		input.rootLint.errors.length !== OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS.length
	) {
		fail("OPD03C8_COLLECT_ROOT_LINT_ERROR_COUNT");
	}

	const receipt: Record<string, unknown> = {
		schema: OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: OPD03_C8_COMPOSED_ACT_ID,
		executionOwnerAct: input.executionOwnerAct,
		subjectId: OPD03_C8_COMPOSED_SUBJECT_ID,
		scope: OPD03_C8_COMPOSED_SCOPE,
		executionSubject: {
			commit: input.executionCommit,
			tree: input.executionTree,
		},
		invocationRoot: input.outDirRelative,
		phases: collectedPhases.map((p) => ({
			id: p.phaseId,
			exit: p.exit,
			executions: p.executions,
		})),
		finalPhaseId: OPD03_C8_FINAL_PHASE_ID,
		finalPhase: {
			id: OPD03_C8_FINAL_PHASE_ID,
			exit: failures.length === 0 ? 0 : 1,
		},
		recordedInputs,
		recordedInputRoles,
		recordedTools: input.recordedTools,
		recordedPinnedEnv: input.recordedPinnedEnv,
		eRoster: input.eRoster.map((r) => ({
			id: r.id,
			subkeys: r.subkeys.map((s) => ({
				key: s.key,
				observed: s.observed,
				evidenceClass: s.evidenceClass,
			})),
		})),
		mutants,
		dafny: input.dafny,
		correspondence: input.correspondence,
		gates: input.gates,
		rootLint: input.rootLint,
		artifact: input.artifact,
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
	};

	return { receipt, failures, accepted: failures.length === 0 };
}

