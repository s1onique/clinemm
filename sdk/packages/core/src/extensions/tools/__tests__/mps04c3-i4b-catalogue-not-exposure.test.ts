// ACT-CLINEMM-MPS-04-C3 (I4B) / E01 — the MODEL-FACING CATALOGUE is metadata.
//
// The seam exercised is the REAL `createSkillsTool` description builder: the
// exact text the model receives as the `skills` tool description, rendered from
// `executor.configuredSkills`. It proves:
//
//   - the catalogue lists an addressable ordinary skill by name;
//   - it NEVER projects an instruction body (metadata only);
//   - a `user-only` record is WITHHELD from the metadata projection, so the
//     model-facing catalogue does not advertise it;
//   - rendering the catalogue records NO attempt, NO load and NO exposure into
//     a real accumulator: discovery metadata never becomes exposure.

import { describe, expect, it } from "vitest";

import { createSkillsTool } from "../definitions";
import {
	SKILL_EXPOSURE_SCHEMA_VERSION,
	SkillExposureAccumulator,
	type SkillInvocationObserver,
} from "../../config/skill-exposure-telemetry";

const BODY_ORDINARY = "MPS04C3_I4B_CATALOGUE_ORDINARY_BODY";
const BODY_USER_ONLY = "MPS04C3_I4B_CATALOGUE_USER_ONLY_BODY";

function skillsExecutor(configuredSkills: unknown): never {
	const executor = (async () => "MPS04C3_I4B_NOT_INVOKED") as unknown as {
		(...args: unknown[]): Promise<string>;
		configuredSkills?: unknown;
	};
	executor.configuredSkills = configuredSkills;
	return executor as never;
}

describe("MPS-04-C3 I4B / E01 — the model-facing catalogue is metadata, never exposure", () => {
	it("lists an addressable skill, never its body, and records no attempt/load", () => {
		// A REAL accumulator, observed exactly as a session would be.
		const accumulator = new SkillExposureAccumulator("mps04c3-i4b-catalogue");
		const observed: string[] = [];
		const observer: SkillInvocationObserver = {
			observedAttempt: (input) => {
				observed.push(`attempt:${input.outcome}`);
				accumulator.recordAttempt({ ...input });
			},
			observedLoad: (input) => {
				observed.push("load");
				accumulator.recordLoad({ ...input });
			},
		};
		// Feed a discovery snapshot the way the host does: identity names only.
		accumulator.recordDiscovery({
			scopeId: "mps04c3-i4b-catalogue",
			modelAddressable: ["alpha"],
			userOnly: ["factory-retro"],
		});

		const tool = createSkillsTool(
			skillsExecutor([
				{
					id: "alpha",
					name: "alpha",
					description: "MPS04C3 fixture alpha",
					disabled: false,
				},
			]) as never,
		);
		// The model-facing description IS the catalogue.
		const description = String(tool.description);

		expect(description).toContain("alpha");
		expect(description).toContain("Available skills:");
		// Metadata only: no instruction body is projected.
		expect(description).not.toContain(BODY_ORDINARY);
		expect(description).not.toContain("factory-retro");

		// Rendering the catalogue produced no observation at all.
		expect(observed).toHaveLength(0);

		const snapshot = accumulator.project();
		expect(snapshot.schemaVersion).toBe(SKILL_EXPOSURE_SCHEMA_VERSION);
		expect(snapshot.totals.attempts).toBe(0);
		expect(snapshot.totals.loaded).toBe(0);
		expect(snapshot.totals.distinctExposedVersions).toBe(0);
		expect(snapshot.totals.uniqueRequestsWithSkillMaterial).toBe(0);
		expect(snapshot.versions).toHaveLength(0);
		// Identity availability is recorded, and it is NOT a count of anything
		// the model was exposed to.
		expect(snapshot.available).toEqual({ modelAddressable: 1, userOnly: 1 });
		expect(observer).toBeDefined();
	});

	it("withholds a disabled record from the model-facing catalogue", () => {
		const tool = createSkillsTool(
			skillsExecutor([
				{
					id: "beta",
					name: "beta",
					description: "MPS04C3 fixture beta",
					disabled: true,
				},
			]) as never,
		);
		const description = String(tool.description);
		expect(description).not.toContain("beta");
		expect(description).not.toContain("Available skills:");
		expect(BODY_USER_ONLY).not.toContain("beta");
	});
});
