/**
 * ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01 (W1/W2/W3).
 *
 * DISCRIMINATOR: does the FINAL model-visible provider request state WHICH
 * scoped obligation the ledger has assigned?
 *
 * Frozen live evidence (session `1796060435416_9xpdx`, revision 48 -> 135):
 *   - 85 charged rounds, `r1-image-pin` = 68, `root` = 16, R2-R10 = 0-1;
 *   - the only model-facing string the ledger could inject ("[TASK WORK
 *     LEDGER] ...", the scheduling notice) appears ZERO times in 342 persisted
 *     messages;
 *   - `taskWorkLedgerSuffix()` - the renderer of the bounded active-objective
 *     projection - had ZERO production consumers.
 *
 * So the model was told the durable ROOT objective once, at task start, and was
 * never told which child it was executing. This witness holds the production
 * seam to the seven facts a model needs in order to honour an assigned
 * objective, and it exercises the REAL composition path (`beforeModel`) that
 * the factory uses.
 *
 * CORRECTION-01 (W1/W2/W3) adds three things to this witness:
 *   - FIELD-AWARE BUDGET controls: a realistic long root objective, a long item
 *     title, a long authorized condition, a long next action, four-plus siblings
 *     and all of them at maximum length simultaneously. The pre-correction
 *     renderer sliced the finished string at 1,200 characters AFTER appending the
 *     intents and the token, so every one of those cases silently deleted the
 *     sole mutation token, the `inspect {complete:true}` retrieval path and the
 *     `report_blocker` intent.
 *   - SCHEMA CONFORMANCE: every advertised intent is dispatched through the REAL
 *     tool with exactly the advertised arguments (and a negative control proves
 *     the advertised argument names are the required ones).
 *   - EVIDENCE DISCIPLINE: "zero persisted notices" is NOT "zero provider-delivered
 *     notices". The persisted absence is the frozen fact; the historical delivery
 *     question stays open, and cache read/write behaviour was never measured.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { buildTWLInjectedMessages } from "../task-work-ledger/request-instruction"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	taskWorkLedgerActiveObjectiveInstruction,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-TWL-ACTIVE-OBJECTIVE"
const OBJECTIVE = "Adversarially falsify ten production-risk findings in the Keycloak deployment; report which survive."

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-active-objective-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: TaskWorkLedgerSessionBinding
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	readonly tool: any
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, objective: string = OBJECTIVE): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** Decompose the root into two independent children, exactly as the model does. */
async function decompose({ call }: Attached): Promise<void> {
	await call({
		operation: "propose_breakdown",
		parentItemId: "root",
		items: [
			{
				itemId: "r1-image-pin",
				title: "Adjudicate R1 (manual Helm upgrade reverts to stock image)",
				parentItemId: "root",
				verificationCondition: ".helm/roz/values.yaml pins the image digest and CI does not override it",
				nextAction: "Inspect .helm/roz/values.yaml image defaults and the CI --set flags",
			},
			{
				itemId: "r2-carrier-timeouts",
				title: "Adjudicate R2 (synchronous carrier calls exhaust request cap)",
				parentItemId: "root",
				verificationCondition: "Every phone-providers sender call site carries an explicit timeout",
				nextAction: "Static trace sender call chains and timeouts in phone-providers",
			},
		],
		expectedRevision: token(await call({ operation: "inspect" })),
	})
}

/** Select a child WITHOUT the model having been asked for it. */
async function selectChild(attached: Attached, itemId: string): Promise<void> {
	await attached.call({
		operation: "select",
		itemId,
		expectedRevision: token(await attached.call({ operation: "inspect" })),
	})
}

describe("W1 — the active objective reaches the model-visible request", () => {
	it("carries all seven actionable facts for the SELECTED child", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		// The child owns the quantum without the model ever asking for it: this is
		// the exact situation that produced the divergent live behaviour.
		await selectChild(attached, "r2-carrier-timeouts")

		const instruction = taskWorkLedgerActiveObjectiveInstruction(SESSION)
		expect(instruction).not.toBeNull()
		const text = instruction ?? ""
		const tokenNow = attached.binding.coordinator.engineeringRevisionValue()

		// 1. current active item identity
		expect(text).toContain("r2-carrier-timeouts")
		// 2. actual scoped objective (the item's own scope, not only the root goal)
		expect(text).toContain("synchronous carrier calls exhaust request cap")
		// 3. authorized completion condition
		expect(text).toContain("explicit timeout")
		// 4. current next action
		expect(text).toContain("phone-providers")
		// 5. explicit focus instruction, and the OTHER item named as out of scope
		expect(text.toLowerCase()).toContain("focus")
		expect(text).toContain("r1-image-pin")
		// 6. actionable completion / checkpoint / blocker / selection alternatives
		expect(text).toContain("checkpoint")
		expect(text).toContain("report_blocker")
		expect(text).toContain("attest_completion")
		// 7. the sole mutation-authority token
		expect(text).toContain(`expectedRevision = ${tokenNow}`)
		// The instruction must not leak the durable counter as a second token.
		expect(text).not.toContain("ledgerRevision")

		// Bounded: a derived view, never the whole objective.
		expect(text.length).toBeLessThanOrEqual(1200)
	})

	it("emits no bytes when no scoped item is active", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		// Breakdown only: the quantum is ownerless, so the scheduling notice owns
		// this boundary and the active-objective instruction adds nothing.
		expect(taskWorkLedgerActiveObjectiveInstruction(SESSION)).toBeNull()
	})

	it("emits no bytes for a session with no ledger", () => {
		expect(taskWorkLedgerActiveObjectiveInstruction("SESSION-WITHOUT-TWL")).toBeNull()
	})
})

