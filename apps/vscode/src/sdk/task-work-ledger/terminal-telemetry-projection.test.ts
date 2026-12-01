/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W1) — unit witness for the pure
 * terminal telemetry projection.
 *
 * The projection is exercised directly: one committed-snapshot VALUE in, one
 * summary OBJECT out. There is no kernel, no store and no I/O involved, because
 * the module under test has none. Every assertion below is about the accounting
 * semantics the closing report depends on:
 *
 *   - withdrawals are terminal but are NOT settlements;
 *   - receipts are observations, NOT obligations;
 *   - unavailable is NOT zero;
 *   - rounds are conserved through the bounded per-item distribution;
 *   - inconsistent round identities are DETECTED, not hidden;
 *   - the projection is deterministic and read-only over its input.
 */

import { describe, expect, it } from "vitest"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import {
	boundTelemetryText,
	projectTerminalTelemetry,
	sanitizeTelemetryText,
	TWL_CHARGED_ROUNDS_INTERPRETATION,
	TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES,
	TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION,
	TWL_TERMINAL_TELEMETRY_MAX_TEXT,
} from "./terminal-telemetry-projection"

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

function receipt(itemId: string, receiptId: string, verdict: string): TWLWorkItemJson["receipts"][number] {
	return {
		receiptId,
		itemId,
		source: "host_observation",
		verdict,
		revision: 2,
		conditionId: `cond:${itemId}`,
		requestRevision: 2,
	}
}

function snapshot(overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	return {
		schemaVersion: 3,
		sessionId: "ses-telemetry-01",
		taskId: "ses-telemetry-01",
		revision: 17,
		status: { kind: "terminal", disposition: "completed", reason: "all obligations settled" },
		parent: { objective: "ship terminal telemetry", completionCondition: null },
		items: [workItem({ itemId: "root", state: "verified" })],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "ses-telemetry-01:17:evaluate_completion",
		terminalReason: "all obligations settled",
		completionPolicy: "host_verification_only",
		...overrides,
	}
}

