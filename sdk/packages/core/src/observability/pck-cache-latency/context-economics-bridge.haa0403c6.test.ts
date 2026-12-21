/**
 * ACT-CLINEMM-HAA-04-03-C6 — the EXPLICIT scope roster (C6-L1) contract.
 *
 * THE DEFECT THIS QUALIFIES
 * -------------------------
 * The comparability gate iterated the UNION OF KEYS PRESENT in the two objects.
 * A required dimension absent from BOTH objects vanished from the loop, so two
 * observations that both omitted serving provider / context epoch / route /
 * request format / instructions digest / tool schema digest were reported
 * `compatible` — a positive scope assertion from evidence that did not exist.
 *
 * These are pure seam decisions (no runtime, no provider wire, no state).
 */
import { describe, expect, it } from "vitest";
import {
	classifyGatedRequestSeries,
	classifyScopeComparability,
	type ObservedScopeFacts,
	REQUIRED_SCOPE_DIMENSIONS,
} from "./context-economics-bridge";

/** A scope fact object that positively establishes EVERY required dimension. */
const FULL: ObservedScopeFacts = {
	taskId: "t",
	modelId: "m",
	requestedProviderId: "p",
	servingProviderId: "s",
	contextEpoch: "e",
	providerRoute: "r",
	requestFormat: "f",
	instructionsDigest: "i",
	toolSchemaDigest: "x",
};

describe("C6-L1 — explicit required scope roster", () => {
	it("roster is the exhaustive set of ObservedScopeFacts dimensions", () => {
		expect([...REQUIRED_SCOPE_DIMENSIONS].sort()).toEqual(
			[
				"contextEpoch",
				"instructionsDigest",
				"modelId",
				"providerRoute",
				"requestFormat",
				"requestedProviderId",
				"servingProviderId",
				"taskId",
				"toolSchemaDigest",
			].sort(),
		);
	});

	it("RED regression: a dimension absent from BOTH sides makes comparability unknown, not compatible", () => {
		const incomplete: ObservedScopeFacts = {
			taskId: "t",
			modelId: "m",
			requestedProviderId: "p",
		};
		expect(classifyScopeComparability(incomplete, incomplete)).toBe("unknown");
	});

	it("every single required dimension absent from BOTH sides is individually sufficient to force unknown", () => {
		for (const dimension of REQUIRED_SCOPE_DIMENSIONS) {
			if (dimension === "taskId") continue; // invariant: the scope itself
			const side: Record<string, string> = {
				...(FULL as unknown as Record<string, string>),
			};
			delete side[dimension];
			expect(classifyScopeComparability(side, side)).toBe("unknown");
		}
	});

	it("compatible is NONVACUOUS: requires every required dimension established and equal", () => {
		expect(classifyScopeComparability(FULL, { ...FULL })).toBe("compatible");
	});

	it("an established disagreement wins over an absence elsewhere (known boundary still changed)", () => {
		const partial: ObservedScopeFacts = { taskId: "t", modelId: "m1" };
		expect(
			classifyScopeComparability(partial, { ...partial, modelId: "m2" }),
		).toBe("changed");
		// even when many other required dimensions are missing on BOTH sides
		expect(
			classifyScopeComparability(
				{ ...FULL, modelId: "m1" },
				{ ...FULL, modelId: "m2" },
			),
		).toBe("changed");
	});

	it("a dimension established on ONE side only is unknown (never compatible)", () => {
		const missingServing: ObservedScopeFacts = { ...FULL };
		delete (missingServing as { servingProviderId?: string }).servingProviderId;
		expect(classifyScopeComparability(missingServing, FULL)).toBe("unknown");
		expect(classifyScopeComparability(FULL, missingServing)).toBe("unknown");
	});

	it("two empty objects are unknown (no vacuous compatible)", () => {
		expect(classifyScopeComparability({}, {})).toBe("unknown");
	});

	it("undefined on either side is unknown", () => {
		expect(classifyScopeComparability(undefined, FULL)).toBe("unknown");
		expect(classifyScopeComparability(FULL, undefined)).toBe("unknown");
	});

	it("the invariant taskId may be absent on both sides without forcing unknown", () => {
		const noTask: ObservedScopeFacts = { ...FULL };
		delete (noTask as { taskId?: string }).taskId;
		expect(classifyScopeComparability(noTask, noTask)).toBe("compatible");
	});

	it("the gate no longer manufactures a positive classification from incomplete comparability", () => {
		const incomplete: ObservedScopeFacts = {
			taskId: "t",
			modelId: "m",
			requestedProviderId: "p",
		};
		const scope = classifyScopeComparability(incomplete, incomplete);
		expect(scope).toBe("unknown");
		const gated = classifyGatedRequestSeries({
			predecessor: "observed",
			identity: "distinct",
			scope,
			surface: "equal",
		});
		expect(gated.classification).toBe("unknown");
	});

	it("a complete equal scope still yields the positive fresh-identical-surface (positive control)", () => {
		const gated = classifyGatedRequestSeries({
			predecessor: "observed",
			identity: "distinct",
			scope: classifyScopeComparability(FULL, { ...FULL }),
			surface: "equal",
		});
		expect(gated.classification).toBe("fresh-identical-surface");
	});
});
