// ============================================================================
// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03A
// Terminal Presentation Ownership Conservation
//
// The decision under witness: an identity-UNBOUND lifecycle shadow MUST NOT
// override an authoritatively committed completed phase without evidence of a
// legitimate NEWER owned lifecycle transition.
//
// Two seams are executed here:
//
//   1. `pickTaskHeaderPresentationForPublication` — the PRODUCTION TaskHeader
//      presentation authority (Elm kernel, `elm/task-header-orchestration/`,
//      compiled to `vendor/task-header-orchestration.js`), the exact adapter
//      `SdkController.getStateToPostToWebview` awaits at the
//      `taskHeaderPresentation` field.
//   2. `selectTaskHeaderPresentation` — the retained TS reference helper whose
//      precedence the Elm kernel mirrors (the differential correspondence
//      fixture). The EAC-02A R06 pinned observation lives against this helper.
//
// UNBOUND (incumbent definition): the sampled shadow carries NO
// TurnState-domain provenance stamp, i.e. `canonicalShadowObservedTurnSeq ===
// undefined`. The `activity.publication.v1` recording seam classifies that
// shape as `shadowPublicationBinding = "UNBOUND"`. BOUND = a numeric stamp in
// the same sequence domain as `seq`, which is the only evidence that the
// shadow's projection is NEWER than a host transition.
//
// Contract (frozen by this ACT, expressed as ownership + freshness, not as
// phase precedence):
//
//   * UNBOUND shadow + committed `completed` host phase + DISAGREEING terminal
//     shadow projection -> committed host phase is conserved (source legacy).
//   * BOUND shadow whose stamp is at-or-newer than `seq` -> still wins (a
//     legitimate newer owned transition, e.g. resumption after completion).
//   * BOUND shadow whose stamp is older than `seq` -> still rejected (the
//     existing REPAIR01-CORRECTION02 freshness fence is untouched).
//   * Host-owned overrides (`compacting`, `awaiting_followup`, `error`,
//     `resumable`) are untouched: they precede the shadow branch entirely.
//
// EVIDENCE CLASSIFICATION: the selector/publication/label functions are REAL
// production functions. The inputs are incident-shaped fixtures (the DEV-01 /
// EAC-02A R06 tuple), not a live capture. No React render is claimed: the
// operator-facing label facet is witnessed through the SHARED label vocabulary
// (`@shared/task-header-state-label`) that the webview header consumes.
// ============================================================================

import type { TurnPhase } from "@shared/ExtensionMessage"
import { taskHeaderPhaseLabel } from "@shared/task-header-state-label"
import { describe, expect, it } from "vitest"
import { pickTaskHeaderPresentationForPublication } from "../task-header-elm-authority"
import { selectTaskHeaderPresentation, type TaskHeaderPresentationInputs } from "../task-state-shadow-arbiter-mapper"

function inputs(overrides: Partial<TaskHeaderPresentationInputs> = {}): TaskHeaderPresentationInputs {
	return {
		canonicalShadowPhase: undefined,
		currentLegacyPhase: "idle" as TurnPhase,
		seq: 1,
		...overrides,
	}
}

// The EAC-02A R06 incident tuple, executed against the REAL selector.
// Committed host phase `completed` at seq 93, shadow sampled at `resumable`
// with no TurnState-domain provenance (UNBOUND).
const R06_INCIDENT = {
	canonicalShadowPhase: "resumable" as const,
	currentLegacyPhase: "completed" as const,
	seq: 93,
	canonicalShadowObservedTurnSeq: undefined,
}


describe("EAC-03A / P01 — completed host + UNBOUND resumable shadow", () => {
	it("P01-SELECTOR: no unsupported demotion — committed completed is conserved, seq preserved", () => {
		const out = selectTaskHeaderPresentation(inputs(R06_INCIDENT))
		// Inverted EAC-02A R06 pinned observation: the incumbent projection
		// was {phase:"resumable", source:"shadow", seq:93}; the intended
		// regression assertion is the committed host phase.
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 93 })
	})

	it("P01-PRODUCTION: the Elm publication authority agrees with the reference helper", async () => {
		const out = await pickTaskHeaderPresentationForPublication(R06_INCIDENT)
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 93 })
	})

	it("P01-LABEL: the operator-facing state label is the committed completion, not the unbound shadow's", async () => {
		const out = await pickTaskHeaderPresentationForPublication(R06_INCIDENT)
		// The webview header renders `taskHeaderPhaseLabel(projection.phase)`
		// through `stateLabel`; the shared mapping is the single label
		// vocabulary for the phase. This witnesses the downstream label value
		// — NOT a React render.
		expect(taskHeaderPhaseLabel(out.phase)).toBe("Complete")
		expect(taskHeaderPhaseLabel(out.phase)).not.toBe(taskHeaderPhaseLabel("resumable"))
	})
})

