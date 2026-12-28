// ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
// Focused unit witnesses for the bounded, deterministic skill-exposure
// accumulator + projection + renderer. TEST-ONLY.

import { describe, expect, it } from "vitest";

import {
	renderSkillExposureSection,
	sha256HexUtf8,
	SkillExposureAccumulator,
	SkillExposureRegistry,
	skillVersionKey,
	type SkillMaterialVersion,
} from "../skill-exposure-telemetry";

const V = (id: string, source: string, body: string): SkillMaterialVersion => ({
	id,
	source,
	digest: sha256HexUtf8(body),
});

describe("skill-exposure accumulator — vocabulary and accounting", () => {
	it("E01 catalogue metadata only — no load, no exposure; a fully observed no-skill task is an explicit zero", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		acc.recordDiscovery({ scopeId: "scope-1", modelAddressable: ["alpha", "beta"], userOnly: ["gamma"] });
		const snap = acc.project();
		expect(snap.coverage).toBe("complete");
		expect(snap.available).toEqual({ modelAddressable: 2, userOnly: 1 });
		expect(snap.totals.attempts).toBe(0);
		expect(snap.totals.loaded).toBe(0);
		expect(snap.totals.distinctExposedVersions).toBe(0);
		expect(snap.versions).toEqual([]);
	});

	it("E06 the same skill counts ONCE in one request; the global request union is not the per-skill sum", () => {
		const acc = new SkillExposureAccumulator("scope-1");
		const a = V("alpha", "repository", "A");
		const b = V("beta", "repository", "B");
		acc.recordRequestExposure({ requestId: "r1", versions: [a, b] });
		acc.recordRequestExposure({ requestId: "r2", versions: [a] });
		const snap = acc.project();
		expect(snap.totals.uniqueRequestsWithSkillMaterial).toBe(2);
		const rows = Object.fromEntries(snap.versions.map((v) => [v.id, v.requestsExposed]));
		expect(rows.alpha).toBe(2);
		expect(rows.beta).toBe(1);
		expect(rows.alpha + rows.beta).not.toBe(snap.totals.uniqueRequestsWithSkillMaterial);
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
		acc.recordRequestExposure({ scopeId: "scope-2", requestId: "r1", versions: [V("alpha", "repository", "A")] });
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
		tiny.recordRequestExposure({ requestId: "r1", versions: [V("alpha", "repository", "A")] });
		tiny.recordRequestExposure({ requestId: "r2", versions: [V("beta", "repository", "B")] });
		expect(tiny.project().coverage).toBe("partial");
		expect(tiny.project().overflow).toBeGreaterThan(0);
		expect(renderSkillExposureSection(tiny.project())).toContain("OBSERVED LOWER BOUNDS");

		const off = new SkillExposureAccumulator("scope-1");
		off.markDisabled();
		expect(off.project().coverage).toBe("disabled");
		expect(renderSkillExposureSection(off.project())).toContain("disabled");

		const unknown = new SkillExposureAccumulator("scope-1");
		unknown.markUnavailable();
		expect(unknown.project().coverage).toBe("unavailable");
		expect(renderSkillExposureSection(unknown.project())).toContain("NOT zero");
	});

	it("E07 the registry isolates scopes and never merges an evicted scope", () => {
		const reg = new SkillExposureRegistry(2);
		reg.accumulatorFor("scope-1").recordLoad({ version: V("alpha", "repository", "A") });
		reg.accumulatorFor("scope-2").recordLoad({ version: V("beta", "repository", "B") });
		reg.accumulatorFor("scope-3").recordLoad({ version: V("gamma", "repository", "C") });
		const fresh = reg.accumulatorFor("scope-1");
		expect(fresh.project().totals.loaded).toBe(0);
		expect(reg.accumulatorFor("scope-3").project().versions.map((v) => v.id)).toEqual(["gamma"]);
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