describe("W2 — the production beforeModel composition appends it", () => {
	it("appends ONE user-role injected message and preserves the cached prefix", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		await selectChild(attached, "r2-carrier-timeouts")
		const instruction = taskWorkLedgerActiveObjectiveInstruction(SESSION)
		expect(instruction).not.toBeNull()

		const prefix = [
			{ id: "system", role: "system" as const, content: [{ type: "text" as const, text: "SYSTEM" }] },
			{ id: "u1", role: "user" as const, content: [{ type: "text" as const, text: "TASK" }] },
		]
		const snapshotOfPrefix = JSON.stringify(prefix)
		const composed = buildTWLInjectedMessages(SESSION, [{ kind: "active-objective", text: instruction ?? "" }], 1_000)
		const messages = [...prefix, ...composed]

		// BYTE-IDENTICAL prefix: the instruction is an append, so the provider's
		// cached prefix is not displaced merely to change the active scope.
		expect(JSON.stringify(messages.slice(0, prefix.length))).toBe(snapshotOfPrefix)
		expect(messages).toHaveLength(prefix.length + 1)
		expect(composed).toHaveLength(1)
		const injected = composed[0]
		expect(injected.role).toBe("user")
		expect(injected.content[0].text).toBe(instruction)
		// Recognised as injected context, not user input.
		expect(injected.metadata).toMatchObject({ userRunSpan: 0, taskWorkLedgerActiveObjective: true })
	})

	it("returns nothing to append when there is no instruction", () => {
		expect(buildTWLInjectedMessages(SESSION, [], 1_000)).toEqual([])
	})

	it("follows the quantum owner across selection, expiry and host continuation", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		// The host owns the quantum: the model never selected anything.
		await selectChild(attached, "r2-carrier-timeouts")

		const owners: Array<string | null> = []
		// Long enough for two full quanta (8 chargeable rounds each) plus both
		// bounded graces, with the model issuing only ordinary turns.
		for (let iteration = 1; iteration <= 1 + 2 * (8 + 3) + 2; iteration += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, iteration)
			const model = attached.binding.coordinator.model()
			owners.push(model.activeItemId)
			const instruction = taskWorkLedgerActiveObjectiveInstruction(SESSION)
			if (model.activeItemId === null) {
				// Ownerless boundary: the scheduling notice owns this request.
				expect(instruction).toBeNull()
				continue
			}
			expect(instruction).not.toBeNull()
			const text = instruction ?? ""
			// The instruction always names the CURRENT owner, never a stale one.
			expect(text).toContain(`Active item: ${model.activeItemId}`)
			// And always carries the one token in force at that moment.
			expect(text).toContain(`expectedRevision = ${attached.binding.coordinator.engineeringRevisionValue()}`)
		}

		// A boundary was crossed (ownership became unowned) and the host then
		// continued the outstanding work (ownership was re-established).
		const firstUnowned = owners.indexOf(null)
		expect(firstUnowned).toBeGreaterThanOrEqual(0)
		expect(owners.slice(firstUnowned).some((owner) => owner !== null)).toBe(true)
	})

	it("is consumed by the REAL configuration seam's beforeModel hook", () => {
		// Structural gate: the production seam must call the renderer. A repair
		// that exists but is not wired is exactly the defect this ACT eliminates.
		//
		// ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01: the renderer
		// and the composition now live in ONE authority
		// (`task-work-ledger/before-model-composition.ts`), and BOTH
		// configuration seams apply it - the factory AND the builder that
		// replaces the factory's bag with the bag the runtime actually invokes.
		const composition = readFileSync(
			fileURLToPath(new URL("../task-work-ledger/before-model-composition.ts", import.meta.url)),
			"utf8",
		)
		expect(composition).toContain("taskWorkLedgerActiveObjectiveInstruction")
		expect(composition).toContain("buildTWLInjectedMessages")
		const factory = readFileSync(fileURLToPath(new URL("../cline-session-factory.ts", import.meta.url)), "utf8")
		expect(factory).toContain("composeTaskWorkLedgerBeforeModel")
		const builder = readFileSync(fileURLToPath(new URL("../sdk-session-config-builder.ts", import.meta.url)), "utf8")
		expect(builder).toContain("composeTaskWorkLedgerBeforeModel")
	})
})

