/**
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (W3/C01, C02, C04, C05; W5) — RETAINED AUTHORITY
 * DECODING AND PROTOCOL COMPATIBILITY CONTROLS.
 *
 * The predecessor proved the authority-decoding defect with a throwaway probe and
 * then removed its unfinished suite, so the correction had no permanent coverage.
 * This file retains it and drives the REAL loader (`loadTaskWorkLedgerKernel`), not
 * a private evaluator, so the seam under test is the one production uses.
 *
 * THE DEFECT THESE RETAIN
 * ----------------------
 * Every authority-bearing field was decoded as
 * `Decode.oneOf [ <strict parser>, Decode.succeed <default> ]`. The second
 * alternative accepts EVERY input, so a present-but-corrupt value and an absent
 * field were indistinguishable: an unknown string, `""`, `null`, a number, a
 * boolean, a list and an object were ALL accepted and committed as
 * `host_verification` — seven silent authority downgrades. After the correction
 * each of those is a classified refusal, while an ABSENT field still yields the
 * documented legacy default.
 */

import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { loadTaskWorkLedgerKernel, TWLKernelProtocolError, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

/** The three authority values the current protocol supports. */
const SUPPORTED_ASSURANCE = ["executable_verification", "host_verification", "semantic_attestation"] as const

const BASE = {
	sessionId: "s-authority",
	taskId: "t-authority",
	objective: "authority decoding",
	completionCondition: null,
	completionPolicy: "semantic_attestation_authorized",
	rootAssurance: "semantic_attestation",
	qualificationRequirement: "executable_qualification_required",
	items: [
		{ itemId: "a", title: "item A", assuranceRequirement: "executable_verification" },
		{ itemId: "b", title: "item B", assuranceRequirement: "host_verification" },
	],
}

async function initialized() {
	const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
	const result = await kernel.apply({ tag: "initialize", ...BASE }, null)
	return { kernel, model: result.model as unknown as Record<string, unknown> }
}

/** Round-trip a snapshot through a benign incumbent transition. */
async function roundTrip(
	kernel: Awaited<ReturnType<typeof initialized>>["kernel"],
	model: Record<string, unknown>,
): Promise<Record<string, unknown>> {
	const result = await kernel.apply(
		{
			tag: "checkpoint_item",
			expectRevision: model.revision,
			itemId: "b",
			checkpointId: "authority-probe",
			summary: "authority probe",
		},
		model as unknown as TWLSnapshotJson,
	)
	return result.model as unknown as Record<string, unknown>
}

type Item = { itemId: string; assuranceRequirement?: unknown }

function itemsOf(model: Record<string, unknown>): Item[] {
	return (model.items ?? []) as Item[]
}

describe("strict authority decoding (C01)", () => {
	it("round-trips EVERY supported assurance value and commits exactly what it was given", async () => {
		const { kernel, model } = await initialized()
		for (const value of SUPPORTED_ASSURANCE) {
			const mutated = JSON.parse(JSON.stringify(model)) as Record<string, unknown>
			const target = itemsOf(mutated).find((item) => item.itemId === "a")
			if (!target) throw new Error("fixture item missing")
			target.assuranceRequirement = value
			const committed = await roundTrip(kernel, mutated)
			expect(itemsOf(committed).find((item) => item.itemId === "a")?.assuranceRequirement).toBe(value)
		}
	})

	it("REFUSES every present-but-invalid assurance representation instead of downgrading it", async () => {
		const cases: Array<[string, unknown]> = [
			["unknown string", "super_attestation"],
			["empty string", ""],
			["null", null],
			["number", 42],
			["boolean", true],
			["array", ["executable_verification"]],
			["object", { kind: "executable_verification" }],
		]
		const { kernel, model } = await initialized()
		for (const [label, value] of cases) {
			const mutated = JSON.parse(JSON.stringify(model)) as Record<string, unknown>
			const target = itemsOf(mutated).find((item) => item.itemId === "a")
			if (!target) throw new Error("fixture item missing")
			target.assuranceRequirement = value
			// Before the correction each of these was ACCEPTED and committed as
			// `host_verification`. The refusal IS the absence of an unauthorized
			// committed authority representation: no model is produced at all.
			await expect(roundTrip(kernel, mutated), label).rejects.toBeInstanceOf(TWLKernelProtocolError)
			await expect(roundTrip(kernel, mutated), label).rejects.toThrow(/kernel rejected operation/)
		}
	})
})

describe("adjacent authority-field matrix (C02)", () => {
	// The kernel's authority fields live at two DIFFERENT levels, and driving the
	// wrong level silently exercises nothing (discovered by this control's first
	// version, then verified against the decoder):
	//   MODEL — `rootAssurance`, `completionPolicy`, `qualificationRequirement`,
	//           decoded by `initialize`; all of them REFUSE an invalid value.
	//   ITEM  — `assuranceRequirement`, `qualificationApplicability`, decoded on the
	//           item. `initialize` legitimately IGNORES a model-level
	//           `qualificationApplicability` because it is not part of the init
	//           payload; admitting and ignoring it there is correct, not a
	//           downgrade, so it is exercised at the item level instead.
	const modelFields: Array<[string, unknown]> = [
		["rootAssurance", "super_attestation"],
		["completionPolicy", "anything_goes"],
		["qualificationRequirement", "whenever_convenient"],
	]
	const itemFields: Array<[string, unknown]> = [
		["assuranceRequirement", "super_attestation"],
		["qualificationApplicability", "sometimes"],
	]
	const malformedRepresentations: Array<[string, unknown]> = [
		["null", null],
		["number", 7],
		["object", { value: "semantic_attestation" }],
	]

	async function initializeWith(overrides: Record<string, unknown>) {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		return kernel.apply({ tag: "initialize", ...BASE, ...overrides }, null)
	}

	async function itemWith(field: string, value: unknown) {
		const { kernel, model } = await initialized()
		const mutated = JSON.parse(JSON.stringify(model)) as Record<string, unknown>
		const target = (mutated.items as Array<Record<string, unknown>>).find((item) => item.itemId === "a")
		if (!target) throw new Error("fixture item missing")
		target[field] = value
		return roundTrip(kernel, mutated)
	}

	it("refuses a present-but-invalid MODEL-level authority field", async () => {
		for (const [field, value] of modelFields) {
			await expect(initializeWith({ [field]: value }), field).rejects.toThrow(/kernel rejected operation/)
		}
		for (const [label, value] of malformedRepresentations) {
			for (const [field] of modelFields) {
				await expect(initializeWith({ [field]: value }), `${field}:${label}`).rejects.toThrow(/kernel rejected operation/)
			}
		}
	})

	it("refuses a present-but-invalid ITEM-level authority field", async () => {
		for (const [field, value] of itemFields) {
			await expect(itemWith(field, value), field).rejects.toThrow(/kernel rejected operation/)
		}
		for (const [label, value] of malformedRepresentations) {
			for (const [field] of itemFields) {
				await expect(itemWith(field, value), `${field}:${label}`).rejects.toThrow(/kernel rejected operation/)
			}
		}
	})

	it("conserves the supported values of the same fields (positive control)", async () => {
		// A positive control must prove the strict decoder did not start REFUSING the
		// legitimate vocabulary. NOTE: these are the SUPPORTED values — reusing the
		// invalid matrix here would (correctly) refuse and prove nothing.
		const supportedModelValues: Array<[string, unknown]> = [
			["rootAssurance", "semantic_attestation"],
			["completionPolicy", "semantic_attestation_authorized"],
			["qualificationRequirement", "executable_qualification_required"],
		]
		for (const [field, value] of supportedModelValues) {
			await expect(initializeWith({ [field]: value }), `${field}=${String(value)}`).resolves.toBeDefined()
		}
		// `rootAssurance` is CONSUMED to derive the root obligation rather than mirrored
		// as a top-level model field, so asserting a mirrored copy would be asserting a
		// shape the kernel does not have. Item-level conservation of the supported
		// vocabulary is proven by the C01 round-trip control instead.
		const result = await initializeWith({})
		const model = result.model as unknown as Record<string, unknown>
		expect(model.rootAssurance).toBeUndefined()
		expect(Array.isArray(model.items)).toBe(true)
	})
})

describe("protocol compatibility binding and dual-label authority (C04, C05)", () => {
	it("binds the build's declared protocol identity to the host's expected protocol", async () => {
		const fs = await import("node:fs")
		const path = await import("node:path")
		const host = await import("../task-work-ledger/kernel-integrity")
		const declared = fs.readFileSync(path.join(path.dirname(KERNEL_PATH), "..", "kernel-protocol.txt"), "utf8").trim()
		// C04: the sidecar declaration is NOT sufficient by itself — it must agree with
		// what the host speaks AND with what the build declared, or admission refuses.
		expect(declared).toBe(host.TWL_KERNEL_PROTOCOL_COMPATIBILITY)
		const provenance = JSON.parse(fs.readFileSync(`${KERNEL_PATH}.build.json`, "utf8")) as { protocolCompatibility: string }
		expect(provenance.protocolCompatibility).toBe(declared)
	})

	it("does NOT upgrade a host_verification obligation to executable authority (C05)", async () => {
		const { kernel, model } = await initialized()
		// Item "b" carries `host_verification`; a matching label alone must not grant an
		// executable producer, so the committed representation is unchanged.
		const committed = await roundTrip(kernel, model)
		expect(itemsOf(committed).find((item) => item.itemId === "b")?.assuranceRequirement).toBe("host_verification")
		expect(itemsOf(committed).find((item) => item.itemId === "a")?.assuranceRequirement).toBe("executable_verification")
	})
})

describe("schema-bound legacy omission (C03)", () => {
	it("applies the DOCUMENTED legacy default for a genuinely ABSENT field", async () => {
		const { kernel, model } = await initialized()
		const mutated = JSON.parse(JSON.stringify(model)) as Record<string, unknown>
		// ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): A GENUINE HISTORICAL SNAPSHOT is
		// one whose encoder predates the item-authority coverage marker. Deleting
		// the field from a CURRENT snapshot is NOT a historical omission — it is
		// a removed committed authority field and it is refused — so the legacy
		// fixture has to drop the marker too (see
		// dev02a-c4c1.w1-schema-authority-omission for the counterexample that
		// establishes the distinction).
		delete mutated.itemAuthorityCoverage
		const target = itemsOf(mutated).find((item) => item.itemId === "a")
		if (!target) throw new Error("fixture item missing")
		delete target.assuranceRequirement
		const committed = await roundTrip(kernel, mutated)
		// Omission is supported by the documented contract for a snapshot that
		// predates the marker, and it is DISTINGUISHABLE from corruption:
		// corruption refuses (above), historical omission defaults (here).
		expect(itemsOf(committed).find((item) => item.itemId === "a")?.assuranceRequirement).toBe("host_verification")
	})
})