describe("EAC-03A / P02 — completed host + UNBOUND idle shadow", () => {
	it("P02-SELECTOR: existing idle-demotion protection is conserved", () => {
		const out = selectTaskHeaderPresentation(
			inputs({ canonicalShadowPhase: "idle", currentLegacyPhase: "completed", seq: 1309 }),
		)
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 1309 })
	})

	it("P02-PRODUCTION: the Elm publication authority conserves the committed completion", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "idle",
			currentLegacyPhase: "completed",
			seq: 1309,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 1309 })
	})
})

describe("EAC-03A / P03 — active host + stale terminal shadow", () => {
	it("P03-SELECTOR: a stale BOUND terminal shadow does not present a premature terminal", () => {
		const idle = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "idle",
				currentLegacyPhase: "streaming",
				seq: 93,
				canonicalShadowObservedTurnSeq: 40,
			}),
		)
		expect(idle).toStrictEqual({ phase: "streaming", source: "legacy", seq: 93 })

		const resumable = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "resumable",
				currentLegacyPhase: "streaming",
				seq: 93,
				canonicalShadowObservedTurnSeq: 40,
			}),
		)
		expect(resumable).toStrictEqual({ phase: "streaming", source: "legacy", seq: 93 })
	})

	it("P03-PRODUCTION: the Elm publication authority rejects the stale terminal shadow", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "resumable",
			currentLegacyPhase: "awaiting_approval",
			seq: 93,
			canonicalShadowObservedTurnSeq: 40,
		})
		expect(out.phase).toBe("awaiting_approval")
	})
})

describe("EAC-03A / P04 — completed host + legitimately newer owned resumption", () => {
	it("P04-SELECTOR: a BOUND, at-or-newer shadow transition still wins", () => {
		const out = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "streaming",
				currentLegacyPhase: "completed",
				seq: 93,
				canonicalShadowObservedTurnSeq: 93,
			}),
		)
		expect(out).toStrictEqual({ phase: "streaming", source: "shadow", seq: 93 })
	})

	it("P04-PRODUCTION: resumed work after completion is presented as working", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "streaming",
			currentLegacyPhase: "completed",
			seq: 94,
			canonicalShadowObservedTurnSeq: 94,
		})
		expect(out).toStrictEqual({ phase: "streaming", source: "shadow", seq: 94 })
	})
})

describe("EAC-03A / P05 — completed host + stale previously bound shadow", () => {
	it("P05-SELECTOR: a stale (previously bound) shadow is rejected without shadow provenance", () => {
		const out = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "resumable",
				currentLegacyPhase: "completed",
				seq: 93,
				canonicalShadowObservedTurnSeq: 40,
			}),
		)
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 93 })
	})

	it("P05-PRODUCTION: the Elm publication authority rejects the stale bound shadow", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "resumable",
			currentLegacyPhase: "completed",
			seq: 93,
			canonicalShadowObservedTurnSeq: 40,
		})
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 93 })
	})
})


describe("EAC-03A / P06 — operator stop commits resumable", () => {
	it("P06-SELECTOR: a host-owned resumable commit is presented truthfully regardless of shadow binding", () => {
		const unbound = selectTaskHeaderPresentation(
			inputs({ canonicalShadowPhase: "idle", currentLegacyPhase: "resumable", seq: 93 }),
		)
		expect(unbound).toStrictEqual({ phase: "resumable", source: "host", seq: 93 })

		const bound = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "streaming",
				currentLegacyPhase: "resumable",
				seq: 93,
				canonicalShadowObservedTurnSeq: 93,
			}),
		)
		expect(bound).toStrictEqual({ phase: "resumable", source: "host", seq: 93 })
	})

	it("P06-PRODUCTION: the Elm publication authority preserves operator-stop semantics", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "idle",
			currentLegacyPhase: "resumable",
			seq: 93,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(out).toStrictEqual({ phase: "resumable", source: "host", seq: 93 })
		expect(taskHeaderPhaseLabel(out.phase)).toBe("Paused")
	})
})

