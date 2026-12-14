/**
 * ACT-CLINEMM-DEV-02A-C4-C1 (W1) — F69: STRICT SCHEMA-BOUND AUTHORITY OMISSION.
 *
 * THE DEFECT THIS RETAINS
 * ----------------------
 * `assuranceRequirement` and `qualificationApplicability` are the two
 * AUTHORITY-BEARING item fields, and the current encoder emits BOTH for every
 * item. Nothing on the wire declared that, so the durable decoder could not
 * distinguish a GENUINE HISTORICAL snapshot (whose omission of the field is
 * legitimate) from a CURRENT snapshot whose committed authority field was
 * REMOVED. Both omissions were silently reinterpreted:
 *
 *   PROBE_ASSURANCE_OMISSION      (ENTRY, unrepaired)
 *     deleting one committed `assuranceRequirement` from a current snapshot
 *     ADMITTED the snapshot and committed `host_verification` for an obligation
 *     that was committed as `executable_verification` — a silent authority
 *     downgrade;
 *
 *   PROBE_APPLICABILITY_OMISSION  (ENTRY, unrepaired)
 *     deleting one committed `qualificationApplicability` from a current
 *     snapshot ADMITTED the snapshot and rewrote a withdrawn
 *     `not_applicable:<reason>` back to `applicable`, REACTIVATING settled
 *     evidence that had been invalidated.
 *
 * THE CORRECTED CONTRACT
 * ----------------------
 * A current durable snapshot declares `itemAuthorityCoverage`. On such a
 * snapshot EVERY item must carry both authority fields and a missing one FAILS
 * CLOSED. A snapshot that predates the marker keeps the incumbent additive
 * behaviour exactly, so genuine historical formats stay adoptable and no new
 * historical default is introduced.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the REAL loader
 * (`loadTaskWorkLedgerKernel`) applies the REAL compiled Elm kernel and the
 * `restore_snapshot` transition is the incumbent persistence-restore boundary.
 */

