/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W1 CORRECTION-02, W2, W3) — witness for
 * the CONSUMER-BOUNDARY authority and the operator-facing footer.
 *
 * The load-bearing claim under test is negative: a missing or invalid accounting
 * field must NEVER reach an operator as a zero metric. These witnesses therefore
 * pin the three outcomes apart —
 *
 *   disabled    → no footer, no metadata field at all;
 *   unavailable → an explicit footer that refuses to report counts;
 *   available   → counts that are traceable to a snapshot `snapshotValid`
 *                 accepted.
 */

import { describe, expect, it } from "vitest"
import { snapshotValid } from "./contracts"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import {
	buildTerminalTelemetryReport,
	renderTerminalTelemetryFooter,
	renderUnavailableTerminalTelemetryFooter,
	resolveTerminalTelemetryAvailability,
	resolveTerminalTelemetryAvailabilitySafely,
	TWL_TELEMETRY_REASON_SNAPSHOT_INVALID,
	TWL_TELEMETRY_REASON_SNAPSHOT_MISSING,
	TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE,
	TWL_TERMINAL_TELEMETRY_FOOTER_HEADING,
} from "./terminal-telemetry-report"

function workItem(partial: Partial<TWLWorkItemJson> & { itemId: string }): TWLWorkItemJson {
	return {
		parentItemId: null,
		title: partial.itemId,
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond:${partial.itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		assuranceRequirement: "host_verification",
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		...partial,
	}
}

/**
 * A snapshot that the HOST's own committed-snapshot predicate accepts. The
 * assertion inside is deliberate: if `snapshotValid` ever tightens, this helper
 * must be updated rather than silently witnessing an unrepresentable ledger.
 */
export function committedSnapshot(overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	const built = buildSnapshot(overrides)
	expect(snapshotValid(built)).toBe(true)
	return built
}

/** The same shape WITHOUT the validity assertion, for deliberately corrupt cases. */
export function buildSnapshot(overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	const built: TWLSnapshotJson = {
		schemaVersion: 3,
		sessionId: "ses-terminal-telemetry",
		taskId: "ses-terminal-telemetry",
		revision: 12,
		status: { kind: "terminal", disposition: "completed", reason: "all obligations settled" },
		parent: { objective: "ship terminal telemetry", completionCondition: null },
		items: [
			workItem({
				itemId: "root",
				state: "verified",
				childItemIds: ["child-a", "child-b"],
				chargedRoundIds: ["r-root-1"],
			}),
			workItem({ itemId: "child-a", parentItemId: "root", state: "verified", chargedRoundIds: ["r-a-1", "r-a-2"] }),
			workItem({
				itemId: "child-b",
				parentItemId: "root",
				state: "withdrawn",
				withdrawalReason: "superseded by child-a",
			}),
		],
		activeItemId: null,
		quantum: { roundsUsed: 3, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "ses-terminal-telemetry:12:evaluate_completion",
		terminalReason: "all obligations settled",
		completionPolicy: "host_verification_only",
		...overrides,
	}
	return built
}

describe("resolveTerminalTelemetryAvailability (consumer boundary)", () => {
	it("attaches NOTHING when TWL is positively disabled", () => {
		const availability = resolveTerminalTelemetryAvailability({ enabled: false, snapshot: committedSnapshot() })
		expect(availability.kind).toBe("disabled")
		// Absence of the feature is not telemetry: no field, no footer.
		expect(buildTerminalTelemetryReport(availability)).toBeUndefined()
	})

	it("reports UNAVAILABLE — never zeros — when TWL is required but no snapshot exists", () => {
		for (const snapshot of [undefined, null]) {
			const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot })
			expect(availability).toEqual({ kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_MISSING })
			const report = buildTerminalTelemetryReport(availability)
			expect(report).toBeDefined()
			expect(report?.availability).toBe("unavailable")
			// The decisive assertion: no fabricated zero metrics exist to render.
			expect(report?.counts).toBeNull()
			expect(report?.ledgerRevision).toBeNull()
			expect(report?.successfulCompletion).toBeNull()
			expect(report?.markdown).toContain("unavailable:")
			expect(report?.markdown).toContain("NOT zero")
		}
	})

	it("reports UNAVAILABLE when a present snapshot is not valid committed ledger state", () => {
		// A snapshot with NO accounting fields at all. Projected unvalidated it
		// would yield 0 obligations / 0 rounds / 0 receipts — the exact fabrication
		// this boundary exists to prevent.
		const emptyAccounting = {
			schemaVersion: 3,
			sessionId: "ses-terminal-telemetry",
			revision: 12,
		} as TWLSnapshotJson
		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: emptyAccounting })
		expect(availability).toEqual({ kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_INVALID })
		expect(buildTerminalTelemetryReport(availability)?.counts).toBeNull()

		// A structurally complete but semantically corrupt ledger (no root
		// obligation) is refused by the SAME predicate, not by a second schema.
		const noRoot = buildSnapshot({ items: [workItem({ itemId: "orphan", state: "verified" })] })
		expect(snapshotValid(noRoot)).toBe(false)
		expect(resolveTerminalTelemetryAvailability({ enabled: true, snapshot: noRoot }).kind).toBe("unavailable")
	})

	it("fails closed when the committed-snapshot predicate itself throws", () => {
		// A getter that raises turns validation into a non-answer, which is not the
		// same as "valid". It must resolve to unavailable.
		const explosive = new Proxy({} as TWLSnapshotJson, {
			get() {
				throw new Error("boom")
			},
		})
		expect(resolveTerminalTelemetryAvailability({ enabled: true, snapshot: explosive })).toEqual({
			kind: "unavailable",
			reason: TWL_TELEMETRY_REASON_SNAPSHOT_INVALID,
		})
	})

	it("survives a throwing snapshot reader without affecting the caller", () => {
		expect(
			resolveTerminalTelemetryAvailabilitySafely(true, () => {
				throw new Error("sidecar unreadable")
			}),
		).toEqual({ kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE })
		// Disabled short-circuits BEFORE the reader is consulted.
		let consulted = false
		expect(
			resolveTerminalTelemetryAvailabilitySafely(false, () => {
				consulted = true
				return null
			}).kind,
		).toBe("disabled")
		expect(consulted).toBe(false)
	})
})

