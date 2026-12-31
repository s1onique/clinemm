/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — W1 executable correspondence-integrity
 * discriminators over the REAL committed IEBC qualification seams.
 *
 * Every exercised branch is the production receiving seam: the strict
 * raw-sequence comparator, the single strict audit/mutant framing parsers and
 * the independent typed receipt validator. The synthetic receipt used here is a
 * VALID-SHAPED fixture only: it is never published, never written into the
 * accepted index and never asserted as CURRENT.
 */
import { describe, expect, test } from "bun:test";
import {
	compareIebc01C9Roster,
	iebc01C9MutantIsKilled,
	loadFrozenXArgv,
	parseIebc01C9AuditSummary,
	parseIebc01C9MutantCampaign,
	IEBC01_C9_EXPECTED_EXECUTION_COUNTS,
	IEBC01_C9_MUTANT_VARIANTS,
} from "../verification/iebc01c9c1.composed.campaign.ts";
import { IEBC01_C9_X_ROSTER_KEYS, IEBC01_C9_X_ROSTER_SIZE } from "../verification/iebc01c9c1.composed.roster.ts";
import { parseIebc01C9ComposedReceipt } from "./iebc01c9c1.composed.receipt.ts";
import {
	buildValidShapedReceipt,
	FIXTURE_INVOCATION_ROOT,
	fixtureEvidence,
	fixtureProvenance,
} from "./selective-requalify.iebc01c9c2.fixture.ts";

const fullRows = (): Array<{ key: string; decision: string }> =>
	IEBC01_C9_X_ROSTER_KEYS.map((key) => ({ key, decision: `row:${key}` }));

function validate(overrides: Record<string, Record<string, string>> = {}) {
	const { receipt, artifacts } = buildValidShapedReceipt(overrides);
	return parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
		evidence: fixtureEvidence(artifacts),
		provenance: fixtureProvenance(),
	});
}

describe("IEBC01_C9_C2 R01 — the strict comparator never collapses a raw duplicate", () => {
	test("clean 27/27 raw streams agree", () => {
		const rows = fullRows();
		const result = compareIebc01C9Roster(rows, rows);
		expect(result.ok).toBe(true);
		expect(result.compared).toBe(IEBC01_C9_X_ROSTER_SIZE);
		expect(result.oracleRawRows).toBe(IEBC01_C9_X_ROSTER_SIZE);
		expect(result.producerRawRows).toBe(IEBC01_C9_X_ROSTER_SIZE);
	});

	test("a 28-row stream with one identical duplicate REJECTS on the oracle side", () => {
		const rows = fullRows();
		const result = compareIebc01C9Roster(
			[...rows, { key: "F01-absent", decision: "row:F01-absent" }],
			rows,
		);
		expect(result.ok).toBe(false);
		expect(result.errors).toContain("DUPLICATE_ORACLE_ROW:F01-absent");
		expect(result.errors).toContain("ORACLE_RAW_ROW_COUNT:28");
	});

	test("a 28-row stream with one identical duplicate REJECTS on the producer side", () => {
		const rows = fullRows();
		const result = compareIebc01C9Roster(rows, [
			...rows,
			{ key: "F01-absent", decision: "row:F01-absent" },
		]);
		expect(result.ok).toBe(false);
		expect(result.errors).toContain("DUPLICATE_PRODUCER_ROW:F01-absent");
		expect(result.errors).toContain("PRODUCER_RAW_ROW_COUNT:28");
	});

	test("a CONFLICTING duplicate rejects on both sides", () => {
		const rows = fullRows();
		expect(
			compareIebc01C9Roster(rows, [
				...rows,
				{ key: "F01-absent", decision: "row:F01-absent-CONFLICT" },
			]).ok,
		).toBe(false);
		expect(
			compareIebc01C9Roster(
				[...rows, { key: "F01-absent", decision: "row:F01-absent-CONFLICT" }],
				rows,
			).ok,
		).toBe(false);
	});

	test("missing, extra, malformed and disagreeing rows reject", () => {
		const rows = fullRows();
		expect(compareIebc01C9Roster(rows.slice(1), rows).ok).toBe(false);
		expect(
			compareIebc01C9Roster([...rows, { key: "F99-extra", decision: "x" }], rows).ok,
		).toBe(false);
		expect(
			compareIebc01C9Roster(
				rows.map((r) => (r.key === "F01-absent" ? { ...r, decision: "   " } : r)),
				rows,
			).ok,
		).toBe(false);
		expect(
			compareIebc01C9Roster(
				rows.map((r) => (r.key === "F01-absent" ? { ...r, decision: "other" } : r)),
				rows,
			).ok,
		).toBe(false);
	});
});

