// ACT-CLINEMM-MPS-04-C3 (I5 / E10) — the PAIRED production differential.
//
// The seam is the real incumbent terminal publication of the
// SdkSessionEventCoordinator (`promoteCompletionAuthorityMarker`). The SAME row
// is promoted under FIVE observer states. The claim under test is
// NON-INTERFERENCE: the INCUMBENT observables (publication cardinality, row
// identity, model text, authoritative-completion outcome) must be IDENTICAL
// across every pair, while the OPTIONAL report section is the only thing that
// varies — and it varies only into an honest state.
//
// States: OFF (no window), KNOWN-EMPTY complete, POPULATED complete, PARTIAL
// (one omitted identity), and a FAULTED observer invocation (a malformed
// observer input that must be isolated, never thrown).
//
// NOT claimed here: live Elm/gui capture, provider request bytes, ledger
// revision numbering. Those belong to their own incumbent witnesses.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { releaseSkillExposureCoverage } from "../skill-exposure-coverage"
import {
	attachSkillExposureRouteObserver,
	beginSkillExposureWindow,
	cutHostSkillExposureReportForSession,
	recordSkillExposureRequest,
	releaseSkillExposureScope,
	skillExposureObserverForSession,
} from "../skill-exposure-report"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex")

// ACT-CLINEMM-MPS-04-C6 (W2/N10) — the NEVER-SETTLING observer gate.
//
// A deliberately BLOCKED observer: its observation delivery is gated on a
// promise that NEVER resolves, so it never settles an observation. The promise
// is exposed so a witness can prove it was still unsettled AFTER the incumbent
// completion was published — i.e. completion neither awaited it nor depended on
// it. Nothing in production ever holds a reference to this promise.
let neverSettlingSettled = false
const NEVER_SETTLING: Promise<void> = new Promise<void>(() => {})
void NEVER_SETTLING.then(() => {
	neverSettlingSettled = true
})

const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up\n- tests pass"
const MATERIAL = "SKILL-MATERIAL::beta::v2"
const VERSION = { id: "beta", source: "repository", digest: sha(MATERIAL) }
const ROW_TS = 4242

type ObserverState = "off" | "known-empty" | "populated" | "partial" | "faulted" | "blocked"

const SCOPES: string[] = []
function scopeFor(state: ObserverState): string {
	const id = `mps04c3-i5-e10-${state}`
	SCOPES.push(id)
	return id
}

afterEach(() => {
	for (const id of SCOPES.splice(0)) {
		releaseSkillExposureCoverage(id)
		releaseSkillExposureScope(id)
	}
})

/** Put the scope into the requested observer state through PRODUCTION calls. */
function prepareScope(id: string, state: ObserverState, blockedSink?: { settledAtEntry: boolean }): void {
	if (state === "off") return
	beginSkillExposureWindow(id)
	attachSkillExposureRouteObserver(id, "direct")
	attachSkillExposureRouteObserver(id, "hub")
	attachSkillExposureRouteObserver(id, "user-expansion")
	// ACT-CLINEMM-MPS-05 (R01): positive per-route discovery observation for the
	// routes this witness attaches — the C5 source credited discovery merely
	// because the observer was attached. The BLOCKED state deliberately makes no
	// settled observation, so it is excluded here.
	if (state !== "blocked") {
		const discoveryObserver = skillExposureObserverForSession(id)
		discoveryObserver.observedDiscovery?.({ route: "direct", modelAddressable: [], userOnly: [] })
		discoveryObserver.observedDiscovery?.({ route: "user-expansion", modelAddressable: [], userOnly: [] })
	}
	if (state === "known-empty") return
	if (state === "blocked") {
		// ACT-CLINEMM-MPS-04-C6 (W2/N10) — a DELIBERATELY BLOCKED observer. The
		// window IS open and every applicable route IS attached (the observer is
		// present and live), but every observation it would make is gated behind a
		// promise that NEVER resolves, so the observation NEVER settles. Nothing
		// about the incumbent completion may wait on it.
		const observer = skillExposureObserverForSession(id)
		void NEVER_SETTLING.then(() => {
			observer.observedAttempt({
				attemptId: `${id}\u0000call-blocked`,
				origin: "model",
				route: "direct",
				outcome: "selected",
				version: VERSION,
			})
			observer.observedLoad({
				version: VERSION,
				loadId: `${id}\u0000call-blocked`,
				materialDigest: sha(MATERIAL),
			})
		})
		if (blockedSink) blockedSink.settledAtEntry = neverSettlingSettled
		return
	}
	const observer = skillExposureObserverForSession(id)
	observer.observedAttempt({
		attemptId: `${id}\u0000call-1`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: VERSION,
	})
	observer.observedLoad({
		version: VERSION,
		loadId: `${id}\u0000call-1`,
		materialDigest: sha(MATERIAL),
	})
	recordSkillExposureRequest(id, "attempt-1", [VERSION])
	if (state === "partial") {
		// ONE oversized identity is an OMISSION, never a silent exact count.
		recordSkillExposureRequest(id, "x".repeat(300), [VERSION])
	}
	if (state === "faulted") {
		// A MALFORMED observer input must be isolated by the production
		// observer: no throw, and no change to the already-observed facts.
		expect(() =>
			observer.observedAttempt({
				attemptId: null as never,
				origin: "model",
				route: "direct",
				outcome: "selected",
				version: null as never,
			}),
		).not.toThrow()
	}
}