import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { loadTaskWorkLedgerKernel, TWLKernelProtocolError, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

const SESSION = "s-c4c1-f69"

const BASE = {
	sessionId: SESSION,
	taskId: "t-c4c1-f69",
	objective: "schema-bound authority omission",
	completionCondition: null,
	completionPolicy: "semantic_attestation_authorized",
	rootAssurance: "semantic_attestation",
	qualificationRequirement: "executable_qualification_required",
	items: [
		{ itemId: "exec", title: "executable obligation", assuranceRequirement: "executable_verification" },
		{ itemId: "host", title: "ordinary host obligation", assuranceRequirement: "host_verification" },
	],
}

type Model = Record<string, unknown>

function itemsOf(model: Model): Array<Record<string, unknown>> {
	return (model.items ?? []) as Array<Record<string, unknown>>
}

function itemOf(model: Model, itemId: string): Record<string, unknown> | undefined {
	return itemsOf(model).find((candidate) => candidate.itemId === itemId)
}

function clone(model: Model): Model {
	return JSON.parse(JSON.stringify(model)) as Model
}

/** A fresh kernel holding a current-schema ledger written by the current encoder. */
async function initialized(): Promise<{ kernel: ReturnType<typeof loadTaskWorkLedgerKernel>; model: Model }> {
	const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
	const result = await kernel.apply({ tag: "initialize", ...BASE }, null)
	return { kernel, model: result.model as unknown as Model }
}

/**
 * The ACTUAL incumbent restoration boundary: `restore_snapshot` is the
 * persistence-restore transition, and it decodes the snapshot through the same
 * `modelDecoder` every transition uses.
 */
async function restore(snapshot: Model): Promise<Model> {
	const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
	const result = await kernel.apply({ tag: "restore_snapshot", snapshot: snapshot as unknown as TWLSnapshotJson }, null)
	return result.model as unknown as Model
}

interface StaleJourney {
	readonly kernel: ReturnType<typeof loadTaskWorkLedgerKernel>
	readonly model: Model
	readonly reason: string
}

/**
 * A GENUINE verified obligation whose evidence then became inapplicable:
 * initialize -> select -> request -> consume(verified) -> invalidate.
 */
async function staleObligationLedger(): Promise<StaleJourney> {
	const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
	let live = (await kernel.apply({ tag: "initialize", ...BASE }, null)).model as unknown as Model
	const step = async (operation: Record<string, unknown>): Promise<Model> => {
		const result = await kernel.apply({ ...operation, expectRevision: live.revision }, live as unknown as TWLSnapshotJson)
		live = result.model as unknown as Model
		return live
	}
	await step({ tag: "select_item", itemId: "host" })
	await step({ tag: "request_verification", itemId: "host" })
	const requested = itemOf(live, "host") as Record<string, unknown>
	await step({
		tag: "consume_verification",
		itemId: "host",
		receiptId: "f69-receipt-1",
		source: "host_observation",
		verdict: "verified",
		conditionId: String(requested.conditionId ?? ""),
		requestRevision: Number(requested.pendingRequestRevision ?? 0),
	})
	const reason = "the committed subject changed after the receipt"
	await step({ tag: "invalidate_qualification_evidence", reason, itemId: "host" })
	return { kernel, model: live, reason }
}

describe("W1.2 — current-schema assurance omission", () => {
	it("declares item-authority coverage and carries both authority fields for every item", async () => {
		const { model } = await initialized()
		// The marker is what MAKES the omission decidable at all.
		expect(model.itemAuthorityCoverage).toBe(true)
		for (const item of itemsOf(model)) {
			expect(typeof item.assuranceRequirement, String(item.itemId)).toBe("string")
			expect(typeof item.qualificationApplicability, String(item.itemId)).toBe("string")
		}
		// The positive control: the authority that was COMMITTED is the authority
		// the snapshot carries — no downgrade anywhere in the fixture.
		expect(itemOf(model, "exec")?.assuranceRequirement).toBe("executable_verification")
		expect(itemOf(model, "host")?.assuranceRequirement).toBe("host_verification")
	})

	it("REFUSES a snapshot whose committed assuranceRequirement was removed", async () => {
		const { model } = await initialized()
		const attacked = clone(model)
		const target = itemOf(attacked, "exec") as Record<string, unknown>
		delete target.assuranceRequirement

		// ENTRY: this ADMITTED and committed `host_verification` — the silent
		// downgrade of a genuine executable obligation. It must be REFUSED, and
		// the refusal must be about THIS field, not an unrelated malformed one.
		await expect(restore(attacked)).rejects.toBeInstanceOf(TWLKernelProtocolError)
		await expect(restore(attacked)).rejects.toThrow(/assuranceRequirement is absent/)
	})

	it("still commits the authority it was given when the field is present (conservation)", async () => {
		const { model } = await initialized()
		const restored = await restore(clone(model))
		expect(itemOf(restored, "exec")?.assuranceRequirement).toBe("executable_verification")
		expect(itemOf(restored, "host")?.assuranceRequirement).toBe("host_verification")
	})
})

describe("W1.3 — stale applicability omission conservation", () => {
	it("establishes a genuine withdrawn settlement before the attack", async () => {
		const { model, reason } = await staleObligationLedger()
		const host = itemOf(model, "host") as Record<string, unknown>
		expect(host.state).toBe("verified")
		expect(host.qualificationApplicability).toBe(`not_applicable:${reason}`)
		expect((host.receipts as unknown[]).length).toBe(1)
		expect(model.itemAuthorityCoverage).toBe(true)
	})

	it("REFUSES a snapshot whose committed applicability was removed", async () => {
		const { model } = await staleObligationLedger()
		const attacked = clone(model)
		const hosted = itemOf(attacked, "host") as Record<string, unknown>
		// Delete ONLY the committed applicability field.
		delete hosted.qualificationApplicability

		// ENTRY: this ADMITTED and rewrote `not_applicable:<reason>` to
		// `applicable`, reactivating withdrawn evidence. It must be refused, and
		// the refusal must be about THIS field.
		await expect(restore(attacked)).rejects.toBeInstanceOf(TWLKernelProtocolError)
		await expect(restore(attacked)).rejects.toThrow(/qualificationApplicability is absent/)
	})

	it("conserves the withdrawn applicability on the genuine snapshot (control)", async () => {
		const { model, reason } = await staleObligationLedger()
		const restored = await restore(clone(model))
		const hosted = itemOf(restored, "host") as Record<string, unknown>
		// STALE_EVIDENCE_REACTIVATED=false: the withdrawal survives restoration.
		expect(hosted.qualificationApplicability).toBe(`not_applicable:${reason}`)
		expect(hosted.state).toBe("verified")
		// The historical receipt is conserved verbatim; only the CURRENT
		// authority is withdrawn, so history is not rewritten either.
		expect((hosted.receipts as unknown[]).length).toBe(1)
	})
})

describe("W1.4 — genuine historical compatibility", () => {
	it("keeps a pre-marker v3 snapshot adoptable AND conserves its real authority values", async () => {
		const { model, reason } = await staleObligationLedger()
		const historical = clone(model)
		// A pre-ACT encoder emitted BOTH authority fields but no marker.
		delete historical.itemAuthorityCoverage
		const restored = await restore(historical)
		// The values are CONSERVED verbatim — the additive path must not
		// downgrade them either.
		expect(itemOf(restored, "exec")?.assuranceRequirement).toBe("executable_verification")
		expect(itemOf(restored, "host")?.qualificationApplicability).toBe(`not_applicable:${reason}`)
	})

	it("applies the DOCUMENTED legacy default to a pre-marker snapshot that omits the field", async () => {
		const { model } = await initialized()
		const historical = clone(model)
		delete historical.itemAuthorityCoverage
		// A snapshot written before the field existed at all.
		delete (itemOf(historical, "exec") as Record<string, unknown>).assuranceRequirement
		delete (itemOf(historical, "exec") as Record<string, unknown>).qualificationApplicability
		const restored = await restore(historical)
		expect(itemOf(restored, "exec")?.assuranceRequirement).toBe("host_verification")
		expect(itemOf(restored, "exec")?.qualificationApplicability).toBe("applicable")
	})

	it("upgrades a genuine v2 snapshot deterministically without widening authority", async () => {
		const { model } = await initialized()
		const v2 = clone(model)
		v2.schemaVersion = 2
		delete v2.itemAuthorityCoverage
		delete v2.completionPolicy
		for (const item of itemsOf(v2)) {
			delete item.attestations
		}
		const restored = await restore(v2)
		// The incumbent v2 migration is unchanged by this ACT: every item becomes
		// `host_verification`, no item gains an attestation, and the ledger
		// becomes host-verification-only.
		expect(restored.schemaVersion).toBe(3)
		expect(restored.completionPolicy).toBe("host_verification_only")
		for (const item of itemsOf(restored)) {
			expect(item.assuranceRequirement, String(item.itemId)).toBe("host_verification")
			expect(item.attestations).toEqual([])
		}
	})

	it("treats an explicit `false` marker as NO item-authority coverage", async () => {
		const { model } = await initialized()
		const declaredFalse = clone(model)
		declaredFalse.itemAuthorityCoverage = false
		delete (itemOf(declaredFalse, "exec") as Record<string, unknown>).assuranceRequirement
		const restored = await restore(declaredFalse)
		expect(itemOf(restored, "exec")?.assuranceRequirement).toBe("host_verification")
	})

	it("REFUSES a malformed marker instead of reading it as legacy", async () => {
		const { model } = await initialized()
		const malformed = clone(model)
		malformed.itemAuthorityCoverage = "yes"
		await expect(restore(malformed)).rejects.toBeInstanceOf(TWLKernelProtocolError)
		await expect(restore(malformed)).rejects.toThrow(/item-authority coverage marker/)
	})

	it("REFUSES an unsupported schema version rather than reinterpreting it", async () => {
		const { model } = await initialized()
		const unsupported = clone(model)
		schemaVersionOne(unsupported)
		// The incumbent `upgradeSnapshot` refuses any version it does not
		// recognise. That refusal is a KERNEL TRANSITION VIOLATION, so it surfaces
		// as a classified `refuse_transition` effect rather than a decode error —
		// and no ledger is adopted.
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const result = await kernel.apply({ tag: "restore_snapshot", snapshot: unsupported as unknown as TWLSnapshotJson }, null)
		expect(result.effect).toMatchObject({ kind: "refuse_transition", violation: "snapshot_schema_unsupported:1" })
		expect(result.model.revision).toBe(0)
		expect(result.model.sessionId).toBe("")
	})
})

function schemaVersionOne(model: Model): void {
	model.schemaVersion = 1
}
