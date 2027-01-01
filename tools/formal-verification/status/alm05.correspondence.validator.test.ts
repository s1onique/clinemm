// ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
//
// CONTROLS FOR THE FROZEN KEYED CORRESPONDENCE MANIFEST, THE D/E/R/T COLLECTORS
// AND THE INDEPENDENT COMPARATOR VALIDATOR.
//
// One clearly SYNTHETIC, contract-shaped fixture is the positive base (it is
// NOT accepted evidence and cannot manufacture native acceptance). Every
// negative control is an INDEPENDENT single-cause mutation that must be
// refused for its intended cause. The D collector is additionally exercised on
// the ACTUAL committed C7 oracle stdout; the E collector on the ACTUAL committed
// Elm authority and TS projection sources.
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import {
	ALM05_CORRESPONDENCE_KEYS,
	ALM05_D_SUBKEYS,
	ALM05_ELM_REFUSAL_REASON_TAGS,
} from "../verification/alm05.correspondence.manifest.ts";
import {
	collectAlm05DCorrespondence,
	collectAlm05ECorrespondence,
	collectAlm05ObservedRows,
	extractAlm05ElmRefusalReasonTags,
	type Alm05CorrespondenceObservation,
	type Alm05CollectedRow,
} from "../verification/alm05.correspondence.collectors.ts";
import {
	buildAlm05ExpectedIndex,
	validateAlm05Correspondence,
	type Alm05CorrespondenceRow,
} from "./alm05.correspondence.validator.ts";

const SOURCE_DIGEST = "a".repeat(64);
const OTHER_DIGEST = "b".repeat(64);

const C7_ORACLE_ROWS = ".factory/evidence/ACT-CLINEMM-ALM-05-C7-REPLAY-CLOSURE-AND-NATIVE-QUALIFICATION-REGISTRATION-01/w3/oracle-rows-py.txt";
const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm";
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts";

function readRepoFile(path: string): string {
	return readFileSync(`${process.cwd()}/${path}`, "utf8");
}

/**
 * The SYNTHETIC contract-shaped positive row set: built from the manifest's own
 * expected index, digest-bound. Not evidence.
 */
function syntheticPositiveRows(digest: string = SOURCE_DIGEST): Alm05CorrespondenceRow[] {
	return buildAlm05ExpectedIndex().map((cell) => ({
		arm: cell.arm,
		key: cell.key,
		sourceDigest: digest,
		facts: { ...cell.facts },
	}));
}

function withRows(rows: Alm05CorrespondenceRow[]): Alm05CorrespondenceVerdictLike {
	return validateAlm05Correspondence({ rows, sourceDigest: SOURCE_DIGEST });
}

interface Alm05CorrespondenceVerdictLike {
	readonly accepted: boolean;
	readonly reasons: readonly string[];
}

function rowOf(rows: readonly Alm05CorrespondenceRow[], arm: string, key: string): Alm05CorrespondenceRow {
	const found = rows.find((row) => row.arm === arm && row.key === key);
	if (found === undefined) throw new Error(`missing fixture row ${arm}:${key}`);
	return found;
}

