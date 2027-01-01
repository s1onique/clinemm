// ACT-CLINEMM-OPD-03-C8 — W1 ADMISSION-SEAM CONTROLS FOR THE OPD-03 C8
// COMPOSED RECEIPT.
//
// The POSITIVE fixture is a COHERENT SYNTHETIC receipt (clearly labeled
// TEST_FIXTURE, never a qualification claim) built from the family's own frozen
// declarations. Each negative control mutates ONE load-bearing fact and requires
// the ACTUAL receiving parser to REFUSE it for the intended reason.
//
// These are DEVELOPMENT-ONLY structural/integration controls over the real
// parser and the real frozen denominator. They are NOT the fresh native
// campaign and they never assert CURRENT.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
	OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_E_IDS,
	OPD03_C8_E_SUBKEYS,
	OPD03_C8_EXECUTION_OWNER_ACT_ID,
	OPD03_C8_FINAL_PHASE_ID,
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
import type {
	ComposedProofParseOptions,
	ComposedProofProvenance,
} from "./composed-proof-family.ts";
import {
	OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS,
	parseOpd03C8ComposedReceipt,
} from "./opd03c8.composed.receipt.ts";

const COMMIT = "1".repeat(40);
const TREE = "2".repeat(40);
const INVOCATION_ROOT = `${OPD03_C8_COMPOSED_EVIDENCE_ROOT}/invocation-w1-fixture`;

const sha = (text: string): string =>
	createHash("sha256").update(text).digest("hex");

/** Synthetic committed-snapshot bytes for a bound input path. */
const syntheticBytes = (path: string): string => `c8-fixture-bytes:${path}`;

const OMITTED_ROLE_PATH = "apps/vscode/src/sdk/message-translator.ts";

function options(drifted?: string): ComposedProofParseOptions {
	return {
		evidence: {
			readText: () => null,
			sha256: (relPath) => {
				const known = OPD03_C8_REQUIRED_INPUTS.some(
					(s) => s.path === relPath,
				);
				if (!known) return null;
				// A DRIFTED path yields different committed bytes, exactly as a
				// real snapshot change would.
				if (drifted === relPath) return sha(`drifted:${relPath}`);
				return sha(syntheticBytes(relPath));
			},
		},
		provenance: {} as unknown as ComposedProofProvenance,
		expectedExecutionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
		expectedExecutionSubject: { commit: COMMIT, tree: TREE },
		confinedEvidenceRoot: OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	};
}

function buildPositiveReceipt(): Record<string, unknown> {
	const recordedInputs: Record<string, string> = {};
	const recordedInputRoles: Record<string, string> = {};
	for (const spec of OPD03_C8_REQUIRED_INPUTS) {
		recordedInputs[spec.path] = sha(syntheticBytes(spec.path));
		recordedInputRoles[spec.path] = spec.role;
	}

	const eRoster = OPD03_C8_E_IDS.map((id) => ({
		id,
		subkeys: (OPD03_C8_E_SUBKEYS[id] ?? []).map((key) => ({
			key,
			observed: true,
			evidenceClass: "SYNTHETIC_FIXTURE",
		})),
	}));

	const mutants = OPD03_C8_MUTATION_IDS.map((id) => ({
		id,
		obligation: OPD03_C8_MUTATION_OBLIGATIONS[id],
		layer: OPD03_C8_PROOF_MUTANT_IDS.includes(id) ? "proof" : "executable",
		rejected: true,
		cause: "semantic",
		restored: true,
	}));

	return {
		schema: OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
		subjectId: OPD03_C8_COMPOSED_SUBJECT_ID,
		scope: OPD03_C8_COMPOSED_SCOPE,
		executionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
		executionSubject: { commit: COMMIT, tree: TREE },
		invocationRoot: INVOCATION_ROOT,
		phases: OPD03_C8_COMPOSED_PHASE_ROSTER.map((id) => ({
			id,
			exit: OPD03_C8_PHASE_EXPECTED_EXIT[id],
			executions: 1,
			detail: "synthetic-fixture",
		})),
		finalPhaseId: OPD03_C8_FINAL_PHASE_ID,
		finalPhase: { id: OPD03_C8_FINAL_PHASE_ID, exit: 0 },
		recordedInputs,
		recordedInputRoles,
		recordedTools: {
			dafny: OPD03_C8_PINNED_DAFNY_VERSION,
			solver_version: OPD03_C8_PINNED_Z3_VERSION,
			solver_kind: OPD03_C8_PINNED_Z3_KIND,
			elm: OPD03_C8_PINNED_ELM_VERSION,
			bun: OPD03_C8_PINNED_BUN_VERSION,
			node_major: String(OPD03_C8_PINNED_NODE_MAJOR),
		},
		recordedPinnedEnv: { flake_lock: "synthetic-fixture" },
		eRoster,
		mutants,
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
			{ id: "elm-policy-kernels", exit: 0 },
			{ id: "turn-phase-contract", exit: 0 },
			{ id: "lifecycle-transition-contract", exit: 0 },
			{ id: "completion-presentation-contract", exit: 0 },
			{ id: "dogfood-feature-conservation", exit: 0 },
			{ id: "extension-lint", exit: 0 },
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
			loadedPath:
				"apps/vscode/elm/pause-authority/vendor/pause-authority.js",
		},
		verdict: "PASS",
	};
}

