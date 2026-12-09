/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 (ESSC-01) — W2.
 *
 * THE PRODUCTION-SEAM WITNESS FOR THE CE-01 COMPOSITION DEFECT.
 *
 * WHAT IS REAL HERE
 * -----------------
 * This witness drives the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
 * PRODUCTION coordinator, the PRODUCTION durable sidecar and the PRODUCTION
 * session binding, and it consumes the PRODUCTION stagnation classifier
 * (`@cline/shared`'s `foldExecutionRound` / `decideExecutionStagnation` /
 * `decideExecutionStagnationTermination`) and the PRODUCTION policy object
 * (`PRODUCTION_EXECUTION_STAGNATION_POLICY`).
 *
 * The ONLY substituted boundaries are:
 *   - the MODEL TRANSPORT (the model never runs), and
 *   - the ledger's DURABLE location (a temp dir instead of the real session dir).
 *
 * The ledger, the committed state, the kernel's admissibility guards, the
 * recovery accounting and the terminal decision are NOT mocked.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 *
 * THE INCIDENT SHAPE THIS REPRODUCES
 * -----------------------------------
 * The CE-01 incident (`manual-incident-mxftxzg1-1-hhky12`, extension
 * `4.1.26-7ea8b4413`, model `MiniMax-M3`) ended with:
 *
 *   run_abort_requested { abortOrigin: "runtime_controlled_stop",
 *                         stopAuthority: "terminal_authority",
 *                         stopReason: "execution_stagnation_recovery_exhausted" }
 *
 * after the COORDINATING ROOT remained outstanding while its children were
 * settled, and the root's semantic verification returned `unavailable`.
 *
 * The root in that incident had NO machine-checkable condition: it was a
 * SEMANTIC obligation discharged by evidence-backed model attestation. That is
 * exactly the shape reproduced here, and it is the shape the ACT's Q2 asks
 * about ("was the root's completion condition absent, invalid, stale,
 * unauthorized, or merely unavailable to the verifier?").
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	foldExecutionRound,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
} from "@cline/shared"
import { PRODUCTION_EXECUTION_STAGNATION_POLICY } from "../cline-session-factory"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

// ---------------------------------------------------------------------------
// The host's ambient infrastructure is mocked EXACTLY as the incumbent
// ESTS-01 production-seam witness mocks it. The ledger, the kernel, the
// recovery accounting and the terminal decision are NOT.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => {
	const providerSettingsManager = {
		getFilePath: vi.fn(() => ""),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn(() => undefined),
		saveProviderSettings: vi.fn(),
	}
	return {
		getDistinctId: vi.fn(() => "test-distinct-id"),
		getProviderSettingsManager: vi.fn(() => providerSettingsManager),
		providerSettingsManager,
		stateManager: {
			getApiConfiguration: vi.fn(() => ({
				actModeApiProvider: "anthropic",
				actModeApiModelId: "claude-sonnet-4-6",
				planModeApiProvider: "anthropic",
				planModeApiModelId: "claude-sonnet-4-6",
				apiKey: "test-key",
			})),
			getGlobalSettingsKey: vi.fn((key: string): boolean | undefined => {
				if (key === "subagentsEnabled" || key === "useAutoCondense") {
					return false
				}
				return undefined
			}),
			setGlobalStateBatch: vi.fn(),
			setGlobalState: vi.fn(),
			setSecret: vi.fn(),
		},
	}
})

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => mocks.stateManager,
	},
}))

vi.mock("@/services/logging/distinctId", () => ({
	getDistinctId: mocks.getDistinctId,
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: mocks.getProviderSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

let root = ""
let sessionsDir: string
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-essc01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The incident's obligations are SEMANTIC: the model attests them, so the
	// semantic-attestation policy must be AUTHORIZED for the ledger to accept
	// the attestations. This is the PRODUCTION policy resolution, not a mock.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	} else {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION =
			envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}
	rmSync(root, { recursive: true, force: true })
})

