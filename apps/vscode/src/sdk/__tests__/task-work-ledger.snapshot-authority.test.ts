/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W2).
 *
 * SNAPSHOT AND PROPOSAL AUTHORITY.
 *
 * Two boundaries are qualified here, both against the REAL compiled kernel and
 * the REAL durable store:
 *
 *   1. A v3 snapshot is adoptable only when every attestation record satisfies
 *      the transition contract it claims to have come from: identity present and
 *      unique, bound to the item and to that item's authorized condition, request
 *      and committed revision ordered, non-empty completion account, and a valid
 *      evidence-reference representation. A v2 snapshot carries no such fields,
 *      so "absent predecessor field" must stay distinguishable from "malformed
 *      explicitly supplied v3 field".
 *   2. A proposal formed against a superseded ENGINEERING revision is refused at
 *      the serialized mutation boundary instead of being rebased onto current
 *      state.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	snapshotValid,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_SUPPORTED_SCHEMA_VERSIONS,
} from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const tempRoots: string[] = []

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

function clone(snapshot: TWLSnapshotJson): TWLSnapshotJson {
	return JSON.parse(JSON.stringify(snapshot)) as TWLSnapshotJson
}

function withDocs(snapshot: TWLSnapshotJson): TWLSnapshotJson["items"][number] {
	const docs = snapshot.items.find((item) => item.itemId === "docs")
	expect(docs).toBeDefined()
	return docs as TWLSnapshotJson["items"][number]
}

async function attestedLedger(label: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `twl-snapshot-${label}-`))
	tempRoots.push(root)
	const evidence = path.join(root, "report.md")
	fs.writeFileSync(evidence, "# Report\n")
	const binding = (await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: "task-1",
		objective: "Deliver the report",
		completionCondition: "The report is complete and accurate",
		enabled: true,
		sessionsDir: path.join(root, "sessions"),
		workspaceRoots: [root],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	})) as TaskWorkLedgerSessionBinding
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const call = async (input: Record<string, unknown>) => {
		const raw = await tool.execute(input, {} as never)
		return Array.isArray(raw) ? raw[0] : raw
	}
	await call({
		operation: "propose_breakdown",
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
		parentItemId: "root",
		items: [{ itemId: "docs", title: "Document the approach", verificationCondition: "The docs explain the approach" }],
	})
	await call({
		operation: "request_verification",
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
		itemId: "docs",
	})
	const attest = await call({
		operation: "attest_completion",
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
		itemId: "docs",
		attestationId: "att-docs-1",
		account: "The docs explain the approach and its trade-offs.",
		evidenceRefs: [evidence],
	})
	expect(attest.disposition).toBe("committed")
	return { binding, root }
}

describe("W2 — v3 attestation record authority", () => {
	test("the committed v3 snapshot satisfies every invariant and is adoptable", async () => {
		const { binding } = await attestedLedger("valid")
		const snapshot = binding.coordinator.model()
		expect(snapshot.schemaVersion).toBe(3)
		expect(withDocs(snapshot).state).toBe("attested")
		expect(withDocs(snapshot).attestations).toHaveLength(1)
		expect(snapshotValid(snapshot)).toBe(true)
		binding.dispose()
	})

	test("each malformed explicitly supplied v3 field is rejected", async () => {
		const { binding } = await attestedLedger("malformed")
		const base = binding.coordinator.model()

		const blankIdentity = clone(base)
		withDocs(blankIdentity).attestations[0].attestationId = "   "
		expect(snapshotValid(blankIdentity)).toBe(false)

		const duplicateIdentity = clone(base)
		const docs = withDocs(duplicateIdentity)
		docs.attestations.push({ ...docs.attestations[0], revision: duplicateIdentity.revision })
		expect(snapshotValid(duplicateIdentity)).toBe(false)

		const wrongItemBinding = clone(base)
		withDocs(wrongItemBinding).attestations[0].itemId = "root"
		expect(snapshotValid(wrongItemBinding)).toBe(false)

		const wrongCondition = clone(base)
		withDocs(wrongCondition).attestations[0].conditionId = "condition-of-something-else"
		expect(snapshotValid(wrongCondition)).toBe(false)

		const badRequestOrder = clone(base)
		const docsOrder = withDocs(badRequestOrder)
		docsOrder.attestations[0].requestRevision = docsOrder.attestations[0].revision + 5
		expect(snapshotValid(badRequestOrder)).toBe(false)

		const zeroRequest = clone(base)
		withDocs(zeroRequest).attestations[0].requestRevision = 0
		expect(snapshotValid(zeroRequest)).toBe(false)

		const emptyAccount = clone(base)
		withDocs(emptyAccount).attestations[0].account = "  "
		expect(snapshotValid(emptyAccount)).toBe(false)

		const emptyEvidence = clone(base)
		withDocs(emptyEvidence).attestations[0].evidenceRefs = []
		expect(snapshotValid(emptyEvidence)).toBe(false)

		const blankEvidenceRef = clone(base)
		withDocs(blankEvidenceRef).attestations[0].evidenceRefs = [""]
		expect(snapshotValid(blankEvidenceRef)).toBe(false)

		const attestedWithoutAttestation = clone(base)
		withDocs(attestedWithoutAttestation).attestations = []
		expect(snapshotValid(attestedWithoutAttestation)).toBe(false)

		// AMENDMENT-01 (W4): the transition contract declares
		// `Attestation.limitations : List String`, and the codec decodes it with
		// `decodeStringList`. A durable snapshot whose limitations are not a
		// string list can never have come from that contract, so adopting it
		// would hand the kernel a record it cannot round-trip.
		const nonStringLimitations = clone(base)
		withDocs(nonStringLimitations).attestations[0].limitations = [42 as unknown as string]
		expect(snapshotValid(nonStringLimitations)).toBe(false)

		const nonListLimitations = clone(base)
		;(withDocs(nonListLimitations).attestations[0] as unknown as Record<string, unknown>).limitations = "none"
		expect(snapshotValid(nonListLimitations)).toBe(false)

		// ...and a legitimate string list is NOT over-rejected.
		const legitimateLimitations = clone(base)
		withDocs(legitimateLimitations).attestations[0].limitations = ["the README is unchanged", ""]
		expect(snapshotValid(legitimateLimitations)).toBe(true)

		const assuredButUnauthorized = clone(base)
		assuredButUnauthorized.completionPolicy = "host_verification_only"
		expect(snapshotValid(assuredButUnauthorized)).toBe(false)

		binding.dispose()
	})

	test("a v2 snapshot has no attestation fields and stays adoptable without widening authority", async () => {
		const { binding } = await attestedLedger("v2-upgrade")
		const v2 = clone(binding.coordinator.model()) as unknown as Record<string, unknown>
		v2.schemaVersion = 2
		for (const item of v2.items as Array<Record<string, unknown>>) {
			delete item.attestations
			delete item.assuranceRequirement
			if (item.state === "attested") item.state = "verified"
		}
		delete v2.completionPolicy
		expect(TWL_SUPPORTED_SCHEMA_VERSIONS).toEqual([2, 3])
		// A v2 snapshot is validated on the v2 shape only; the v3 attestation
		// contract is not retro-applied (absent predecessor field, not malformed).
		expect(snapshotValid(v2 as unknown as TWLSnapshotJson)).toBe(true)
		binding.dispose()
	})

	test("the durable sidecar is what a successor activation actually reads", async () => {
		const { binding, root } = await attestedLedger("durable")
		const snapshot = binding.coordinator.model()
		binding.dispose()

		const store = new SidecarTWLSnapshotStore(path.join(root, "sessions"))
		const durable = store.read(snapshot.sessionId)
		expect(durable).not.toBeNull()
		expect(durable?.revision).toBe(snapshot.revision)
		expect(withDocs(durable as TWLSnapshotJson).attestations).toHaveLength(1)
		expect(snapshotValid(durable as TWLSnapshotJson)).toBe(true)
	})
})

