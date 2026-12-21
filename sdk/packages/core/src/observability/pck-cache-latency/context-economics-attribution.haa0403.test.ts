/**
 * ACT-CLINEMM-HAA-04-03 — executable qualification of the bounded attribution
 * capability (SYNTHETIC_REAL).
 *
 *   - E2: signed telescoping conservation across consecutive stage observations.
 *   - E3: request-series classification from OBSERVED lineage + comparator.
 *   - E4: the repaired excludes-cache usage normalization (no absent→zero).
 *
 * These are pure decisions: no provider request, no state mutation.
 */
import { describe, expect, it } from "vitest";
import {
	classifyRequestSeries,
	computeStageConservation,
	type StageObservation,
} from "./context-economics-attribution";
import { deriveTokenAccounting } from "./token-accounting";

const U = "utf8-bytes";
const SCOPE = "provider-visible-text-slots";
function obs(stage: string, value?: number): StageObservation {
	return { stage, unit: U, scope: SCOPE, ...(value !== undefined ? { value } : {}) };
}

describe("E2 — signed stage conservation (SYNTHETIC_REAL)", () => {
	it("conserves a monotone shrink: net == initial-final == sum of signed edges", () => {
		const c = computeStageConservation([
			obs("canonical", 1000),
			obs("stage1", 900),
			obs("stage2", 700),
			obs("final", 650),
		]);
		expect(c.exact).toBe(true);
		expect(c.net).toBe(350);
		expect(c.edges.map((e) => e.delta)).toEqual([100, 200, 50]);
		expect(c.edges.reduce((s, e) => s + (e.delta ?? 0), 0)).toBe(c.net);
	});

	it("preserves GROWTH as a negative edge (never clipped)", () => {
		const c = computeStageConservation([
			obs("canonical", 100),
			obs("notice", 140),
			obs("final", 40),
		]);
		expect(c.exact).toBe(true);
		expect(c.edges[0].delta).toBe(-40);
		expect(c.edges[1].delta).toBe(100);
		expect(c.net).toBe(60);
		expect(c.edges.reduce((s, e) => s + (e.delta ?? 0), 0)).toBe(c.net);
	});

	it("returns no exact net when a stage endpoint is unobserved", () => {
		const c = computeStageConservation([
			obs("canonical", 1000),
			obs("stage1"),
			obs("final", 600),
		]);
		expect(c.exact).toBe(false);
		expect(c.net).toBeUndefined();
		expect(c.edges.map((e) => e.status)).toEqual(["unknown", "unknown"]);
	});

	it("refuses to compare unlike unit/scope observations", () => {
		const c = computeStageConservation([
			{ stage: "a", unit: "utf8-bytes", scope: "s", value: 10 },
			{ stage: "b", unit: "utf16-units", scope: "s", value: 8 },
		]);
		expect(c.exact).toBe(false);
		expect(c.net).toBeUndefined();
		expect(c.edges[0].status).toBe("scope-incompatible");
	});

	it("needs at least two observations for any edge", () => {
		const c = computeStageConservation([obs("only", 5)]);
		expect(c.exact).toBe(false);
		expect(c.edges).toEqual([]);
		expect(c.net).toBeUndefined();
	});
});

