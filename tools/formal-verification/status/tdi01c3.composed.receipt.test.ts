// ACT-CLINEMM-TDI-01-C4 — ADMISSION-SEAM CONTROLS FOR THE TDI COMPOSED RECEIPT.
//
// The positive fixture is a COHERENT SYNTHETIC receipt (clearly labeled) built
// from the family's own fixed rosters. Each negative control mutates ONE
// load-bearing field and requires the ACTUAL receiving parser to REFUSE it.
// These controls exercise the real admission seam — not manual inspection.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	TDI01_C3_COMPOSED_PHASE_ROSTER,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SOURCE_INPUTS,
	TDI01_C3_COMPOSED_SUBJECT_ID,
	TDI01_C3_FINAL_PHASE_ID,
} from "../verification/tdi01c3.composed.roster.ts";
import type {
	ComposedProofParseOptions,
	ComposedProofProvenance,
} from "./composed-proof-family.ts";
import { parseTdi01C3ComposedReceipt } from "./tdi01c3.composed.receipt.ts";

const COMMIT = "3333333333333333333333333333333333333333";
const TREE = "4444444444444444444444444444444444444444";
const INVOCATION_ROOT = `${TDI01_C3_COMPOSED_EVIDENCE_ROOT}/invocation-synthetic`;

const sha = (text: string): string =>
	createHash("sha256").update(text).digest("hex");

/** Synthetic committed-snapshot bytes for a bound input path. */
const syntheticBytes = (path: string): string => `synthetic-committed-bytes:${path}`;

const options: ComposedProofParseOptions = {
	evidence: {
		readText: () => null,
		sha256: (relPath) => {
			const known = TDI01_C3_COMPOSED_SOURCE_INPUTS.some((s) => s.path === relPath);
			return known ? sha(syntheticBytes(relPath)) : null;
		},
	},
	provenance: {} as unknown as ComposedProofProvenance,
	expectedExecutionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	expectedExecutionSubject: { commit: COMMIT, tree: TREE },
	confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
};

function buildReceipt(): Record<string, unknown> {
	const recordedInputs: Record<string, string> = {};
	for (const spec of TDI01_C3_COMPOSED_SOURCE_INPUTS) {
		recordedInputs[spec.path] = sha(syntheticBytes(spec.path));
	}
	return {
		schema: TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
		subjectId: TDI01_C3_COMPOSED_SUBJECT_ID,
		scope: TDI01_C3_COMPOSED_SCOPE,
		executionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
		executionSubject: { commit: COMMIT, tree: TREE },
		invocationRoot: INVOCATION_ROOT,
		phases: TDI01_C3_COMPOSED_PHASE_ROSTER.map((id) => ({
			id,
			exit: 0,
			detail: "synthetic",
		})),
		finalPhaseId: TDI01_C3_FINAL_PHASE_ID,
		finalPhase: { id: TDI01_C3_FINAL_PHASE_ID, exit: 0 },
		verdict: "PASS",
		recordedInputs,
		recordedTools: {
			dafny: "4.11.0",
			solver_version: "4.16.0",
			solver_kind: "z3",
			node: "22.22.3",
		},
		recordedPinnedEnv: {
			nixpkgs_rev: "a".repeat(40),
			flake_lock_sha256: "b".repeat(64),
		},
		recordedAudit: {
			subcommand: "dafny audit",
			"model.command": "dafny audit tdi01.toolchain-dependency-injection.dfy",
			"model.exit": "0",
			"model.findings": "0",
			"harness.command": "dafny audit tdi01.correspondence-harness.dfy",
			"harness.exit": "0",
			"harness.findings": "0",
		},
		recordedMutants: {
			exit: "0",
			allKilled: "true",
			hashesRestored: "true",
			baselineGreen: "true",
			modelKills: "15/15",
			productionKills: "15/15",
		},
	};
}

const text = (r: Record<string, unknown>): string => `${JSON.stringify(r, null, 2)}\n`;

