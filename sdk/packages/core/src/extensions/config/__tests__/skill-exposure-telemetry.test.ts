// ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
// Focused unit witnesses for the bounded, deterministic skill-exposure
// accumulator + projection + renderer. TEST-ONLY.

import { describe, expect, it } from "vitest";

import {
	renderSkillExposureSection,
	SkillExposureAccumulator,
	SkillExposureRegistry,
	type SkillMaterialVersion,
	sha256HexUtf8,
	skillVersionKey,
} from "../skill-exposure-telemetry";

const V = (id: string, source: string, body: string): SkillMaterialVersion => ({
	id,
	source,
	digest: sha256HexUtf8(body),
});

describe("skill-exposure accumulator — vocabulary and accounting", () => {
	it("E01 catalogue metadata only — no load, no exposure; a fully observed no-skill task is an explicit zero", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordDiscovery({
			scopeId: "scope-1",
			modelAddressable: ["alpha", "beta"],
			userOnly: ["gamma"],
		});
		// ACT-CLINEMM-MPS-04-C1 (R02): completeness is AN ASSERTED WINDOW, never
		// a default. Only the host-owned seam that observed the declared window
		// may declare it complete.
		acc.declareCompleteWindow();
		const snap = acc.project();
		expect(snap.coverage).toBe("complete");
		expect(snap.available).toEqual({ modelAddressable: 2, userOnly: 1 });
		expect(snap.totals.attempts).toBe(0);
		expect(snap.totals.loaded).toBe(0);
		expect(snap.totals.distinctExposedVersions).toBe(0);
		expect(snap.versions).toEqual([]);
	});

	it("R02 a FRESH scope is UNKNOWN (unavailable), never a false exact complete window", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordDiscovery({
			scopeId: "scope-1",
			modelAddressable: ["alpha"],
			userOnly: [],
		});
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		const snap = acc.project();
		// Nothing declared the observation window complete.
		expect(snap.coverage).toBe("unavailable");
		expect(renderSkillExposureSection(snap)).toContain("NOT zero");
	});

	it("R02 an OVERSIZED identity is an OMISSION: it is never stored and coverage degrades to partial", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.declareCompleteWindow();
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		const huge = "x".repeat(400);
		acc.recordLoad({
			version: { id: huge, source: "repository", digest: huge },
		});
		const snap = acc.project();
		expect(snap.coverage).toBe("partial");
		expect(snap.overflow).toBeGreaterThan(0);
		expect(snap.versions.map((row) => row.id)).toEqual(["alpha"]);
	});

	it("R06 a load OCCURRENCE is idempotent by its own identity and never inflates the count", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.declareCompleteWindow();
		const version = V("alpha", "repository", "A");
		acc.recordLoad({ loadId: "load-1", version });
		acc.recordLoad({ loadId: "load-1", version });
		acc.recordLoad({ loadId: "load-1", version });
		expect(acc.project().totals.loaded).toBe(1);
		acc.recordLoad({ loadId: "load-2", version });
		expect(acc.project().totals.loaded).toBe(2);
	});

	it("R06 the TERMINAL CUT is frozen: a late event can neither change the emitted snapshot nor reopen the scope", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.declareCompleteWindow();
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		const frozen = acc.freeze();
		expect(acc.isRetired()).toBe(true);
		const before = JSON.stringify(frozen);
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		acc.recordRequestExposure({
			requestId: "late",
			versions: [V("alpha", "repository", "A")],
		});
		acc.recordAttempt({
			attemptId: "late-a",
			origin: "model",
			route: "direct",
			outcome: "selected",
			version: V("alpha", "repository", "A"),
		});
		expect(JSON.stringify(acc.project())).toBe(before);
		expect(JSON.stringify(acc.freeze())).toBe(before);
		expect(acc.project().totals.loaded).toBe(1);
		expect(acc.project().totals.uniqueRequestsWithSkillMaterial).toBe(0);
	});

	it("E06 the same skill counts ONCE in one request; the global request union is not the per-skill sum", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		const a = V("alpha", "repository", "A");
		const b = V("beta", "repository", "B");
		acc.recordRequestExposure({ requestId: "r1", versions: [a, b] });
		acc.recordRequestExposure({ requestId: "r2", versions: [a] });
		const snap = acc.project();
		expect(snap.totals.uniqueRequestsWithSkillMaterial).toBe(2);
		const rows = Object.fromEntries(
			snap.versions.map((v) => [v.id, v.requestsExposed]),
		);
		expect(rows.alpha).toBe(2);
		expect(rows.beta).toBe(1);
		expect(rows.alpha + rows.beta).not.toBe(
			snap.totals.uniqueRequestsWithSkillMaterial,
		);
	});

	it("E06 duplicate request delivery is idempotent", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		const a = V("alpha", "repository", "A");
		acc.recordRequestExposure({ requestId: "r1", versions: [a] });
		acc.recordRequestExposure({ requestId: "r1", versions: [a] });
		acc.recordRequestExposure({ requestId: "r1", versions: [a] });
		expect(acc.project().totals.uniqueRequestsWithSkillMaterial).toBe(1);
	});

	it("E04 a denial is NOT a selection and admits NO canonical version", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordAttempt({
			attemptId: "a1",
			origin: "model",
			route: "direct",
			outcome: "denied-user-only",
			version: V("alpha", "repository", "A"),
		});
		const snap = acc.project();
		expect(snap.totals.selected).toBe(0);
		expect(snap.versions).toEqual([]);
		expect(snap.attemptsByOutcome["denied-user-only"]).toBe(1);
	});

	it("E06 same-name different-source and same-identity changed instructions stay distinct versions", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		const a1 = V("alpha", "repository", "V1");
		const a2 = V("alpha", "repository", "V2");
		const aOther = V("alpha", "plugin", "V1");
		acc.recordLoad({ version: a1 });
		acc.recordLoad({ version: a2 });
		acc.recordLoad({ version: aOther });
		const snap = acc.project();
		expect(snap.versions.length).toBe(3);
		expect(new Set(snap.versions.map(skillVersionKey)).size).toBe(3);
	});

	it("E07 an event carrying a DIFFERENT scope is dropped (no cross-task contamination)", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordAttempt({
			scopeId: "scope-2",
			attemptId: "x",
			origin: "model",
			route: "direct",
			outcome: "selected",
			version: V("alpha", "repository", "A"),
		});
		acc.recordRequestExposure({
			scopeId: "scope-2",
			requestId: "r1",
			versions: [V("alpha", "repository", "A")],
		});
		expect(acc.project().totals.attempts).toBe(0);
		expect(acc.project().totals.uniqueRequestsWithSkillMaterial).toBe(0);
	});

	it("deterministic ordering regardless of callback arrival order", () => {
		const build = (order: ReadonlyArray<number>): string => {
			const acc = new SkillExposureAccumulator("scope-1");
			const versions: ReadonlyArray<SkillMaterialVersion> = [
				V("zeta", "repository", "Z"),
				V("alpha", "repository", "A"),
				V("mike", "repository", "M"),
			];
			for (const index of order) acc.recordLoad({ version: versions[index] });
			return renderSkillExposureSection(acc.project());
		};
		expect(build([0, 1, 2])).toBe(build([2, 1, 0]));
	});

	it("E08 coverage states are honest: partial on overflow, disabled when positively off, unavailable is not zero", () => {
		const tiny = new SkillExposureAccumulator("scope-1", {
			maxAvailable: 1,
			maxVersions: 1,
			maxRequests: 1,
			maxAttributedAttempts: 1,
		});
		tiny.recordRequestExposure({
			requestId: "r1",
			versions: [V("alpha", "repository", "A")],
		});
		tiny.recordRequestExposure({
			requestId: "r2",
			versions: [V("beta", "repository", "B")],
		});
		expect(tiny.project().coverage).toBe("partial");
		expect(tiny.project().overflow).toBeGreaterThan(0);
		const partialSection = renderSkillExposureSection(tiny.project());
		expect(partialSection).toContain("NOT a lower bound");
		expect(partialSection).not.toContain("OBSERVED LOWER BOUNDS");

		const off = new SkillExposureAccumulator("scope-1");
		off.markDisabled();
		expect(off.project().coverage).toBe("disabled");
		expect(renderSkillExposureSection(off.project())).toContain("disabled");

		const unknown = new SkillExposureAccumulator("scope-1");
		unknown.markUnavailable();
		expect(unknown.project().coverage).toBe("unavailable");
		expect(renderSkillExposureSection(unknown.project())).toContain("NOT zero");
	});

	it("R02 a SATURATED de-duplication set can INFLATE a count, so a partial count is never a lower bound", () => {
		// This is the reason the partial-coverage wording must NOT claim a lower
		// bound: once the identity set is FULL, an identity that does not fit is
		// never recorded, so a REPEAT of that occurrence cannot be recognised and
		// is counted again. The count goes UP, not down.
		const acc = new SkillExposureAccumulator("scope-1", {
			maxAttributedAttempts: 1,
		});
		const mk = (attemptId: string) => ({
			attemptId,
			origin: "model" as const,
			route: "direct" as const,
			outcome: "selected" as const,
			version: V("alpha", "repository", "A"),
		});
		acc.recordAttempt(mk("a1"));
		expect(acc.project().totals.attempts).toBe(1);
		expect(acc.project().coverage).toBe("unavailable");

		// The set is full: "a2" does NOT fit, so it is counted but NOT recorded.
		acc.recordAttempt(mk("a2"));
		// The SAME occurrence arrives again and cannot be recognised.
		acc.recordAttempt(mk("a2"));
		const snapshot = acc.project();
		expect(snapshot.totals.attempts).toBe(3);
		expect(snapshot.coverage).toBe("partial");
		expect(snapshot.overflow).toBeGreaterThan(0);

		const section = renderSkillExposureSection(snapshot);
		expect(section).toContain("NOT exact and NOT a lower bound");
		expect(section).not.toContain("OBSERVED LOWER BOUNDS");
	});

	it("E07 the registry isolates scopes and never merges an evicted scope", () => {
		const reg = new SkillExposureRegistry(2);
		reg
			.accumulatorFor("scope-1")
			.recordLoad({ version: V("alpha", "repository", "A") });
		reg
			.accumulatorFor("scope-2")
			.recordLoad({ version: V("beta", "repository", "B") });
		reg
			.accumulatorFor("scope-3")
			.recordLoad({ version: V("gamma", "repository", "C") });
		const fresh = reg.accumulatorFor("scope-1");
		expect(fresh.project().totals.loaded).toBe(0);
		expect(
			reg
				.accumulatorFor("scope-3")
				.project()
				.versions.map((v) => v.id),
		).toEqual(["gamma"]);
	});

	it("E05 a load with no exposure witness reports load but zero exposure (no implicit load->exposure rule)", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		const snap = acc.project();
		expect(snap.totals.loaded).toBe(1);
		expect(snap.totals.distinctLoadedVersions).toBe(1);
		expect(snap.totals.distinctExposedVersions).toBe(0);
		expect(snap.totals.uniqueRequestsWithSkillMaterial).toBe(0);
	});
});

