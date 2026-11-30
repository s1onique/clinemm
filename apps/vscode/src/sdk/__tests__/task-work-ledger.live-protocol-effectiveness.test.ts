/**
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01 — W1 / W2 / W3 / W4.
 *
 * REGRESSION WITNESS FOR THE DEMONSTRATED LIVE PROTOCOL-INEFFECTIVENESS.
 *
 * Every failure reproduced here was observed in the frozen live trace
 * (`1796049719416_4jl1g`, ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01):
 *
 *   W1  four `stale_proposal` refusals formed at revision 5..8 while the
 *       engineering revision was 2, because `inspect` exposed two competing
 *       revision identities and the schema pointed at the wrong one;
 *   W1  `expectedRevision is required for mutation proposals` on a `select`
 *       whose per-operation arguments were not discoverable;
 *   W2  `attestation_evidence_unresolved:root` for evidence the model named as
 *       prose ("git rev-parse HEAD = 42de65…; git status empty"), with no
 *       accepted-form guidance and no named unresolved references;
 *   W3  mandatory root outstanding, `activeItemId === null`, zero charged
 *       rounds — execution outside the ledger's accounting;
 *   W4  twenty complete copies of the objective in the extracted tool trace.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  <-- production identity boundary
 *     -> SidecarTWLSnapshotStore             <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator        <-- real commit engine
 *           -> compiled Elm kernel           <-- sole transition authority
 *   createTaskWorkLedgerTool()               <-- the real model surface
 *   feedTaskWorkLedgerRuntimeRound()         <-- the real round accounting seam
 *
 * The ONLY replaced boundary is model transport: this file plays the model and
 * receives nothing but ordinary tool results. No privileged knowledge of any
 * revision identity or evidence reference is injected.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION_A = "SESSION-TWL-LIVE-EFFECTIVENESS-A"
const SESSION_B = "SESSION-TWL-LIVE-EFFECTIVENESS-B"
const OBJECTIVE = "Audit the parser contract read-only and report what is actually true"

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
	root = mkdtempSync(join(tmpdir(), "twl-live-effectiveness-"))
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
	disposeTaskWorkLedgerBinding(SESSION_A)
	disposeTaskWorkLedgerBinding(SESSION_B)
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
	/** Invoke the real model surface and return the model-visible result. */
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, objective = OBJECTIVE): Promise<Attached> {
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
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

/** The only token the model may send: whatever the last result called `revision`. */
function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function projectionOf(result: Record<string, unknown>): Record<string, unknown> {
	const projection = result.projection
	if (projection === null || typeof projection !== "object") throw new Error("result carries no projection")
	return projection as Record<string, unknown>
}

/** Deterministic scripted model: the ONLY replaced boundary in this file. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: () => unknown) {
	return (): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(text: string): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

describe("W1 — one unambiguous model-facing mutation token", () => {
	it("round accounting advances the durable revision without invalidating the token", async () => {
		const { binding, call } = await attach(SESSION_A)

		const first = await call({ operation: "inspect" })
		const startToken = token(first)
		// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W1): the model-facing
		// result carries ONE revision identity. The durable counter is operator
		// metadata and is read here from the durable sidecar instead.
		expect(first.ledgerRevision).toBeUndefined()
		expect(first.engineeringRevision).toBe(startToken)
		expect(new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)?.revision).toBe(startToken)

		const selected = await call({ operation: "select", itemId: "root", expectedRevision: startToken })
		expect(selected.disposition).toBe("committed")

		// Three REAL rounds are charged through the production accounting seam.
		for (const round of [1, 2, 3]) {
			const disposition = await feedTaskWorkLedgerRuntimeRound(SESSION_A, round)
			expect(disposition?.charged).toBe(true)
			expect(disposition?.quantumAdvanced).toBe(true)
		}

		const afterRounds = await call({ operation: "inspect" })
		// The durable counter moved; the mutation token did NOT.
		expect(new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)?.revision as number).toBeGreaterThan(startToken)
		expect(afterRounds.ledgerRevision).toBeUndefined()
		expect(token(afterRounds)).toBe(selected.revision)

		// A proposal formed after the rounds — using the token the model was
		// given — is NOT stale by construction.
		const checkpoint = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-live-effectiveness-1",
			summary: "read the parser contract and recorded the observed rounding rule",
			expectedRevision: token(afterRounds),
		})
		expect(checkpoint.disposition).toBe("committed")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(3)
	})

	it("a genuinely stale proposal is still refused and never silently rebased", async () => {
		const { call } = await attach(SESSION_A)
		const startToken = token(await call({ operation: "inspect" }))

		const committed = await call({ operation: "select", itemId: "root", expectedRevision: startToken })
		expect(committed.disposition).toBe("committed")
		const currentToken = token(committed)
		expect(currentToken).not.toBe(startToken)

		// Formed against the PREVIOUS engineering state.
		const stale = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-stale",
			summary: "a checkpoint formed before the selection committed",
			expectedRevision: startToken,
		})
		expect(stale.disposition).toBe("stale_proposal")
		expect(stale.revision).toBe(currentToken)
		// ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W3): the
		// refusal instructs INSPECTION AND RECONSIDERATION, never an unconditional
		// resubmission of the same payload against superseded state.
		expect(String(stale.nextStep)).toMatch(/inspect/i)
		expect(String(stale.nextStep)).toMatch(/reconsider/i)
		expect(String(stale.nextStep)).not.toMatch(/re-issue the same proposal/i)
		expect(String(stale.nextStep)).not.toContain(`expectedRevision: ${currentToken}`)

		// The refusal never substitutes the current revision for the stale
		// proposal: the durable state after the refusal is byte-identical to the
		// durable state the refusal reported, and the token did not move.
		const durableAfterRefusal = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)
		const rebuilt = await call({ operation: "inspect" })
		expect(rebuilt.revision).toBe(stale.revision)
		expect(new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)?.revision).toBe(durableAfterRefusal?.revision)
		expect(rebuilt.ledgerRevision).toBeUndefined()
	})

	it("another session's token cannot mutate this session's ledger", async () => {
		const a = await attach(SESSION_A)
		const b = await attach(SESSION_B)
		const aToken = token(await a.call({ operation: "inspect" }))
		const bToken = token(await b.call({ operation: "inspect" }))
		expect(aToken).toBe(bToken)
		expect(await a.call({ operation: "select", itemId: "root", expectedRevision: aToken })).toMatchObject({
			disposition: "committed",
		})
		// B still needs its own token, and A's advanced token is not valid there.
		const cross = await b.call({ operation: "select", itemId: "root", expectedRevision: aToken + 1 })
		expect(cross.disposition).toBe("stale_proposal")
		expect(b.binding.coordinator.model().activeItemId).toBeNull()
		expect(a.binding.coordinator.model().activeItemId).toBe("root")
	})

	it("operation-specific arguments are visible in the provider-facing schema", async () => {
		const { binding } = await attach(SESSION_A)
		const tool = createTaskWorkLedgerTool(binding)
		const description = String(tool.description ?? "")
		// The two live missing-argument failures were `checkpointId` and
		// `expectedRevision`: both must be discoverable before the call.
		expect(description).toContain("checkpoint: itemId, checkpointId, summary")
		expect(description).toContain("Every operation EXCEPT inspect also requires expectedRevision")
		const properties = (tool.inputSchema as { properties: Record<string, { description?: string }> }).properties
		expect(properties.expectedRevision.description).toContain("send back the `revision` value")
		expect(properties.evidenceRefs.description).toContain("workspace-relative")
	})

	describe("W2 — evidence references an ordinary read-only audit can actually obtain", () => {
		const DOCS_NAME = "parser-contract.md"
		const docsPath = () => join(workspace, DOCS_NAME)
		const DOCS_SOURCE = "# Parser contract\n\nMinor units require exactly two decimal places.\n"

		it("a workspace-relative path from a real read tool resolves and the attestation commits", async () => {
			writeFileSync(docsPath(), DOCS_SOURCE, "utf8")
			// The read-only acquisition step: what a file tool would have shown.
			expect(readFileSync(docsPath(), "utf8")).toContain("exactly two decimal places")

			const { binding, call } = await attach(SESSION_A)
			const request = await call({
				operation: "request_verification",
				itemId: "root",
				expectedRevision: token(await call({ operation: "inspect" })),
			})
			expect(request.disposition).toBe("committed")

			const attested = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "The parser contract document states that minor units require exactly two decimal places.",
				evidenceRefs: [DOCS_NAME, `${DOCS_NAME}#L3-L3`],
				expectedRevision: token(request),
			})
			expect(attested.disposition).toBe("committed")
			expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).toBe("attested")
		})

		it("prose is refused, names the unusable references, and explains the recovery path", async () => {
			writeFileSync(docsPath(), DOCS_SOURCE, "utf8")
			const { binding, call } = await attach(SESSION_A)
			const request = await call({
				operation: "request_verification",
				itemId: "root",
				expectedRevision: token(await call({ operation: "inspect" })),
			})
			expect(request.disposition).toBe("committed")

			const prose = [
				"git rev-parse HEAD = 42de653b59708e712d694aeb9732f822b7f8fe5b; git status --porcelain empty",
				".gitlab-ci.yml L258-264 helm upgrade flags",
			]
			const refused = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "Repository identity and CI flags observed.",
				evidenceRefs: prose,
				expectedRevision: token(request),
			})
			expect(refused.ok).toBe(false)
			expect(refused.reason).toBe("attestation_evidence_unresolved:root")
			expect(refused.unresolvedEvidenceRefs).toEqual(prose)
			expect(Array.isArray(refused.evidenceRefFormats)).toBe(true)
			expect(String(refused.nextStep)).toContain("prose descriptions are not evidence")
			// Nothing was dispositioned by the refused proposal.
			expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
		})

		it("ONE completion intent composes the verification request, settlement and attestation", async () => {
			writeFileSync(docsPath(), DOCS_SOURCE, "utf8")
			const { binding, call } = await attach(SESSION_A)
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W3): no separate
			// `request_verification` is issued. The model states completion once and
			// the HOST composes the existing request + settlement so the kernel's
			// own precondition (`awaiting_verification`) is satisfied by the same
			// transitions the explicit path uses.
			const completed = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "The parser contract document states that minor units require exactly two decimal places.",
				evidenceRefs: [DOCS_NAME],
				expectedRevision: token(await call({ operation: "inspect" })),
			})
			expect(completed.ok).toBe(true)
			expect(completed.disposition).toBe("committed")
			// The composed internal steps are reported truthfully.
			const steps = completed.steps as Array<{ operation: string; disposition: string }>
			expect(steps.map((step) => step.operation)).toEqual(["request_verification", "attest_completion"])
			expect(steps.every((step) => step.disposition === "committed")).toBe(true)
			expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).toBe("attested")
		})

		it("a completion intent without evidence is refused before anything commits", async () => {
			writeFileSync(docsPath(), DOCS_SOURCE, "utf8")
			const { binding, call } = await attach(SESSION_A)
			const refused = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "Asserts completion with no citation at all.",
				expectedRevision: token(await call({ operation: "inspect" })),
			})
			expect(refused.ok).toBe(false)
			expect(String(refused.reason)).toBe("missing_required_argument:evidenceRefs")
			expect(refused.missingArgument).toBe("evidenceRefs")
			expect(Array.isArray(refused.requiredArguments)).toBe(true)
			expect(String(refused.nextStep)).toMatch(/evidenceRefs/)
			// Nothing was opened, settled or attested by the refusal.
			const item = binding.coordinator.model().items.find((entry) => entry.itemId === "root")
			expect(item?.state).not.toBe("attested")
			expect(item?.pendingRequestRevision).toBeNull()
		})

		it("evidence outside the authorized roots is not admissible", async () => {
			const outside = join(root, "outside-the-workspace.md")
			writeFileSync(outside, "not part of this workspace\n", "utf8")
			const { call } = await attach(SESSION_A)
			const request = await call({
				operation: "request_verification",
				itemId: "root",
				expectedRevision: token(await call({ operation: "inspect" })),
			})
			const refused = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "Cites a file outside the workspace.",
				evidenceRefs: [outside],
				expectedRevision: token(request),
			})
			expect(refused.reason).toBe("attestation_evidence_unresolved:root")
			expect(refused.unresolvedEvidenceRefs).toEqual([outside])
		})
	})
})

describe("W3 — host-owned initial scheduling closes the accounting bypass", () => {
	it("bounded grace, then host-owned scheduling charges the root", async () => {
		const { binding } = await attach(SESSION_A)
		// The live bootstrap state: mandatory root outstanding, no owner.
		expect(binding.coordinator.model().activeItemId).toBeNull()
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)

		// The bounded grace turns stay the model's: decomposition + selection
		// must never be preempted at bootstrap.
		for (const round of [1, 2, 3]) {
			const graceRound = await feedTaskWorkLedgerRuntimeRound(SESSION_A, round)
			expect(graceRound?.charged).toBe(false)
			expect(graceRound?.reason).toBe("no_active_item")
		}

		// After the bounded grace, an unowned ledger with an unstarted root is an
		// illegitimate no-active-item state: the host establishes the owner.
		const firstCharged = await feedTaskWorkLedgerRuntimeRound(SESSION_A, 4)
		expect(firstCharged?.charged).toBe(true)
		expect(firstCharged?.quantumAdvanced).toBe(true)
		expect(binding.coordinator.model().activeItemId).toBe("root")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(1)

		// The durable sidecar agrees: accounting is not in-memory only.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)
		expect(durable?.activeItemId).toBe("root")
		expect(durable?.quantum.roundsUsed).toBe(1)
	})

	it("quantum expiry is a scheduling boundary, never a resumption and never completion", async () => {
		const { binding } = await attach(SESSION_A)
		// Turns 1..3 are the bounded grace; turns 4..11 are the eight chargeable
		// rounds, so the eighth charge is the scheduling boundary.
		for (const round of [1, 2, 3]) await feedTaskWorkLedgerRuntimeRound(SESSION_A, round)
		for (const round of [4, 5, 6, 7, 8, 9, 10, 11]) {
			await feedTaskWorkLedgerRuntimeRound(SESSION_A, round)
		}
		const model = binding.coordinator.model()
		expect(model.activeItemId).toBeNull()
		expect(model.status.kind).not.toBe("terminal")
		expect(model.items.find((item) => item.itemId === "root")?.state).not.toBe("verified")

		// The host does NOT re-claim ownership after expiry: selection stays the
		// model's decision, and the next round is truthfully uncharged.
		const afterExpiry = await feedTaskWorkLedgerRuntimeRound(SESSION_A, 12)
		expect(afterExpiry?.charged).toBe(false)
		expect(afterExpiry?.reason).toBe("no_active_item")
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})

	it("a terminal ledger is never re-opened by scheduling", async () => {
		const { binding } = await attach(SESSION_A)
		expect((await binding.coordinator.cancel("cannot audit further under the effective policy")).kind).toBe("committed")
		expect(binding.coordinator.model().status.kind).toBe("terminal")
		// Past the bounded grace, so the terminal guard is what refuses.
		const disposition = await feedTaskWorkLedgerRuntimeRound(SESSION_A, 4)
		expect(disposition?.charged).toBe(false)
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})

	it("a model that checkpoints the unowned root ends the grace, not the accounting", async () => {
		const { binding, call } = await attach(SESSION_A)
		// The live shape: the model worked the ROOT through checkpoints while no
		// item was active, so rounds went unaccounted.
		const checkpoint = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-unowned-root",
			summary: "recorded the read-only findings against the root obligation",
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(checkpoint.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBeNull()

		const charged = await feedTaskWorkLedgerRuntimeRound(SESSION_A, 2)
		expect(charged?.charged).toBe(true)
		expect(binding.coordinator.model().activeItemId).toBe("root")
	})
})

describe("W4 — bounded model-facing projection", () => {
	it("the routine result carries an objective excerpt while the durable objective stays complete", async () => {
		const longObjective = `${OBJECTIVE}\n${"Bounded context that must not be re-sent on every call.\n".repeat(200).trimEnd()}`
		const { binding, call } = await attach(SESSION_A, longObjective)

		const inspected = await call({ operation: "inspect" })
		const projection = projectionOf(inspected)
		const excerpt = String(projection.activeObjective)
		expect(excerpt.length).toBeLessThanOrEqual(320)
		expect(projection.activeObjectiveChars).toBe(String(binding.projection().activeObjective).length)
		expect(projection.activeObjectiveTruncated).toBe(true)
		// Engineering facts survive the bound.
		expect(projection.outstandingCount).toBeGreaterThan(0)
		expect(projection.mandatoryOutstandingCount).toBeGreaterThan(0)
		expect(Array.isArray(projection.mandatoryOutstanding)).toBe(true)
		expect(projection.completionPolicy).toBe("semantic_attestation_authorized")

		// The complete durable objective remains intact and retrievable.
		expect(binding.projection().activeObjective).toBe(longObjective)
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)
		expect(durable?.parent?.objective).toBe(longObjective)

		// A routine mutation result is bounded the same way.
		const selected = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(String(projectionOf(selected).activeObjective).length).toBeLessThanOrEqual(320)
		expect(selected.disposition).toBe("committed")
	})
})

// ---------------------------------------------------------------------------
// W5 — CONNECTED BEHAVIORAL WITNESS (SYNTHETIC_REAL / REAL_PRODUCTION_SEAM)
// ---------------------------------------------------------------------------

describe("W5 — one connected read-only engineering task", () => {
	const NOTES = "audit-notes.md"
	const NOTES_PATH = () => join(workspace, NOTES)
	const NOTES_SOURCE = "# Read-only audit\n\nOnly two findings survive falsification.\n"
	const READ_TOOL = "read_only_file"

	it("initializes, acquires evidence, crosses two quantum boundaries, attests and completes", async () => {
		writeFileSync(NOTES_PATH(), NOTES_SOURCE, "utf8")

		const { AgentRuntime } = await import("@cline/agents")
		const { createTool } = await import("@cline/shared")
		const { subscribeCanonicalRuntimeEventsToShadow } = await import("../canonical-event-subscription")
		const { consumeTaskWorkLedgerSchedulingNotice, taskWorkLedgerCompletionGate } = await import(
			"../task-work-ledger/session-host"
		)

		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_A,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("witness requires an attached TWL binding")

		// A genuinely READ-ONLY tool: the model obtains the artifact content from
		// the filesystem and never writes anything.
		const readTool = createTool({
			name: READ_TOOL,
			description: "Read a file from the workspace (read only).",
			inputSchema: {
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			execute: async (input: unknown) => {
				const path = (input as { path?: string }).path ?? ""
				return [{ path, content: readFileSync(join(workspace, path), "utf8") }]
			},
		})

		const twlTool = createTaskWorkLedgerTool(binding)
		// The model mirrors ONLY the token it is given; no privileged knowledge.
		const mirror = { value: 1 }
		const results: Array<Record<string, unknown>> = []
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const original = (twlTool as any).execute.bind(twlTool)
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(twlTool as any).execute = async (input: unknown) => {
			const output = await original(input)
			const text = JSON.stringify(output)
			const result = (JSON.parse(text) as Array<Record<string, unknown>>)[0]
			results.push(result)
			if (typeof result.revision === "number") mirror.value = result.revision
			return output
		}

		const twl = (id: string, payload: () => Record<string, unknown>) => toolCallStep(id, "task_work_ledger", payload)
		const inspect = (id: string) => twl(id, () => ({ operation: "inspect" }))
		const steps = [
			// 1. Inspect: the model learns the token and the outstanding obligation.
			inspect("i0"),
			// 2. Real read-only evidence acquisition.
			toolCallStep("r1", READ_TOOL, () => ({ path: NOTES })),
			// 3. Checkpoint citing the path the read tool actually showed.
			twl("c1", () => ({
				operation: "checkpoint",
				itemId: "root",
				checkpointId: "cp-read-only-audit",
				summary: "read audit-notes.md; two findings survive falsification",
				evidenceRefs: [NOTES],
				expectedRevision: mirror.value,
			})),
			// 4-11. The first quantum: charged by the host from turn 4.
			...Array.from({ length: 8 }, (_, index) => inspect(`q1-${index}`)),
			// 12. Re-selection after the first expiry (the model, not the host).
			twl("s1", () => ({ operation: "select", itemId: "root", expectedRevision: mirror.value })),
			// 13-20. The second quantum boundary.
			...Array.from({ length: 8 }, (_, index) => inspect(`q2-${index}`)),
			// 21-22. Valid semantic completion with the evidence the model acquired.
			twl("v1", () => ({ operation: "request_verification", itemId: "root", expectedRevision: mirror.value })),
			twl("a1", () => ({
				operation: "attest_completion",
				itemId: "root",
				account: "audit-notes.md records that only two findings survive falsification; the audit wrote nothing.",
				evidenceRefs: [NOTES],
				expectedRevision: mirror.value,
			})),
			finishStep("the read-only audit is complete"),
		]

		const notices: string[] = []
		// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
		const runtime = new (AgentRuntime as any)({
			model: new ScriptedModel(steps),
			tools: [twlTool, readTool],
			sessionId: SESSION_A,
			maxIterations: 40,
			completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
			hooks: {
				beforeModel: async (context: { snapshot: { sessionId?: string }; request: { messages: unknown[] } }) => {
					const notice = await consumeTaskWorkLedgerSchedulingNotice(context.snapshot.sessionId)
					if (!notice) return undefined
					notices.push(notice)
					return {
						messages: [
							...context.request.messages,
							{
								id: `twl-notice-${notices.length}`,
								role: "user",
								content: [{ type: "text", text: notice }],
								createdAt: Date.now(),
								metadata: { userRunSpan: 0, taskWorkLedgerScheduling: true },
							},
						],
					}
				},
			},
		})
		// The production round subscription (turn-started -> round charge).
		const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
			{
				subscribeRuntimeEvents: (listener: (sessionId: string, event: never) => void) =>
					// biome-ignore lint/suspicious/noExplicitAny: the runtime's own emitter
					(runtime as any).subscribe((event: never) => listener(SESSION_A, event)),
			},
			{ observeCanonicalRuntimeEvent: () => undefined } as unknown as Parameters<
				typeof subscribeCanonicalRuntimeEventsToShadow
			>[1],
			SESSION_A,
		)

		let result: { status: string }
		try {
			// biome-ignore lint/suspicious/noExplicitAny: run() is the public entry point
			result = await (runtime as any).run(OBJECTIVE)
		} finally {
			unsubscribe()
		}

		const ledger = binding.coordinator.model()
		const root = ledger.items.find((item) => item.itemId === "root")
		// The checkpoint and the attestation both cite a path the read tool showed.
		expect(results[1].disposition).toBe("committed")
		expect(results[results.length - 1].disposition).toBe("committed")
		expect(root?.state).toBe("attested")
		// TWO complete quanta were charged to the root obligation.
		expect(root?.chargedRoundIds.length).toBe(16)
		expect(new Set(root?.chargedRoundIds).size).toBe(16)
		// The boundaries were presented to the model as scheduling, not completion.
		expect(notices.some((notice) => notice.includes('quantum for "root" expired'))).toBe(true)
		expect(root?.state).not.toBe("verified")
		// The runtime's own completion decision followed the ledger's authority.
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		expect(result.status).toBe("completed")
		// Nothing was written by the audit itself: the notes file is unchanged.
		expect(readFileSync(NOTES_PATH(), "utf8")).toBe(NOTES_SOURCE)
	}, 60_000)
})