describe("TDI01C3 composed receipt — admission-seam controls", () => {
	it("accepts the coherent synthetic positive fixture", () => {
		const out = parseTdi01C3ComposedReceipt(text(buildReceipt()), options);
		expect(out.parseError).toBeNull();
		expect(out.acceptanceValid).toBe(true);
	});

	it("refuses malformed JSON", () => {
		expect(parseTdi01C3ComposedReceipt("{", options).parseError).toBe(
			"TDI01C3_RECEIPT_MALFORMED",
		);
	});

	it("refuses a wrong subject", () => {
		const r = buildReceipt();
		r.executionSubject = { commit: "9".repeat(40), tree: TREE };
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_SUBJECT_PROVENANCE_MISMATCH",
		);
	});

	it("refuses a duplicated/wrong phase roster", () => {
		const r = buildReceipt();
		const phases = r.phases as Array<{ id: string; exit: number }>;
		r.phases = [phases[0], phases[0], phases[2], phases[3]];
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_PHASE_ROSTER_MISMATCH",
		);
	});

	it("refuses a non-clean phase exit", () => {
		const r = buildReceipt();
		const phases = r.phases as Array<{ id: string; exit: number }>;
		phases[3].exit = 1;
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_PHASE_NOT_CLEAN",
		);
	});

	it("refuses a missing required input digest", () => {
		const r = buildReceipt();
		const inputs = r.recordedInputs as Record<string, string>;
		delete inputs[TDI01_C3_COMPOSED_SOURCE_INPUTS[0].path];
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_INPUT_DIGEST_INVALID",
		);
	});

	it("refuses a stale input hash against the evaluated snapshot", () => {
		const r = buildReceipt();
		const inputs = r.recordedInputs as Record<string, string>;
		inputs["apps/vscode/src/sdk/SdkController.ts"] = "c".repeat(64);
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_INPUT_DIGEST_MISMATCH",
		);
	});

	it("refuses an OMITTED audit evidence block", () => {
		const r = buildReceipt();
		delete r.recordedAudit;
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_AUDIT_EVIDENCE_MISSING",
		);
	});

	it("refuses a lexical clean marker in place of the genuine audit invocation", () => {
		const r = buildReceipt();
		r.recordedAudit = { subcommand: "audit: clean" };
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_AUDIT_INVOCATION_NOT_PROVEN",
		);
	});

	it("refuses a failed audit exit", () => {
		const r = buildReceipt();
		(r.recordedAudit as Record<string, string>)["harness.exit"] = "1";
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_AUDIT_EXIT_NOT_CLEAN",
		);
	});

	it("refuses a non-zero audit finding count", () => {
		const r = buildReceipt();
		(r.recordedAudit as Record<string, string>)["model.findings"] = "1";
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_AUDIT_FINDINGS_NOT_ZERO",
		);
	});

	it("refuses an OMITTED mutant evidence block", () => {
		const r = buildReceipt();
		delete r.recordedMutants;
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_MUTANT_EVIDENCE_MISSING",
		);
	});

	it("refuses a failed mutant campaign exit", () => {
		const r = buildReceipt();
		(r.recordedMutants as Record<string, string>).exit = "1";
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_MUTANT_EXIT_NOT_CLEAN",
		);
	});

	it("refuses a surviving mutant or unrestored subject", () => {
		const r = buildReceipt();
		(r.recordedMutants as Record<string, string>).allKilled = "false";
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_MUTANT_RESULT_NOT_CLEAN",
		);
		const r2 = buildReceipt();
		(r2.recordedMutants as Record<string, string>).hashesRestored = "false";
		expect(parseTdi01C3ComposedReceipt(text(r2), options).parseError).toBe(
			"TDI01C3_RECEIPT_MUTANT_RESULT_NOT_CLEAN",
		);
	});

	it("refuses an incomplete kill roster", () => {
		const r = buildReceipt();
		(r.recordedMutants as Record<string, string>).modelKills = "14/15";
		expect(parseTdi01C3ComposedReceipt(text(r), options).parseError).toBe(
			"TDI01C3_RECEIPT_MUTANT_KILLS_INCOMPLETE",
		);
	});
});

