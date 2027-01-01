// ACT-CLINEMM-CTX-01-C10-C1-WITNESS-CAUSALITY-AND-NATIVE-CURRENT-CLOSURE-01
// (R02) — CAUSAL MUTATION QUALIFICATION CONTROLS.
//
// These drive the REAL causal seams: the correspondence-arm classifier, the
// mandatory green executable baseline gate, and the baseline receiving
// validation. They execute no Dafny and produce no qualification evidence
// (SYNTHETIC_REAL fixture controls over real production predicates).
import { describe, expect, it } from "bun:test";
import {
	CTX01C1_BASELINE_REQUIRED_MAPPINGS,
	CTX01C1_BASELINE_REQUIRED_PREMISES,
	CTX01C1_BASELINE_REQUIRED_ROWS,
	ctx01c1BaselineGate,
	ctx01c1ClassifyCorrespondenceArm,
} from "./ctx01c1.mutation-campaign.ts";
import {
	CTX01C5_C1_MODEL_ROSTER,
	ctx01c6ValidateBaselineEvidence,
} from "./ctx01c5.model-segments.ts";

/** A measured GREEN unmutated successor run (real shape). */
const GREEN_RUN = [
	"oracle exit: 0",
	"oracle rows: 95",
	"premise R06-overflow: proved=true left[a] right[b] -- p1",
	"premise R04-contested: proved=true left[a] right[b] -- p2",
	"premise C2-D03-unidentified: proved=true left[a] right[b] -- p3",
	"correspondence: compared=95 mismatches=0",
	"SUCCESSOR_MAPPED Q06#0 field[6]=reportedInputPresent: oracle=true -> successor=false (premise R06-overflow)",
	"SUCCESSOR_MAPPED Q09#1 field[2]=coverage: oracle=complete -> successor=partial (premise C2-D03-unidentified)",
	"SUCCESSOR_MAPPED Q14B#2 field[6]=reportedInputPresent: oracle=true -> successor=false (premise R04-contested)",
	"SUCCESSOR_MAPPED Q15C#0 field[6]=reportedInputPresent: oracle=true -> successor=false (premise R06-overflow)",
	"CORRESPONDENCE OK",
].join("\n");

/** The measured RED unmutated FROZEN-runner signature (R02 mechanism). */
const RED_RUN = [
	"oracle exit: 0",
	"oracle rows: 95",
	"correspondence: compared=95 mismatches=57",
	"MISMATCH Q01#1:",
	"  oracle:     Q01|1|complete",
	"  production: Q01|1|unavailable",
].join("\n");

const greenGate = (over: Partial<Parameters<typeof ctx01c1BaselineGate>[0]> = {}) =>
	ctx01c1BaselineGate({
		proofBaselineExit: 0,
		translateExit: 0,
		oracleExit: 0,
		oracleRows: CTX01C1_BASELINE_REQUIRED_ROWS,
		runnerExit: 0,
		runnerCombined: GREEN_RUN,
		...over,
	});

describe("CTX01-C10 R02 — the incumbent detector credits an ALREADY-RED comparator", () => {
	it("R02a: the extracted incumbent predicate calls the RED baseline DIFFERENTIAL_DETECTED", () => {
		const v = ctx01c1ClassifyCorrespondenceArm({
			oracleStatus: 0,
			runnerStatus: 1,
			combined: RED_RUN,
		});
		expect(v.outcome).toBe("DIFFERENTIAL_DETECTED");
		expect(v.compared).toBe(95);
		expect(v.mismatches).toBe(57);
	});

	it("R02a: a proof-only-green / comparator-red baseline is REFUSED by the gate", () => {
		const g = greenGate({ runnerExit: 1, runnerCombined: RED_RUN });
		expect(g.ok).toBe(false);
		expect(g.reasons).toContain("BASELINE_RED_COMPARATOR");
		expect(g.reasons.some((r) => r.startsWith("BASELINE_MISMATCHES"))).toBe(true);
	});
});