describe("the operator-facing footer", () => {
	it("reports the committed revision and the conserved counts of the validated snapshot", () => {
		const snapshot = committedSnapshot()
		const report = buildTerminalTelemetryReport(resolveTerminalTelemetryAvailability({ enabled: true, snapshot }))
		expect(report).toBeDefined()
		expect(report?.availability).toBe("available")
		// Traceable to the committed snapshot, not recomputed from anything else.
		expect(report?.ledgerRevision).toBe(snapshot.revision)
		expect(report?.sessionId).toBe(snapshot.sessionId)
		expect(report?.successfulCompletion).toBe(true)
		expect(report?.counts).toEqual({
			obligationsTotal: 3,
			settled: 2,
			verified: 2,
			attested: 0,
			withdrawn: 1,
			outstanding: 0,
			blocked: 0,
			chargedRounds: 3,
			anomaliesTotal: 0,
		})

		// Conservation: settled + withdrawn + outstanding === total.
		const counts = report?.counts
		expect((counts?.settled ?? 0) + (counts?.withdrawn ?? 0) + (counts?.outstanding ?? 0)).toBe(counts?.obligationsTotal)
		// The footer states the revision it was projected from.
		expect(report?.markdown).toContain(`ledger revision ${snapshot.revision}`)
		expect(report?.markdown).toContain("3 total")
		// ...and carries the charged-round interpretation so no reader can mistake
		// scheduling accounting for engineering work.
		expect(report?.markdown).toContain("not provider requests")
	})

	it("contains the footer heading exactly once, so a render cannot double the footer", () => {
		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: committedSnapshot() })
		const report = buildTerminalTelemetryReport(availability)
		const occurrences = (report?.markdown ?? "").split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
		expect(occurrences).toBe(1)
		// Rendering is a pure function of the projected snapshot: the same committed
		// snapshot produces the same bytes, so a re-render or a restored transcript
		// reproduces ONE identical footer rather than accumulating more.
		expect(buildTerminalTelemetryReport(availability)?.markdown).toBe(report?.markdown)
		expect(availability.kind === "available" ? renderTerminalTelemetryFooter(availability.projection) : "").toBe(
			report?.markdown,
		)
	})

	it("states the LEDGER status separately from the runtime outcome (W3)", () => {
		// A cancelled RUNTIME that left a non-terminal ledger must not read as a
		// ledger disposition, and must not claim a successful completion.
		const nonTerminal = committedSnapshot({
			status: { kind: "initialized" },
			terminalReason: null,
			lastTransitionId: "ses-terminal-telemetry:12:start",
		})
		const report = buildTerminalTelemetryReport(
			resolveTerminalTelemetryAvailability({ enabled: true, snapshot: nonTerminal }),
		)
		expect(report?.availability).toBe("available")
		expect(report?.successfulCompletion).toBe(false)
		expect(report?.markdown).toContain("status `initialized`")
		expect(report?.markdown).toContain("ledger not terminal")
		// The counts are still reported: an unfinished ledger HAS an accounting.
		expect(report?.counts?.obligationsTotal).toBe(3)
	})

	it("renders an explicitly incomplete footer for a non-successful disposition", () => {
		const cancelled = committedSnapshot({
			status: { kind: "terminal", disposition: "cancelled", reason: "cancelled by the user" },
			terminalReason: "cancelled by the user",
		})
		const report = buildTerminalTelemetryReport(resolveTerminalTelemetryAvailability({ enabled: true, snapshot: cancelled }))
		expect(report?.successfulCompletion).toBe(false)
		expect(report?.markdown).toContain("disposition `cancelled`")
	})

	it("escapes hostile model-controlled values and reports the withheld anomaly count", () => {
		// Many distinct shared-identity defects, each carrying a hostile identity.
		const children = Array.from({ length: 30 }, (_, index) =>
			workItem({
				itemId: `child-${String(index + 1).padStart(2, "0")}`,
				parentItemId: "root",
				state: "pending",
				chargedRoundIds: [`<script>|${Math.floor(index / 2)}</script>`],
			}),
		)
		const hostile = committedSnapshot({
			items: [workItem({ itemId: "root", state: "pending" }), ...children],
		})
		const report = buildTerminalTelemetryReport(resolveTerminalTelemetryAvailability({ enabled: true, snapshot: hostile }))
		expect(report?.counts?.anomaliesTotal).toBeGreaterThan(10)
		const markdown = report?.markdown ?? ""
		expect(markdown).toContain("not shown")
		// No raw tag or table cell survives into the rendered footer.
		expect(markdown).not.toContain("<script>")
		expect(markdown).not.toContain("</script>")
		expect(markdown).toContain("&lt;")
	})

	it("bounds the unavailable footer's reason so the footer cannot be sized by an error", () => {
		const markdown = renderUnavailableTerminalTelemetryFooter(`x`.repeat(4000))
		expect(markdown.split("\n").length).toBe(4)
		expect(markdown).toContain("...")
	})
})
