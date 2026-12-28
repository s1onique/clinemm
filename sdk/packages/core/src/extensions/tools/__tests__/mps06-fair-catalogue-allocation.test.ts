// ACT-CLINEMM-MPS-06-MODEL-FACING-SKILL-CATALOGUE-VISIBILITY-AND-TRIGGER-QUALITY-01
//
// Focused, portable witness for the FAIR reserve-first model-facing catalogue
// contract. Runs the REAL production allocator/renderer and the REAL registered
// skills tool description getter on an INERT portable synthetic roster with the
// same size profile as the observed 16-entry live roster. No user-global file is
// read and no instruction text is followed.

import { describe, expect, it } from "vitest";
import {
	allocateSkillCatalogue,
	createSkillsTool,
	DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
	formatSkillsCatalogue,
	MAX_SKILL_CATALOGUE_MAX_CHARS,
	MAX_SKILL_DESCRIPTION_CHARS,
	MIN_SKILL_DESCRIPTION_GRANT,
	normalizeSkillCatalogueBudget,
} from "../definitions";
import type { SkillsExecutorWithMetadata } from "../types";

interface SkillEntry {
	id: string;
	name: string;
	description?: string;
	disabled: boolean;
}

const BODY_MARKER = "MPS06_SKILL_BODY_NEVER_PROJECTED";

/** Deterministic 16-entry roster with a leading activation cue per entry. */
const ROSTER: SkillEntry[] = Array.from({ length: 16 }, (_, index) => {
	const suffix = String(index).padStart(2, "0");
	const name = `skill-${suffix}-${"x".repeat(8 + (index % 5) * 3)}`;
	// Demand ~ 150 UTF-16 code units, with a cue in the first 32 units.
	const cue = `CUE_${suffix}`;
	const body = `${cue} activate for task ${suffix}. ${"detail ".repeat(18)}`.trim();
	return {
		id: name,
		name,
		description: body,
		disabled: false,
	};
});

function addresses(rendered: string | undefined): string[] {
	return (rendered ?? "")
		.split(", ")
		.map((segment) => segment.split(" — ")[0] ?? "");
}

function segments(rendered: string | undefined): string[] {
	return (rendered ?? "").split(", ");
}