// ---------------------------------------------------------------------------
// W1 (CORRECTION-01) — field-aware budget
//
// The pre-correction renderer appended the mandatory tail LAST and sliced the
// finished string at 1,200 characters, so a realistic root objective deleted the
// mutation token, the `inspect {complete:true}` retrieval path and the
// `report_blocker` intent. These controls hold the renderer to the rule that a
// bounded view may shorten VARIABLE text and may never shorten, reorder or drop
// the MANDATORY operational instructions.
// ---------------------------------------------------------------------------

const LONG_OBJECTIVE =
	"Perform an adversarial, evidence-bound review of the ten highest-risk production findings in the Znanie Keycloak deployment: for each finding establish whether it is real by reading the actual deployment topology, Helm charts, values files, CI pipeline definitions and the surrounding service code; falsify each claim where the evidence permits; and report which findings survive with the exact file, line and commit that supports the verdict, or state precisely which evidence is missing and what would be required to obtain it."

const LONG_TITLE =
	"Adjudicate R2 (synchronous carrier calls to phone-providers exhaust the request concurrency cap under burst load, and the provider sheds work before the timeout fires)"

const LONG_CONDITION =
	"Every call site in phone-providers that performs a synchronous HTTP request to a carrier gateway carries an explicit, configured timeout derived from the deployment values rather than a hardcoded constant, the timeout is exercised by at least one test that simulates a slow gateway, and CI fails when a new synchronous carrier call site is added without a timeout."

const LONG_NEXT_ACTION =
	"Static-trace each sender call chain from the HTTP handler through phone-providers into the carrier client, record the effective timeout at every hop in a table, then compare it against .helm/roz/values.yaml carrierTimeoutMs and flag every hop that inherits an unbounded default."

/**
 * Every operational instruction the instruction is REQUIRED to carry, asserted
 * verbatim. Abbreviating any of these is the defect this correction eliminates.
 */
function expectMandatoryCore(text: string, engineeringRevision: number): void {
	expect(text.length).toBeLessThanOrEqual(1200)
	expect(text).toContain(`Mutation token: expectedRevision = ${engineeringRevision}`)
	expect(text).toContain("checkpoint {operation, checkpointId, summary}")
	expect(text).toContain("request_verification {operation}")
	expect(text).toContain("attest_completion {operation, account, evidenceRefs}")
	expect(text).toContain("report_blocker {operation, blockers}")
	expect(text).toContain("select {operation, itemId:<other>}")
	expect(text).toContain("inspect {operation, complete:true}")
	expect(text).toContain("itemId = the active item")
	expect(text).toContain("Done when:")
	expect(text.toLowerCase()).toContain("focus: work this item now")
	// The mandatory tail is never behind the truncation point.
	expect(text.endsWith("(the only revision to send).")).toBe(true)
}