describe("ALM-05 C8 W3b — frozen manifest + D/E/R/T collectors + independent validator", () => {
	it("manifest freezes all 22 Q keys and the 13 D subkeys (no denominator shrink)", () => {
		const keys = ALM05_CORRESPONDENCE_KEYS.map((spec) => spec.key);
		for (const expected of [
			"Q01", "Q02", "Q03", "Q03b", "Q04", "Q05", "Q05b", "Q05c", "Q06", "Q06b", "Q06c",
			"Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13", "Q14", "Q15", "Q16", "Q17",
		]) {
			expect(keys).toContain(expected);
		}
		expect(keys.length).toBe(22);
		expect(new Set(keys).size).toBe(22);
		expect(ALM05_D_SUBKEYS.length).toBe(13);
		const dSubkeysWithArm = ALM05_CORRESPONDENCE_KEYS.filter((spec) =>
			spec.arms.some((arm) => arm.arm === "D"),
		).map((spec) => spec.dSubkey);
		expect(dSubkeysWithArm.filter((s) => typeof s === "string").length).toBe(13);
	});

	it("POSITIVE (SYNTHETIC contract-shaped fixture): the manifest's own expectations validate", () => {
		const verdict = withRows(syntheticPositiveRows());
		// C9/R2: a fixture that reproduces every frozen fact EXACTLY still may not
		// be accepted while a required cell's discriminating witness is missing.
		// What it must prove is that no OTHER reason fires: no field mismatch, no
		// swap, no missing/duplicate/foreign row, no stale digest.
		expect(verdict.reasons.every((reason) => reason.startsWith("capture_insufficient_relation:"))).toBe(true);
		expect(verdict.accepted).toBe(false);
		expect(verdict.cellCount).toBe(36);
		// 36 CELLS, 29 comparable RELATIONS — the numbers are not the same thing.
		// C11/W2c (c11-r-q09): R:Q09 was reclassified capture_insufficient ->
		// semantic_equality on a discriminating execution (same trusted call id
		// terminal replay adds NO row; two distinct calls with identical action
		// text independently decided, never retried; equivalence stays UNKNOWN).
		// C11/W2a (c11-e-q05): E:Q05 was reclassified capture_insufficient ->
		// semantic_equality on measured runtime projection facts from the genuine
		// production closed helper/decoder.
		// C11/W2b (c11-r-q06b-c): R:Q06b was reclassified capture_insufficient ->
		// semantic_equality on the discriminating mixed-batch execution.
		// C11/W2e (c11-r-q14): R:Q14 was reclassified capture_insufficient ->
		// structural_applicability (the formal abstraction has no exact runtime
		// transport; the closed disposition union has no "unknown" member).
		expect(verdict.comparableCount).toBe(33);
		expect(verdict.relations.captureInsufficient).toEqual([
			"R:Q06c",
			"R:Q12",
			"R:Q15",
		]);
	});

	it("D collector consumes the ACTUAL committed C7 oracle stdout (13 rows, exit 0)", () => {
		const result = collectAlm05DCorrespondence({
			oracleStdout: readRepoFile(C7_ORACLE_ROWS),
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(result.reasons).toEqual([]);
		expect(result.rows.length).toBe(13);
		expect(new Set(result.rows.map((row) => row.arm))).toEqual(new Set(["D"]));
		const q01 = result.rows.find((row) => row.key === "Q01");
		expect(q01?.facts.resultClass).toBe("POLICY_REFUSED");
		expect(q01?.facts.executed).toBe("not_executed");
	});

	it("E collector compares the ACTUAL Elm authority with the ACTUAL production TS projection", () => {
		const result = collectAlm05ECorrespondence({
			elmSource: readRepoFile(ELM_DOMAIN),
			tsPolicySource: readRepoFile(TS_TOOLS),
			sourceDigest: SOURCE_DIGEST,
		});
		expect(result.reasons).toEqual([]);
		expect(result.rows.length).toBe(1);
		expect(result.rows[0]?.arm).toBe("E");
		expect(result.rows[0]?.key).toBe("Q05");
		expect(result.rows[0]?.facts.vocabularyEqual).toBe("true");
		expect(result.rows[0]?.facts.elmTagCount).toBe(String(ALM05_ELM_REFUSAL_REASON_TAGS.length));
		expect(result.rows[0]?.facts.elmTagCount).toBe("11");
		expect([...extractAlm05ElmRefusalReasonTags(readRepoFile(ELM_DOMAIN))].sort()).toEqual(
			[...ALM05_ELM_REFUSAL_REASON_TAGS].sort(),
		);
	});

	it("joint positive: ACTUAL D + ACTUAL E rows join the SYNTHETIC R/T facts and validate", () => {
		const dResult = collectAlm05DCorrespondence({
			oracleStdout: readRepoFile(C7_ORACLE_ROWS),
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		});
		const eResult = collectAlm05ECorrespondence({
			elmSource: readRepoFile(ELM_DOMAIN),
			tsPolicySource: readRepoFile(TS_TOOLS),
			sourceDigest: SOURCE_DIGEST,
		});
		const observations: Alm05CorrespondenceObservation[] = buildAlm05ExpectedIndex()
			.filter((cell) => cell.arm === "R" || cell.arm === "T")
			.map((cell) => ({
				arm: cell.arm as "R" | "T",
				key: cell.key,
				facts: cell.facts,
				provenance: {
					sourceDigest: SOURCE_DIGEST,
					runId: "c8-joint-positive-fixture",
					witnessId: "alm05.validator.test",
					occurrence: `${cell.arm}:${cell.key}`,
				},
			}));
		const rtResult = collectAlm05ObservedRows({
			observations,
			expected: { sourceDigest: SOURCE_DIGEST, runId: "c8-joint-positive-fixture" },
		});
		expect(rtResult.reasons).toEqual([]);
		const rows: Alm05CollectedRow[] = [...dResult.rows, ...eResult.rows, ...rtResult.rows];
		const verdict = validateAlm05Correspondence({ rows, sourceDigest: SOURCE_DIGEST });
		// The ACTUAL D + ACTUAL E collectors joined to SYNTHETIC R/T facts must
		// produce NO comparison defect of any kind; the only remaining refusals are
		// the declared capture-insufficient cells (C9/R2).
		expect(verdict.reasons.every((reason) => reason.startsWith("capture_insufficient_relation:"))).toBe(true);
		expect(verdict.accepted).toBe(false);
		expect(verdict.cellCount).toBe(36);
		expect(verdict.comparableCount).toBe(33);
	});
});

describe("ALM-05 C8 W3b — adverse negative controls (each refused for its intended cause)", () => {
	it("MISSING row: a required row is absent", () => {
		const rows = syntheticPositiveRows().filter((row) => !(row.arm === "R" && row.key === "Q01"));
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("missing_row:R:Q01");
	});

	it("DUPLICATE row: the same (arm,key) appears twice", () => {
		const rows = syntheticPositiveRows();
		rows.push({ ...rowOf(rows, "R", "Q01") });
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("duplicate_row:R:Q01");
	});

	it("FOREIGN arm row: an arm that is NOT applicable for the key", () => {
		const rows = syntheticPositiveRows();
		rows.push({ arm: "E", key: "Q01", sourceDigest: SOURCE_DIGEST, facts: {} });
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("foreign_row:E:Q01");
	});

	it("FOREIGN key row: a key outside the frozen roster", () => {
		const rows = syntheticPositiveRows();
		rows.push({ arm: "R", key: "Q99", sourceDigest: SOURCE_DIGEST, facts: {} });
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("foreign_row:R:Q99");
	});

	it("STALE digest: a row bound to another source identity", () => {
		const rows = syntheticPositiveRows();
		const stale = rowOf(rows, "R", "Q01");
		rows[rows.indexOf(stale)] = { ...stale, sourceDigest: OTHER_DIGEST };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("stale_row:R:Q01");
	});

	it("SWAPPED rows: Q01 carries Q02's expected facts and vice versa", () => {
		const rows = syntheticPositiveRows();
		const q01 = rowOf(rows, "R", "Q01");
		const q02 = rowOf(rows, "R", "Q02");
		rows[rows.indexOf(q01)] = { ...q01, facts: { ...q02.facts } };
		rows[rows.indexOf(q02)] = { ...q02, facts: { ...q01.facts } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons.some((reason) => reason.startsWith("swapped_row:R:Q01"))).toBe(true);
	});

	it("INCORRECT field: one comparable fact is wrong", () => {
		const rows = syntheticPositiveRows();
		const q01 = rowOf(rows, "R", "Q01");
		rows[rows.indexOf(q01)] = { ...q01, facts: { ...q01.facts, executorStarts: "1" } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("field_mismatch:R:Q01");
	});

	it("FABRICATED acceptance: a row metadata verdict marker is refused", () => {
		const rows = syntheticPositiveRows();
		const q01 = rowOf(rows, "R", "Q01");
		rows[rows.indexOf(q01)] = { ...q01, metadata: { verified: true } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("fabricated_acceptance:R:Q01");
	});

	it("UNSOUND no-start claim: a D row claims not_executed while dispatch is unknown", () => {
		const rows = syntheticPositiveRows();
		const q06d = rowOf(rows, "D", "Q06");
		rows[rows.indexOf(q06d)] = { ...q06d, facts: { ...q06d.facts, executed: "not_executed" } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("no_start_claim_unsound:D:Q06");
	});

	it("FORGED marker: POLICY_REFUSED class without the policy_refused presentation", () => {
		const rows = syntheticPositiveRows();
		const q01d = rowOf(rows, "D", "Q01");
		rows[rows.indexOf(q01d)] = { ...q01d, facts: { ...q01d.facts, presentation: "rejected" } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("forged_marker:D:Q01");
	});

	it("FALSE refusal class: a non-refusal class carrying the policy_refused presentation", () => {
		const rows = syntheticPositiveRows();
		const q02d = rowOf(rows, "D", "Q02");
		rows[rows.indexOf(q02d)] = { ...q02d, facts: { ...q02d.facts, presentation: "policy_refused" } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("false_refusal_class:D:Q02");
	});

	it("INVENTED equivalence: Q09 claiming a text-equality classifier", () => {
		const rows = syntheticPositiveRows();
		const q09 = rowOf(rows, "R", "Q09");
		rows[rows.indexOf(q09)] = {
			...q09,
			facts: { ...q09.facts, equivalenceClassifier: "text_equality" },
		};
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("field_mismatch:R:Q09");
	});

	it("UNAUTHORIZED fallback: Q10 reporting that the refused fallback executed", () => {
		const rows = syntheticPositiveRows();
		const q10 = rowOf(rows, "R", "Q10");
		rows[rows.indexOf(q10)] = { ...q10, facts: { ...q10.facts, unauthorizedFallbackRefused: "false" } };
		const verdict = withRows(rows);
		expect(verdict.accepted).toBe(false);
		expect(verdict.reasons).toContain("field_mismatch:R:Q10");
	});

	it("D collector is fail-closed: non-zero exit, missing and duplicate subkeys", () => {
		const stdout = readRepoFile(C7_ORACLE_ROWS);
		const nonzero = collectAlm05DCorrespondence({
			oracleStdout: stdout,
			exitCode: 3,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(nonzero.reasons).toContain("oracle_exit_nonzero:3");

		const missing = collectAlm05DCorrespondence({
			oracleStdout: stdout
				.split(/\r?\n/)
				.filter((line) => !line.startsWith("Q06_unknown_dispatch"))
				.join("\n"),
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(missing.reasons).toContain("oracle_missing_subkey:Q06_unknown_dispatch");
		expect(missing.rows.some((row) => row.key === "Q06")).toBe(false);

		const q01Line = stdout
			.split(/\r?\n/)
			.find((line) => line.startsWith("Q01_host_pre_dispatch_refusal"))!;
		const duplicate = collectAlm05DCorrespondence({
			oracleStdout: `${stdout}\n${q01Line}`,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(duplicate.reasons).toContain("oracle_duplicate_subkey:Q01_host_pre_dispatch_refusal");
	});

	it("E collector is fail-closed: a renamed Elm tag breaks the equality both ways", () => {
		const elm = readRepoFile(ELM_DOMAIN);
		const ts = readRepoFile(TS_TOOLS);
		const tamperedElm = elm.replace('"hard_deny"', '"hard_deny_renamed"');
		const result = collectAlm05ECorrespondence({
			elmSource: tamperedElm,
			tsPolicySource: ts,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(result.reasons).toContain("vocabulary_missing_in_ts:hard_deny_renamed");
		expect(result.reasons).toContain("vocabulary_missing_in_elm:hard_deny");
		expect(result.rows[0]?.facts.vocabularyEqual).toBe("false");
	});

	// C11/W2a (c11-e-q05): the CHANGED case above was the only extractor-
	// comparison control. EXTRA and DELETED vocabulary cases each refuse for
	// their OWN cause and are distinguishable from one another.
	it("E collector is fail-closed: an EXTRA Elm tag is refused as missing in TS", () => {
		const elm = readRepoFile(ELM_DOMAIN);
		const ts = readRepoFile(TS_TOOLS);
		const tamperedElm = elm.replace('"hard_deny"', '"hard_deny", "c11_extra_probe_tag"');
		const result = collectAlm05ECorrespondence({
			elmSource: tamperedElm,
			tsPolicySource: ts,
			sourceDigest: SOURCE_DIGEST,
		});
		// The EXTRA tag is named as missing in TS, and it is NOT reported as
		// missing in Elm (which would mean the tag was deleted instead).
		expect(result.reasons).toContain("vocabulary_missing_in_ts:c11_extra_probe_tag");
		expect(result.reasons).not.toContain("vocabulary_missing_in_elm:c11_extra_probe_tag");
		expect(result.rows[0]?.facts.vocabularyEqual).toBe("false");
	});

	it("E collector is fail-closed: a DELETED Elm tag is refused as missing in Elm", () => {
		const elm = readRepoFile(ELM_DOMAIN);
		const ts = readRepoFile(TS_TOOLS);
		const tamperedElm = elm.replace('"hard_deny"', "");
		const result = collectAlm05ECorrespondence({
			elmSource: tamperedElm,
			tsPolicySource: ts,
			sourceDigest: SOURCE_DIGEST,
		});
		expect(result.reasons).toContain("vocabulary_missing_in_elm:hard_deny");
		expect(result.reasons).not.toContain("vocabulary_missing_in_ts:hard_deny");
		expect(result.rows[0]?.facts.vocabularyEqual).toBe("false");
	});
});