describe("EAC-03A / P07 — task/session/epoch replacement", () => {
	it("P07-SELECTOR: a post-replacement UNBOUND shadow cannot resurrect a prior lifecycle claim", () => {
		// After `resetForNewTask()` the wiring calls `comparator.debugReset()`,
		// `recorder.debugReset()` and `coordinator.debugReset()`, so the new
		// task's shadow observation identity is empty (UNBOUND) until the new
		// task's own first observation. The prior task's `resumable` claim can
		// therefore only reach the selector through an observation that has NO
		// provenance — which cannot demote the newly committed `completed`.
		const out = selectTaskHeaderPresentation(
			inputs({ canonicalShadowPhase: "resumable", currentLegacyPhase: "completed", seq: 1 }),
		)
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 1 })
	})

	it("P07-PRODUCTION: replacement does not let prior ownership leak through the publication authority", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "resumable",
			currentLegacyPhase: "completed",
			seq: 1,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(out).toStrictEqual({ phase: "completed", source: "legacy", seq: 1 })
	})
})

describe("EAC-03A / P08 — matching committed and shadow phases", () => {
	it("P08-SELECTOR: matching terminal phases keep the incumbent shadow-source projection", () => {
		const unbound = selectTaskHeaderPresentation(
			inputs({ canonicalShadowPhase: "completed", currentLegacyPhase: "completed", seq: 93 }),
		)
		expect(unbound).toStrictEqual({ phase: "completed", source: "shadow", seq: 93 })

		const boundStale = selectTaskHeaderPresentation(
			inputs({
				canonicalShadowPhase: "completed",
				currentLegacyPhase: "completed",
				seq: 93,
				canonicalShadowObservedTurnSeq: 40,
			}),
		)
		// The pre-existing freshness fence still owns the BOUND-stale case.
		expect(boundStale).toStrictEqual({ phase: "completed", source: "legacy", seq: 93 })
	})

	it("P08-PRODUCTION: matching phases publish the same phase through the Elm authority", async () => {
		const out = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "completed",
			currentLegacyPhase: "completed",
			seq: 93,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(out.phase).toBe("completed")
	})
})

describe("EAC-03A / P09 — error, approval, follow-up and compaction overrides", () => {
	it("P09-SELECTOR: host-owned overrides keep host authority", () => {
		expect(
			selectTaskHeaderPresentation(inputs({ canonicalShadowPhase: "resumable", currentLegacyPhase: "error", seq: 5 })),
		).toStrictEqual({ phase: "error", source: "host", seq: 5 })

		expect(
			selectTaskHeaderPresentation(
				inputs({ canonicalShadowPhase: "awaiting_followup", currentLegacyPhase: "awaiting_followup", seq: 7 }),
			),
		).toStrictEqual({ phase: "awaiting_followup", source: "host", seq: 7 })

		expect(
			selectTaskHeaderPresentation(inputs({ canonicalShadowPhase: "idle", currentLegacyPhase: "compacting", seq: 9 })),
		).toStrictEqual({ phase: "compacting", source: "host", seq: 9 })
	})

	it("P09-SELECTOR: an approval wait is not terminalised by an UNBOUND terminal shadow", () => {
		const out = selectTaskHeaderPresentation(
			inputs({ canonicalShadowPhase: "resumable", currentLegacyPhase: "awaiting_approval", seq: 11 }),
		)
		expect(out).toStrictEqual({ phase: "awaiting_approval", source: "legacy", seq: 11 })
	})

	it("P09-PRODUCTION: the Elm publication authority conserves the override contract", async () => {
		const error = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "resumable",
			currentLegacyPhase: "error",
			seq: 5,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(error).toStrictEqual({ phase: "error", source: "host", seq: 5 })

		const compacting = await pickTaskHeaderPresentationForPublication({
			canonicalShadowPhase: "idle",
			currentLegacyPhase: "compacting",
			seq: 9,
			canonicalShadowObservedTurnSeq: undefined,
		})
		expect(compacting).toStrictEqual({ phase: "compacting", source: "host", seq: 9 })
	})
})