/** Mutate one fact on a deep copy and require the parser to REFUSE it. */
function refuses(
	mutate: (r: Record<string, unknown>) => void,
	expectedCodeFragment: string,
): void {
	const receipt = buildPositiveReceipt();
	mutate(receipt);
	const parsed = parseOpd03C8ComposedReceipt(
		JSON.stringify(receipt),
		options(),
	);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.parseError ?? "").toContain(expectedCodeFragment);
}

describe("OPD03-C8 W1 — Q09 positive fixture (TEST_FIXTURE, not qualification)", () => {
	it("accepts the coherent synthetic receipt with exact closure", () => {
		const parsed = parseOpd03C8ComposedReceipt(
			JSON.stringify(buildPositiveReceipt()),
			options(),
		);
		expect(parsed.parseError).toBeNull();
		expect(parsed.acceptanceValid).toBe(true);
		expect(Object.keys(parsed.recordedInputs).length).toBe(
			OPD03_C8_REQUIRED_INPUTS.length,
		);
	});
});

describe("OPD03-C8 W1 — Q02 omitted-role blind spot (the C6 defect)", () => {
	it("refuses when ONLY the omitted message-translator.ts drifts", () => {
		// The 15 legacy C6 inputs are byte-exact; the load-bearing omitted role
		// is the only changed file, and the closure must refuse it.
		const parsed = parseOpd03C8ComposedReceipt(
			JSON.stringify(buildPositiveReceipt()),
			options(OMITTED_ROLE_PATH),
		);
		expect(parsed.acceptanceValid).toBe(false);
		expect(parsed.parseError).toBe("OPD03C8_RECEIPT_INPUT_DIGEST_MISMATCH");
	});

	it("refuses a receipt that omits the omitted role entirely", () => {
		refuses((r) => {
			const inputs = r.recordedInputs as Record<string, string>;
			delete inputs[OMITTED_ROLE_PATH];
		}, "OPD03C8_RECEIPT_INPUT_DIGEST_INVALID");
	});
});

describe("OPD03-C8 W1 — Q03 independent required denominator", () => {
	it("refuses an EXTRA/foreign input entry", () => {
		refuses((r) => {
			(r.recordedInputs as Record<string, string>)["apps/vscode/src/sdk/foreign.ts"] =
				sha("foreign");
		}, "OPD03C8_RECEIPT_INPUT_FOREIGN");
	});

	it("refuses a wrong ROLE for a required path", () => {
		refuses((r) => {
			(r.recordedInputRoles as Record<string, string>)[OMITTED_ROLE_PATH] =
				"production:not-the-role";
		}, "OPD03C8_RECEIPT_INPUT_ROLE_MISMATCH");
	});

	it("refuses a forged digest that does not match the snapshot", () => {
		refuses((r) => {
			(r.recordedInputs as Record<string, string>)[OMITTED_ROLE_PATH] = sha(
				"forged",
			);
		}, "OPD03C8_RECEIPT_INPUT_DIGEST_MISMATCH");
	});

	it("refuses a malformed digest", () => {
		refuses((r) => {
			(r.recordedInputs as Record<string, string>)[OMITTED_ROLE_PATH] =
				"not-a-sha";
		}, "OPD03C8_RECEIPT_INPUT_DIGEST_INVALID");
	});
});

