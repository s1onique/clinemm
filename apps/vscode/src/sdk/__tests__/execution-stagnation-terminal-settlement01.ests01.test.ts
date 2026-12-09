/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 (ESTS-01) — W7.
 *
 * THE BOUNDED TERMINAL SETTLEMENT — GROUP C/D/E WITNESSES.
 *
 * WHAT IS REAL HERE
 * -----------------
 * These witnesses drive the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
 * production bridge, the production coordinator, the production durable
 * sidecar and the PRODUCTION session binding. The settlement under test is
 * the PRODUCTION settlement module
 * (`apps/vscode/src/sdk/task-work-ledger/execution-stagnation-settlement.ts`),
 * which consumes the PRODUCTION dead-end observer
 * (`observeTaskWorkLedgerCompletionHoldDeadEnd`).
 *
 * The ONLY substituted boundary is the MODEL TRANSPORT. The authority
 * boundary under investigation — the ledger, the committed state and the
 * settlement projection — is NOT mocked.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS,
	EXECUTION_STAGNATION_SETTLEMENT_MAX_TEXT,
	observeExecutionStagnationSettlement,
	projectExecutionStagnationSettlement,
	readExecutionStagnationSettlement,
} from "../task-work-ledger/execution-stagnation-settlement"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const KERNEL_PATH = fileURLToPath(
	new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url),
)

// ---------------------------------------------------------------------------
// The production configuration producer
//
// The F1 witness drives the REAL `buildSessionConfig()`, so the host's
// ambient infrastructure is mocked EXACTLY as the incumbent ESFP-01
// production-activation witness mocks it. Only the host's ambient state
// accessors are substituted; the producer, the terminal authority and the
// settlement are NOT.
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
	root = mkdtempSync(join(tmpdir(), "twl-ests01-"))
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

const ITEMS: TWLItemSpecInput[] = [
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

const CHILDREN: TWLItemSpecInput[] = [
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

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") {
		throw new Error(
			`expected a committed outcome, got ${outcome.kind}: ${outcome.kind === "refused" ? outcome.violation : "n/a"}`,
		)
	}
	return outcome.model
}

