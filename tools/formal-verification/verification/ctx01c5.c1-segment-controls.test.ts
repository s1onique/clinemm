// ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01
//
// QUALIFICATION-ONLY receiver controls for B01 (strict bounded C1 model mutant
// selection) and B02 (causal semantic classification). These drive the REAL
// exported helpers of the C1 model mutation runner; they execute no Dafny and
// produce no qualification evidence.
import { describe, expect, it } from "bun:test";
import {
	ctx01c1ParseStrictSelection,
	isToolFailure,
	verifierErrors,
} from "./ctx01c1.mutation-campaign.ts";

const REG = ["M01", "M02", "M03"] as const;
const argvWith = (filter: string) => ["bun", "runner.ts", "out.json", filter];

describe("CTX01-C5 B01 — strict bounded mutant selection", () => {
	it("preserves the incumbent default: NO filter argument runs the whole roster", () => {
		expect(ctx01c1ParseStrictSelection(["bun", "runner.ts", "out.json"], REG)).toEqual({
			ok: true,
			ids: [],
		});
	});

	it("accepts an explicit nonempty distinct registered selection", () => {
		expect(ctx01c1ParseStrictSelection(argvWith("M01,M03"), REG)).toEqual({
			ok: true,
			ids: ["M01", "M03"],
		});
	});

	it("refuses an EMPTY selection (the incumbent silently ran the whole roster)", () => {
		const r = ctx01c1ParseStrictSelection(argvWith(""), REG);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.reason).toBe("EMPTY_SELECTION");
	});

	it("refuses an empty ID inside the list", () => {
		const r = ctx01c1ParseStrictSelection(argvWith("M01,,M02"), REG);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.reason).toBe("EMPTY_ID");
	});

	it("refuses a DUPLICATE id (a repeated arm is never credited twice)", () => {
		const r = ctx01c1ParseStrictSelection(argvWith("M01,M01"), REG);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.reason).toBe("DUPLICATE_ID:M01");
	});

	it("refuses an UNKNOWN id (the incumbent silently intersected it away)", () => {
		const r = ctx01c1ParseStrictSelection(argvWith("M01,M99"), REG);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.reason).toBe("UNKNOWN_ID:M99");
	});

	it("refuses a wholly unknown selection rather than executing zero arms as success", () => {
		const r = ctx01c1ParseStrictSelection(argvWith("M77"), REG);
		expect(r.ok).toBe(false);
	});
});

describe("CTX01-C5 B02 — causal semantic classification", () => {
	it("reads the ACTUAL verifier error count (never assumes a nonzero exit is proof)", () => {
		expect(verifierErrors("Dafny program verifier finished with 114 verified, 0 errors")).toBe(0);
		expect(verifierErrors("Dafny program verifier finished with 112 verified, 2 errors")).toBe(2);
		expect(verifierErrors("some unrelated output")).toBeNull();
	});

	it("classifies syntax / parse / resolution / link failures as TOOL failures (never kills)", () => {
		expect(isToolFailure("Error: syntax error at line 3")).toBe(true);
		expect(isToolFailure("parse error in file")).toBe(true);
		expect(isToolFailure("3 resolution errors")).toBe(true);
		expect(isToolFailure("Error: Unable to open file")).toBe(true);
	});

	it("does NOT classify a substantive verification failure as a tool failure", () => {
		expect(
			isToolFailure("Dafny program verifier finished with 112 verified, 2 errors"),
		).toBe(false);
	});
});
