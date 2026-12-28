/**
 * ACT-CLINEMM-STQ-01-C3 — QUALIFICATION-ONLY `@cline/core` stub augmentation.
 *
 * The base config aliases `@cline/core` to `cline-core-vitest-stub.ts`. That
 * stub predates the unrelated MPS-04 skill-exposure integration, which added a
 * MODULE-SCOPE `new SkillExposureRegistry()` in `skill-exposure-report.ts`
 * (imported by `sdk-session-event-coordinator.ts`). The organically failing
 * baseline is demonstrable: `completion-authority-contract01.h03.test.ts`
 * fails to LOAD with the identical
 * `undefined is not a constructor (evaluating 'new SkillExposureRegistry()')`.
 *
 * This module re-exports the incumbent stub verbatim and adds ONLY the three
 * missing MPS-04 names, re-exported from the REAL SDK source exactly the way
 * the stub already re-exports its other real-SDK seams. No production source
 * is changed and no behaviour is substituted.
 */

export {
	renderSkillExposureSection,
	SKILL_EXPOSURE_SCHEMA_VERSION,
	SkillExposureRegistry,
} from "../../../../sdk/packages/core/src/extensions/config/skill-exposure-telemetry"
export * from "./cline-core-vitest-stub"
