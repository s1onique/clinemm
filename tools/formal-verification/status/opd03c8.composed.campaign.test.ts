// ACT-CLINEMM-OPD-03-C8 — W1 COLLECTOR + FAMILY-DISPATCH ADMISSION CONTROLS.
//
// Drives the REAL repository-owned campaign entrypoint collector
// (`collectOpd03C8ComposedReceipt`) into the REAL independent parser, and
// exercises Q01 family-dispatch admission through the REAL incumbent
// `composed-proof-family.ts` dispatch. All fixtures are clearly labeled
// SYNTHETIC TEST_FIXTURE and never assert CURRENT.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
	OPD03_C8_COMPOSED_BINDING_KIND,
	OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_E_IDS,
	OPD03_C8_E_SUBKEYS,
	OPD03_C8_EXECUTION_OWNER_ACT_ID,
	OPD03_C8_MUTATION_IDS,
	OPD03_C8_MUTATION_OBLIGATIONS,
	OPD03_C8_PHASE_EXPECTED_EXIT,
	OPD03_C8_PINNED_BUN_VERSION,
	OPD03_C8_PINNED_DAFNY_VERSION,
	OPD03_C8_PINNED_ELM_VERSION,
	OPD03_C8_PINNED_NODE_MAJOR,
	OPD03_C8_PINNED_Z3_KIND,
	OPD03_C8_PINNED_Z3_VERSION,
	OPD03_C8_PROOF_MUTANT_IDS,
	OPD03_C8_REQUIRED_INPUTS,
} from "../verification/opd03c8.composed.roster.ts";
import {
	collectOpd03C8ComposedReceipt,
	type Opd03C8CollectionInput,
} from "../verification/opd03c8.composed.campaign.ts";
import {
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import {
	OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS,
	parseOpd03C8ComposedReceipt,
} from "./opd03c8.composed.receipt.ts";
import type { ComposedProofProvenance } from "./composed-proof-family.ts";

const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const OUT_DIR = `${OPD03_C8_COMPOSED_EVIDENCE_ROOT}/invocation-w1-collector`;

const sha = (text: string): string =>
	createHash("sha256").update(text).digest("hex");

const bytes = (path: string): string => `c8-collector-fixture:${path}`;

function buildInput(omitPath?: string): Opd03C8CollectionInput {
	return {
		executionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
		executionCommit: COMMIT,
		executionTree: TREE,
		outDirRelative: OUT_DIR,
		worktreeCleanBefore: true,
		worktreeCleanAfter: true,
		sourceClosure: OPD03_C8_REQUIRED_INPUTS.filter(
			(s) => s.path !== omitPath,
		).map((s) => ({ path: s.path, sha256: sha(bytes(s.path)) })),
		phases: OPD03_C8_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
			phaseId,
			exit: OPD03_C8_PHASE_EXPECTED_EXIT[phaseId],
			executions: 1,
			artifacts: [],
		})),
		eRoster: OPD03_C8_E_IDS.map((id) => ({
			id,
			subkeys: (OPD03_C8_E_SUBKEYS[id] ?? []).map((key) => ({
				key,
				observed: true,
				evidenceClass: "SYNTHETIC_FIXTURE" as const,
			})),
		})),
		mutants: OPD03_C8_MUTATION_IDS.map((id) => ({
			id,
			obligation: OPD03_C8_MUTATION_OBLIGATIONS[id] as string,
			layer: OPD03_C8_PROOF_MUTANT_IDS.includes(id)
				? ("proof" as const)
				: ("executable" as const),
			rejected: true,
			cause: "semantic",
			restored: true,
		})),
		dafny: {
			verify: { subcommand: "dafny verify", exit: 0, errors: 0 },
			audit: { subcommand: "dafny audit", exit: 0, findings: 0 },
		},
		correspondence: {
			compiledRows: 102,
			productionRows: 30,
			comparatorControls: 32,
			divergences: 0,
		},
		gates: [
			{ id: "repository-hygiene", exit: 0 },
			{ id: "extension-typecheck", exit: 0 },
			{ id: "root-lint", exit: 1 },
		],
		rootLint: {
			disposition: "BASELINE_LINT_CONSERVED",
			rawExit: 1,
			newOrWorsened: 0,
			truncated: false,
			errors: OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS.map((e) => ({ ...e })),
		},
		artifact: {
			committedSha256: sha("committed-pause-authority"),
			regeneratedSha256: sha("committed-pause-authority"),
			loadedSha256: sha("committed-pause-authority"),
			loadedPath: "apps/vscode/elm/pause-authority/vendor/pause-authority.js",
		},
		recordedTools: {
			dafny: OPD03_C8_PINNED_DAFNY_VERSION,
			solver_version: OPD03_C8_PINNED_Z3_VERSION,
			solver_kind: OPD03_C8_PINNED_Z3_KIND,
			elm: OPD03_C8_PINNED_ELM_VERSION,
			bun: OPD03_C8_PINNED_BUN_VERSION,
			node_major: String(OPD03_C8_PINNED_NODE_MAJOR),
		},
		recordedPinnedEnv: { flake_lock: "synthetic-fixture" },
	};
}

const parseOptions = {
	evidence: {
		readText: () => null,
		sha256: (relPath: string): string | null => {
			const known = OPD03_C8_REQUIRED_INPUTS.some((s) => s.path === relPath);
			return known ? sha(bytes(relPath)) : null;
		},
	},
	provenance: {} as unknown as ComposedProofProvenance,
	expectedExecutionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
	expectedExecutionSubject: { commit: COMMIT, tree: TREE },
	confinedEvidenceRoot: OPD03_C8_COMPOSED_EVIDENCE_ROOT,
};

