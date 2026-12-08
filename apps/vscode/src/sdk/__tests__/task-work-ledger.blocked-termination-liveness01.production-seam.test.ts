/**
 * ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01) — THE INCIDENT
 * REPRODUCTION AT THE REAL PRODUCTION SEAM.
 *
 * THE INCIDENT (`manual-incident-mxembv51-1-2pad3o`)
 * -----------------------------------------------
 * A root obligation has a DECOMPOSED qualification child. One descendant is
 * ATTESTED; another is BLOCKED by an EXTERNAL prerequisite. The worker
 * repeatedly attempts root attestation, blocker resolution and reblocking.
 * Stagnation recovery exhausts, but the subsequent continuation RE-ENTERS the
 * same situation. The intended outcome is PARTIAL DELIVERY with a PRESERVED
 * external blocker — NOT a successful root attestation.
 *
 * WHAT IS REAL HERE
 * -----------------
 * These witnesses drive the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
 * production bridge (`elm-bridge.ts`), the production coordinator
 * (`coordinator.ts`), the production host-verification binding
 * (`host-verification.ts`) and the production durable sidecar
 * (`snapshot-store.ts`).
 *
 * The ONLY substituted boundary is the MODEL TRANSPORT: a deterministic
 * scripted model replaces the provider. The authority boundary under
 * investigation — the ledger, the completion gate, the continuation selector
 * and the runtime's scheduling behaviour — is NOT mocked.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
	selectContinuationTarget,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-btl01-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

/**
 * THE INCIDENT-SHAPED OBLIGATION GRAPH.
 *
 * `qualification` is the DECOMPOSED qualification child of the root. Its two
 * descendants are the mixed pair the incident describes: one settles, one is
 * held by an external prerequisite.
 */
const INCIDENT_ITEMS: TWLItemSpecInput[] = [
	{
		itemId: "qualification",
		title: "qualification",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "independent-tracked-work",
		title: "independent tracked work",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

const QUALIFICATION_CHILDREN: TWLItemSpecInput[] = [
	{
		itemId: "qual-settled",
		parentItemId: "qualification",
		title: "qualification that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "qual-externally-blocked",
		parentItemId: "qualification",
		title: "qualification held by an external prerequisite",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

function openIncidentLedger(overrides: Partial<Parameters<typeof TaskWorkLedgerCoordinator.open>[0]> = {}) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-btl01",
		taskId: "task-btl01",
		objective: "incident-shaped blocked termination",
		completionCondition: "exists:evidence/final-report.md",
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		roundLimit: 8,
		items: INCIDENT_ITEMS,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...overrides,
	})
}

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	expect(outcome.kind).toBe("committed")
	if (outcome.kind !== "committed") throw new Error("expected a committed outcome")
	return outcome.model
}

/**
 * ATTEST one obligation through the LEGITIMATE production path.
 *
 * The attestation is bound to the item's OWN committed condition identity and
 * to the request revision the kernel recorded, so the kernel — not the
 * fixture — decides whether the attestation is admissible.
 */
async function attestThroughProduction(ledger: TaskWorkLedgerCoordinator, itemId: string): Promise<TWLSnapshotJson> {
	await ledger.selectItem(itemId)
	const requested = committed(await ledger.requestVerification(itemId))
	const bound = itemOf(requested, itemId)
	expect(bound).toBeDefined()
	if (!bound) throw new Error(`item not found: ${itemId}`)
	// The attestation's evidence reference must RESOLVE inside the authorized
	// observation boundary, otherwise the host cannot adjudicate it.
	const evidenceDir = join(sessionsDir, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, `${itemId}.md`), `the ${itemId} obligation was discharged\n`, "utf8")
	const outcome = await ledger.attestSemanticCompletion({
		itemId,
		attestationId: `att-${itemId}`,
		account: `the ${itemId} obligation was discharged`,
		evidenceRefs: [`evidence/${itemId}.md`],
	})
	return committed(outcome)
}

/**
 * Build the INCIDENT STATE: a decomposed qualification child with one settled
 * descendant and one descendant blocked by an EXTERNAL prerequisite, plus an
 * independent obligation that was completed successfully.
 */
