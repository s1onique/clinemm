/**
 * ACT-CLINEMM-VE-BRQ-04-B-C2 (W2.B / W3 R01–R03) — TYPED RELATIVE RECEIPT
 * READBACK INTEGRITY at the durable adoption boundary (`contracts.snapshotValid`).
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no actual relative
 * credit. Drives the ACTUAL production validator over:
 *
 *   R01  a CORRECT v4 relative PASS receipt with the full occurrence binding
 *        (incl. explicit `comparisonRevision` + `evaluationOccurrenceId`) is
 *        accepted; a legacy v3 absolute snapshot stays equivalent.
 *   R02  missing/malformed/inconsistent criterion/result/verdict/binding and a
 *        cross-kind receipt/item disagreement are REFUSED; valid controls stay
 *        POSITIVE.
 *   R03  relative-capable v4 accepted; legacy v3 carrying relative state
 *        REFUSED; an earlier incomplete synthetic v4 shape (pre-C2, no
 *        occurrence identity) REFUSED rather than repaired.
 */

import fs from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { snapshotValid } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"

function clone(snapshot: TWLSnapshotJson): TWLSnapshotJson {
	return JSON.parse(JSON.stringify(snapshot)) as TWLSnapshotJson
}

type Item = TWLSnapshotJson["items"][number]
type Receipt = Item["receipts"][number]

function itemI1(snapshot: TWLSnapshotJson): Item {
	const item = snapshot.items.find((candidate) => candidate.itemId === "i1")
	expect(item).toBeDefined()
	return item as Item
}

function relativeReceipt(snapshot: TWLSnapshotJson): Receipt {
	const receipt = itemI1(snapshot).receipts[0]
	expect(receipt).toBeDefined()
	return receipt
}

/** A minimal, VALID v4 relative PASS snapshot with the full occurrence binding. */
function validRelativeV4(): TWLSnapshotJson {
	const root = {
		itemId: "root",
		parentItemId: null,
		title: "brq04bc2 r01",
		state: "in_progress",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: "condition for root",
		conditionId: "cond:condition for root",
		pendingRequestRevision: null,
		receipts: [],
		assuranceRequirement: "host_verification",
		criterion: "absolute",
		attestations: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		expiryCount: 0,
		renewalCount: 0,
		renewalPending: false,
	}
	const i1 = {
		itemId: "i1",
		parentItemId: null,
		title: "work i1",
		state: "verified",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: "condition for i1",
		conditionId: "cond:condition for i1",
		pendingRequestRevision: null,
		receipts: [
			{
				receiptId: "r-rel",
				itemId: "i1",
				source: "host_observation",
				verdict: "verified",
				revision: 4,
				conditionId: "cond:condition for i1",
				requestRevision: 3,
				criterion: "baseline_relative",
				relativeResult: "pass",
				relativeBinding: {
					taskId: "task-1",
					sessionId: "session-1",
					itemId: "i1",
					conditionId: "cond:condition for i1",
					requestRevision: 3,
					candidateIdentity: "candidate:sha256:aaaa",
					baselineIdentity: "baseline:sha256:bbbb",
					comparisonEpoch: 1,
					comparisonRevision: 1,
					evaluationOccurrenceId: "eval-occ-1",
					policyRevision: "policy:1",
					assuranceClass: "host_verification",
				},
			},
		],
		assuranceRequirement: "host_verification",
		criterion: "baseline_relative",
		attestations: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 4,
		expiryCount: 0,
		renewalCount: 0,
		renewalPending: false,
	}
	return {
		schemaVersion: 4,
		sessionId: "session-1",
		taskId: "task-1",
		revision: 4,
		status: { kind: "initialized" },
		parent: { objective: "brq04bc2 r01", completionCondition: "condition for root" },
		items: [root, i1],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "session-1:4:consume_verification",
		terminalReason: null,
		completionPolicy: "host_verification_only",
		qualificationRequirement: "none",
		qualificationEvidence: null,
		qualificationAuthority: null,
		qualificationCoverage: true,
		itemAuthorityCoverage: true,
		allocationTracking: true,
		allocationHistoryComplete: true,
	} as unknown as TWLSnapshotJson
}