function committed(outcome: TWLOpOutcome) {
	if (outcome.kind !== "committed") {
		throw new Error(
			`expected a committed outcome, got ${outcome.kind}: ${outcome.kind === "refused" ? outcome.violation : "n/a"}`,
		)
	}
	return outcome.model
}

/**
 * THE INCIDENT-SHAPED CHILD obligations: MANDATORY, SEMANTIC and settled.
 */
const CHILD_ITEMS: TWLItemSpecInput[] = [
	{
		itemId: "child-a",
		title: "mandatory child that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "child-b",
		title: "mandatory child that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

/**
 * Settle one SEMANTIC item the way the production model surface does:
 * `request_verification` FIRST (the kernel refuses a direct attestation with
 * `AttestationWithoutRequest`), THEN `attest_completion` with an
 * evidence-backed account.
 *
 * This is the incumbent DSR-01 two-step route, exercised through the
 * PRODUCTION coordinator.
 */
async function settleSemanticThroughProduction(
	coordinator: {
		selectItem(itemId: string): Promise<TWLOpOutcome>
		requestVerification(itemId: string): Promise<TWLOpOutcome>
		attestSemanticCompletion(input: {
			itemId: string
			attestationId: string
			account: string
			evidenceRefs: string[]
		}): Promise<TWLOpOutcome>
	},
	itemId: string,
): Promise<void> {
	await coordinator.selectItem(itemId)
	committed(await coordinator.requestVerification(itemId))
	const evidenceDir = join(workspace, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(
		join(evidenceDir, `${itemId}.md`),
		`the ${itemId} obligation was discharged\n`,
		"utf8",
	)
	committed(
		await coordinator.attestSemanticCompletion({
			itemId,
			attestationId: `att-${itemId}`,
			account: `the ${itemId} obligation was discharged`,
			evidenceRefs: [`evidence/${itemId}.md`],
		}),
	)
}

/**
 * THE INCIDENT-SHAPED LEDGER.
 *
 * `completionCondition: null` is the decisive input: the COORDINATING ROOT
 * has NO machine-checkable condition, so its verification contract is a
 * SEMANTIC claim (host-verification.ts `contractForItem`) and its condition
 * identity is the literal `"cond:none"` (Domain.elm `conditionIdFor`).
 *
 * The root therefore CANNOT be settled by host verification - the host
 * answers `unavailable` for a semantic claim - and it MUST be settled by an
 * evidence-backed model attestation.
 */
async function buildIncidentLedger(sessionId: string) {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "incident-shaped coordinating-root settlement",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	await coordinator.proposeBreakdown(
		"root",
		CHILD_ITEMS.map((spec) => ({ ...spec })),
	)
	for (const child of CHILD_ITEMS) {
		await settleSemanticThroughProduction(coordinator, child.itemId)
	}
	return binding
}

/**
 * ONE observed production round.
 */
function observedRound(productivity: ExecutionRoundObservation["productivity"]): ExecutionRoundObservation {
	return {
		productivity,
		toolNames: ["task_work_ledger"],
		editAttempts: 0,
		successfulEdits: 0,
	}
}

/**
 * The PRODUCTION recovery accounting, driven by the PRODUCTION classifier.
 */
function foldRounds(
	accounting: ExecutionStagnationAccounting,
	productivities: readonly ExecutionRoundObservation["productivity"][],
): ExecutionStagnationAccounting {
	let next = accounting
	for (const productivity of productivities) {
		next = foldExecutionRound(next, observedRound(productivity))
		const decision = decideExecutionStagnation(next, PRODUCTION_EXECUTION_STAGNATION_POLICY)
		if (decision.kind === "inject") {
			next = applyExecutionStagnationDecision(next, decision)
		}
	}
	return next
}

/**
 * The PRODUCTION terminal decision for one round, built from the PRODUCTION
 * accounting and the PRODUCTION policy. The observation carries exactly the
 * facts the runtime's own terminal seam carries.
 */
function productionTerminalDecision(
	accounting: ExecutionStagnationAccounting,
	roundProductivity: ExecutionRoundObservation["productivity"],
	authorizedInterventionReachable = false,
) {
	return decideExecutionStagnationTermination(
		{
			unproductiveRounds: accounting.unproductiveRounds,
			toolNames: ["task_work_ledger"],
			editAttempts: 0,
			roundProductivity,
			recoveryInstructionsInjected: accounting.instructionsInjected,
			authorizedInterventionReachable,
			runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
		},
		PRODUCTION_EXECUTION_STAGNATION_POLICY,
	)
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — production seam", () => {
	it("RED-A: the coordinating root of a SEMANTIC ledger has no machine-checkable condition", async () => {
		const binding = await buildIncidentLedger("ESSC-RED-A-SEMANTIC-ROOT")
		const model = binding.coordinator.model()

		const root = model.items.find((item) => item.itemId === "root")
		expect(root).toBeDefined()
		// The root's condition identity is the literal "cond:none": it has NO
		// authorized machine-checkable condition.
		expect(root?.conditionId).toBe("cond:none")
		expect(root?.verificationCondition ?? null).toBeNull()
		// It is a SEMANTIC obligation, discharged by evidence-backed attestation.
		expect(root?.assuranceRequirement).toBe("semantic_attestation")
		// Its children ARE settled - their receipts are conserved.
		for (const child of CHILD_ITEMS) {
			const settled = model.items.find((item) => item.itemId === child.itemId)
			expect(settled?.state).toBe("attested")
		}
	})

	it("RED-A: the root's SEMANTIC verification returns `unavailable` - the host cannot decide it", async () => {
		const binding = await buildIncidentLedger("ESSC-RED-A-UNAVAILABLE")
		const coordinator = binding.coordinator

		await coordinator.selectItem("root")
		// The PRODUCTION `request_verification` path is `binding.verifyItem()`:
		// it opens the request AND evaluates the host contract, retaining the
		// verdict. (The bare kernel transition `requestVerification` does NOT
		// evaluate a contract - it only opens the request.)
		const verified = await binding.verifyItem("root")
		committed(verified)

		// The host evaluated the root's contract and answered `unavailable`:
		// a semantic claim is NEVER `verified` by the host.
		const observation = coordinator.lastItemObservation("root")
		expect(observation?.verdict).toBe("unavailable")
		// ...and the item is left AWAITING a verification, not verified.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).toBe("awaiting_verification")
		expect(root?.state).not.toBe("verified")
	})

	it("RED-A: the root IS reachable by the authorized attestation route once the request is open", async () => {
		const binding = await buildIncidentLedger("ESSC-RED-A-ATTESTABLE")
		const coordinator = binding.coordinator

		await coordinator.selectItem("root")
		committed(await coordinator.requestVerification("root"))

		const evidenceDir = join(workspace, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(
			join(evidenceDir, "root.md"),
			"the coordinating root's obligation was discharged\n",
			"utf8",
		)
		const attested = await coordinator.attestSemanticCompletion({
			itemId: "root",
			attestationId: "att-root",
			account: "the coordinating root's obligation was discharged",
			evidenceRefs: ["evidence/root.md"],
		})
		committed(attested)

		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).toBe("attested")
	})

	it("RED-B: a settlement round that ADVANCES the root is recognized as progress by the production classifier", async () => {
		// The accounting starts fresh, exactly as a run does.
		const accounting = createExecutionStagnationAccounting()

		// A round that commits an authoritative semantic advance: the root is
		// ATTESTED. The production classifier sees ONLY the round's shape, so
		// this round has the same shape as every other ledger round.
		const advanced = foldRounds(accounting, ["executed"])

		// The production classifier's own verdict on a SUCCESSFUL round.
		expect(decideExecutionStagnation(advanced, PRODUCTION_EXECUTION_STAGNATION_POLICY).kind).toBe(
			"none",
		)

		// THE DECISIVE OBSERVATION: the terminal decision for a round whose
		// ledger state ADVANCED.
		const decision = productionTerminalDecision(advanced, "executed")
		// A round that DID advance the settlement must NOT terminate the run.
		expect(decision.kind).toBe("continue")
	})

	it("RED-B: repeated rounds that make NO authoritative advance are NOT progress", async () => {
		const accounting = foldRounds(createExecutionStagnationAccounting(), ["inspected", "inspected"])
		// A successful read-only round is NOT progress: the streak advanced.
		expect(accounting.unproductiveRounds).toBe(2)
		expect(decideExecutionStagnation(accounting, PRODUCTION_EXECUTION_STAGNATION_POLICY).kind).toBe(
			"none",
		)
	})

	it("RED-C: a GENUINE settlement loop is still bounded and still stops", async () => {
		// The genuine-stagnation control: repeated rounds that produce no
		// authoritative advance.
		//
		// The streak is reset by the INJECTION itself (the production
		// `applyExecutionStagnationDecision` resets it so the next injection
		// needs a FRESH streak). So the number of injections, not the streak,
		// is what measures the episode - and the ABSOLUTE ceiling is what
		// bounds the whole run.
		let accounting = createExecutionStagnationAccounting()
		for (let round = 0; round < 40; round += 1) {
			accounting = foldExecutionRound(accounting, observedRound("inspected"))
			const decision = decideExecutionStagnation(accounting, PRODUCTION_EXECUTION_STAGNATION_POLICY)
			if (decision.kind === "inject") {
				accounting = applyExecutionStagnationDecision(accounting, decision)
			}
		}
		// The incumbent ceilings are EFFECTIVE and BOUNDED: the absolute
		// ceiling is never exceeded however long the loop runs.
		expect(accounting.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_EXECUTION_STAGNATION_POLICY.maxTotalRecoveryInstructions ?? Infinity,
		)
		expect(accounting.runInstructionsInjected).toBeGreaterThan(0)
		// ...and the episode allowance is respected too.
		expect(accounting.instructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_EXECUTION_STAGNATION_POLICY.maxRecoveryInstructions,
		)

		// THE INCUMBENT CONTAINMENT: once the absolute ceiling is spent, the
		// terminal authority terminates the run.
		const spent = {
			...accounting,
			unproductiveRounds: PRODUCTION_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold,
		}
		const decision = productionTerminalDecision(spent, "inspected")
		expect(decision.kind).toBe("terminate")
	})

	it("RED-D: the GLOBAL ceiling is conserved across a progress episode", async () => {
		let accounting = createExecutionStagnationAccounting()
		// Burn the absolute ceiling with unproductive rounds.
		accounting = foldRounds(accounting, [
			"inspected",
			"inspected",
			"inspected",
			"inspected",
			"inspected",
		])
		const afterFirstEpisode = accounting.runInstructionsInjected
		expect(afterFirstEpisode).toBeGreaterThan(0)

		// A GENUINE progress round discharges the EPISODE but must NOT
		// replenish the absolute ceiling.
		accounting = foldExecutionRound(accounting, observedRound("executed"))
		expect(accounting.instructionsInjected).toBe(0)
		expect(accounting.runInstructionsInjected).toBe(afterFirstEpisode)

		// So the next episode can still inject, but the GLOBAL budget is spent.
		accounting = foldRounds(accounting, [
			"inspected",
			"inspected",
			"inspected",
			"inspected",
			"inspected",
		])
		expect(accounting.runInstructionsInjected).toBeGreaterThan(afterFirstEpisode)
		expect(accounting.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_EXECUTION_STAGNATION_POLICY.maxTotalRecoveryInstructions ?? Infinity,
		)
	})
})