describe("IEBC01_C9_C2 R01 — the frozen X roster loader refuses any key anomaly", () => {
	const goodCase = (key: string) => ({ key, argv: ["X", key] });

	test("the committed roster loads exactly 27 keys with no error", () => {
		const load = loadFrozenXArgv();
		expect(load.errors).toEqual([]);
		expect(load.argvByKey.size).toBe(IEBC01_C9_X_ROSTER_SIZE);
	});

	test("a missing, duplicate, unexpected or malformed key is an error", () => {
		const cases = IEBC01_C9_X_ROSTER_KEYS.map(goodCase);
		expect(
			loadFrozenXArgv(JSON.stringify({ cases: cases.slice(1) })).errors.length,
		).toBeGreaterThan(0);
		expect(
			loadFrozenXArgv(
				JSON.stringify({ cases: [...cases, goodCase("F01-absent")] }),
			).errors,
		).toContain("X_ROSTER_DUPLICATE_KEY:F01-absent");
		expect(
			loadFrozenXArgv(JSON.stringify({ cases: [...cases, goodCase("F99-surplus")] }))
				.errors,
		).toContain("X_ROSTER_KEY_UNEXPECTED:F99-surplus");
		expect(
			loadFrozenXArgv(
				JSON.stringify({
					cases: cases.map((c) =>
						c.key === "F01-absent" ? { key: c.key, argv: [] } : c,
					),
				}),
			).errors,
		).toContain("X_ROSTER_ARGV_MALFORMED:F01-absent");
	});
});