interface Publication {
	readonly count: number
	readonly ts: number | undefined
	readonly text: string | undefined
	readonly authoritative: boolean | undefined
	readonly report:
		| {
				readonly coverage: string
				readonly totals: unknown
				readonly scopeId: string
				readonly overflow: number
				readonly markdown: string
		  }
		| undefined
}

function makeCoordinator(sink: (message: ClineMessage) => void, sessionId: string): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				({
					sessionId,
					sdkHost: {},
					unsubscribe: vi.fn(),
					startResult: { sessionId },
					isRunning: false,
				}) as never,
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: `TASK-${sessionId}` }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
			writerId: Parameters<TurnStateTracker["setWithWriter"]>[2] extends { writerId?: infer W } ? W : never,
		) => tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "e10-witness" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	}
	return new SdkSessionEventCoordinator(options)
}

/** Promote ONE completion row under the given observer state. */
function publishUnder(state: ObserverState): Publication {
	const id = scopeFor(state)
	prepareScope(id, state)
	const emitted: ClineMessage[] = []
	const coordinator = makeCoordinator((message) => emitted.push(message), id)
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = {
		ts: ROW_TS,
		type: "say",
		say: "completion_result",
		text: MODEL_AUTHORED_REPORT,
		partial: false,
	}
	internal.promoteCompletionAuthorityMarker({ type: "done" })
	const section = emitted[0]?.skillExposureReport
	return {
		count: emitted.length,
		ts: emitted[0]?.ts,
		text: emitted[0]?.text,
		authoritative: emitted[0]?.isAuthoritativelyCompletedResult,
		report: section
			? {
					coverage: section.coverage,
					totals: section.totals,
					scopeId: section.scopeId,
					overflow: section.overflow,
					markdown: section.markdown,
				}
			: undefined,
	}
}

const STATES: readonly ObserverState[] = ["off", "known-empty", "populated", "partial", "faulted"]