describe("OPD03-C8 W1 — collector -> independent parser integration", () => {
	it("collects a coherent fixture and the real parser ACCEPTS it", () => {
		const collected = collectOpd03C8ComposedReceipt(buildInput());
		expect(collected.failures).toEqual([]);
		expect(collected.accepted).toBe(true);

		const parsed = parseOpd03C8ComposedReceipt(
			JSON.stringify(collected.receipt),
			parseOptions,
		);
		expect(parsed.parseError).toBeNull();
		expect(parsed.acceptanceValid).toBe(true);
	});

	it("collector FAILS CLOSED when the omitted message-translator.ts is absent", () => {
		const collected = collectOpd03C8ComposedReceipt(
			buildInput("apps/vscode/src/sdk/message-translator.ts"),
		);
		expect(collected.accepted).toBe(false);
		expect(
			collected.failures.some((f) =>
				f.includes(
					"OPD03C8_COLLECT_CLOSURE_MISSING:apps/vscode/src/sdk/message-translator.ts",
				),
			),
		).toBe(true);
		// And the independent parser cannot accept the resulting receipt either.
		const parsed = parseOpd03C8ComposedReceipt(
			JSON.stringify(collected.receipt),
			parseOptions,
		);
		expect(parsed.acceptanceValid).toBe(false);
	});

	it("collector refuses an unconfined out-dir", () => {
		const input = buildInput();
		const bad = {
			...input,
			outDirRelative: ".factory/evidence/SOME-OTHER-ACT/invocation",
		};
		const collected = collectOpd03C8ComposedReceipt(bad);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain(
			"OPD03C8_COLLECT_OUT_DIR_UNCONFINED",
		);
	});

	it("collector refuses a surviving mutant", () => {
		const input = buildInput();
		const mutants = input.mutants.map((m, i) =>
			i === 0 ? { ...m, rejected: false } : m,
		);
		const collected = collectOpd03C8ComposedReceipt({ ...input, mutants });
		expect(collected.accepted).toBe(false);
		expect(collected.failures.some((f) => f.includes("SURVIVOR"))).toBe(true);
	});
});

describe("OPD03-C8 W1 — Q01 family dispatch / admission (no invented CURRENT)", () => {
	it("resolves the registered C8 family adapter by its binding discriminator", () => {
		const adapter = composedProofFamilyFor(OPD03_C8_COMPOSED_BINDING_KIND);
		expect(adapter).not.toBeNull();
		expect(adapter?.subjectId).toBe(OPD03_C8_COMPOSED_SUBJECT_ID);
		expect(adapter?.scope).toBe(OPD03_C8_COMPOSED_SCOPE);
		expect(adapter?.confinedEvidenceRoot).toBe(OPD03_C8_COMPOSED_EVIDENCE_ROOT);
		expect(adapter?.executionOwnerAct).toBe(
			OPD03_C8_EXECUTION_OWNER_ACT_ID,
		);
		expect(adapter?.requiredInputs.length).toBe(
			OPD03_C8_REQUIRED_INPUTS.length,
		);
		expect(isComposedProofBindingKind(OPD03_C8_COMPOSED_BINDING_KIND)).toBe(
			true,
		);
	});

	it("refuses an unknown/empty binding discriminator (no wildcard family)", () => {
		expect(composedProofFamilyFor("")).toBeNull();
		expect(composedProofFamilyFor("unknown-binding-kind")).toBeNull();
		expect(isComposedProofBindingKind("")).toBe(false);
		expect(isComposedProofBindingKind(null)).toBe(false);
	});

	it("closure matching requires the exact frozen roster (omission refuses)", () => {
		const adapter = composedProofFamilyFor(OPD03_C8_COMPOSED_BINDING_KIND)!;
		const reg = {
			subjectId: OPD03_C8_COMPOSED_SUBJECT_ID,
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: OPD03_C8_COMPOSED_SCOPE,
		};
		const baseBinding = {
			kind: OPD03_C8_COMPOSED_BINDING_KIND,
			subjectId: OPD03_C8_COMPOSED_SUBJECT_ID,
			qualificationScope: OPD03_C8_COMPOSED_SCOPE,
			schema: adapter.schema,
			schemaVersion: adapter.schemaVersion,
			requiredPhases: adapter.phaseRoster,
			finalPhaseId: adapter.finalPhaseId,
			requiredScopes: adapter.requiredPhaseScopes,
			requiredInputs: adapter.requiredInputs,
			executionOwnerAct: adapter.executionOwnerAct,
			confinedEvidenceRoot: adapter.confinedEvidenceRoot ?? undefined,
		};
		// Exact closure matches.
		expect(composedProofClosureMatches(reg, baseBinding)).toBe(true);
		// Omitting the load-bearing omitted role refuses.
		const omitted = {
			...baseBinding,
			requiredInputs: baseBinding.requiredInputs.filter(
				(i) => i.path !== "apps/vscode/src/sdk/message-translator.ts",
			),
		};
		expect(composedProofClosureMatches(reg, omitted)).toBe(false);
		// A wrong scope refuses.
		expect(
			composedProofClosureMatches(reg, {
				...baseBinding,
				qualificationScope: "SOME_OTHER_SCOPE",
			}),
		).toBe(false);
	});
});