describe("IEBC01_C9_C2 R02 — the independent validator re-derives X from the actual bytes", () => {
	test("the valid-shaped positive control is accepted", () => {
		const parsed = validate();
		expect(parsed.acceptanceValid).toBe(true);
		expect(parsed.acceptanceReasons).toEqual([]);
	});

	test("a digest-consistent producer tamper is REJECTED even though the aggregate says PASS", () => {
		const parsed = validate({
			X: {
				"producer.json": JSON.stringify({
					rows: [{ key: "F01-absent", decision: "DECISION|F01-absent|ok" }],
				}),
			},
		});
		expect(parsed.acceptanceValid).toBe(false);
		const codes = parsed.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("IEBC01_C9_X_RECOMPUTED_NOT_OK");
		expect(codes).toContain("IEBC01_C9_X_COMPARATOR_OK_DISAGREES");
		expect(codes).toContain("IEBC01_C9_X_SUMMARY_PRODUCER_ROWS_DISAGREES");
	});

	test("a digest-consistent producer DECISION conflict is rejected", () => {
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: {
				"producer.json": JSON.stringify({
					rows: IEBC01_C9_X_ROSTER_KEYS.map((key) => ({
						key,
						decision:
							key === "F01-absent" ? "DECISION|F01-absent|CONFLICT" : `DECISION|${key}|ok`,
					})),
				}),
			},
		});
		const parsed = parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
			evidence: fixtureEvidence(artifacts),
			provenance: fixtureProvenance(),
		});
		expect(parsed.acceptanceValid).toBe(false);
		expect(parsed.acceptanceReasons.map((r) => r.code)).toContain(
			"IEBC01_C9_X_RECOMPUTED_NOT_OK",
		);
	});

	test("a digest-consistent duplicate producer row is rejected", () => {
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: {
				"producer.json": JSON.stringify({
					rows: [
						...IEBC01_C9_X_ROSTER_KEYS.map((key) => ({
							key,
							decision: `DECISION|${key}|ok`,
						})),
						{ key: "F01-absent", decision: "DECISION|F01-absent|ok" },
					],
				}),
			},
		});
		const parsed = parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
			evidence: fixtureEvidence(artifacts),
			provenance: fixtureProvenance(),
		});
		expect(parsed.acceptanceValid).toBe(false);
		const codes = parsed.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("IEBC01_C9_X_PRODUCER_RAW_ROWS");
	});

	test("a stale oracle argv digest is rejected", () => {
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: {
				"oracle.json": JSON.stringify({
					rows: IEBC01_C9_X_ROSTER_KEYS.map((key) => ({
						key,
						argv: ["--ref", "1".repeat(40), "--key", key],
						argvSha256: "0".repeat(64),
						decision: `DECISION|${key}|ok`,
					})),
				}),
			},
		});
		const parsed = parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
			evidence: fixtureEvidence(artifacts),
			provenance: fixtureProvenance(),
		});
		expect(parsed.acceptanceValid).toBe(false);
		expect(parsed.acceptanceReasons.map((r) => r.code)).toContain(
			"IEBC01_C9_X_ORACLE_ARGV_DIGEST_MISMATCH",
		);
	});

	test("a false comparator summary over a disagreeing stream is rejected", () => {
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: {
				"producer.json": JSON.stringify({
					rows: [{ key: "F01-absent", decision: "DECISION|F01-absent|ok" }],
				}),
				"comparator.json": JSON.stringify({
					ok: true,
					compared: 27,
					errors: [],
				}),
			},
		});
		const parsed = parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
			evidence: fixtureEvidence(artifacts),
			provenance: fixtureProvenance(),
		});
		expect(parsed.acceptanceValid).toBe(false);
		expect(parsed.acceptanceReasons.map((r) => r.code)).toContain(
			"IEBC01_C9_X_COMPARATOR_OK_DISAGREES",
		);
	});

	test("a structural negative (malformed envelope) is still refused", () => {
		const parsed = parseIebc01C9ComposedReceipt(
			JSON.stringify({ passed: true, verdict: "COMPOSED_PASS", phases: [] }),
			{
				evidence: { readText: () => null, sha256: () => null },
				provenance: {
					resolveTree: () => null,
					readBlobSha256: () => null,
					readBlobText: () => null,
				},
			},
		);
		expect(parsed.acceptanceValid).toBe(false);
	});
});