// ACT-CLINEMM-MPS-04-C3 (I4c, R02) — the BOUNDED-ACCOUNTING controls.
// A single observed event must never be able to demand unbounded work, and the
// omission counter is itself a CHECKED aggregate.
describe("skill-exposure accumulator — bounded per-event accounting (I4c/R02)", () => {
	it("the omission counter SATURATES at the declared ceiling instead of growing without bound", () => {
		const acc = new SkillExposureAccumulator("scope-1", { maxCounter: 3 });
		acc.declareCompleteWindow();
		acc.recordLoad({ version: V("alpha", "repository", "A") });
		for (let index = 0; index < 10; index++) {
			acc.recordLoad({
				version: { id: "x".repeat(400), source: "repository", digest: "d" },
			});
		}
		const snap = acc.project();
		expect(snap.coverage).toBe("partial");
		expect(snap.overflow).toBe(3);
		expect(Number.isSafeInteger(snap.overflow)).toBe(true);
	});

	it("a single OVER-LONG versions list is bounded and counted as an omission, never walked in full", () => {
		const acc = new SkillExposureAccumulator("scope-1", { maxVersions: 2 });
		acc.declareCompleteWindow();
		const versions = Array.from({ length: 10 }, (_, index) =>
			V(`skill-${index}`, "repository", `body-${index}`),
		);
		acc.recordRequestExposure({ requestId: "req-1", versions });
		const snap = acc.project();
		expect(snap.coverage).toBe("partial");
		expect(snap.overflow).toBeGreaterThan(0);
		// Only the declared per-event capacity was traversed and stored.
		expect(snap.versions.map((row) => row.id)).toEqual(["skill-0", "skill-1"]);
		expect(snap.totals.uniqueRequestsWithSkillMaterial).toBe(1);
	});

	it("an OVER-LONG identity inside a handoff event is never keyed, never stored, and is an omission", () => {
		const acc = new SkillExposureAccumulator("scope-1", { maxVersions: 4 });
		acc.declareCompleteWindow();
		const huge = "y".repeat(400);
		acc.recordRequestExposure({
			requestId: "req-1",
			versions: [
				{ id: huge, source: "repository", digest: "d" },
				V("alpha", "repository", "A"),
			],
		});
		const snap = acc.project();
		expect(snap.coverage).toBe("partial");
		expect(snap.versions.map((row) => row.id)).toEqual(["alpha"]);
	});

	it("a single OVER-LONG discovery snapshot is bounded and counted as an omission", () => {
		const acc = new SkillExposureAccumulator("scope-1", { maxAvailable: 2 });
		acc.declareCompleteWindow();
		acc.recordDiscovery({
			scopeId: "scope-1",
			modelAddressable: Array.from({ length: 25 }, (_, index) => `m-${index}`),
			userOnly: [],
		});
		const snap = acc.project();
		expect(snap.coverage).toBe("partial");
		expect(snap.available.modelAddressable).toBe(2);
		expect(snap.overflow).toBeGreaterThan(0);
	});
});