describe("projectTerminalTelemetry", () => {
	it("projects session identity, ledger revision, disposition and policy deterministically", () => {
		const committed = snapshot()
		const projection = projectTerminalTelemetry(committed)

		expect(projection.sessionId).toBe("ses-telemetry-01")
		expect(projection.taskId).toBe("ses-telemetry-01")
		expect(projection.ledgerRevision).toBe(17)
		expect(projection.schemaVersion).toBe(3)
		expect(projection.completionPolicy).toBe("host_verification_only")
		expect(projection.terminal.statusKind).toBe("terminal")
		expect(projection.terminal.disposition).toBe("completed")
		expect(projection.terminal.reason).toBe("all obligations settled")
		expect(projection.terminal.successfulCompletion).toBe(true)
		expect(projection.interpretation).toBe(TWL_CHARGED_ROUNDS_INTERPRETATION)

		// Determinism: the same committed snapshot serializes to the same bytes.
		expect(JSON.stringify(projectTerminalTelemetry(committed))).toBe(JSON.stringify(projection))
	})

	it("keeps verified and attested obligations distinguishable and never counts a withdrawal as a settlement", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "verified", chargedRoundIds: ["r1", "r2"] }),
					workItem({ itemId: "verified-child", parentItemId: "root", state: "verified" }),
					workItem({ itemId: "attested-child", parentItemId: "root", state: "attested" }),
					workItem({ itemId: "withdrawn-child", parentItemId: "root", state: "withdrawn" }),
					workItem({ itemId: "pending-child", parentItemId: "root", state: "pending" }),
					workItem({ itemId: "blocked-child", parentItemId: "root", state: "blocked" }),
				],
			}),
		)

		expect(projection.obligations.total).toBe(6)
		expect(projection.obligations.verified).toBe(2)
		expect(projection.obligations.attested).toBe(1)
		expect(projection.obligations.withdrawn).toBe(1)
		expect(projection.obligations.settled).toBe(3)
		expect(projection.obligations.outstanding).toBe(2)
		expect(projection.obligations.blocked).toBe(1)

		// A withdrawn obligation is terminal work that was NOT established.
		expect(projection.obligations.settled).toBe(projection.obligations.verified + projection.obligations.attested)
		expect(projection.obligations.settled + projection.obligations.withdrawn + projection.obligations.outstanding).toBe(
			projection.obligations.total,
		)
		expect(projection.obligations.withdrawn).not.toBe(0)
	})

	it("counts mixed verification receipts by verdict without promoting them to verified obligations", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({
						itemId: "root",
						state: "awaiting_verification",
						receipts: [
							receipt("root", "rc-1", "verified"),
							receipt("root", "rc-2", "verified"),
							receipt("root", "rc-3", "unverified"),
							receipt("root", "rc-4", "unavailable"),
							receipt("root", "rc-5", "unrecognized_verdict"),
						],
					}),
				],
			}),
		)

		expect(projection.receiptsByVerdict).toEqual({
			verified: 2,
			unverified: 1,
			unavailable: 1,
			unknown: 1,
			total: 5,
		})
		// Two `verified` receipts do NOT make a verified obligation.
		expect(projection.obligations.verified).toBe(0)
		expect(projection.obligations.settled).toBe(0)
		expect(projection.obligations.outstanding).toBe(1)
	})

	it("conserves nested breakdown rounds across the root and non-root split", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "verified", chargedRoundIds: ["root-1", "root-2", "root-3"] }),
					workItem({
						itemId: "child-a",
						parentItemId: "root",
						state: "verified",
						chargedRoundIds: ["a-1", "a-2"],
					}),
					workItem({
						itemId: "grandchild-b",
						parentItemId: "child-a",
						state: "pending",
						chargedRoundIds: ["b-1", "b-2", "b-3", "b-4", "b-5"],
					}),
				],
			}),
		)

		expect(projection.chargedRounds.total).toBe(10)
		expect(projection.chargedRounds.root).toBe(3)
		expect(projection.chargedRounds.nonRoot).toBe(7)
		expect(projection.chargedRounds.rootPercent).toBe(30)
		expect((projection.chargedRounds.root ?? 0) + (projection.chargedRounds.nonRoot ?? 0)).toBe(
			projection.chargedRounds.total,
		)

		const displayed = projection.roundDistribution.entries.reduce((sum, entry) => sum + entry.chargedRounds, 0)
		expect(displayed + projection.roundDistribution.aggregatedChargedRounds).toBe(projection.chargedRounds.total)
	})

	it("reports an atomic root-only task and marks the round ratio unavailable rather than zero", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [workItem({ itemId: "root", state: "verified" })],
				quantum: { roundsUsed: 0, roundLimit: 8 },
			}),
		)

		expect(projection.obligations.total).toBe(1)
		expect(projection.obligations.settled).toBe(1)
		expect(projection.obligations.outstanding).toBe(0)
		expect(projection.chargedRounds.total).toBe(0)
		expect(projection.chargedRounds.root).toBe(0)
		expect(projection.chargedRounds.nonRoot).toBe(0)
		// UNAVAILABLE, not zero: no rounds exist, so no share can be stated.
		expect(projection.chargedRounds.rootPercent).toBeNull()
		// The settlement cost no round, and that is a fact worth reporting.
		expect(projection.zeroRoundSettledObligations).toBe(1)
		expect(projection.roundDistribution.entries).toEqual([])
		expect(projection.roundDistribution.totalItems).toBe(1)
		expect(projection.anomalies).toEqual([])
		expect(projection.terminal.successfulCompletion).toBe(true)
	})

	it("reports an incomplete terminal disposition without fabricating a successful completion", () => {
		const partial = projectTerminalTelemetry(
			snapshot({
				status: { kind: "terminal", disposition: "partial", reason: "aborted by the user" },
				terminalReason: "aborted by the user",
			}),
		)
		expect(partial.terminal.disposition).toBe("partial")
		expect(partial.terminal.reason).toBe("aborted by the user")
		expect(partial.terminal.successfulCompletion).toBe(false)

		const cancelled = projectTerminalTelemetry(
			snapshot({
				status: { kind: "terminal", disposition: "cancelled", reason: "cancelled" },
				terminalReason: "cancelled",
			}),
		)
		expect(cancelled.terminal.disposition).toBe("cancelled")
		expect(cancelled.terminal.successfulCompletion).toBe(false)

		// Still running: no disposition at all, and no success is implied.
		const running = projectTerminalTelemetry(snapshot({ status: { kind: "initialized" }, terminalReason: null }))
		expect(running.terminal.statusKind).toBe("initialized")
		expect(running.terminal.disposition).toBeNull()
		expect(running.terminal.reason).toBeNull()
		expect(running.terminal.successfulCompletion).toBe(false)
	})

	it("sums recorded yields and counts zero-round settlements separately", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "verified", yieldCount: 2 }),
					workItem({ itemId: "child-a", parentItemId: "root", state: "attested", yieldCount: 3 }),
					workItem({ itemId: "child-b", parentItemId: "root", state: "pending", yieldCount: 1 }),
				],
			}),
		)

		expect(projection.yields).toBe(6)
		// Every settled obligation here charged no round.
		expect(projection.zeroRoundSettledObligations).toBe(2)
		expect(projection.obligations.settled).toBe(2)
	})

	it("bounds a large ledger's round distribution, aggregates the remainder and conserves the total", () => {
		const children = Array.from({ length: 22 }, (_, index) => {
			const ordinal = index + 1
			const itemId = `child-${String(ordinal).padStart(2, "0")}`
			return workItem({
				itemId,
				parentItemId: "root",
				state: "pending",
				chargedRoundIds: Array.from({ length: ordinal }, (_, round) => `${itemId}-round-${round + 1}`),
			})
		})
		const committed = snapshot({
			items: [workItem({ itemId: "root", state: "pending" }), ...children],
		})
		// 1 + 2 + ... + 22
		const expectedTotal = 253

		const projection = projectTerminalTelemetry(committed)
		expect(projection.chargedRounds.total).toBe(expectedTotal)
		expect(projection.chargedRounds.root).toBe(0)
		expect(projection.chargedRounds.nonRoot).toBe(expectedTotal)
		// A COMPUTED zero: rounds exist, the root just has none of them.
		expect(projection.chargedRounds.rootPercent).toBe(0)

		expect(projection.roundDistribution.displayed).toBe(TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION)
		expect(projection.roundDistribution.entries).toHaveLength(TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION)
		expect(projection.roundDistribution.entries[0]).toEqual({
			itemId: "child-22",
			state: "pending",
			chargedRounds: 22,
		})
		expect(projection.roundDistribution.entries[9].chargedRounds).toBe(13)
		expect(projection.roundDistribution.aggregatedItemCount).toBe(12)
		// The aggregated remainder is 1 + 2 + ... + 12
		expect(projection.roundDistribution.aggregatedChargedRounds).toBe(78)

		const displayedRounds = projection.roundDistribution.entries.reduce((sum, entry) => sum + entry.chargedRounds, 0)
		expect(displayedRounds).toBe(expectedTotal - 78)
		expect(displayedRounds + projection.roundDistribution.aggregatedChargedRounds).toBe(projection.chargedRounds.total)

		// The bound is clamped, never widened by the caller.
		expect(projectTerminalTelemetry(committed, { maxDistributionEntries: 999 }).roundDistribution.displayed).toBe(
			TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION,
		)
		const narrow = projectTerminalTelemetry(committed, { maxDistributionEntries: 2 })
		expect(narrow.roundDistribution.displayed).toBe(2)
		expect(narrow.roundDistribution.aggregatedItemCount).toBe(20)
		expect(
			narrow.roundDistribution.entries.reduce((sum, entry) => sum + entry.chargedRounds, 0) +
				narrow.roundDistribution.aggregatedChargedRounds,
		).toBe(expectedTotal)
	})

	it("orders the distribution deterministically by rounds then item id", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "pending", chargedRoundIds: ["root-1"] }),
					workItem({ itemId: "zulu", parentItemId: "root", state: "pending", chargedRoundIds: ["z-1", "z-2"] }),
					workItem({ itemId: "alpha", parentItemId: "root", state: "pending", chargedRoundIds: ["a-1", "a-2"] }),
					workItem({ itemId: "mike", parentItemId: "root", state: "pending", chargedRoundIds: ["m-1"] }),
				],
			}),
		)

		expect(projection.roundDistribution.entries.map((entry) => entry.itemId)).toEqual(["alpha", "zulu", "mike", "root"])
		expect(projection.roundDistribution.entries.map((entry) => entry.chargedRounds)).toEqual([2, 2, 1, 1])
	})

	it("detects inconsistent round identities instead of hiding the accounting defect", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					// The same identity charged twice to one obligation.
					workItem({ itemId: "root", state: "pending", chargedRoundIds: ["r1", "r1"] }),
					// The same identity charged to two different obligations.
					workItem({ itemId: "child-a", parentItemId: "root", state: "pending", chargedRoundIds: ["r2"] }),
					workItem({ itemId: "child-b", parentItemId: "root", state: "pending", chargedRoundIds: ["r2"] }),
					// A blank identity is not an identity.
					workItem({ itemId: "child-c", parentItemId: "root", state: "pending", chargedRoundIds: ["   "] }),
				],
			}),
		)

		// The raw counts stay raw: no defect is silently repaired away.
		expect(projection.chargedRounds.total).toBe(5)
		expect(projection.anomalies).toEqual([
			"duplicate_round_identity:root:r1",
			"empty_round_identity:child-c",
			"round_identity_shared_across_items:r2:child-a,child-b",
		])
	})

	it("marks the root/non-root split unavailable when the root obligation is absent", () => {
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [workItem({ itemId: "orphan", state: "pending", chargedRoundIds: ["o-1", "o-2"] })],
			}),
		)

		expect(projection.chargedRounds.total).toBe(2)
		expect(projection.chargedRounds.root).toBeNull()
		expect(projection.chargedRounds.nonRoot).toBeNull()
		expect(projection.chargedRounds.rootPercent).toBeNull()
		expect(projection.anomalies).toContain("root_obligation_missing:root")
	})

	it("is read-only over the committed snapshot it projects", () => {
		const committed = deepFreeze(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "verified", chargedRoundIds: ["r1", "r2"] }),
					workItem({
						itemId: "child-a",
						parentItemId: "root",
						state: "awaiting_verification",
						receipts: [receipt("child-a", "rc-1", "verified")],
					}),
				],
			}),
		)
		const before = JSON.stringify(committed)

		// A frozen input throws on any attempted write, so this is the witness
		// that the projection mutates nothing it reads.
		const projection = projectTerminalTelemetry(committed)
		expect(() => projectTerminalTelemetry(committed)).not.toThrow()
		expect(JSON.stringify(committed)).toBe(before)
		expect(projection.chargedRounds.total).toBe(2)
		expect(projection.receiptsByVerdict.verified).toBe(1)
	})
})