async function buildIncidentState(): Promise<TaskWorkLedgerCoordinator> {
	const ledger = await openIncidentLedger()
	await ledger.decompose("qualification", QUALIFICATION_CHILDREN)

	// One descendant settles — this is the "successful independent work" the
	// invariants say must be PRESERVED.
	await attestThroughProduction(ledger, "qual-settled")

	// The other descendant is held by an EXTERNAL prerequisite.
	await ledger.selectItem("qual-externally-blocked")
	committed(await ledger.block("qual-externally-blocked", ["external-prerequisite-not-yet-granted"]))

	// The independent obligation was also completed successfully.
	await attestThroughProduction(ledger, "independent-tracked-work")

	return ledger
}

/**
 * THE PRODUCTION DEAD-END OBSERVATION, read through the REAL production seam.
 *
 * `observeTaskWorkLedgerCompletionHoldDeadEnd` reads the committed model from
 * the session binding registry, so the probe attaches a REAL session binding
 * (the production identity boundary) and asks the REAL observer. Nothing here
 * re-implements the effective obligation set.
 */
async function probeDeadEndForTest(sessionId: string) {
	return observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
}

/**
 * Attach a REAL session binding and build the incident state THROUGH the
 * production coordinator, so the production dead-end observer reads the very
 * same committed state the production completion gate would.
 */