describe("W1 CORRECTION-01 — field-aware instruction budget", () => {
	it("keeps the token, every intent and the retrieval path under a realistic long root objective", async () => {
		// The reviewer's discriminator: this exact shape used to be sliced at 1,200
		// characters with the token and the retrieval path already gone.
		const attached = await attach(SESSION, LONG_OBJECTIVE)
		await decompose(attached)
		await selectChild(attached, "r2-carrier-timeouts")

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		const revision = attached.binding.coordinator.engineeringRevisionValue()
		expectMandatoryCore(text, revision)
		// The durable goal is named as a BOUNDED excerpt with its retrieval path.
		expect(text).toContain("Task goal (complete text: inspect complete:true):")
		expect(text).toContain("r2-carrier-timeouts")

		// And the retrieval path is real: `inspect {complete:true}` returns the
		// UNTRUNCATED objective from the same committed state.
		const complete = await attached.call({ operation: "inspect", complete: true })
		expect(complete.ok).toBe(true)
		const retrieved = complete.projection as { activeObjective?: string; activeObjectiveTruncated?: boolean }
		expect(retrieved.activeObjectiveTruncated).toBe(false)
		expect(retrieved.activeObjective).toBe(LONG_OBJECTIVE)
	})

	it("survives a long item title, a long authorized condition and a long next action", async () => {
		const attached = await attach(SESSION)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{
					itemId: "r1-image-pin",
					title: "Adjudicate R1 (manual Helm upgrade reverts to stock image)",
					parentItemId: "root",
					verificationCondition: ".helm/roz/values.yaml pins the image digest and CI does not override it",
					nextAction: "Inspect .helm/roz/values.yaml image defaults and the CI --set flags",
				},
				{
					itemId: "r2-carrier-timeouts",
					title: LONG_TITLE,
					parentItemId: "root",
					verificationCondition: LONG_CONDITION,
					nextAction: LONG_NEXT_ACTION,
				},
			],
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		await selectChild(attached, "r2-carrier-timeouts")

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		expectMandatoryCore(text, attached.binding.coordinator.engineeringRevisionValue())
		// The condition is the authority-bearing variable text: it is never
		// dropped, and when it IS abbreviated that fact is stated explicitly and
		// the deliberate retrieval of the complete condition is preserved.
		expect(text).toContain("Done when:")
		expect(text).toContain("[abbreviated; complete condition: inspect complete:true]")
		expect(text).not.toContain(LONG_CONDITION)

		const complete = await attached.call({ operation: "inspect", complete: true })
		const items = complete.items as Array<{ itemId: string; verificationCondition?: string }> | undefined
		const active = (items ?? []).find((item) => item.itemId === "r2-carrier-timeouts")
		expect(active?.verificationCondition).toBe(LONG_CONDITION)
	})

	it("survives four or more siblings and still names the active item", async () => {
		const attached = await attach(SESSION)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{ itemId: "r1", title: LONG_TITLE, parentItemId: "root", verificationCondition: LONG_CONDITION },
				{ itemId: "r2", title: "Adjudicate R2", parentItemId: "root", verificationCondition: "condition two" },
				{ itemId: "r3", title: "Adjudicate R3", parentItemId: "root", verificationCondition: "condition three" },
				{ itemId: "r4", title: "Adjudicate R4", parentItemId: "root", verificationCondition: "condition four" },
				{ itemId: "r5", title: "Adjudicate R5", parentItemId: "root", verificationCondition: "condition five" },
				{ itemId: "r6", title: "Adjudicate R6", parentItemId: "root", verificationCondition: "condition six" },
			],
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		await selectChild(attached, "r2")

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		expectMandatoryCore(text, attached.binding.coordinator.engineeringRevisionValue())
		expect(text).toContain("Active item: r2")
		// Siblings are named while the budget allows, and the remaining count is
		// stated even when they are not: the out-of-scope fact survives.
		expect(text).toMatch(/Focus: work this item now\./)
		expect(text).toMatch(/NOT your current assignment/)
	})

	it("holds the bound with every field at its maximum length simultaneously", async () => {
		const attached = await attach(SESSION, LONG_OBJECTIVE)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{
					itemId: "r2-carrier-timeouts",
					title: LONG_TITLE,
					parentItemId: "root",
					verificationCondition: LONG_CONDITION,
					nextAction: LONG_NEXT_ACTION,
				},
				{ itemId: "r3", title: LONG_TITLE, parentItemId: "root", verificationCondition: LONG_CONDITION },
				{ itemId: "r4", title: LONG_TITLE, parentItemId: "root", verificationCondition: LONG_CONDITION },
				{ itemId: "r5", title: LONG_TITLE, parentItemId: "root", verificationCondition: LONG_CONDITION },
				{ itemId: "r6", title: LONG_TITLE, parentItemId: "root", verificationCondition: LONG_CONDITION },
			],
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		await selectChild(attached, "r2-carrier-timeouts")

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		expectMandatoryCore(text, attached.binding.coordinator.engineeringRevisionValue())
		// Even at maximum pressure the authority-bearing condition is present, and
		// any abbreviation is disclosed with its retrieval path.
		expect(text).toMatch(/Done when: .+/)
		expect(text).toMatch(/\[abbreviated; complete condition: inspect complete:true\]|Done when: no machine-checkable/)
	})

	it("preserves a valid identifier at the accepted contract boundary", async () => {
		// A legal item id far longer than any hand-written one, so the identity
		// line itself is never the thing that gets shortened.
		const boundaryId = "r2-carrier-timeouts-in-phone-providers-burst-concurrency-path-01"
		const attached = await attach(SESSION, LONG_OBJECTIVE)
		const proposal = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{
					itemId: boundaryId,
					title: LONG_TITLE,
					parentItemId: "root",
					verificationCondition: LONG_CONDITION,
					nextAction: LONG_NEXT_ACTION,
				},
				{ itemId: "r1-image-pin", title: "Adjudicate R1", parentItemId: "root" },
			],
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		// The tool ACCEPTED this identifier: the boundary is a legal one.
		expect(proposal.disposition).not.toBe("refused")
		await selectChild(attached, boundaryId)

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		expectMandatoryCore(text, attached.binding.coordinator.engineeringRevisionValue())
		expect(text).toContain(`Active item: ${boundaryId}`)
	})

	it("advertises only real operations, and every advertised intent is dispatchable with the advertised arguments", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		await selectChild(attached, "r2-carrier-timeouts")
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""

		// What the instruction ADVERTISES (parsed out of the rendered bytes).
		const advertised = new Map<string, string[]>()
		for (const match of text.matchAll(/\b([a-z_]+) \{([^}]*)\}/g)) {
			advertised.set(
				match[1],
				match[2]
					.split(",")
					.map((part) => part.trim())
					.filter(Boolean),
			)
		}
		const dischargeSet = ["attest_completion", "checkpoint", "inspect", "report_blocker", "request_verification", "select"]
		expect([...advertised.keys()].sort()).toEqual(dischargeSet)

		// What the REAL tool schema defines. Nothing may be invented.
		const operationEnum = attached.tool.inputSchema.properties.operation.enum as string[]
		for (const operation of advertised.keys()) {
			expect(operationEnum).toContain(operation)
		}
		// Every operation that can discharge the active item is advertised.
		for (const operation of dischargeSet) {
			expect(advertised.has(operation)).toBe(true)
		}

		// NEGATIVE CONTROL: the advertised argument names are load-bearing. Drop
		// `blockers` from report_blocker and the tool refuses by name.
		const withoutBlockers = await attached.call({
			operation: "report_blocker",
			itemId: "r2-carrier-timeouts",
			expectedRevision: attached.binding.coordinator.engineeringRevisionValue(),
		})
		expect(String(withoutBlockers.reason)).toContain("missing_required_argument:blockers")

		// POSITIVE CONTROL: dispatching each advertised intent with exactly the
		// advertised arguments (plus the stated `itemId` and token) is never refused
		// for a missing argument, so the advertisement is sufficient.
		for (const [operation, argumentsAdvertised] of advertised) {
			const input: Record<string, unknown> = { operation }
			if (operation !== "inspect") {
				input.expectedRevision = attached.binding.coordinator.engineeringRevisionValue()
			}
			// The instruction states ONE argument binding for every intent:
			// `itemId = the active item`. `select` names its target explicitly.
			input.itemId = operation === "select" ? "r1-image-pin" : "r2-carrier-timeouts"
			for (const argument of argumentsAdvertised) {
				if (argument === "operation") continue
				if (argument === "complete") input.complete = true
				else if (argument === "itemId") continue
				else if (argument === "blockers") input.blockers = ["awaiting operator confirmation"]
				else if (argument === "evidenceRefs") input.evidenceRefs = ["/tmp/does-not-matter"]
				else if (argument === "account") input.account = "advertised-argument dispatch control"
				else input[argument] = `${argument}-control`
			}
			const result = await attached.call(input)
			expect(String(result.reason ?? "")).not.toContain("missing_required_argument")
			expect(String(result.reason ?? "")).not.toContain("expectedRevision is required")
			if (operation === "inspect") expect(result.ok).toBe(true)
		}
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01 — W1 (reproduce), W2 (bounded
// correction), W3 (conservation).
//
// THE DEFECT THIS SUITE HOLDS DOWN (classification OPERATOR_ASSISTED_LIVE)
// -----------------------------------------------------------------------
// Extension `4.1.26-c8a89f6cf`, session `1796092790835_86ckd`, model
// `qwen3.8-flash-next-q2_0`: 32 root-attributed rounds and ZERO children.
// `propose_breakdown` existed in the tool schema, but the repeated mandatory
// instruction omitted it and an undecomposed root was told, every round, to
// "work this item now, and finish it before starting anything else" — generic
// LEAF-oriented focus guidance. Decomposition was therefore discoverable only
// from the schema, and the operator had to instruct it explicitly (message 71:
// `propose_breakdown` at expectedRevision 39; message 73: select
// `r2-carrier-timeouts`; revision 47: twelve children, three child rounds).
//
// This witness exercises the REAL renderer and the REAL tool. It does NOT claim
// deterministic causality and it does NOT claim autonomous qualification: the
// live subject was operator-ASSISTED.
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-TDP-00 (W1) — the opportunity sentence asserted VERBATIM.
 *
 * The wording is amended IN PLACE from the DECOMPOSITION-GUIDANCE-01 baseline to
 * prefer independently verifiable OUTCOMES over horizontal phases and to
 * encourage timely lawful settlement. This is an EXPERIMENTAL TREATMENT, not a
 * causal claim; live efficacy is PENDING_OPERATOR.
 */
const DECOMPOSITION_OPPORTUNITY_VERBATIM =
	"If multiple independently actionable or verifiable obligations exist, propose a breakdown before broad execution. Prefer verifiable outcomes over phases; settle each when qualified. Preserve objective, constraints and evidence. Execute atomic tasks directly."

/** The schema-valid intent the ACT requires, asserted VERBATIM. */
const DECOMPOSITION_INTENT_VERBATIM = "propose_breakdown {operation, parentItemId, items, expectedRevision}"

/** The clause a SCOPED CHILD receives on top of its existing focus instruction. */
const SCOPED_CHILD_CLAUSE = "Further breakdown permitted for genuine independent obligations; prefer outcomes over phases."

/** Parse the intents an instruction ADVERTISES out of its rendered bytes. */
function parseAdvertisedIntents(text: string): Map<string, string[]> {
	const advertised = new Map<string, string[]>()
	for (const match of text.matchAll(/\b([a-z_]+) \{([^}]*)\}/g)) {
		advertised.set(
			match[1],
			match[2]
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean),
		)
	}
	return advertised
}