describe("IEBC01_C9_C2 R04 — the framing parsers match the REAL pinned tool output", () => {
	test("the real Dafny auditor framing parses to an explicit zero", () => {
		expect(
			parseIebc01C9AuditSummary(
				"Dafny auditor completed with 0 findings\n\nDafny program verifier did not attempt verification\n",
			).findings,
		).toBe(0);
	});

	test("an absent, ambiguous or positive audit count is never accepted as zero", () => {
		expect(parseIebc01C9AuditSummary("nothing about findings here").findings).toBe(null);
		expect(
			parseIebc01C9AuditSummary("Dafny auditor completed with 2 findings\n").findings,
		).toBe(2);
		expect(
			parseIebc01C9AuditSummary(
				"Dafny auditor completed with 0 findings\nDafny auditor completed with 3 findings\n",
			).findings,
		).toBe(null);
		// The old illustration framing must NOT be accepted as evidence.
		expect(parseIebc01C9AuditSummary("AUDIT|findings=0\n").findings).toBe(null);
	});

	const GOOD_MUTANT_LOG = () => {
		const lines: string[] = [
			"IEBC01C6_MUTANT_COUNT=19",
			`IEBC01C6_MUTANT_IDS=${IEBC01_C9_MUTANT_VARIANTS.join(",")}`,
			"IEBC01C6_BASELINE_C3_EXIT=0",
			"IEBC01C6_BASELINE_C3_SUMMARY=42 verified, 0 errors",
			"IEBC01C6_BASELINE_EXIT=0",
			"IEBC01C6_BASELINE_SUMMARY=54 verified, 0 errors",
			"IEBC01C6_BASELINE_VERDICT=PASS",
		];
		for (const v of IEBC01_C9_MUTANT_VARIANTS) {
			lines.push(`IEBC01C6_${v}_TARGET=C6`);
			lines.push(`IEBC01C6_${v}_MUTANT_SHA256=${"a".repeat(64)}`);
			lines.push(`IEBC01C6_${v}_EXPECTED_PROPERTY=prop`);
			lines.push(`IEBC01C6_${v}_EXIT=2`);
			lines.push(`IEBC01C6_${v}_ERROR_COUNT=1`);
			lines.push(`IEBC01C6_${v}_NON_SEMANTIC=NO`);
			lines.push(`IEBC01C6_${v}_NAMES_PROPERTY=YES`);
			lines.push(`IEBC01C6_${v}_RESULT=KILLED`);
		}
		lines.push("IEBC01C6_RESTORED_C3_EXIT=0");
		lines.push("IEBC01C6_RESTORED_C3_SUMMARY=42 verified, 0 errors");
		lines.push("IEBC01C6_RESTORED_EXIT=0");
		lines.push("IEBC01C6_RESTORED_SUMMARY=54 verified, 0 errors");
		lines.push("IEBC01C6_RESTORED_VERDICT=PASS");
		lines.push("IEBC01C6_CANONICAL_UNCHANGED=YES");
		lines.push("IEBC01C6_KILLED_COUNT=19/19");
		lines.push("IEBC01C6_SURVIVORS=NONE");
		lines.push("IEBC01C6_CAMPAIGN_VERDICT=PASS");
		return `${lines.join("\n")}\n`;
	};

	test("the real mutant runner framing parses 19/19 semantic kills", () => {
		const parsed = parseIebc01C9MutantCampaign(GOOD_MUTANT_LOG());
		expect(parsed.errors).toEqual([]);
		expect(parsed.records.length).toBe(19);
		expect(parsed.records.every(iebc01C9MutantIsKilled)).toBe(true);
		expect(parsed.killedCount).toBe("19/19");
		expect(parsed.survivors).toBe("NONE");
		expect(parsed.campaignVerdict).toBe("PASS");
		expect(parsed.canonicalUnchanged).toBe("YES");
	});

	test("NOT_KILLED is never accepted by substring matching", () => {
		const log = GOOD_MUTANT_LOG().replace(
			"IEBC01C6_M01a_RESULT=KILLED",
			"IEBC01C6_M01a_RESULT=NOT_KILLED",
		);
		const parsed = parseIebc01C9MutantCampaign(log);
		const m01a = parsed.records.find((r) => r.variant === "M01a");
		expect(m01a).toBeDefined();
		expect(iebc01C9MutantIsKilled(m01a!)).toBe(false);
	});

	test("a non-semantic failure is not a kill", () => {
		const log = GOOD_MUTANT_LOG().replace(
			"IEBC01C6_M02_NON_SEMANTIC=NO",
			"IEBC01C6_M02_NON_SEMANTIC=YES",
		);
		const parsed = parseIebc01C9MutantCampaign(log);
		const m02 = parsed.records.find((r) => r.variant === "M02");
		expect(iebc01C9MutantIsKilled(m02!)).toBe(false);
	});

	test("a missing or duplicated variant record is refused", () => {
		const missing = GOOD_MUTANT_LOG().replace(
			"IEBC01C6_M01a_RESULT=KILLED\n",
			"",
		);
		expect(parseIebc01C9MutantCampaign(missing).errors.length).toBeGreaterThan(0);
		const duplicated = GOOD_MUTANT_LOG().replace(
			"IEBC01C6_M01a_RESULT=KILLED",
			"IEBC01C6_M01a_RESULT=KILLED\nIEBC01C6_M01a_RESULT=KILLED",
		);
		expect(parseIebc01C9MutantCampaign(duplicated).errors).toContain(
			"MUTANT_RECORD_DUPLICATE:M01a",
		);
	});

	test("a surplus variant outside the frozen 19 is refused", () => {
		const log = GOOD_MUTANT_LOG().replace(
			"IEBC01C6_KILLED_COUNT=19/19",
			"IEBC01C6_M99x_RESULT=KILLED\nIEBC01C6_KILLED_COUNT=19/19",
		);
		expect(parseIebc01C9MutantCampaign(log).errors.length).toBeGreaterThan(0);
	});

	test("the legacy pipe framing is not accepted as a record", () => {
		const legacy = `${IEBC01_C9_MUTANT_VARIANTS.map((v) => `${v}|KILLED|`).join("\n")}\n`;
		const parsed = parseIebc01C9MutantCampaign(legacy);
		expect(parsed.records.length).toBe(0);
		expect(parsed.errors.length).toBeGreaterThan(0);
	});

	test("the X command count is ONE derived declaration matching the real children", () => {
		// R03: X now really spawns the compiled-oracle BUILD, the real-seam
		// PRODUCER COLLECTOR, and ONE oracle execution per measured key row.
		expect(IEBC01_C9_EXPECTED_EXECUTION_COUNTS.X).toBe(2 + IEBC01_C9_X_ROSTER_SIZE);
		expect(IEBC01_C9_EXPECTED_EXECUTION_COUNTS.X).toBe(29);
	});

const ADVERSE_VARIANTS_KEY = `${FIXTURE_INVOCATION_ROOT}/phases/ADVERSE/variants.json`;
const ADVERSE_SUMMARY_KEY = `${FIXTURE_INVOCATION_ROOT}/phases/ADVERSE/summary.json`;

const baseAdverseVariants = (): {
	rows: Array<Record<string, unknown>>;
	canonicalSha256: string;
	canonicalUnchanged: boolean;
} =>
	JSON.parse(
		buildValidShapedReceipt().artifacts[ADVERSE_VARIANTS_KEY] ?? "{}",
	) as {
		rows: Array<Record<string, unknown>>;
		canonicalSha256: string;
		canonicalUnchanged: boolean;
	};

describe("IEBC01_C9_C2 R06 — the validator re-derives the REGENERATED ADVERSE variants", () => {
	test("a forged ADVERSE variant set is rejected even though the summary passes", () => {
		const parsed = validate({
			ADVERSE: {
				"variants.json": JSON.stringify({
					rows: [
						{
							variant: "P-M06a",
							rejected: false,
							canonicalUnchanged: true,
							canonicalShaBefore: "0".repeat(64),
							canonicalShaAfter: "0".repeat(64),
							mutantSha256: "0".repeat(64),
							oracleArgvSha256: "0".repeat(64),
							oracleDecision:
								"inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=0|exact=true",
						},
					],
					canonicalSha256: "0".repeat(64),
					canonicalUnchanged: true,
				}),
			},
		});
		expect(parsed.acceptanceValid).toBe(false);
		const codes = parsed.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("IEBC01_C9_ADVERSE_VARIANT_NOT_REJECTED");
		expect(codes).toContain("IEBC01_C9_ADVERSE_VARIANT_MISSING");
		expect(codes).toContain("IEBC01_C9_ADVERSE_VARIANT_DECISION_NOT_REJECTING");
	});
});

});
