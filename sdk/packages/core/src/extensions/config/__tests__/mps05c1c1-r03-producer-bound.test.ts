// ACT-CLINEMM-MPS-05-C1-C1 — R03 P1: BOUNDED PRODUCER TRAVERSAL/ALLOCATION.
//
// The DIRECT-route discovery producer must bound its OWN telemetry work at the
// declared observation budget, independent of how large the input catalogue is.
// On the entry source the loop walked the whole catalogue (4096 inspected /
// 4096 emitted), so a huge catalogue drove unbounded telemetry work and then
// the accumulator cap silently truncated it. SYNTHETIC_REAL: real production
// functions over scripted inputs.

import { describe, expect, it } from "vitest";
import { SKILL_EXPOSURE_LIMITS } from "../skill-exposure-telemetry";
import {
	observeDirectCatalogueDiscovery,
	type SkillInvocationObserver,
} from "../user-instruction-plugin";

function countingEntries(count: number): {
	entries: ReadonlyArray<{
		readonly id: string;
		readonly name: string;
		readonly disabled: boolean;
		readonly invocationMode?: undefined;
	}>;
	idReads: () => number;
} {
	let idReads = 0;
	const entries = Array.from({ length: count }, (_v, index) => {
		const entry: { id: string; name: string; disabled: boolean } = {
			id: "",
			name: `skill-${index}`,
			disabled: false,
		};
		Object.defineProperty(entry, "id", {
			enumerable: true,
			get() {
				idReads++;
				return `skill-${index}`;
			},
		});
		return entry;
	});
	return { entries, idReads: () => idReads };
}

describe("MPS-05-C1-C1 R03 — bounded direct-catalogue discovery producer", () => {
	it("bounds inspected/emitted work for an oversized catalogue and reports omission explicitly", () => {
		const budget = SKILL_EXPOSURE_LIMITS.maxAvailable;
		const { entries, idReads } = countingEntries(budget * 16);
		let captured:
			| {
					readonly route: string;
					readonly modelAddressable: ReadonlyArray<string>;
					readonly userOnly: ReadonlyArray<string>;
					readonly omitted?: boolean;
			  }
			| undefined;
		const observer: SkillInvocationObserver = {
			observedAttempt: () => {},
			observedLoad: () => {},
			observedDiscovery: (input) => {
				captured = input;
			},
		};

		observeDirectCatalogueDiscovery(entries, observer);

		expect(captured).toBeDefined();
		// BOUNDED: the producer read at most the declared budget entries.
		expect(idReads()).toBeLessThanOrEqual(budget);
		// BOUNDED: the emitted identity arrays cannot exceed the budget.
		expect(captured!.modelAddressable.length).toBeLessThanOrEqual(budget);
		expect(captured!.userOnly.length).toBeLessThanOrEqual(budget);
		// OMISSION explicit: the counts are a lower bound, never exact.
		expect(captured!.omitted).toBe(true);
		expect(captured!.route).toBe("direct");
	});

	it("performs no telemetry-only work when the observer is absent", () => {
		const budget = SKILL_EXPOSURE_LIMITS.maxAvailable;
		const { entries, idReads } = countingEntries(budget * 4);
		observeDirectCatalogueDiscovery(entries, undefined);
		expect(idReads()).toBe(0);
	});

	it("rejects an oversized identity as an omission instead of emitting it", () => {
		const oversized = "x".repeat(SKILL_EXPOSURE_LIMITS.maxKeyChars + 8);
		let captured:
			| {
					readonly modelAddressable: ReadonlyArray<string>;
					readonly userOnly: ReadonlyArray<string>;
					readonly omitted?: boolean;
			  }
			| undefined;
		const observer: SkillInvocationObserver = {
			observedAttempt: () => {},
			observedLoad: () => {},
			observedDiscovery: (input) => {
				captured = input;
			},
		};
		observeDirectCatalogueDiscovery(
			[
				{ id: oversized, name: oversized, disabled: false },
				{ id: "ok-skill", name: "ok-skill", disabled: false },
			],
			observer,
		);
		expect(captured).toBeDefined();
		expect(captured!.modelAddressable).toEqual(["ok-skill"]);
		expect(captured!.omitted).toBe(true);
	});
});
