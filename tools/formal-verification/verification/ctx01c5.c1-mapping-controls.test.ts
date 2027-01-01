// ACT-CLINEMM-CTX-01-C10-C1-WITNESS-CAUSALITY-AND-NATIVE-CURRENT-CLOSURE-01
// (R01 / §1.2) — ADVERSE MAPPING CONTROLS for the C1 successor comparator.
//
// The successor comparator admits exactly FOUR predeclared bounded residual
// mappings. Each mapping is a known DIVERGENCE between two MEASURED values: the
// FROZEN C1 oracle value and the more-conservative successor production value,
// admitted only while its production premise is PROVED.
//
// These controls drive the REAL exported comparator seam of the successor
// fixture. They are SYNTHETIC_REAL fixture controls over real production rows —
// they execute no Dafny, no mutant and produce no qualification evidence.
import { describe, expect, it } from "bun:test";
import { REGISTERED_CASES } from "./ctx01c1.correspondence.ts";
import {
	compareRows,
	oracleGate,
	proveResidualPremises,
	productionRows,
	RESIDUAL_SUCCESSOR_EXPECTATIONS,
	type ResidualPremise,
} from "./ctx01c5.correspondence.ts";

/** The premise discriminators are proved FIRST, exactly as the CLI does: the
 *  production accumulator is not idempotent in-process and a drive performed
 *  before the discriminators changes what they measure (measured: after a
 *  production drive the R06 4096/4097 discriminator no longer proves). */
const PREMISES: Map<string, ResidualPremise> = proveResidualPremises();

/** ONE production drive for the whole control file: the production accumulator
 *  is NOT idempotent in-process (a second drive returns 39 differing rows), so
 *  the registered 95-row relation is measured exactly once and every case below
 *  compares against that same snapshot. */
const PROD_ROWS: Map<string, string[]> = productionRows();

/** The FROZEN oracle row text: the real production rows with the four mapped
 *  coordinates restored to their measured FROZEN C1 oracle values. */
function frozenOracleText(): string[] {
	const lines: string[] = [];
	for (const key of REGISTERED_CASES) {
		for (const row of PROD_ROWS.get(key) ?? []) lines.push(row);
	}
	const occurrence = new Map<string, number>();
	return lines.map((line) => {
		const f = line.split("|");
		const key = f[0] ?? "";
		const idx = occurrence.get(key) ?? 0;
		occurrence.set(key, idx + 1);
		for (const exp of RESIDUAL_SUCCESSOR_EXPECTATIONS) {
			if (exp.caseKey !== key || exp.rowIndex !== idx) continue;
			if (f[exp.fieldIndex] === exp.successorValue) f[exp.fieldIndex] = exp.frozenOracleValue;
		}
		return f.join("|");
	});
}

const provedPremises = (): Map<string, ResidualPremise> => new Map(PREMISES);

const check = (oracleRows: readonly string[], premises = provedPremises()) =>
	compareRows(oracleRows.join("\n"), premises, PROD_ROWS);