/** A minimal, VALID legacy v3 ABSOLUTE snapshot (no relative state). */
function validLegacyV3(): TWLSnapshotJson {
	const snapshot = clone(validRelativeV4())
	snapshot.schemaVersion = 3
	const i1 = itemI1(snapshot)
	i1.criterion = "absolute"
	i1.receipts = [
		{
			receiptId: "r-abs",
			itemId: "i1",
			source: "host_observation",
			verdict: "verified",
			revision: 4,
			conditionId: "cond:condition for i1",
			requestRevision: 3,
			criterion: "absolute",
		} as unknown as Receipt,
	]
	return snapshot
}

describe("ACT-CLINEMM-VE-BRQ-04-B-C2 — typed relative receipt readback integrity", () => {
	test("R01: valid v4 relative PASS with full occurrence binding is accepted", () => {
		expect(snapshotValid(validRelativeV4())).toBe(true)
	})

	test("R01: valid legacy v3 absolute snapshot stays equivalent (no relative state)", () => {
		expect(snapshotValid(validLegacyV3())).toBe(true)
	})

	test("R02: missing comparisonRevision is refused", () => {
		const snapshot = clone(validRelativeV4())
		delete (relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>).comparisonRevision
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: non-positive comparisonRevision is refused", () => {
		const snapshot = clone(validRelativeV4())
		;(relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>).comparisonRevision = 0
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: empty evaluationOccurrenceId is refused", () => {
		const snapshot = clone(validRelativeV4())
		;(relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>).evaluationOccurrenceId = "   "
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: an eligible relative receipt with a non-verified verdict is refused", () => {
		const snapshot = clone(validRelativeV4())
		relativeReceipt(snapshot).verdict = "failed"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: a non-creditable relative result (regression) is refused", () => {
		const snapshot = clone(validRelativeV4())
		relativeReceipt(snapshot).relativeResult = "regression"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: a relative receipt on an absolute item (criterion disagreement) is refused", () => {
		const snapshot = clone(validRelativeV4())
		itemI1(snapshot).criterion = "absolute"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: an absolute receipt on a relative item (criterion disagreement) is refused", () => {
		const snapshot = clone(validRelativeV4())
		relativeReceipt(snapshot).criterion = "absolute"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: a binding whose itemId disagrees with its item is refused", () => {
		const snapshot = clone(validRelativeV4())
		;(relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>).itemId = "other-item"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R02: a binding whose conditionId disagrees with its item/receipt is refused", () => {
		const snapshot = clone(validRelativeV4())
		;(relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>).conditionId = "cond:other"
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R03: a legacy v3 snapshot carrying relative state is refused", () => {
		const snapshot = clone(validRelativeV4())
		snapshot.schemaVersion = 3
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R03: an unsupported future schema version is refused", () => {
		const snapshot = clone(validRelativeV4())
		snapshot.schemaVersion = 5
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R03: the earlier incomplete synthetic v4 shape (no occurrence identity) is refused, not repaired", () => {
		const snapshot = clone(validRelativeV4())
		const binding = relativeReceipt(snapshot).relativeBinding as unknown as Record<string, unknown>
		delete binding.comparisonRevision
		delete binding.evaluationOccurrenceId
		expect(snapshotValid(snapshot)).toBe(false)
	})

	test("R03: the preserved predecessor B-C1 relative-snapshot-v4.json fixture is refused", () => {
		// ACT-CLINEMM-VE-BRQ-04-B-C3 (W1 defect): the predecessor fixture is a
		// MANDATORY input. It was previously resolved against `process.cwd()`
		// (launch-directory dependent) and treated as a PASSING SKIP when absent
		// — a silent success that qualified nothing.
		//
		// The fixture is now resolved from this module's own location (repository
		// relative, independent of the test runner's working directory) and its
		// ABSENCE is an explicit FAILURE, never a passing skip.
		const fixtureUrl = new URL(
			"../../../../../.factory/acts/ACT-CLINEMM-VE-BRQ-04-B-C1/c01/relative-snapshot-v4.json",
			import.meta.url,
		)
		const fixturePath = fileURLToPath(fixtureUrl)
		expect(fs.existsSync(fixturePath), `mandatory predecessor fixture is missing: ${fixturePath}`).toBe(true)
		const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as TWLSnapshotJson
		expect(fixture.schemaVersion).toBe(4)
		expect(snapshotValid(fixture)).toBe(false)
	})
})