describe("MPS06 — fair reserve-first catalogue allocation", () => {
	it("V01 default budget describes EVERY eligible entry (no alphabetical starvation)", () => {
		const allocation = allocateSkillCatalogue(ROSTER);
		expect(allocation.degradation).toBe("none");
		expect(allocation.eligible).toBe(16);
		expect(allocation.demanded).toBe(16);
		expect(allocation.described).toBe(16);
		// Every address is conserved exactly once, in deterministic order.
		expect(addresses(allocation.catalogue)).toEqual(
			ROSTER.map((e) => e.name).sort((a, b) => a.localeCompare(b)),
		);
		// Every entry's activation cue survives in the rendered catalogue.
		for (const entry of ROSTER) {
			const cue = entry.description?.slice(0, 6) ?? "";
			expect(allocation.catalogue ?? "").toContain(cue);
		}
		expect(allocation.utf16Length).toBeLessThanOrEqual(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
	});

	it("V02 equal grant before demand clipping; deterministic and permutation-neutral", () => {
		const allocation = allocateSkillCatalogue(ROSTER);
		// Equal extra allowance -> every nonempty description gets the same grant
		// (all demands equal), independent of address position.
		const grants = allocation.entries
			.filter((e) => e.demand > 0)
			.map((e) => e.grant);
		expect(new Set(grants).size).toBe(1);
		// Permutation: shuffled input yields the identical canonical catalogue.
		const shuffled = [...ROSTER].reverse();
		const permuted = allocateSkillCatalogue(shuffled);
		expect(permuted.catalogue).toBe(allocation.catalogue);
		// Equal-length rename (order preserved) yields the identical grants.
		const renamed = ROSTER.map((entry, index) => ({
			...entry,
			id: `renam-${String(index).padStart(2, "0")}-${
				"y".repeat(entry.name.length - 9)
			}`,
			name: `renam-${String(index).padStart(2, "0")}-${
				"y".repeat(entry.name.length - 9)
			}`,
		}));
		const renamedAlloc = allocateSkillCatalogue(renamed);
		expect(
			renamedAlloc.entries.map((e) => e.grant).sort((a, b) => a - b),
		).toEqual(grants.slice().sort((a, b) => a - b));
		// Deterministic byte output across repeated calls.
		expect(allocateSkillCatalogue(ROSTER).catalogue).toBe(allocation.catalogue);
	});

	it("V02 feasible threshold: min grant to all when reserve fits, names-only one unit below", () => {
		const base = allocateSkillCatalogue(ROSTER);
		// recompute floor and reserve from the reported demand multiset
		const reservedTotal =
			base.nameFloor +
			base.entries.reduce(
				(sum, e) =>
					sum +
					(e.demand > 0
						? 3 + Math.min(MIN_SKILL_DESCRIPTION_GRANT, e.demand)
						: 0),
				0,
			);
		const feasible = allocateSkillCatalogue(ROSTER, reservedTotal);
		expect(feasible.degradation).toBe("none");
		expect(feasible.described).toBe(16);
		for (const entry of feasible.entries) {
			if (entry.demand > 0) {
				expect(entry.grant).toBeGreaterThanOrEqual(
					Math.min(MIN_SKILL_DESCRIPTION_GRANT, entry.demand),
				);
			}
		}
		const infeasible = allocateSkillCatalogue(ROSTER, reservedTotal - 1);
		expect(infeasible.described).toBe(0);
		expect(infeasible.degradation).toBe("reserve-infeasible");
		expect(infeasible.catalogue).not.toContain(" — ");
		expect(infeasible.utf16Length).toBe(base.nameFloor);
	});
});

describe("MPS06 — budget configuration, boundaries and conservation", () => {
	it("V04 normalizes the bounded operator override exactly", () => {
		expect(normalizeSkillCatalogueBudget(undefined)).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("0")).toBe(0);
		expect(normalizeSkillCatalogueBudget("1200")).toBe(1200);
		expect(
			normalizeSkillCatalogueBudget(String(MAX_SKILL_CATALOGUE_MAX_CHARS)),
		).toBe(MAX_SKILL_CATALOGUE_MAX_CHARS);
		expect(normalizeSkillCatalogueBudget("  4096 ")).toBe(4096);
		expect(normalizeSkillCatalogueBudget("")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("   ")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("abc")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("1.5")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("-1")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(normalizeSkillCatalogueBudget("0100")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(
			normalizeSkillCatalogueBudget(String(MAX_SKILL_CATALOGUE_MAX_CHARS + 1)),
		).toBe(DEFAULT_SKILL_CATALOGUE_MAX_CHARS);
		expect(normalizeSkillCatalogueBudget("99999999999999999999999")).toBe(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
	});

	it("V03 zero budget is names-only, not disabled skills", () => {
		const allocation = allocateSkillCatalogue(ROSTER, 0);
		expect(allocation.described).toBe(0);
		expect(allocation.eligible).toBe(16);
		expect(allocation.catalogue).not.toContain(" — ");
		expect(addresses(allocation.catalogue)).toEqual(
			ROSTER.map((e) => e.name).sort((a, b) => a.localeCompare(b)),
		);
	});

	it("V03 empty / description-less / over-budget floor are conserved", () => {
		expect(formatSkillsCatalogue([])).toBeUndefined();
		expect(formatSkillsCatalogue(undefined)).toBeUndefined();
		const noDesc = allocateSkillCatalogue(
			ROSTER.map((e) => ({ id: e.id, name: e.name, disabled: false })),
		);
		expect(noDesc.degradation).toBe("no-descriptions");
		expect(noDesc.described).toBe(0);
		const flood = Array.from({ length: 60 }, (_, index) => ({
			id: `floor-${String(index).padStart(2, "0")}-${"z".repeat(99)}`,
			name: `floor-${String(index).padStart(2, "0")}-${"z".repeat(99)}`,
			description: "cue content that must not be emitted",
			disabled: false,
		}));
		const floodAlloc = allocateSkillCatalogue(flood);
		expect(floodAlloc.catalogue).not.toContain(" — ");
		expect(floodAlloc.utf16Length).toBe(floodAlloc.nameFloor);
		expect(floodAlloc.utf16Length).toBeGreaterThan(
			DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
		);
		expect(floodAlloc.eligible).toBe(60);
	});

	it("V04 measures UTF-16 vs UTF-8 and never splits a surrogate pair", () => {
		const emoji = "\u{1F600}".repeat(200);
		const allocation = allocateSkillCatalogue(
			[{ id: "a", name: "a", description: emoji, disabled: false }],
			64,
		);
		expect(allocation.entries[0]?.described).toBe(true);
		const desc = (allocation.catalogue ?? "").split(" — ")[1] ?? "";
		const lastCode = desc.charCodeAt(desc.length - 1);
		expect(lastCode >= 0xd800 && lastCode <= 0xdbff).toBe(false);
		expect(allocation.utf8Bytes).toBeGreaterThan(allocation.utf16Length);
	});

	it("V04 short description below the minimum grant is emitted whole", () => {
		const short = "Tiny cue.";
		const allocation = allocateSkillCatalogue(
			[{ id: "s", name: "s", description: short, disabled: false }],
			4096,
		);
		expect(allocation.entries[0]?.demand).toBe(short.length);
		expect(allocation.entries[0]?.grant).toBe(short.length);
		expect(allocation.catalogue).toBe(`s — ${short}`);
	});

	it("V04 per-entry demand never exceeds the 240 cap", () => {
		const long = "word ".repeat(200).trim();
		const allocation = allocateSkillCatalogue(
			[{ id: "l", name: "l", description: long, disabled: false }],
			4096,
		);
		expect(allocation.entries[0]?.demand).toBeLessThanOrEqual(
			MAX_SKILL_DESCRIPTION_CHARS,
		);
		const desc = (allocation.catalogue ?? "").split(" — ")[1] ?? "";
		expect(desc.length).toBeLessThanOrEqual(MAX_SKILL_DESCRIPTION_CHARS);
	});
});

describe("MPS06 — registered skills tool boundary and observation independence", () => {
	it("V06 the registered tool advertises every eligible entry and bounds each description", () => {
		const executor = (async () => "ok") as SkillsExecutorWithMetadata;
		executor.configuredSkills = ROSTER.map((entry, index) => ({
			...entry,
			description: `CUE_${String(index).padStart(2, "0")} ${"filler ".repeat(
				50,
			)}${BODY_MARKER}`,
		}));
		const tool = createSkillsTool(executor);
		const description = tool.description ?? "";
		expect(description).toContain("Available skills:");
		for (const entry of ROSTER) {
			expect(description).toContain(entry.name);
		}
		const cataloguePart = description.split("Available skills: ")[1] ?? "";
		expect(segments(cataloguePart).every((s) => s.includes(" — "))).toBe(true);
		// A marker placed BEYOND the 240 cap is never projected: only the
		// bounded description prefix reaches the model-facing descriptor.
		expect(description).not.toContain(BODY_MARKER);
		for (const segment of segments(cataloguePart)) {
			const desc = segment.split(" — ")[1];
			if (desc !== undefined) {
				expect(desc.length).toBeLessThanOrEqual(MAX_SKILL_DESCRIPTION_CHARS);
			}
		}
	});

	it("V06 disabled entries are never advertised", () => {
		const executor = (async () => "ok") as SkillsExecutorWithMetadata;
		executor.configuredSkills = [
			{ id: "visible", name: "visible", description: "VISIBLE_CUE", disabled: false },
			{ id: "hidden", name: "hidden", description: "HIDDEN_CUE", disabled: true },
		];
		const tool = createSkillsTool(executor);
		const description = tool.description ?? "";
		expect(description).toContain("visible");
		expect(description).toContain("VISIBLE_CUE");
		expect(description).not.toContain("hidden");
		expect(description).not.toContain("HIDDEN_CUE");
	});

	it("V07 the pure allocator is observation-independent (repeatable, no gating)", () => {
		const first = allocateSkillCatalogue(ROSTER);
		const second = allocateSkillCatalogue(ROSTER);
		expect(second.catalogue).toBe(first.catalogue);
		expect(second.utf16Length).toBe(first.utf16Length);
		expect(second.entries).toEqual(first.entries);
	});
});
