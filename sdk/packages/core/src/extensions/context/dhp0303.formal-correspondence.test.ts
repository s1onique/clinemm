/**
 * ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01 — W2F exact
 * production↔compiled-oracle correspondence.
 *
 * Reads the compiled Dafny oracle rows (DHP0303_ROW|…) produced by
 * `tools/formal-verification/verification/dhp0303.correspondence-harness.dfy`,
 * replays the SAME normalized inputs through the REAL production function
 * `projectPredictiveContextPressure` (@cline/shared), and requires an EXACT
 * field-by-field match of the normalized decision (NO boolean reduction).
 *
 * The oracle is produced by the VERIFIED Dafny contract; the production side is
 * the real TypeScript decision. Fail-closed: a missing oracle path or a
 * missing/mismatched required case fails the suite.
 */
import { readFileSync } from "node:fs";
import { projectPredictiveContextPressure } from "@cline/shared";
import { describe, expect, it } from "vitest";

interface OracleRow {
	id: string;
	scope: string;
	inObs: string;
	inProj: string;
	inCap: string;
	inThr: string;
	inHead: string;
	observed: string;
	projected: string;
	capacity: string;
	threshold: string;
	budget: string;
	ratio: string;
	tclass: string;
	observational: string;
}

const ORACLE_PATH = process.env.DHP0303_ORACLE_PATH ?? "";

/** Map a rendered `Raw` operand to the production JS operand. */
function operand(tag: string): number | undefined {
	if (tag === "absent") {
		return undefined;
	}
	if (tag === "invalid") {
		// Any non-finite/fractional/negative/unsafe value classifies INVALID.
		return Number.NaN;
	}
	if (tag.startsWith("n:")) {
		return Number(tag.slice(2));
	}
	throw new Error(`unknown operand tag: ${tag}`);
}

function parseRow(line: string): OracleRow {
	const parts = line.split("|");
	const kv: Record<string, string> = {};
	for (const p of parts.slice(2)) {
		const idx = p.indexOf("=");
		kv[p.slice(0, idx)] = p.slice(idx + 1);
	}
	return {
		id: parts[1] ?? "",
		scope: kv.scope ?? "",
		inObs: kv.in_obs ?? "",
		inProj: kv.in_proj ?? "",
		inCap: kv.in_cap ?? "",
		inThr: kv.in_thr ?? "",
		inHead: kv.in_head ?? "",
		observed: kv.observed ?? "",
		projected: kv.projected ?? "",
		capacity: kv.capacity ?? "",
		threshold: kv.threshold ?? "",
		budget: kv.budget ?? "",
		ratio: kv.ratio ?? "",
		tclass: kv.tclass ?? "",
		observational: kv.observational ?? "",
	};
}

/** Render the production `Q` (PredictiveQuantity) the same way the oracle does. */
function renderQ(q: { status: string; value: number | undefined }): string {
	if (q.status === "KNOWN") {
		return `KNOWN:${q.value}`;
	}
	return q.status; // UNKNOWN or INVALID
}

const rows: OracleRow[] = ORACLE_PATH
	? readFileSync(ORACLE_PATH, "utf8")
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.startsWith("DHP0303_ROW|"))
			.map(parseRow)
	: [];

const REQUIRED_CASES = [
	"VALID_KNOWN",
	"KNOWN_ZERO_OBSERVED",
	"UNKNOWN_OBSERVED",
	"UNKNOWN_PROJECTED",
	"INVALID_OBSERVED",
	"INVALID_PROJECTED",
	"UNKNOWN_CAPACITY",
	"THRESHOLD_EQUAL",
	"THRESHOLD_BELOW",
	"THRESHOLD_ABOVE",
	"HEADROOM_DISTINCT",
	"HEADROOM_OVER_CAPACITY",
	"ZERO_CAPACITY",
	"ROUTE_CHANGED",
	"SUPERSEDED_PREP",
	"MISSING_ANCHOR_DIRECT",
	"OVER_CAPACITY",
] as const;

describe("DHP-03-03 W2F — production ↔ compiled Dafny oracle exact correspondence", () => {
	it("the oracle was provided and carries the exact required roster", () => {
		expect(ORACLE_PATH.length).toBeGreaterThan(0);
		expect(rows.length).toBe(REQUIRED_CASES.length);
		const ids = rows.map((r) => r.id).sort();
		expect(ids).toEqual([...REQUIRED_CASES].sort());
	});

	for (const requiredId of REQUIRED_CASES) {
		it(`${requiredId}: the real production projection matches the oracle EXACTLY`, () => {
			const row = rows.find((r) => r.id === requiredId);
			expect(row).toBeDefined();
			if (!row) {
				return;
			}
			const [prepId, provider, model] = row.scope.split("/");
			const result = projectPredictiveContextPressure({
				observedPromptInputTokens: operand(row.inObs),
				projectedNextPromptTokens: operand(row.inProj),
				effectiveMaxInputTokens: operand(row.inCap),
				thresholdTokens: operand(row.inThr),
				headroomTokens: operand(row.inHead),
				scope: {
					preparationRequestId: prepId,
					providerId: provider,
					modelId: model,
				},
			});

			expect(renderQ(result.observed)).toBe(row.observed);
			expect(renderQ(result.projected)).toBe(row.projected);
			expect(renderQ(result.capacity)).toBe(row.capacity);
			expect(renderQ(result.threshold)).toBe(row.threshold);
			expect(renderQ(result.availableInputBudget)).toBe(row.budget);
			expect(renderQ(result.pressureRatioPermille)).toBe(row.ratio);
			expect(result.thresholdClass).toBe(row.tclass);
			expect(result.shadowOnly).toBe(true);
			expect(String(result.shadowOnly)).toBe(row.observational);
			expect(result.scope.preparationRequestId).toBe(prepId);
			expect(result.scope.providerId).toBe(provider);
			expect(result.scope.modelId).toBe(model);
		});
	}
});