// ---------------------------------------------------------------------------
// Q1 MACHINE NEGATIVE CONTROL — the REAL committed native receipt.
//
// The positive case is the ACTUAL accepted receipt produced by the native
// selective route. The negative controls prove that the NEWLY-BOUND critical
// inputs are load-bearing at the receiving admission seam: changing or removing
// one bound critical input's digest invalidates the receipt, so the subject can
// no longer be CURRENT.
// ---------------------------------------------------------------------------
describe("TDI01C3 committed native receipt — Q1 bound-input negative controls", () => {
	const REPO = join(import.meta.dir, "../../..");
	const indexPath = join(
		REPO,
		"tools/formal-verification/status/accepted-receipts.index.json",
	);
	const index = JSON.parse(readFileSync(indexPath, "utf8")) as {
		entries?: Array<Record<string, unknown>>;
	};
	const rows = index.entries ?? [];
	const row = rows.find(
		(x) => x.subjectId === TDI01_C3_COMPOSED_SUBJECT_ID,
	) as Record<string, string> | undefined;

	const liveEvidence = {
		readText: (relPath: string): string | null => {
			const abs = join(REPO, relPath);
			return existsSync(abs) ? readFileSync(abs, "utf8") : null;
		},
		sha256: (relPath: string): string | null => {
			const abs = join(REPO, relPath);
			return existsSync(abs) ? sha(readFileSync(abs, "utf8")) : null;
		},
	};

	it("has an accepted TDI row with a readable receipt", () => {
		expect(row).toBeDefined();
		expect(row?.receiptPath).toBeDefined();
	});

	it("accepts the real committed receipt against the evaluated snapshot", () => {
		if (row === undefined) throw new Error("no accepted TDI row");
		const receiptText = readFileSync(join(REPO, row.receiptPath as string), "utf8");
		const out = parseTdi01C3ComposedReceipt(receiptText, {
			evidence: liveEvidence,
			provenance: {} as unknown as ComposedProofProvenance,
			expectedExecutionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
			expectedExecutionSubject: {
				commit: row.qualifiedSubjectCommit as string,
				tree: row.qualifiedSubjectTree as string,
			},
			confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
		});
		expect(out.parseError).toBeNull();
		expect(out.acceptanceValid).toBe(true);
	});

	it("refuses when a NEWLY-BOUND critical input digest changed", () => {
		if (row === undefined) throw new Error("no accepted TDI row");
		const r = JSON.parse(
			readFileSync(join(REPO, row.receiptPath as string), "utf8"),
		) as Record<string, unknown>;
		const inputs = r.recordedInputs as Record<string, string>;
		// SdkController.ts was NOT bound by C3 — it is a C4 Q1 addition.
		inputs["apps/vscode/src/sdk/SdkController.ts"] = "f".repeat(64);
		expect(
			parseTdi01C3ComposedReceipt(text(r), {
				evidence: liveEvidence,
				provenance: {} as unknown as ComposedProofProvenance,
				expectedExecutionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
				expectedExecutionSubject: {
					commit: row.qualifiedSubjectCommit as string,
					tree: row.qualifiedSubjectTree as string,
				},
				confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
			}).parseError,
		).toBe("TDI01C3_RECEIPT_INPUT_DIGEST_MISMATCH");
	});

	it("refuses when a NEWLY-BOUND critical input is REMOVED from the receipt", () => {
		if (row === undefined) throw new Error("no accepted TDI row");
		const r = JSON.parse(
			readFileSync(join(REPO, row.receiptPath as string), "utf8"),
		) as Record<string, unknown>;
		const inputs = r.recordedInputs as Record<string, string>;
		delete inputs["apps/vscode/src/sdk/sdk-session-lifecycle.ts"];
		expect(
			parseTdi01C3ComposedReceipt(text(r), {
				evidence: liveEvidence,
				provenance: {} as unknown as ComposedProofProvenance,
				expectedExecutionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
				expectedExecutionSubject: {
					commit: row.qualifiedSubjectCommit as string,
					tree: row.qualifiedSubjectTree as string,
				},
				confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
			}).parseError,
		).toBe("TDI01C3_RECEIPT_INPUT_DIGEST_INVALID");
	});
});