async function buildIncidentStateAttached(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "incident-shaped blocked termination",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	await coordinator.proposeBreakdown(
		"root",
		INCIDENT_ITEMS.map((spec) => ({ ...spec })),
	)
	await coordinator.decompose(
		"qualification",
		QUALIFICATION_CHILDREN.map((spec) => ({ ...spec })),
	)
	await attestThroughProduction(coordinator, "qual-settled")
	await coordinator.selectItem("qual-externally-blocked")
	committed(await coordinator.block("qual-externally-blocked", ["external-prerequisite-not-yet-granted"]))
	await attestThroughProduction(coordinator, "independent-tracked-work")
	return binding
}
describe("ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 — incident-shaped production-seam witnesses", () => {
	it("I1 the incident state holds the external blocker and preserves the settled work", async () => {
		const ledger = await buildIncidentState()
		try {
			const model = ledger.model()
			// The settled descendant is ATTESTED — the successful work is intact.
			expect(itemOf(model, "qual-settled")?.state).toBe("attested")
			// The independent obligation is ATTESTED — successful work preserved.
			expect(itemOf(model, "independent-tracked-work")?.state).toBe("attested")
			// The externally blocked descendant keeps its blocker.
			expect(itemOf(model, "qual-externally-blocked")?.state).toBe("blocked")
			expect(itemOf(model, "qual-externally-blocked")?.blockers).toEqual(["external-prerequisite-not-yet-granted"])
		} finally {
			ledger.dispose()
		}
	})

	it("I2 the root CANNOT be attested while a descendant is blocked", async () => {
		const ledger = await buildIncidentState()
		try {
			const before = ledger.model()
			// The kernel must REFUSE a root attestation: a decomposed parent is
			// not verifiable while its children are outstanding.
			const outcome = await ledger.attestSemanticCompletion({
				itemId: "root",
				attestationId: "att-root-1",
				account: "the whole qualification was discharged",
				evidenceRefs: ["evidence/root.md"],
			})
			expect(outcome.kind).toBe("refused")
			// The refusal must not have changed the root's state.
			expect(itemOf(ledger.model(), "root")?.state).toBe(itemOf(before, "root")?.state)
			// And the blocked descendant keeps its blocker.
			expect(itemOf(ledger.model(), "qual-externally-blocked")?.state).toBe("blocked")
			expect(itemOf(ledger.model(), "qual-externally-blocked")?.blockers).toEqual(["external-prerequisite-not-yet-granted"])
		} finally {
			ledger.dispose()
		}
	})

	it("I3 repeated blocker churn is NOT substantive progress", async () => {
		const ledger = await buildIncidentState()
		try {
			// The incident's churn: reblock and unblock the SAME unchanged
			// prerequisite repeatedly.
			for (let attempt = 0; attempt < 3; attempt += 1) {
				await ledger.selectItem("qual-externally-blocked")
				await ledger.unblock("qual-externally-blocked", ["external-prerequisite-not-yet-granted"])
				await ledger.block("qual-externally-blocked", ["external-prerequisite-not-yet-granted"])
			}
			// The blocked descendant must STILL be blocked with the SAME blocker,
			// and the settled work must be UNTOUCHED.
			const model = ledger.model()
			expect(itemOf(model, "qual-externally-blocked")?.state).toBe("blocked")
			expect(itemOf(model, "qual-externally-blocked")?.blockers).toEqual(["external-prerequisite-not-yet-granted"])
			expect(itemOf(model, "qual-settled")?.state).toBe("attested")
			expect(itemOf(model, "independent-tracked-work")?.state).toBe("attested")
		} finally {
			ledger.dispose()
		}
	})

	it("I4 a genuinely satisfied prerequisite permits authorized continuation", async () => {
		const ledger = await buildIncidentState()
		try {
			// The external prerequisite GENUINELY resolves.
			await ledger.selectItem("qual-externally-blocked")
			committed(await ledger.unblock("qual-externally-blocked", ["external-prerequisite-not-yet-granted"]))
			const model = ledger.model()
			expect(itemOf(model, "qual-externally-blocked")?.state).not.toBe("blocked")
			expect(itemOf(model, "qual-externally-blocked")?.blockers).toEqual([])
			// And the obligation becomes continuable again.
			const selection = await ledger.selectItem("qual-externally-blocked")
			expect(selection.kind).toBe("committed")
		} finally {
			ledger.dispose()
		}
	})

	/**
	 * THE GREEN QUALIFICATION SUITE - the repaired path through the ACTUAL
	 * completion and continuation seam.
	 *
	 * These witnesses drive the PRODUCTION completion gate
	 * (`taskWorkLedgerCompletionGate`) and the PRODUCTION continuation selector
	 * (`selectContinuationTarget`) over a REAL attached session binding whose
	 * committed state was produced by the REAL compiled Elm kernel.
	 */
	describe("ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 - the repaired completion/continuation seam", () => {
		it("G1 a blocked task terminates HONESTLY without claiming successful completion", async () => {
			const sessionId = "session-btl01-green-1"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				// THE REPAIRED PATH. No environment switch: the incumbent truthful
				// authority must be REACHABLE by default.
				const gate = await taskWorkLedgerCompletionGate(sessionId)
				// It is a TERMINATING decision, not a HOLD string: the run ends.
				expect(typeof gate).toBe("object")
				if (typeof gate !== "object" || gate === null) throw new Error("expected a terminating gate decision")
				expect(gate.terminate).toBe(true)
				// The reason names the blocked obligation and its prerequisite.
				expect(gate.reason).toContain("qual-externally-blocked")
				expect(gate.reason).toContain("external-prerequisite-not-yet-granted")
				// It is NEVER a completion: the durable state is untouched by the
				// termination.
				const model = binding.coordinator.model()
				expect(itemOf(model, "qual-externally-blocked")?.state).toBe("blocked")
				expect(itemOf(model, "qual-externally-blocked")?.blockers).toEqual(["external-prerequisite-not-yet-granted"])
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G2 the decomposed parents are NOT falsely verified or attested", async () => {
			const sessionId = "session-btl01-green-2"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				await taskWorkLedgerCompletionGate(sessionId)
				const model = binding.coordinator.model()
				// The root is a decomposed coordinating parent: it is NOT settled.
				expect(itemOf(model, "root")?.state).not.toBe("attested")
				expect(itemOf(model, "root")?.state).not.toBe("verified")
				// The qualification container is NOT settled either.
				expect(itemOf(model, "qualification")?.state).not.toBe("attested")
				expect(itemOf(model, "qualification")?.state).not.toBe("verified")
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G3 the successful independent work is PRESERVED through the termination", async () => {
			const sessionId = "session-btl01-green-3"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				await taskWorkLedgerCompletionGate(sessionId)
				const model = binding.coordinator.model()
				// The settled descendant and the independent obligation survive.
				expect(itemOf(model, "qual-settled")?.state).toBe("attested")
				expect(itemOf(model, "independent-tracked-work")?.state).toBe("attested")
				// And their durable attestations are intact. A SEMANTIC obligation
				// discharges through a durable ATTESTATION (the wire field is
				// `attestations`); the `receipts` field carries HOST verification
				// receipts, which a semantic obligation never has.
				expect(itemOf(model, "qual-settled")?.attestations.length).toBeGreaterThan(0)
				expect(itemOf(model, "independent-tracked-work")?.attestations.length).toBeGreaterThan(0)
				// The attestation names the item it discharged and its evidence.
				const settlement = itemOf(model, "independent-tracked-work")?.attestations[0]
				expect(settlement?.itemId).toBe("independent-tracked-work")
				expect(settlement?.evidenceRefs.length).toBeGreaterThan(0)
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G4 recovery is FINITE across ordinary continuations against unchanged blocked state", async () => {
			const sessionId = "session-btl01-green-4"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				// THE LIVELOCK. Every ordinary continuation against the UNCHANGED
				// blocked state must reach the SAME stable blocked disposition -
				// never another model request and never another recovery
				// instruction.
				const reasons: string[] = []
				for (let continuation = 0; continuation < 5; continuation += 1) {
					const gate = await taskWorkLedgerCompletionGate(sessionId)
					if (typeof gate !== "object" || gate === null) throw new Error("expected a terminating gate decision")
					expect(gate.terminate).toBe(true)
					reasons.push(gate.reason)
				}
				// The disposition is STABLE: the same reason, every time.
				expect(new Set(reasons).size).toBe(1)
				// And the committed state never moved: no churn was recorded as
				// progress and no obligation was settled.
				const model = binding.coordinator.model()
				expect(itemOf(model, "qual-externally-blocked")?.state).toBe("blocked")
				expect(itemOf(model, "qual-settled")?.state).toBe("attested")
				expect(itemOf(model, "root")?.state).not.toBe("attested")
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G5 a genuinely satisfied prerequisite permits authorized continuation", async () => {
			const sessionId = "session-btl01-green-5"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				// The external prerequisite GENUINELY resolves.
				await binding.coordinator.selectItem("qual-externally-blocked")
				committed(await binding.coordinator.unblock("qual-externally-blocked", ["external-prerequisite-not-yet-granted"]))
				// The all-blocked condition is GONE, so the truthful termination no
				// longer applies and the incumbent completion authority decides.
				const gate = await taskWorkLedgerCompletionGate(sessionId)
				expect(typeof gate).toBe("string")
				// And the obligation is continuable again through the production
				// continuation selector.
				const model = binding.coordinator.model()
				expect(selectContinuationTarget(model)).toBe("qual-externally-blocked")
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G6 runnable independent obligations are NOT prematurely abandoned", async () => {
			const sessionId = "session-btl01-green-6"
			const binding = await buildIncidentStateAttached(sessionId)
			try {
				// Add a RUNNABLE independent obligation beside the blocked one.
				committed(
					await binding.coordinator.proposeBreakdown("root", [
						{ itemId: "runnable-independent", title: "runnable independent work" },
					]),
				)
				const model = binding.coordinator.model()
				// The blocked state no longer holds EVERY outstanding obligation,
				// so the truthful termination must NOT fire - the runnable work is
				// not abandoned.
				const gate = await taskWorkLedgerCompletionGate(sessionId)
				expect(typeof gate).toBe("string")
				// And the runnable obligation IS continuable.
				expect(selectContinuationTarget(model)).toBe("runnable-independent")
			} finally {
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		it("G7 the explicit DISABLE opt-out restores the incumbent hold behaviour", async () => {
			const sessionId = "session-btl01-green-7"
			await buildIncidentStateAttached(sessionId)
			const previous = process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
			try {
				process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
				const gate = await taskWorkLedgerCompletionGate(sessionId)
				// The incumbent behaviour: a HOLD, so the run continues.
				expect(typeof gate).toBe("string")
			} finally {
				if (previous === undefined) delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
				else process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = previous
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})
	})
})