describe("projectTerminalTelemetry — W1 CORRECTION-01 bounded/escaped presentation", () => {
	it("bounds a pathological anomaly collection and preserves total and omitted counts", () => {
		// Each round identity is charged to exactly TWO obligations, so each is a
		// DISTINCT shared-identity defect: 20 defects for 40 children.
		const children = Array.from({ length: 40 }, (_, index) =>
			workItem({
				itemId: `child-${String(index + 1).padStart(2, "0")}`,
				parentItemId: "root",
				state: "pending",
				chargedRoundIds: [`round-${Math.floor(index / 2)}`],
			}),
		)
		const projection = projectTerminalTelemetry(
			snapshot({ items: [workItem({ itemId: "root", state: "pending" }), ...children] }),
		)

		expect(projection.anomalies).toHaveLength(TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES)
		expect(projection.anomaliesTotal).toBeGreaterThan(TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES)
		// Conservation of the report itself: displayed + omitted === total.
		expect(projection.anomalies.length + projection.anomaliesOmitted).toBe(projection.anomaliesTotal)

		// The bound is clamped, never widened by the caller.
		expect(projectTerminalTelemetry(snapshot(), { maxAnomalies: 0 }).anomalies).toHaveLength(0)
		const narrow = projectTerminalTelemetry(
			snapshot({ items: [workItem({ itemId: "root", state: "pending" }), ...children] }),
			{ maxAnomalies: 2 },
		)
		expect(narrow.anomalies).toHaveLength(2)
		expect(narrow.anomaliesTotal).toBe(projection.anomaliesTotal)
		expect(narrow.anomaliesOmitted).toBe(narrow.anomaliesTotal - 2)
		expect(projectTerminalTelemetry(snapshot(), { maxAnomalies: 999 }).anomalies.length).toBeLessThanOrEqual(
			TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES,
		)
	})

	it("escapes model-controlled presentation values so a ledger cannot inject markup or newlines", () => {
		// A duplicated identity is the shape that makes the projection REPRODUCE the
		// hostile value: an embedded newline would forge a second footer line, and a
		// backtick / angle bracket would escape the rendered inline-code span.
		const projection = projectTerminalTelemetry(
			snapshot({
				items: [
					workItem({ itemId: "root", state: "pending", chargedRoundIds: ["a\nb", "a\nb"] }),
					workItem({
						itemId: "child-a",
						parentItemId: "root",
						state: "pending",
						chargedRoundIds: ["`</span><script>`", "`</span><script>`"],
					}),
				],
			}),
		)

		expect(projection.anomaliesTotal).toBe(2)
		for (const anomaly of projection.anomalies) {
			expect(anomaly).not.toContain("\n")
			expect(anomaly).not.toContain("<")
			expect(anomaly).not.toContain(">")
			expect(anomaly).not.toContain("`")
			expect(anomaly).not.toContain("|")
		}
		// The escape is visible and reversible, not a silent deletion.
		const joined = projection.anomalies.join("\n")
		expect(joined).toContain("\\u000a")
		expect(joined).toContain("&lt;")
		expect(joined).toContain("&#96;")
		// Structural punctuation the reader needs is preserved verbatim.
		expect(projection.anomalies.some((anomaly) => anomaly.startsWith("duplicate_round_identity:root:"))).toBe(true)
		expect(projection.anomalies.some((anomaly) => anomaly.startsWith("duplicate_round_identity:child-a:"))).toBe(true)
	})

	it("bounds an oversized model-controlled string instead of letting it size the footer", () => {
		const longReason = "x".repeat(TWL_TERMINAL_TELEMETRY_MAX_TEXT * 4)
		const projection = projectTerminalTelemetry(
			snapshot({
				status: { kind: "terminal", disposition: "cancelled", reason: longReason },
				terminalReason: longReason,
			}),
		)
		expect(projection.terminal.reason).not.toBeNull()
		expect((projection.terminal.reason ?? "").length).toBe(TWL_TERMINAL_TELEMETRY_MAX_TEXT)
		expect(projection.terminal.reason?.endsWith("...")).toBe(true)
	})

	it("exposes the escaping primitives so the footer renderer shares the same contract", () => {
		expect(sanitizeTelemetryText("a\nb<c>d|e`f\\g")).toBe("a\\u000ab&lt;c&gt;d&vert;e&#96;f\\\\g")
		expect(boundTelemetryText("abcdefghij", 8)).toBe("abcde...")
		expect(boundTelemetryText("short", 8)).toBe("short")
	})
})

function deepFreeze<T>(value: T): T {
	if (Array.isArray(value)) {
		for (const entry of value) deepFreeze(entry)
		return Object.freeze(value) as T
	}
	if (value !== null && typeof value === "object") {
		for (const entry of Object.values(value as Record<string, unknown>)) deepFreeze(entry)
		return Object.freeze(value) as T
	}
	return value
}