describe("CTX01-C10 §1.2 — bounded residual mappings are measured, not permissive", () => {
	it("admits the exact frozen oracle rows through the four PROVED mappings", () => {
		const verdict = check(frozenOracleText());
		expect(verdict.ok).toBe(true);
		expect(verdict.compared).toBe(95);
		expect(verdict.mismatches).toHaveLength(0);
		expect(verdict.successorMapped).toHaveLength(4);
		expect(RESIDUAL_SUCCESSOR_EXPECTATIONS).toHaveLength(4);
	});

	it("REFUSES an ARBITRARY altered oracle value at a mapped coordinate", () => {
		const rows = frozenOracleText();
		const target = rows.findIndex((l) => l.startsWith("Q06|"));
		const f = rows[target]!.split("|");
		f[6] = "partial"; // neither the frozen "true" nor the successor "false"
		rows[target] = f.join("|");
		const verdict = check(rows);
		expect(verdict.ok).toBe(false);
		expect(verdict.mismatches.length).toBe(1);
		expect(verdict.mismatches[0]).toContain("Q06#0");
		expect(verdict.successorMapped).toHaveLength(3);
	});

	it("REFUSES an altered oracle value at a NON-mapped coordinate", () => {
		const rows = frozenOracleText();
		const f = rows[0]!.split("|");
		f[2] = "partial";
		rows[0] = f.join("|");
		const verdict = check(rows);
		expect(verdict.ok).toBe(false);
		expect(verdict.mismatches.length).toBeGreaterThan(0);
	});

	it("REFUSES the mapped difference while its premise is NOT proved", () => {
		const premises = provedPremises();
		const p = premises.get("R06-overflow");
		expect(p?.proved).toBe(true);
		premises.set("R06-overflow", { ...p!, proved: false });
		const verdict = check(frozenOracleText(), premises, PROD_ROWS);
		expect(verdict.ok).toBe(false);
		// Q06#0 and Q15C#0 both depend on R06-overflow; the other two mappings hold
		expect(verdict.mismatches.length).toBe(2);
		expect(verdict.successorMapped).toHaveLength(2);
	});

	it("REFUSES an ABSENT premise entry (never defaults to proved)", () => {
		const premises = provedPremises();
		premises.delete("C2-D03-unidentified");
		const verdict = check(frozenOracleText(), premises);
		expect(verdict.ok).toBe(false);
		expect(verdict.mismatches.length).toBe(1);
		expect(verdict.mismatches[0]).toContain("Q09#1");
	});

	it("REFUSES the mapped value at a DIFFERENT row (no positional licence)", () => {
		// Q14B#2 field[6] is the registered mapped coordinate. The same mapped
		// FROZEN value written at an UNREGISTERED row (Q14B#0) must stay a
		// mismatch: the mapping is coordinate-specific, never positional.
		const rows = frozenOracleText();
		const q14b = rows.map((l, i) => [l, i] as const).filter(([l]) => l.startsWith("Q14B|"));
		expect(q14b.length).toBeGreaterThan(1);
		const idx = q14b[0]![1];
		const f = rows[idx]!.split("|");
		// Actually DIVERGE from the production value (a no-op write proves nothing)
		f[6] = f[6] === "false" ? "true" : "false";
		rows[idx] = f.join("|");
		const verdict = check(rows);
		expect(verdict.ok).toBe(false);
		expect(verdict.mismatches.some((m) => m.includes("Q14B#0"))).toBe(true);
	});

	it("REFUSES a MISSING oracle row", () => {
		const rows = frozenOracleText();
		const idx = rows.findIndex((l) => l.startsWith("Q09|"));
		rows.splice(idx, 1);
		const verdict = check(rows);
		expect(verdict.ok).toBe(false);
		expect(verdict.mismatches.some((m) => m.includes("missing oracle row"))).toBe(true);
	});
});

describe("CTX01-C10 §1.2 — the oracle gate refuses unregistered/extra/malformed rows", () => {
	const rows = () => frozenOracleText();

	it("accepts the exact registered 95-row set", () => {
		const gate = oracleGate({ status: 0, out: rows().join("\n") });
		expect(gate.ok).toBe(true);
		expect(gate.rows).toHaveLength(95);
	});

	it("refuses an UNREGISTERED case key", () => {
		const gate = oracleGate({ status: 0, out: `${rows().join("\n")}\nZZZ|1|2` });
		expect(gate.ok).toBe(false);
		expect(gate.reasons.join(";")).toContain("unregistered oracle case key: ZZZ");
	});

	it("refuses a MISSING registered case row", () => {
		const out = rows()
			.filter((l) => !l.startsWith("Q09|"))
			.join("\n");
		const gate = oracleGate({ status: 0, out });
		expect(gate.ok).toBe(false);
		expect(gate.reasons.join(";")).toContain("missing oracle case row: Q09");
	});

	it("refuses a MALFORMED row (extra field)", () => {
		const r = rows();
		r[0] = `${r[0]}|extra`;
		const gate = oracleGate({ status: 0, out: r.join("\n") });
		expect(gate.ok).toBe(false);
		expect(gate.reasons.join(";")).toContain("malformed oracle row");
	});

	it("refuses a NONZERO oracle exit and EMPTY output", () => {
		expect(oracleGate({ status: 1, out: rows().join("\n") }).ok).toBe(false);
		const empty = oracleGate({ status: 0, out: "\n\n" });
		expect(empty.ok).toBe(false);
		expect(empty.reasons.join(";")).toContain("empty oracle output");
	});
});