describe("CTX01-C10 R02b — a GREEN unmutated executable baseline is admitted", () => {
	it("accepts the measured green baseline facts", () => {
		const g = greenGate();
		expect(g.ok).toBe(true);
		expect(g.reasons).toEqual([]);
		expect(g.compared).toBe(95);
		expect(g.mismatches).toBe(0);
	});
});

describe("CTX01-C10 R02c — every red/invalid baseline shape is REFUSED", () => {
	const cases: [string, Partial<Parameters<typeof ctx01c1BaselineGate>[0]>][] = [
		["proof baseline nonzero", { proofBaselineExit: 1 }],
		["translate failed", { translateExit: 1 }],
		["oracle failed", { oracleExit: 1 }],
		["oracle short (rows)", { oracleRows: 94 }],
		["runner nonzero", { runnerExit: 1 }],
		["compared short", { runnerCombined: GREEN_RUN.replace("compared=95", "compared=94") }],
		["mismatches nonzero", { runnerCombined: GREEN_RUN.replace("mismatches=0", "mismatches=1") }],
		["oracle gate failed", { runnerCombined: `${GREEN_RUN}\nORACLE GATE FAILED: x` }],
		["mapping count lost", { runnerCombined: GREEN_RUN.replace(/^SUCCESSOR_MAPPED .*\n?/gm, "") }],
		["premise unproved", { runnerCombined: GREEN_RUN.replace("proved=true", "proved=false") }],
		["not CORRESPONDENCE OK", { runnerCombined: GREEN_RUN.replace("CORRESPONDENCE OK", "") }],
	];
	for (const [label, over] of cases) {
		it(`refuses: ${label}`, () => {
			expect(greenGate(over).ok).toBe(false);
		});
	}

	it("requires exactly the four measured mappings and three premises", () => {
		expect(CTX01C1_BASELINE_REQUIRED_MAPPINGS).toBe(4);
		expect([...CTX01C1_BASELINE_REQUIRED_PREMISES].sort()).toEqual([
			"C2-D03-unidentified",
			"R04-contested",
			"R06-overflow",
		]);
	});
});

describe("CTX01-C10 R02d — differential credit needs a REAL anchored mismatch row", () => {
	it("permits DIFFERENTIAL only with actual MISMATCH rows and nonzero mismatches", () => {
		const withRows = ctx01c1ClassifyCorrespondenceArm({
			oracleStatus: 0,
			runnerStatus: 1,
			combined: "compared=95 mismatches=2\nMISMATCH Q01#1:\n  oracle: a\n  production: b",
		});
		expect(withRows.outcome).toBe("DIFFERENTIAL_DETECTED");
		expect(withRows.mismatches).toBe(2);
	});

	it("does NOT credit a bare count without anchored MISMATCH rows", () => {
		const noRows = ctx01c1ClassifyCorrespondenceArm({
			oracleStatus: 0,
			runnerStatus: 1,
			combined: "compared=95 mismatches=2",
		});
		expect(noRows.outcome).toBe("INVALID_ARM");
	});

	it("never credits an oracle-gate failure, a zero-row run or a nonzero oracle", () => {
		expect(
			ctx01c1ClassifyCorrespondenceArm({
				oracleStatus: 0,
				runnerStatus: 1,
				combined: "ORACLE GATE FAILED: x\ncompared=95 mismatches=2\nMISMATCH Q01#1",
			}).outcome,
		).toBe("INVALID_ARM");
		expect(
			ctx01c1ClassifyCorrespondenceArm({
				oracleStatus: 0,
				runnerStatus: 1,
				combined: "compared=0 mismatches=0\nMISMATCH x",
			}).outcome,
		).toBe("INVALID_ARM");
		expect(
			ctx01c1ClassifyCorrespondenceArm({
				oracleStatus: 1,
				runnerStatus: 1,
				combined: "compared=95 mismatches=2\nMISMATCH Q01#1",
			}).outcome,
		).toBe("INVALID_ARM");
	});

	it("an equal baseline (exit 0) is SURVIVED, never a kill", () => {
		expect(
			ctx01c1ClassifyCorrespondenceArm({
				oracleStatus: 0,
				runnerStatus: 0,
				combined: "compared=95 mismatches=0\nCORRESPONDENCE OK",
			}).outcome,
		).toBe("SURVIVED");
	});
});