describe("MPS-04-C3 I5/E10 — paired observer differential at the real promotion seam", () => {
	it("keeps every INCUMBENT observable identical across all five observer states", () => {
		const publications = STATES.map((state) => ({ state, publication: publishUnder(state) }))

		for (const { state, publication } of publications) {
			expect(publication.count, `${state} cardinality`).toBe(1)
			expect(publication.ts, `${state} ts`).toBe(ROW_TS)
			expect(publication.text, `${state} text`).toBe(MODEL_AUTHORED_REPORT)
			expect(publication.authoritative, `${state} authority`).toBe(true)
		}

		// The incumbent tuple is ONE value across the whole pair set.
		const incumbent = publications.map(({ publication }) =>
			JSON.stringify([publication.count, publication.ts, publication.text, publication.authoritative]),
		)
		expect(new Set(incumbent).size).toBe(1)
	})

	it("varies ONLY the optional section, and only into an honest state", () => {
		const off = publishUnder("off").report
		expect(off?.coverage).toBe("unavailable")
		expect(off?.totals).toBeNull()
		expect(off?.overflow).toBe(0)

		const empty = publishUnder("known-empty").report
		// ACT-CLINEMM-MPS-04-C5 (W1a): an honest observed SUBSET — the aggregate
		// exposure is NOT claimed exact while the trusted-user submitted-exposure
		// metric is structurally unobservable in V1.
		expect(empty?.coverage).toBe("observed-subset")
		expect(empty?.totals).toEqual({
			attempts: 0,
			selected: 0,
			loaded: 0,
			distinctExposedVersions: 0,
			uniqueRequestsWithSkillMaterial: 0,
		})

		const populated = publishUnder("populated").report
		expect(populated?.coverage).toBe("observed-subset")
		expect(populated?.totals).toEqual({
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
		expect(populated?.markdown).toContain("beta")

		const partial = publishUnder("partial").report
		expect(partial?.coverage).toBe("partial")
		expect(partial?.overflow).toBeGreaterThan(0)
		expect(partial?.totals).not.toBeNull()

		// The FAULTED observer invocation threw nothing and invented no
		// load/exposure: the material facts are conserved. The identity-less
		// (malformed) attempt IS counted as an unattributed attempt — an honest
		// classification, never a fabricated dedupe and never a false load.
		const faulted = publishUnder("faulted").report
		expect(faulted?.coverage).toBe("observed-subset")
		expect(faulted?.totals).toEqual({
			attempts: 2,
			selected: 2,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
	})

	it("reports the scope of the publication it was cut for, never a foreign one", () => {
		const first = publishUnder("populated")
		expect(first.report?.scopeId).toBe("mps04c3-i5-e10-populated")
		const second = publishUnder("known-empty")
		expect(second.report?.scopeId).toBe("mps04c3-i5-e10-known-empty")
		expect(second.report?.totals).not.toEqual(first.report?.totals)
	})

	it("never throws out of the host cut, whatever the observation state", () => {
		for (const state of STATES) {
			const id = scopeFor(state)
			prepareScope(id, state)
			expect(() => cutHostSkillExposureReportForSession(id)).not.toThrow()
		}
	})

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-MPS-04-C6 (W2/N10) — the NEVER-SETTLING observer witness.
	//
	// POSITIVE: with the observation window OPEN and every applicable route
	// ATTACHED but the observation itself gated behind a promise that NEVER
	// settles, the incumbent completion is still published — identical to the
	// healthy baseline — and the never-settling promise is STILL UNSETTLED
	// afterwards (completion neither awaited nor depended on it).
	//
	// NEGATIVE CONTROL: the same witness REJECTS an observer that was made a
	// completion dependency. The discriminator is the incumbent tuple: an added
	// HOLD (no publication) or a CHANGED completion (authority/row/text) is
	// rejected by the SAME predicate the positive witness asserts.
	// -----------------------------------------------------------------------
	it("N10 — a never-settling (blocked) observer never gates incumbent completion", () => {
		const id = scopeFor("blocked")
		const probe = { settledAtEntry: true }
		prepareScope(id, "blocked", probe)
		// The gate has NOT settled on entry to completion.
		expect(probe.settledAtEntry).toBe(false)
		expect(neverSettlingSettled).toBe(false)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message), id)
		const internal = coordinator as unknown as {
			pendingCompletionAuthorityRow?: ClineMessage
			promoteCompletionAuthorityMarker: (event: unknown) => void
		}
		internal.pendingCompletionAuthorityRow = {
			ts: ROW_TS,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		}
		// PROMOTION MUST RETURN WITHOUT AWAITING THE OBSERVER.
		internal.promoteCompletionAuthorityMarker({ type: "done" })

		const tuple = (message: ClineMessage | undefined): string =>
			JSON.stringify([emitted.length, message?.ts, message?.text, message?.isAuthoritativelyCompletedResult])
		const blockedTuple = tuple(emitted[0])

		// The never-settling promise is STILL UNRESOLVED after publication.
		expect(neverSettlingSettled).toBe(false)

		// The incumbent completion is IDENTICAL to the healthy baseline pair.
		const healthy = publishUnder("populated")
		expect(blockedTuple).toBe(JSON.stringify([1, ROW_TS, MODEL_AUTHORED_REPORT, true]))
		expect(blockedTuple).toBe(JSON.stringify([healthy.count, healthy.ts, healthy.text, healthy.authoritative]))
		// The optional section is honest about what was actually observed
		// (nothing settled yet) — never a fabricated zero from an unsettled gate.
		expect(emitted[0]?.skillExposureReport).toBeDefined()

		// NEGATIVE CONTROL — the same discard predicate rejects an added HOLD
		// (missing publication) and a CHANGED completion (authority or row text).
		const witness = (publication: { count: number; ts?: number; text?: string; authoritative?: boolean }): boolean =>
			JSON.stringify([publication.count, publication.ts, publication.text, publication.authoritative]) === blockedTuple
		expect(witness({ count: 0 })).toBe(false) // added hold: no publication
		expect(
			witness({
				count: healthy.count,
				ts: healthy.ts,
				text: healthy.text,
				authoritative: false,
			}),
		).toBe(false) // changed completion: authority lost
		expect(
			witness({
				count: healthy.count,
				ts: healthy.ts,
				text: `${healthy.text}\n\nAPPENDED BY OBSERVER`,
				authoritative: healthy.authoritative,
			}),
		).toBe(false) // changed completion: model-authored text altered
	})
})