describe("W2 — proposal authority at the serialized mutation boundary", () => {
	test("a proposal formed against a superseded engineering revision is refused, not rebased", async () => {
		const { binding, root } = await attestedLedger("stale")
		const tool = buildTaskWorkLedgerTool(binding, () => true)
		const call = async (input: Record<string, unknown>) => {
			const raw = await tool.execute(input, {} as never)
			return Array.isArray(raw) ? raw[0] : raw
		}
		const stale = binding.coordinator.engineeringRevisionValue()
		const artifact = path.join(root, "impl.txt")

		// A real engineering transition moves the committed revision.
		const first = await call({
			operation: "propose_breakdown",
			expectedRevision: stale,
			parentItemId: "root",
			items: [{ itemId: "impl", title: "Produce the artifact", verificationCondition: `exists:${artifact}` }],
		})
		expect(first.disposition).toBe("committed")
		expect(binding.coordinator.engineeringRevisionValue()).toBeGreaterThan(stale)

		const staleProposal = await call({
			operation: "propose_breakdown",
			expectedRevision: stale,
			parentItemId: "root",
			items: [{ itemId: "after", title: "Stale child" }],
		})
		expect(staleProposal.ok).toBe(false)
		expect(staleProposal.disposition).toBe("stale_proposal")
		expect(binding.coordinator.model().items.some((item) => item.itemId === "after")).toBe(false)

		// A mutation with no revision at all is refused too.
		const noRevision = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [{ itemId: "anon", title: "No revision" }],
		})
		expect(noRevision.ok).toBe(false)
		expect(String(noRevision.reason)).toContain("expectedRevision")
		binding.dispose()
	})

	test("the model-facing schema advertises every accepted operation parameter", () => {
		// Static contract check: a parameter the parser honours but the schema
		// hides is an authority asymmetry the model cannot reason about.
		const tool = buildTaskWorkLedgerTool({} as TaskWorkLedgerSessionBinding, () => true)
		const properties = (tool.inputSchema as { properties: Record<string, unknown> }).properties
		const itemProperties = (properties.items as { items: { properties: Record<string, unknown> } }).items.properties
		for (const key of [
			"operation",
			"expectedRevision",
			"parentItemId",
			"itemId",
			"items",
			"checkpointId",
			"summary",
			"attestationId",
			"account",
			"limitations",
			"evidenceRefs",
			"nextAction",
			"blockers",
		]) {
			expect(Object.keys(properties)).toContain(key)
		}
		for (const key of ["itemId", "title", "parentItemId", "dependencies", "verificationCondition", "nextAction"]) {
			expect(Object.keys(itemProperties)).toContain(key)
		}
		// The assurance class is accepted as a STRENGTHENING request only, and it
		// is advertised as such rather than hidden.
		expect(itemProperties.assuranceRequirement).toBeDefined()
		const assurance = itemProperties.assuranceRequirement as { enum: string[]; description: string }
		expect(assurance.enum).toEqual(["host_verification", TWL_ASSURANCE_SEMANTIC_ATTESTATION])
		expect(assurance.description).toContain("STRENGTHENING")
	})
})