describe("CTX01-C10 R02f — the frozen C1 model roster is exact and ordered", () => {
	it("lists exactly M01..M14 once each, in order", () => {
		expect([...CTX01C5_C1_MODEL_ROSTER]).toEqual([
			"M01",
			"M02",
			"M03",
			"M04",
			"M05",
			"M06",
			"M07",
			"M08",
			"M09",
			"M10",
			"M11",
			"M12",
			"M13",
			"M14",
		]);
		expect(new Set(CTX01C5_C1_MODEL_ROSTER).size).toBe(14);
	});
});

describe("CTX01-C10 R02g — the receiver refuses a missing or red baseline", () => {
	const SHA = "a".repeat(64);
	/** The digest of the EMPTY byte stream — a present, empty diagnostic stderr
	 *  must carry exactly this digest (C8 E01 conservation). */
	const EMPTY_SHA = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
	const green = {
		oracleSha256: SHA,
		translateExit: 0,
		oracleExit: 0,
		runnerExit: 0,
		oracleRows: 95,
		compared: 95,
		mismatches: 0,
		rawStdout: { relativePath: "b.stdout", sha256: SHA, byteLength: 10 },
		rawStderr: { relativePath: "b.stderr", sha256: EMPTY_SHA, byteLength: 0 },
	};

	it("accepts a coherent green baseline", () => {
		expect(ctx01c6ValidateBaselineEvidence(green)).toEqual([]);
	});

	it("refuses an ABSENT baseline", () => {
		const r = ctx01c6ValidateBaselineEvidence(undefined);
		expect(r).toContain("BASELINE_EVIDENCE_ABSENT");
	});

	it("refuses a RED baseline (nonzero exits, mismatches, short rows)", () => {
		expect(ctx01c6ValidateBaselineEvidence({ ...green, runnerExit: 1 })).toContain(
			"BASELINE_RUNNER_EXIT:1",
		);
		expect(ctx01c6ValidateBaselineEvidence({ ...green, mismatches: 57 })).toContain(
			"BASELINE_MISMATCHES:57",
		);
		expect(ctx01c6ValidateBaselineEvidence({ ...green, oracleRows: 94 })).toContain(
			"BASELINE_ORACLE_ROWS:94",
		);
		expect(ctx01c6ValidateBaselineEvidence({ ...green, compared: 94 })).toContain(
			"BASELINE_COMPARED:94",
		);
		expect(ctx01c6ValidateBaselineEvidence({ ...green, oracleExit: 1 })).toContain(
			"BASELINE_ORACLE_EXIT:1",
		);
		expect(ctx01c6ValidateBaselineEvidence({ ...green, translateExit: 1 })).toContain(
			"BASELINE_TRANSLATE_EXIT:1",
		);
	});

	it("refuses a FOREIGN / ill-formed baseline binding", () => {
		expect(
			ctx01c6ValidateBaselineEvidence({ ...green, oracleSha256: "not-a-digest" }),
		).toContain("BASELINE_ORACLE_SHA_INVALID");
		expect(
			ctx01c6ValidateBaselineEvidence({
				...green,
				rawStdout: { relativePath: "../escape", sha256: SHA, byteLength: 10 },
			}).some((r) => r.startsWith("ARTIFACT_PATH_NOT_CONFINED")),
		).toBe(true);
		// a zero-length SUBSTANTIVE baseline stdout is never admissible
		expect(
			ctx01c6ValidateBaselineEvidence({
				...green,
				rawStdout: { relativePath: "b.stdout", sha256: SHA, byteLength: 0 },
			}),
		).toContain("ARTIFACT_BYTES_INVALID:baseline.rawStdout");
	});
});