async function attestThroughProduction(
	coordinator: {
		selectItem(itemId: string): Promise<TWLOpOutcome>
		requestVerification(itemId: string): Promise<TWLOpOutcome>
		attestSemanticCompletion(input: {
			itemId: string
			attestationId: string
			account: string
			evidenceRefs: string[]
		}): Promise<TWLOpOutcome>
		model(): TWLSnapshotJson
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
 * THE INCIDENT-SHAPED STATE, built through the PRODUCTION coordinator and
 * attached to a REAL session binding, so the production observer reads the
 * very same committed state the production settlement would.
 */
async function buildIncidentStateAttached(sessionId: string) {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "incident-shaped blocked termination",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	await coordinator.proposeBreakdown(
		"root",
		ITEMS.map((spec) => ({ ...spec })),
	)
	await coordinator.decompose(
		"qualification",
		CHILDREN.map((spec) => ({ ...spec })),
	)
	await attestThroughProduction(coordinator, "qual-settled")
	await coordinator.selectItem("qual-externally-blocked")
	committed(
		await coordinator.block("qual-externally-blocked", [
			"external-prerequisite-not-yet-granted",
		]),
	)
	await attestThroughProduction(coordinator, "independent-tracked-work")
	return binding
}

describe("ACTS-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 / Group C — terminal settlement", () => {
	it("C2: an established external blocker reaches a TRUTHFUL blocked settlement naming the blocker", async () => {
		const sessionId = "ESTS-C2-BLOCKED"
		await buildIncidentStateAttached(sessionId)

		const settlement = observeExecutionStagnationSettlement(sessionId)

		// The disposition is BLOCKED, not "completed": a blocked obligation
		// is not completed (W5.6).
		expect(settlement.disposition).toBe("blocked")
		// The settlement NAMES the blocked obligation and the recorded
		// prerequisite, so the operator learns what actually blocks the work.
		expect(settlement.blockedItemIds).toContain("qual-externally-blocked")
		expect(settlement.blockedPrerequisites).toContain(
			"external-prerequisite-not-yet-granted",
		)
		// The CANONICAL CAUSE is preserved: the stop reason is the stable
		// identity, and the settlement disposition is carried SEPARATELY.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")
	})

	it("C3: completed work remains represented accurately and is NOT lost by the settlement", async () => {
		const sessionId = "ESTS-C3-SETTLED-WORK"
		const binding = await buildIncidentStateAttached(sessionId)

		const model = binding.coordinator.model()
		const settled = model.items.find((item) => item.itemId === "qual-settled")
		const independent = model.items.find(
			(item) => item.itemId === "independent-tracked-work",
		)
		// The successful work is STILL SETTLED in the committed ledger.
		expect(settled?.state).toBe("attested")
		expect(independent?.state).toBe("attested")

		const settlement = observeExecutionStagnationSettlement(sessionId)
		// And the settlement does not claim them as outstanding.
		expect(settlement.outstandingItemIds).not.toContain("qual-settled")
		expect(settlement.outstandingItemIds).not.toContain(
			"independent-tracked-work",
		)
	})

	it("C4: an outstanding mandatory obligation cannot become a false success", async () => {
		const sessionId = "ESTS-C4-OUTSTANDING"
		await buildIncidentStateAttached(sessionId)

		const settlement = observeExecutionStagnationSettlement(sessionId)

		// The settlement NEVER reports a successful completion.
		expect(settlement.disposition).not.toBe("settled")
		expect(settlement.reason).not.toContain("completed")
		// The blocked obligation remains named as outstanding.
		expect(settlement.outstandingItemIds.length).toBeGreaterThan(0)
	})

	it("C6/C7: the settlement is IDEMPOTENT and does not duplicate anything", async () => {
		const sessionId = "ESTS-C7-IDEMPOTENT"
		const binding = await buildIncidentStateAttached(sessionId)

		const revisionBefore = binding.coordinator.model().revision
		const first = observeExecutionStagnationSettlement(sessionId)
		const second = observeExecutionStagnationSettlement(sessionId)
		const third = observeExecutionStagnationSettlement(sessionId)

		// REPEATED EVALUATION IS IDEMPOTENT: the same decision, every time.
		expect(second).toEqual(first)
		expect(third).toEqual(first)
		// AND it mutates NOTHING: no new blocker record, no duplicate
		// obligation, no reopened disposition, no revision advance.
		expect(binding.coordinator.model().revision).toBe(revisionBefore)
		const model = binding.coordinator.model()
		expect(
			model.items.filter((item) => item.itemId === "qual-externally-blocked"),
		).toHaveLength(1)
		expect(
			model.items.find((item) => item.itemId === "qual-externally-blocked")
				?.blockers,
		).toEqual(["external-prerequisite-not-yet-granted"])
	})

	it("C8/E6: an UNKNOWN committed state never becomes a successful completion", () => {
		// NO SESSION: there is no committed state at all.
		const settlement = observeExecutionStagnationSettlement(undefined)
		expect(settlement.disposition).toBe("unknown")
		// The CANONICAL CAUSE still stands — an UNKNOWN state does not
		// change the cause, and it never claims a settlement.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")
		// And it claims NOTHING as outstanding or blocked.
		expect(settlement.outstandingItemIds).toEqual([])
		expect(settlement.blockedItemIds).toEqual([])
	})

	it("C5: the settlement cannot recursively replenish its own budget — it is a PURE projection", () => {
		// The projection is a pure function of the observed state. Calling
		// it again with the SAME observation yields the SAME settlement, so
		// no settlement activity can renew a settlement allowance.
		const observation = {
			outstanding: true,
			allOutstandingBlocked: true,
			outstandingItemIds: ["a"],
			blockedItemIds: ["a"],
			blockedPrerequisites: ["p"],
		}
		const first = projectExecutionStagnationSettlement(observation)
		const second = projectExecutionStagnationSettlement(observation)
		expect(second).toEqual(first)
		// The projection itself never mutates the observation.
		expect(observation.blockedItemIds).toEqual(["a"])
		expect(observation.blockedPrerequisites).toEqual(["p"])
	})

	it("C9: the settlement never grants COMMAND authority — it carries no executable content", async () => {
		const sessionId = "ESTS-C9-NO-COMMAND"
		await buildIncidentStateAttached(sessionId)

		const settlement = observeExecutionStagnationSettlement(sessionId)

		// The reason is the CANONICAL CAUSE: a bounded, closed-vocabulary
		// identifier that carries no command, path, shell string or output.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")
		expect(settlement.reason).not.toContain("run_commands")
		expect(settlement.reason).not.toContain("&&")
		expect(settlement.reason).not.toContain("sudo")
		// It is a single-line identifier.
		expect(settlement.reason.includes("\n")).toBe(false)
	})

	it("C9-ADV: the OBLIGATION EVIDENCE is bounded, sanitized and never an executable capability", () => {
		// THE ADVERSARIAL INPUTS. Harmless synthetic SENTINELS, shaped
		// like the things a model could put into a ledger identity: long
		// content, newlines, the projection's own delimiters, and
		// sensitive-content-SHAPED (but entirely fictional) text.
		const longBlocker = `SENTINEL_LONG_${"x".repeat(4096)}`
		const newlineBlocker = "SENTINEL_NEWLINE\nsecond-line\rthird-line"
		const delimiterBlocker = "SENTINEL_DELIM:other,split,,,"
		const sensitiveShaped = "SENTINEL_SECRET_synthetic-not-a-real-key_ABCDEF0123456789"

		const settlement = projectExecutionStagnationSettlement({
			outstanding: true,
			allOutstandingBlocked: true,
			outstandingItemIds: [longBlocker, newlineBlocker, delimiterBlocker, sensitiveShaped],
			blockedItemIds: [longBlocker, newlineBlocker, delimiterBlocker, sensitiveShaped],
			blockedPrerequisites: [longBlocker, newlineBlocker, delimiterBlocker, sensitiveShaped],
		})

		// (1) THE CAUSE IS NEVER POLLUTED. Whatever the evidence contains,
		// the stable identity is exactly the canonical cause.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")

		// (2) THE EVIDENCE IS BOUNDED. No single obligation identity can
		// dictate the size of the projection.
		for (const identity of settlement.blockedItemIds) {
			expect(identity.length).toBeLessThanOrEqual(EXECUTION_STAGNATION_SETTLEMENT_MAX_TEXT)
		}
		// (3) THE COLLECTION IS BOUNDED. A ledger with a thousand
		// obligations cannot inflate the projection.
		expect(settlement.outstandingItemIds.length).toBeLessThanOrEqual(
			EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS,
		)
		expect(settlement.blockedItemIds.length).toBeLessThanOrEqual(
			EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS,
		)
		expect(settlement.blockedPrerequisites.length).toBeLessThanOrEqual(
			EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS,
		)

		// (4) THE EVIDENCE CARRIES NO STRUCTURE. Newlines and control
		// characters are escaped, so a value can never break a line or
		// forge a delimiter-separated record.
		for (const identity of settlement.blockedItemIds) {
			expect(identity).not.toMatch(/[\r\n]/)
			expect(identity).not.toContain("\u0000")
		}
	})

	it("C9-ADV: MULTIPLE blocked and outstanding obligations are reported truthfully", () => {
		const settlement = projectExecutionStagnationSettlement({
			outstanding: true,
			allOutstandingBlocked: false,
			outstandingItemIds: ["obligation-a", "obligation-b", "obligation-c"],
			blockedItemIds: ["obligation-b"],
			blockedPrerequisites: ["external-prereq-1", "external-prereq-2"],
		})

		// The disposition distinguishes a MIXED set from an all-blocked one.
		expect(settlement.disposition).toBe("outstanding")
		// Every outstanding obligation is named.
		expect(settlement.outstandingItemIds).toEqual([
			"obligation-a",
			"obligation-b",
			"obligation-c",
		])
		// And the blocked one is distinguished from the rest.
		expect(settlement.blockedItemIds).toEqual(["obligation-b"])
		expect(settlement.blockedPrerequisites).toEqual([
			"external-prereq-1",
			"external-prereq-2",
		])
		// The cause is still the canonical cause.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")
	})

	it("D2-AUTH: a GENUINELY COMMITTED blocker is distinguished from a REJECTED one", async () => {
		// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (ESTS-01-CORRECTION-01, C2): THE MATERIAL DISTINCTION IS DRAWN
		// WITH THE REAL PRODUCTION AUTHORITY.
		//
		// The delivered RED-3c used a FABRICATED non-command response and
		// compared two IDENTICAL executed trajectories. A fabricated
		// response is NOT a committed ledger transition, so it could not
		// establish the distinction the ACT demands.
		//
		// Here the REAL coordinator commits the blocker and the REAL
		// coordinator REFUSES an illegitimate one. The two committed
		// states are then read by the PRODUCTION observer.
		const sessionId = "ESTS-D2-AUTH"
		const binding = await buildIncidentStateAttached(sessionId)
		const coordinator = binding.coordinator

		// (1) THE GENUINE TRANSITION IS COMMITTED. The blocked obligation
		// really carries its recorded prerequisite in the committed model.
		const committedModel = coordinator.model()
		const blocked = committedModel.items.find(
			(item) => item.itemId === "qual-externally-blocked",
		)
		expect(blocked?.state).toBe("blocked")
		expect(blocked?.blockers).toEqual(["external-prerequisite-not-yet-granted"])

		// (2) A REJECTED TRANSITION COMMITS NOTHING. The production
		// authority REFUSES an attempt to attest an item that is blocked,
		// and the committed model is UNCHANGED by the refusal.
		const revisionBefore = coordinator.model().revision
		const refused = await coordinator.attestSemanticCompletion({
			itemId: "qual-externally-blocked",
			attestationId: "att-refused-blocked",
			account: "an account that the production authority must refuse",
			evidenceRefs: ["evidence/qual-externally-blocked.md"],
		})
		expect(refused.kind).toBe("refused")
		// THE COMMITTED STATE DID NOT MOVE.
		expect(coordinator.model().revision).toBe(revisionBefore)
		const afterRefusal = coordinator.model().items.find(
			(item) => item.itemId === "qual-externally-blocked",
		)
		expect(afterRefusal?.state).toBe("blocked")
		expect(afterRefusal?.blockers).toEqual(["external-prerequisite-not-yet-granted"])

		// (3) THE OBSERVER READS THE GENUINE TRANSITION AND REPORTS IT.
		const settlement = observeExecutionStagnationSettlement(sessionId)
		expect(settlement.disposition).toBe("blocked")
		expect(settlement.blockedItemIds).toContain("qual-externally-blocked")
		expect(settlement.blockedPrerequisites).toContain(
			"external-prerequisite-not-yet-granted",
		)
		// AND the canonical cause is preserved.
		expect(settlement.reason).toBe("execution_stagnation_recovery_exhausted")
	})

	it("D3-AUTH: a NEWLY COMMITTED blocker is distinguished from a REPEATED declaration", async () => {
		// THE MATERIAL DISTINCTION: a blocker that was ACTUALLY COMMITTED
		// once is not the same fact as the same declaration repeated. The
		// committed ledger records the blocker ONCE; a repeated declaration
		// does not duplicate it, does not advance the revision and does not
		// change what the observer reports.
		const sessionId = "ESTS-D3-AUTH"
		const binding = await buildIncidentStateAttached(sessionId)
		const coordinator = binding.coordinator

		const before = coordinator.model()
		const blockedBefore = before.items.filter(
			(item) => item.itemId === "qual-externally-blocked",
		)
		expect(blockedBefore).toHaveLength(1)
		expect(blockedBefore[0]?.blockers).toEqual([
			"external-prerequisite-not-yet-granted",
		])

		// THE REPEATED DECLARATION IS ACCEPTED BY THE PRODUCTION AUTHORITY,
		// BUT IT DOES NOT DUPLICATE THE BLOCKER. The kernel records the
		// blockers with `appendUnique` (Transition.elm:1249), so a repeated
		// declaration of an already-recorded prerequisite leaves the
		// committed blocker set UNCHANGED. The material distinction is
		// therefore NOT "accepted vs refused" — it is "a NEWLY committed
		// blocker vs a REPEATED declaration that adds nothing".
		const repeated = await coordinator.block("qual-externally-blocked", [
			"external-prerequisite-not-yet-granted",
		])
		expect(repeated.kind).toBe("committed")

		// AND THE COMMITTED STATE IS UNCHANGED — the blocker is recorded
		// ONCE, not duplicated.
		const after = coordinator.model()
		const blockedAfter = after.items.filter(
			(item) => item.itemId === "qual-externally-blocked",
		)
		expect(blockedAfter).toHaveLength(1)
		expect(blockedAfter[0]?.blockers).toEqual([
			"external-prerequisite-not-yet-granted",
		])
		expect(blockedAfter[0]?.blockers.length).toBe(
			blockedBefore[0]?.blockers.length,
		)

		// THE OBSERVER REPORTS THE SAME TRUTH in both cases: one blocked
		// obligation with one recorded prerequisite — never a duplicate.
		const settlement = observeExecutionStagnationSettlement(sessionId)
		expect(settlement.disposition).toBe("blocked")
		expect(
			settlement.blockedItemIds.filter(
				(itemId) => itemId === "qual-externally-blocked",
			),
		).toHaveLength(1)
		expect(
			settlement.blockedPrerequisites.filter(
				(prerequisite) =>
					prerequisite === "external-prerequisite-not-yet-granted",
			),
		).toHaveLength(1)
	})
})

describe("ACTS-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 / Group E — evidence and projection", () => {
	it("E4: the terminal projection agrees with the AUTHORITATIVE obligation state", async () => {
		const sessionId = "ESTS-E4-AGREEMENT"
		const binding = await buildIncidentStateAttached(sessionId)

		const settlement = observeExecutionStagnationSettlement(sessionId)
		const model = binding.coordinator.model()

		// Every outstanding obligation the settlement names really is
		// outstanding in the committed ledger.
		for (const itemId of settlement.outstandingItemIds) {
			const item = model.items.find((candidate) => candidate.itemId === itemId)
			expect(item).toBeDefined()
			expect(["verified", "attested", "withdrawn"]).not.toContain(item?.state)
		}
		// And every blocked obligation it names really carries a blocker.
		for (const itemId of settlement.blockedItemIds) {
			const item = model.items.find((candidate) => candidate.itemId === itemId)
			expect(item?.state).toBe("blocked")
			expect(item?.blockers.length).toBeGreaterThan(0)
		}
	})

	it("E6: an unknown projection cannot become a successful completion projection", () => {
		const unknown = projectExecutionStagnationSettlement(null)
		expect(unknown.disposition).toBe("unknown")
		expect(unknown.reason).not.toContain("settled")
		expect(unknown.reason).not.toContain("completed")
	})
})

describe("ACTS-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 / F1 — the WIRED production seam", () => {
	it("F1: the PRODUCTION terminal authority settles the run to the committed obligation state, not to a bare stop reason", async () => {
		// THE PRODUCTION PRODUCER.
		//
		// `buildSessionConfig` is what the VS Code host actually calls, and
		// it is where the terminal authority is INSTALLED. Driving it proves
		// the repair is reachable in production, not only in a unit fixture.
		const { buildSessionConfig } = await import("../cline-session-factory")
		const config = await buildSessionConfig({
			cwd: join(root, "workspace"),
			mode: "act",
			sessionId: "ESTS-F1-WIRED",
		})
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()
		expect(typeof policy?.terminalAuthority).toBe("function")

		// THE EXHAUSTED-RECOVERY OBSERVATION: the state in which the
		// incumbent stagnation authority decides to STOP.
		const exhaustedObservation = {
			unproductiveRounds: 5,
			toolNames: ["run_commands"],
			editAttempts: 0,
			roundProductivity: "inspected" as const,
			recoveryInstructionsInjected: 2,
			runRecoveryInstructionsInjected: 2,
			authorizedInterventionReachable: false,
		}

		// WITHOUT a committed ledger the state is UNKNOWN, so the incumbent
		// stop reason stands unchanged: the repair is FAIL-CLOSED.
		expect(policy?.terminalAuthority?.(exhaustedObservation)).toEqual({
			terminate: true,
			reason: "execution_stagnation_recovery_exhausted",
		})

		// NOW attach a REAL committed ledger whose outstanding obligation is
		// BLOCKED by an EXTERNAL prerequisite — the incident's shape — and
		// drive the SAME production terminal authority again.
		const sessionId = "ESTS-F1-WIRED"
		await buildIncidentStateAttached(sessionId)
		const settled = policy?.terminalAuthority?.(exhaustedObservation)

		// THE REPAIR IS REACHABLE: the production terminal authority now
		// terminates with the CANONICAL CAUSE preserved, and the settlement
		// DISPOSITION is carried separately for the operator projection.
		expect(settled?.terminate).toBe(true)
		expect(settled?.reason).toBe("execution_stagnation_recovery_exhausted")
		// The DISPOSITION is retained on the host's own settlement record.
		const recorded = readExecutionStagnationSettlement(sessionId, undefined)
		expect(recorded?.disposition).toBe("blocked")
		expect(recorded?.blockedItemIds).toContain("qual-externally-blocked")
		expect(recorded?.blockedPrerequisites).toContain(
			"external-prerequisite-not-yet-granted",
		)
		// AND it is NEVER a successful completion (W5.6).
		expect(recorded?.disposition).not.toBe("settled")
	})
})