describe("OPD03-C8 W1 — Q04 artifact and toolchain identity", () => {
	it("refuses loaded artifact bytes that differ from committed bytes", () => {
		refuses((r) => {
			(r.artifact as Record<string, unknown>).loadedSha256 = sha(
				"substituted-artifact",
			);
		}, "OPD03C8_RECEIPT_ARTIFACT_LOAD_DIVERGENCE");
	});

	it("refuses regenerated bytes that differ from committed bytes", () => {
		refuses((r) => {
			(r.artifact as Record<string, unknown>).regeneratedSha256 = sha(
				"stale-regeneration",
			);
		}, "OPD03C8_RECEIPT_ARTIFACT_REGENERATION_DIVERGENCE");
	});

	it("refuses a mismatched solver version pin", () => {
		refuses((r) => {
			(r.recordedTools as Record<string, string>).solver_version = "4.13.0";
		}, "OPD03C8_RECEIPT_SOLVER_VERSION_MISMATCH");
	});

	it("refuses a mismatched solver kind", () => {
		refuses((r) => {
			(r.recordedTools as Record<string, string>).solver_kind = "cvc5";
		}, "OPD03C8_RECEIPT_SOLVER_KIND_MISMATCH");
	});
});

describe("OPD03-C8 W1 — Q05 snapshot, scope and invocation custody", () => {
	it("refuses a wrong execution subject (commit/tree)", () => {
		refuses((r) => {
			(r.executionSubject as Record<string, string>).tree = "f".repeat(40);
		}, "OPD03C8_RECEIPT_SUBJECT_PROVENANCE_MISMATCH");
	});

	it("refuses a wrong subject identity", () => {
		refuses((r) => {
			r.subjectId = "opd03c6.legacy-narrow-subject";
		}, "OPD03C8_RECEIPT_SUBJECT_MISMATCH");
	});

	it("refuses a wrong scope", () => {
		refuses((r) => {
			r.scope = "SOME_OTHER_SCOPE";
		}, "OPD03C8_RECEIPT_SCOPE_MISMATCH");
	});

	it("refuses a wrong schema", () => {
		refuses((r) => {
			r.schema = "OPD03C6_COMPOSED_PROOF_RECEIPT";
		}, "OPD03C8_RECEIPT_SCHEMA_MISMATCH");
	});

	it("refuses an invocation root outside the ACT evidence root", () => {
		refuses((r) => {
			r.invocationRoot = ".factory/evidence/SOME-OTHER-ACT/invocation";
		}, "OPD03C8_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT");
	});

	it("refuses an invocation root escaping via ..", () => {
		refuses((r) => {
			r.invocationRoot = `${OPD03_C8_COMPOSED_EVIDENCE_ROOT}/../escape`;
		}, "OPD03C8_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT");
	});
});

describe("OPD03-C8 W1 — Q06 E-roster subkey integrity", () => {
	it("refuses a missing E row", () => {
		refuses((r) => {
			(r.eRoster as unknown[]).pop();
		}, "OPD03C8_RECEIPT_E_ROSTER_SIZE_MISMATCH");
	});

	it("refuses a duplicated E row id", () => {
		refuses((r) => {
			const rows = r.eRoster as { id: string }[];
			rows[rows.length - 1]!.id = "E01";
		}, "OPD03C8_RECEIPT_E_ROW_DUPLICATE");
	});

	it("refuses an unobserved subkey (static roster text is not a result)", () => {
		refuses((r) => {
			const rows = r.eRoster as {
				id: string;
				subkeys: { observed: boolean }[];
			}[];
			const e21 = rows.find((x) => x.id === "E21")!;
			e21.subkeys[0]!.observed = false;
		}, "OPD03C8_RECEIPT_E_SUBKEY_NOT_OBSERVED");
	});

	it("refuses an omitted E21 real-producer subkey", () => {
		refuses((r) => {
			const rows = r.eRoster as { id: string; subkeys: { key: string }[] }[];
			const e21 = rows.find((x) => x.id === "E21")!;
			e21.subkeys = e21.subkeys.filter(
				(s) => s.key !== "s1a-real-producer-committed-fact",
			);
		}, "OPD03C8_RECEIPT_E_SUBKEY_SIZE_MISMATCH");
	});

	it("refuses a foreign subkey on a row", () => {
		refuses((r) => {
			const rows = r.eRoster as { id: string; subkeys: { key: string }[] }[];
			const e01 = rows.find((x) => x.id === "E01")!;
			e01.subkeys[0]!.key = "invented-subkey";
		}, "OPD03C8_RECEIPT_E_SUBKEY_FOREIGN");
	});
});