describe("E3 — request-series classification (SYNTHETIC_REAL)", () => {
	it("first observation is not a retry", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: false,
				scopeChanged: false,
				sameLogicalRequest: false,
				surface: "equal",
			}).classification,
		).toBe("first-observation");
	});

	it("same logical request + equal surface is a retry", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: false,
				sameLogicalRequest: true,
				surface: "equal",
			}).classification,
		).toBe("retry-same-surface");
	});

	it("distinct logical request + equal surface is NOT a retry", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: false,
				sameLogicalRequest: false,
				surface: "equal",
			}).classification,
		).toBe("fresh-identical-surface");
	});

	it("distinct logical request + append is fresh-append, + replaced is surface-replaced", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: false,
				sameLogicalRequest: false,
				surface: "append",
			}).classification,
		).toBe("fresh-append");
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: false,
				sameLogicalRequest: false,
				surface: "replaced",
			}).classification,
		).toBe("surface-replaced");
	});

	it("same logical id with a CHANGED surface is a CONFLICT, never an inferred retry", () => {
		for (const surface of ["append", "replaced"] as const) {
			expect(
				classifyRequestSeries({
					hasPrevious: true,
					scopeChanged: false,
					sameLogicalRequest: true,
					surface,
				}).classification,
			).toBe("conflict");
		}
	});

	it("an observed scope change is classified before surface comparison", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: true,
				sameLogicalRequest: true,
				surface: "equal",
			}).classification,
		).toBe("scope-changed");
	});

	it("unknown surface comparator yields unknown (never inferred)", () => {
		expect(
			classifyRequestSeries({
				hasPrevious: true,
				scopeChanged: false,
				sameLogicalRequest: false,
				surface: "unknown",
			}).classification,
		).toBe("unknown");
	});
});

describe("E4 — excludes-cache missing/invalid component never becomes zero (SYNTHETIC_REAL)", () => {
	it("absent cacheWrite -> total ABSENT and reuse ratio ABSENT (was coerced to 0)", () => {
		const a = deriveTokenAccounting({
			physicalRequestId: "p1",
			identityBoundary: "transport-attempt",
			inputTokens: 100,
			cacheReadTokens: 50,
			accountingSemantics: "input-excludes-cache",
		});
		expect(a.totalInputTokens).toBeUndefined();
		expect(a.cacheReuseRatio).toBeUndefined();
		expect(a.cacheReadTokens).toBe(50);
		expect(a.uncachedInputTokens).toBe(100);
	});

	it("present cacheRead+cacheWrite -> exact exclusive total and ratio", () => {
		const a = deriveTokenAccounting({
			physicalRequestId: "p2",
			identityBoundary: "transport-attempt",
			inputTokens: 100,
			cacheReadTokens: 50,
			cacheWriteTokens: 20,
			accountingSemantics: "input-excludes-cache",
		});
		expect(a.totalInputTokens).toBe(170);
		expect(a.uncachedInputTokens).toBe(100);
		expect(a.cacheReuseRatio).toBeCloseTo(50 / 170);
	});

	it("invalid cacheWrite (negative) -> total ABSENT, invalid measurement preserved", () => {
		const a = deriveTokenAccounting({
			physicalRequestId: "p3",
			identityBoundary: "transport-attempt",
			inputTokens: 100,
			cacheReadTokens: 50,
			cacheWriteTokens: -5,
			accountingSemantics: "input-excludes-cache",
		});
		expect(a.totalInputTokens).toBeUndefined();
		expect(a.cacheReuseRatio).toBeUndefined();
		expect(a.invalidMeasurements?.[0].field).toBe("cacheWriteTokens");
		expect(a.invalidMeasurements?.[0].value).toBe(-5);
	});

	it("safe-sum overflow is refused, not rounded", () => {
		const big = Number.MAX_SAFE_INTEGER;
		const a = deriveTokenAccounting({
			physicalRequestId: "p4",
			identityBoundary: "transport-attempt",
			inputTokens: big,
			cacheReadTokens: big,
			cacheWriteTokens: big,
			accountingSemantics: "input-excludes-cache",
		});
		expect(a.totalInputTokens).toBeUndefined();
		expect(a.cacheReuseRatio).toBeUndefined();
	});

	it("non-safe integer count is rejected as an invalid measurement", () => {
		const a = deriveTokenAccounting({
			physicalRequestId: "p5",
			identityBoundary: "transport-attempt",
			inputTokens: 100,
			cacheReadTokens: 50,
			cacheWriteTokens: Number.MAX_SAFE_INTEGER + 2,
			accountingSemantics: "input-excludes-cache",
		});
		expect(
			a.invalidMeasurements?.some((m) => m.field === "cacheWriteTokens"),
		).toBe(true);
		expect(a.totalInputTokens).toBeUndefined();
	});
});
