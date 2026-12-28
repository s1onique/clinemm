// ACT-CLINEMM-MPS-04-C5 (W2/E11) — MEASURED finite capture/cut work.
//
// E11 requires the observation path to demand only BOUNDED work from any single
// input, and the cut to produce only BOUNDED output. The existing telemetry
// tests prove the shapes (saturation, over-long identity omitted); this witness
// MEASURES the work: an instrumented array counts how many elements the
// accumulator actually reads from one oversized list, and the terminal cut's
// projected output is bounded by the declared limits.

import { describe, expect, it } from "vitest";
import { SKILL_EXPOSURE_LIMITS, SkillExposureAccumulator } from "../skill-exposure-telemetry";

/** A real array whose numeric element reads are counted. */
function countingIds(count: number): { ids: string[]; reads: () => number } {
	let reads = 0;
	const target = Array.from({ length: count }, (_v, index) => `skill-${index}`);
	const ids = new Proxy(target, {
		get(obj, prop, receiver) {
			if (typeof prop === "string" && /^\d+$/.test(prop)) reads++;
			return Reflect.get(obj, prop, receiver);
		},
	});
	return { ids, reads: () => reads };
}

describe("MPS-04-C5 W2/E11 — measured bounded capture and cut work", () => {
	it("reads at most the declared capacity from ONE oversized discovery list, and every further element is an omission", () => {
		const acc = new SkillExposureAccumulator("e11-discovery");
		const cap = SKILL_EXPOSURE_LIMITS.maxAvailable;
		const { ids, reads } = countingIds(cap * 20);

		acc.recordDiscovery({ modelAddressable: ids, userOnly: [] });

		// MEASURED: the traversal stopped at the declared capacity — it did not
		// walk the whole oversized list.
		expect(reads()).toBeLessThanOrEqual(cap);
		expect(reads()).toBe(cap);

		const snapshot = acc.project();
		// The omission is COUNTED and the coverage is honestly downgraded.
		expect(snapshot.overflow).toBeGreaterThan(0);
		expect(snapshot.coverage).toBe("partial");
		expect(snapshot.available.modelAddressable).toBe(cap);
	});

	it("bounds the terminal cut output: the projected version list cannot exceed the declared limit", () => {
		const acc = new SkillExposureAccumulator("e11-cut");
		const cap = SKILL_EXPOSURE_LIMITS.maxVersions;
		// Feed far more distinct versions than the declared limit.
		for (let index = 0; index < cap * 4; index++) {
			acc.recordLoad({
				loadId: `e11-cut\u0000load-${index}`,
				version: { id: `v-${index}`, source: "repository", digest: index.toString(16).padStart(64, "0") },
			});
		}
		const snapshot = acc.freeze();
		expect(snapshot.versions.length).toBeLessThanOrEqual(cap);
		expect(snapshot.overflow).toBeGreaterThan(0);
		// A frozen cut is finite and deterministic.
		expect(acc.freeze()).toBe(snapshot);
	});
});