/** Make the durable ROOT own the quantum - exactly what the live session did. */
async function selectRoot(attached: Attached): Promise<void> {
	await attached.call({
		operation: "select",
		itemId: "root",
		expectedRevision: token(await attached.call({ operation: "inspect" })),
	})
}

describe("W1/W2 — an UNDECOMPOSED ROOT is told the decomposition opportunity", () => {
	it("states the opportunity, the schema-valid intent and the evidence-location rule", async () => {
		const attached = await attach(SESSION)
		// The ledger really is undecomposed: the root is the ONLY item.
		expect(attached.binding.coordinator.model().items.filter((item) => item.parentItemId !== null)).toEqual([])
		await selectRoot(attached)

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""

		// (1) The opportunity is stated verbatim, as required.
		expect(text).toContain(`Decomposition: ${DECOMPOSITION_OPPORTUNITY_VERBATIM}`)
		// (2) The schema-valid intent is advertised with the tool's REAL argument names.
		expect(text).toContain(DECOMPOSITION_INTENT_VERBATIM)
		// (3) Machine-verifiable conditions must cite AUTHORIZED evidence locations,
		//     discoverable through `inspect` (the existing authority, restated).
		expect(text).toMatch(/machine-verifiable artifact conditions must cite authorized evidence locations/)
		expect(text).toContain("inspect")
		// ACT-CLINEMM-TDP-00 (W1/Q01): the treatment semantics are present on the
		// rendered bytes, EXACTLY ONCE, and it never forces a breakdown.
		expect(text).toContain("propose a breakdown before broad execution")
		expect(text).toContain("Prefer verifiable outcomes over phases")
		expect(text).toContain("settle each when qualified")
		expect(text).toContain("Preserve objective, constraints and evidence")
		expect(text).toContain("Execute atomic tasks directly")
		expect(text.split("Decomposition:").length - 1).toBe(1)
		expect(text.split("Prefer verifiable outcomes over phases").length - 1).toBe(1)
		// (4) The leaf-oriented instruction is NOT what an undecomposed root is told.
		expect(text).not.toContain("finish it before starting anything else")
		// (5) ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01-C1: the
		//     LAZY-ACTIVATION contract is carried by the INCUMBENT tool-description
		//     boundary (the one place this codebase keeps operation guidance), not
		//     by the bounded request injection. The model is told to define the
		//     investigation by its deliverable and to create repair work only after
		//     positive reproduction.
		const description = String(attached.tool.description ?? "")
		expect(description).toContain("LAZILY")
		expect(description).toMatch(/create repair obligations only after positive reproduction/)
		expect(description).toMatch(/REPRODUCED, NOT_REPRODUCED or CAPTURE_INSUFFICIENT/)

		// The schema really does define the advertised operation.
		const operationEnum = attached.tool.inputSchema.properties.operation.enum as string[]
		expect(operationEnum).toContain("propose_breakdown")
		// Bounded, as before.
		expect(text.length).toBeLessThanOrEqual(1200)
	})

	it("advertises only operations and argument names the REAL schema defines", async () => {
		const attached = await attach(SESSION)
		await selectRoot(attached)
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""

		const advertised = parseAdvertisedIntents(text)
		// The undecomposed root is told about decomposition PLUS every existing
		// discharge intent; nothing else may be invented.
		expect([...advertised.keys()].sort()).toEqual([
			"attest_completion",
			"checkpoint",
			"inspect",
			"propose_breakdown",
			"report_blocker",
			"request_verification",
			"select",
		])
		expect(advertised.get("propose_breakdown")).toEqual(["operation", "parentItemId", "items", "expectedRevision"])

		// Every advertised operation exists in the schema's enum, and every
		// advertised argument name exists in the schema's properties.
		const schema = attached.tool.inputSchema as {
			properties: { operation: { enum: string[] } } & Record<string, unknown>
		}
		for (const operation of advertised.keys()) {
			expect(schema.properties.operation.enum).toContain(operation)
		}
		for (const argumentsAdvertised of advertised.values()) {
			for (const argument of argumentsAdvertised) {
				// An advertised argument may carry an inline value hint
				// (`itemId:<other>`); the NAME is what must exist in the schema.
				expect(Object.keys(schema.properties)).toContain(argument.split(":")[0])
			}
		}
	})

	it("the advertised breakdown intent is exactly what the tool accepts", async () => {
		const attached = await attach(SESSION)
		await selectRoot(attached)
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		const advertised = parseAdvertisedIntents(text).get("propose_breakdown") ?? []

		// Dispatch ONLY the advertised arguments (plus the sole mutation token).
		const input: Record<string, unknown> = { operation: "propose_breakdown" }
		for (const argument of advertised) {
			if (argument === "operation") continue
			if (argument === "parentItemId") input.parentItemId = "root"
			else if (argument === "items")
				input.items = [{ itemId: "r1-image-pin", title: "Adjudicate R1", parentItemId: "root" }]
			else if (argument === "expectedRevision")
				input.expectedRevision = token(await attached.call({ operation: "inspect" }))
		}
		const result = await attached.call(input)
		expect(result.disposition).toBe("committed")
		// The proposal really created a child: the advertisement is sufficient.
		const children = attached.binding.coordinator.model().items.filter((item) => item.parentItemId === "root")
		expect(children.map((item) => item.itemId)).toContain("r1-image-pin")
	})

	it("survives the 1,200-character budget with a maximal root objective", async () => {
		const attached = await attach(SESSION, LONG_OBJECTIVE)
		await selectRoot(attached)
		// A long recorded next action as well: the pressure is on the VARIABLE text.
		await attached.call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "c-scope",
			summary: "Scoped the review against the deployment topology",
			nextAction: LONG_NEXT_ACTION,
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})

		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		const revision = attached.binding.coordinator.engineeringRevisionValue()
		expect(text.length).toBeLessThanOrEqual(1200)
		// Decomposition guidance is MANDATORY: it survives the bound.
		expect(text).toContain(`Decomposition: ${DECOMPOSITION_OPPORTUNITY_VERBATIM}`)
		expect(text).toContain(DECOMPOSITION_INTENT_VERBATIM)
		// The mutation token and every completion intent survive too.
		expect(text).toContain(`Mutation token: expectedRevision = ${revision}`)
		expect(text).toContain("checkpoint {operation, checkpointId, summary}")
		expect(text).toContain("request_verification {operation}")
		expect(text).toContain("attest_completion {operation, account, evidenceRefs}")
		expect(text).toContain("report_blocker {operation, blockers}")
		expect(text).toContain("inspect {operation, complete:true}")
		// The mandatory tail is still last: nothing was sliced off the end.
		expect(text.endsWith("(the only revision to send).")).toBe(true)

		// The ORIGINAL objective and its constraints remain recoverable from the
		// same committed state, through the retrieval path the instruction names.
		const complete = await attached.call({ operation: "inspect", complete: true })
		const projection = complete.projection as { activeObjective?: string; activeObjectiveTruncated?: boolean }
		expect(projection.activeObjectiveTruncated).toBe(false)
		expect(projection.activeObjective).toBe(LONG_OBJECTIVE)
	})

	it("keeps an ATOMIC task directly executable: no decomposition gate", async () => {
		const attached = await attach(SESSION)
		await selectRoot(attached)
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		// The guidance is CONDITIONAL and says so.
		// ACT-CLINEMM-TDP-00 (W1): the treatment keeps genuinely atomic work
		// directly executable — a preference, never a breakdown mandate.
		expect(text).toContain("Execute atomic tasks directly")
		expect(text).not.toMatch(/must (?:first )?(?:decompose|propose a breakdown)/i)

		// And the ledger really does allow direct progress and disposal of the
		// root without any breakdown having been proposed.
		const checkpoint = await attached.call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "c-atomic",
			summary: "Completed the atomic objective directly",
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		expect(checkpoint.disposition).toBe("committed")
		const attestation = await attached.call({
			operation: "attest_completion",
			itemId: "root",
			account: "The single atomic obligation was discharged directly",
			evidenceRefs: [workspace],
			expectedRevision: token(await attached.call({ operation: "inspect" })),
		})
		expect(String(attestation.reason ?? "")).not.toContain("decomposition")
		expect(attached.binding.coordinator.model().items).toHaveLength(1)
	})

	it("preserves FOCUSED execution for a SCOPED CHILD and still permits a further breakdown", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		await selectChild(attached, "r2-carrier-timeouts")
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""

		// The child keeps its existing focus instruction, unchanged, and the
		// out-of-scope sibling is still named.
		expect(text).toContain("Focus: work this item now.")
		expect(text).toContain("NOT your current assignment")
		expect(text).toContain("r1-image-pin")
		// Further decomposition stays permitted, and is not pushed.
		expect(text).toContain(SCOPED_CHILD_CLAUSE)
		// ACT-CLINEMM-TDP-00 (W1/Q02): the updated suffix is present EXACTLY ONCE,
		// permits genuine further decomposition, prefers outcomes over phases and
		// invites no sibling work (the focus sentence still forbids it).
		expect(text.split("Further breakdown permitted").length - 1).toBe(1)
		expect(text).toContain("prefer outcomes over phases")
		expect(text).toContain("do not work")
		// A scoped child is NOT given the root-level opportunity block.
		expect(text).not.toContain("Decomposition:")
		expect(text).not.toContain("Prefer verifiable outcomes over phases")
		expect(text.length).toBeLessThanOrEqual(1200)
	})

	it("preserves the coordination semantics for a DECOMPOSED PARENT without the leaf-oriented imperative", async () => {
		const attached = await attach(SESSION)
		await decompose(attached)
		// The root already owns open children, so it is a coordination parent.
		await selectRoot(attached)
		const text = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""

		expect(text).not.toContain("Decomposition:")
		expect(text).not.toContain(SCOPED_CHILD_CLAUSE)
		// ACT-CLINEMM-TDP-00 (W1/Q03): a decomposed parent is UNCHANGED by the
		// treatment — no outcome hint and no leaf-style instruction.
		expect(text).not.toContain("Prefer verifiable outcomes over phases")
		expect(text).not.toContain("Execute atomic tasks directly")
		expect(text).not.toContain("Further breakdown permitted")
		expect(text).toContain("checkpoint {operation, checkpointId, summary}")

		// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C2).
		//
		// The incumbent assertion here was `expect(text).toContain("Focus: work this
		// item now")`, i.e. it pinned the LEAF-oriented imperative onto a
		// decomposed CONTAINER. That imperative is FALSE for this shape: a
		// decomposed parent is SETTLED by `request_verification` against its own
		// condition and can be neither finished by execution nor checkpointed,
		// attested or blocked into a settlement. The assertion is therefore
		// corrected to the ACTUAL contract: the settlement statement stands, the
		// sibling-scope restriction is preserved, and the leaf-oriented
		// imperative is ABSENT.
		//
		// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02.
		//
		// The settlement route named here is now ASSURANCE-AWARE, and this
		// fixture's root is SEMANTIC: it has NO machine-checkable condition
		// (`Done when: no machine-checkable condition was authorized for this
		// item; completion requires an evidence-backed attestation
		// (semantic_attestation)`), so its lawful settlement is
		// `request_verification` FOLLOWED BY `attest_completion` — the
		// incumbent assertion pinned the HOST-VERIFIED wording
		// ("settle THIS item with request_verification") onto a semantic
		// parent, which would have directed it exclusively at an operation
		// that cannot settle it.
		expect(text).toContain("Decomposed parent:")
		// SVRE-01: ONE model-facing settlement. The host composes the
		// request_verification the Elm `AwaitingVerification` guard needs, so
		// the former two-call wording is corrected; `request_verification`
		// ALONE still does not settle a semantic parent.
		expect(text).toContain("settle THIS item with attest_completion")
		expect(text).toContain("request_verification alone does NOT settle it")
		expect(text).not.toContain("Focus: work this item now")
		expect(text).not.toMatch(/finish it before starting anything else/i)
		expect(text).not.toMatch(/until this item is checkpointed, attested or blocked/i)
		expect(text.length).toBeLessThanOrEqual(1200)
	})

	it("preserves the canonical message prefix when the root instruction is appended", async () => {
		const attached = await attach(SESSION)
		await selectRoot(attached)
		const instruction = taskWorkLedgerActiveObjectiveInstruction(SESSION) ?? ""
		const prefix = [
			{ id: "system", role: "system" as const, content: [{ type: "text" as const, text: "SYSTEM" }] },
			{ id: "u1", role: "user" as const, content: [{ type: "text" as const, text: "TASK" }] },
		]
		const snapshotOfPrefix = JSON.stringify(prefix)
		const composed = buildTWLInjectedMessages(SESSION, [{ kind: "active-objective", text: instruction }], 2_000)
		const messages = [...prefix, ...composed]

		expect(JSON.stringify(messages.slice(0, prefix.length))).toBe(snapshotOfPrefix)
		expect(composed).toHaveLength(1)
		expect(composed[0].metadata).toMatchObject({ userRunSpan: 0, taskWorkLedgerActiveObjective: true })
	})

	it("adds no model invocation and mutates no committed state", async () => {
		const attached = await attach(SESSION)
		await selectRoot(attached)
		const revisionBefore = attached.binding.coordinator.engineeringRevisionValue()
		const modelBefore = JSON.stringify(attached.binding.coordinator.model())

		const first = taskWorkLedgerActiveObjectiveInstruction(SESSION)
		const second = taskWorkLedgerActiveObjectiveInstruction(SESSION)

		// A projection is pure: identical bytes, no commit, no round charge.
		expect(first).toBe(second)
		expect(attached.binding.coordinator.engineeringRevisionValue()).toBe(revisionBefore)
		expect(JSON.stringify(attached.binding.coordinator.model())).toBe(modelBefore)

		// And it cannot invoke a model: the renderer has no model API at all.
		const source = readFileSync(fileURLToPath(new URL("../task-work-ledger/request-instruction.ts", import.meta.url)), "utf8")
		expect(source).not.toMatch(/@cline\/llms|@cline\/core|createModel|generateText|streamText/)
	})

	it("leaves TWL-DISABLED behaviour unchanged", async () => {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: "SESSION-TWL-DISABLED",
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(taskWorkLedgerActiveObjectiveInstruction("SESSION-TWL-DISABLED")).toBeNull()
		expect(buildTWLInjectedMessages("SESSION-TWL-DISABLED", [], 3_000)).toEqual([])
	})
})
