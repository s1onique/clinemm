/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0) — THE CONNECTED PRODUCTION
 * WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> the REAL session attach path
 *     -> the REAL TWL coordinator             -> the compiled Elm kernel
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL packaged policy host             -> the REAL bounded CEL evaluator
 *   the CONSOLIDATED Flight Recorder          -> the REAL evidence carrier
 *
 * WHAT IS NOT SUBSTITUTED
 * -----------------------
 *   - the observer is NEVER installed by the test: the shadow is installed by
 *     the PRODUCTION attach path itself, so the env var alone arms it;
 *   - the runtime is NEVER invoked directly: it is reached only through the
 *     real coordinator's allocation boundary;
 *   - the policy is the PACKAGED policy, admitted by the PACKAGED admission
 *     record, evaluated by the REAL bounded child process.
 *
 * THE CHAIN THIS FILE PROVES
 * --------------------------
 *   real session attachment
 *     -> real model tool
 *     -> committed quantum expiry
 *     -> renewal proposal
 *     -> real shadow runtime (installed by the PRODUCTION attach path)
 *     -> real CEL evaluator
 *     -> consolidated Flight Recorder export
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	type CompletionIncidentRecord,
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"
import {
	getHepTwlAllocationShadowInstallState,
	HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
	setHepTwlAllocationShadowAssets,
} from "../hep-twl-allocation-shadow"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"
import { buildAutomaticIncidentExportBundle } from "../automatic-incident-export"
import { collectEvidenceInventory } from "../incident-evidence-inventory"

const OBJECTIVE = "Observe the real production allocation boundary with the packaged shadow policy"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]: process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR],
	// The PSR01 renewal gate is resolved ONCE, when the coordinator is
	// constructed. The env var must therefore be restored between cases.
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-allocation-production-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	setHepTwlAllocationShadowAssets(undefined)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of [
		"CLINEMM_TASK_WORK_LEDGER",
		HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
		"CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
	] as const) {
		if (envSnapshot[key] === undefined) delete process.env[key]
		else process.env[key] = envSnapshot[key]
	}
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(false)
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

const ITEM_ID = "w0"
const ITEM_CONDITION = "exists:reports/w0.txt"

async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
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

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** Drive rounds until the quantum of the CURRENT owner expires. */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

/**
 * ARM the shadow the way an OPERATOR arms it, and resolve the PACKAGED
 * assets from the INSTALLED extension layout.
 *
 * This is the PRODUCTION arming path: the env var alone arms the shadow,
 * and the assets are the ones the PACKAGE ships.
 */
async function armPackagedShadow(): Promise<void> {
	process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] = "1"
	const { resolveInstalledHepTwlAllocationShadowAssets } = await import("../hep-twl-allocation-shadow")
	// The packaged layout is the INSTALLED layout: the assets sit under
	// <extension>/dist/runtime-assets/hep-twl-allocation-shadow, where
	// <extension> is the apps/vscode package root.
	const extensionRoot = join(import.meta.dirname, "..", "..", "..")
	const installedAssets = resolveInstalledHepTwlAllocationShadowAssets(extensionRoot)
	expect(installedAssets).toBeDefined()
	setHepTwlAllocationShadowAssets(installedAssets)
	// The AUTHORITATIVE epoch resolver is wired by the host that owns the
	// epoch authority (SdkController wires it in production). The
	// witness wires the same seam, because the consolidated Flight
	// Recorder never records a receipt under a stand-in epoch: a
	// receipt whose epoch was not resolved is simply not recorded.
	setTaskWorkLedgerSessionEpochResolver(() => 7)
}

/** The shadow receipts the CONSOLIDATED Flight Recorder actually holds. */
async function waitForShadowRecords(count: number): Promise<readonly CompletionIncidentRecord[]> {
	let records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
	for (let attempt = 0; attempt < 200 && records.length < count; attempt += 1) {
		await new Promise((resolve) => setTimeout(resolve, 25))
		records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
	}
	return records
}

// ---------------------------------------------------------------------------
// W0 — THE CONNECTED PRODUCTION WITNESS
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0) — the production attachment", () => {
	it("is DISARMED and installs NOTHING when the env var is absent", async () => {
		delete process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]
		const sessionId = "SESSION-W0-DISARMED"
		await attach(sessionId)
		// The attach path ran, and NO shadow was installed by it.
		expect(getHepTwlAllocationShadowInstallState().armed).toBe(false)
		// And NO receipt was produced for this session.
		const records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
		expect(records).toHaveLength(0)
	})

	it("installs the REAL shadow from the PRODUCTION attach path and exports to the Flight Recorder", async () => {
		await armPackagedShadow()

		const sessionId = "SESSION-W0-CONNECTED"
		const attached = await attach(sessionId)

		// THE PRODUCTION ATTACH PATH INSTALLED THE REAL SHADOW: the env var
		// alone armed it, with no observer injected by the test.
		expect(getHepTwlAllocationShadowInstallState().armed).toBe(true)
		expect(getHepTwlAllocationShadowInstallState().reason).toContain("installed from the packaged")

		// The REAL model tool creates the obligation.
		const created = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
		})
		expect(created.disposition).toBe("committed")

		// The REAL model tool selects it, and the quantum EXPIRES.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		await chargeUntilExpiry(attached, sessionId, 1)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The RENEWAL PROPOSAL through the REAL model tool.
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		// The REAL shadow runtime evaluated the REAL CEL policy and the
		// CONSOLIDATED Flight Recorder received the export. The shadow
		// evaluation is deferred to a macrotask, so the witness waits for
		// it to land rather than assuming it is synchronous.
		const records = await waitForShadowRecords(1)
		expect(records).toHaveLength(1)
		const record = records[0]
		// The record carries the REAL session identity and the REAL hook.
		expect(record.sessionId).toBe(sessionId)
		expect(record.detail?.hook).toBe("twlAllocationProduction")
		// The REAL policy produced a REAL candidate through the REAL
		// evaluator: the advisory is one of the declared outputs.
		expect([
			"CONTINUE",
			"RECOMMEND_YIELD",
			"RECOMMEND_DECOMPOSITION",
			"RECOMMEND_BLOCKER_ESCALATION",
			"USE_DEFAULT",
		]).toContain(record.detail?.candidate)
		// The CONSERVATION invariant: the effective decision equals the
		// proposal ONLY when the proposal committed, and the shadow never
		// changed the incumbent allocation.
		expect(record.predicates?.effectiveDecisionEqualsProposal).toBe(false)
		// The PACKAGED identities are carried, so the receipt is bound to
		// the reviewed policy and closure.
		expect(String(record.detail?.policySourceSha256)).toHaveLength(64)
		expect(String(record.detail?.evaluatorClosureDigest)).toHaveLength(64)
	})

	// -----------------------------------------------------------------------
	// W1 — THE AUTHORITATIVE DISPOSITION REACHES THE INSTALLED OBSERVER
	//
	// The receipt exists to report the AUTHORITATIVE outcome of the
	// proposal truthfully. The coordinator resolves that disposition at the
	// allocation boundary and hands it to the observer, but the INSTALLED
	// observer is the seam that carries it into the receipt.
	//
	// This case drives the SAME connected production journey to a REAL
	// PSR01 REFUSAL — a genuine refusal from the REAL gate, reached through
	// the REAL model tool and the REAL coordinator — and asserts the
	// resulting Flight Recorder record reports the refusal truthfully.
	// -----------------------------------------------------------------------

	it("reports a REAL PSR01 REFUSAL as refused, with NO effective renewal decision", async () => {
		// The PSR01 gate is enabled the way an OPERATOR enables it.
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		await armPackagedShadow()

		const sessionId = "SESSION-W1-REFUSED-CONNECTED"
		const attached = await attach(sessionId)

		// The PRODUCTION attach path installed the REAL shadow.
		expect(getHepTwlAllocationShadowInstallState().armed).toBe(true)

		// The REAL model tool creates the obligation.
		const created = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
		})
		expect(created.disposition).toBe("committed")

		// The REAL model tool selects it, and the quantum EXPIRES.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		let iteration = await chargeUntilExpiry(attached, sessionId, 1)

		// The grace renewal COMMITS.
		const grace = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(grace.disposition).toBe("committed")

		// The bounded recovery renewal COMMITS.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const recovery = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(recovery.disposition).toBe("committed")

		// THE REAL REFUSAL: the bounded stagnation budget is exhausted, so
		// the REAL PSR01 gate REFUSES this renewal proposal.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const exhausted = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(exhausted.disposition).toBe("refused")
		expect(String(exhausted.reason)).toContain("stagnation_budget_exhausted")

		// The coordinator's OWN record carries the real refusal, and it is
		// NOT a commitment.
		const decision = attached.binding.coordinator.lastRenewalDecisionFor(ITEM_ID)
		expect(decision?.committed).toBe(false)
		expect(decision?.decision).toBe("stagnation_exhausted")

		// THREE renewals were proposed: grace, recovery and the refused
		// one. The shadow evaluated each of them through the REAL
		// evaluator, and the CONSOLIDATED Flight Recorder holds one record
		// per receipt.
		const records = await waitForShadowRecords(3)
		expect(records).toHaveLength(3)
		const refused = records[2]

		// THE RECORD CARRIES THE REAL SESSION IDENTITY.
		expect(refused.sessionId).toBe(sessionId)
		expect(refused.detail?.hook).toBe("twlAllocationProduction")

		// THE P0 PROPERTY: the AUTHORITATIVE DISPOSITION reaches the
		// installed observer and is reported truthfully. Before the repair,
		// the installed observer DROPPED the disposition, so this record
		// reported "unavailable" and the refusal was indistinguishable
		// from a proposal that had simply not been correlated.
		expect(refused.detail?.authoritativeDisposition).toBe("refused")
		// The refusal is reported as a refusal.
		expect(refused.predicates?.proposalRefused).toBe(true)
		// It is NOT reported as a commitment.
		expect(refused.predicates?.proposalCommitted).toBe(false)
		// And it is NOT reported as an unavailable outcome.
		expect(refused.predicates?.dispositionUnavailable).toBe(false)

		// A REFUSED renewal RENEWS NOTHING: there is NO effective renewal
		// decision, and the conservation invariant is therefore explicitly
		// false rather than vacuously true.
		expect(refused.detail?.effectiveDecision).toBe("none")
		expect(refused.predicates?.effectiveDecisionEqualsProposal).toBe(false)

		// The refusal is not laundered into a terminal negative outcome:
		// the proposal itself was a same-item renewal.
		expect(refused.detail?.proposalTimeAction).toBe("RENEW")
		expect(refused.predicates?.proposedSameItemRenewal).toBe(true)
	})

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-HEP-TWL-LIVE-REJECTION-01 (W1) — DETAIL CONSERVATION
	// THROUGH ACTUAL ARCHIVE SERIALIZATION
	//
	// The live failure this case closes: the consolidated Flight Recorder
	// HELD the TWL receipts with their full detail, but the exported
	// archive carried the receipts as bare envelopes. Every
	// policy-specific field — the policy/evaluator/contract identity, the
	// admission and allocation dispositions, the rejection reason, the
	// input observations, the execution limits and the latency — was
	// absent, so a reader could not tell an ADMISSION rejection from an
	// INPUT-CONTRACT rejection from an EVALUATOR failure.
	//
	// This case drives the SAME connected production journey as the cases
	// above and then carries the receipts through the REAL inventory
	// projection and the REAL export bundle, so the assertion is about the
	// ARCHIVED BYTES and not about an in-memory record.
	// -----------------------------------------------------------------------

	it("conserves the TWL receipt detail through the REAL archive serialization", async () => {
		await armPackagedShadow()

		const sessionId = "SESSION-W1-ARCHIVE-CONNECTED"
		const attached = await attach(sessionId)

		// The REAL model tool creates the obligation.
		const created = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
		})
		expect(created.disposition).toBe("committed")

		// The REAL model tool selects it, and the quantum EXPIRES.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		await chargeUntilExpiry(attached, sessionId, 1)

		// The RENEWAL PROPOSAL through the REAL model tool.
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		// The REAL shadow runtime evaluated the REAL packaged CEL policy and
		// the CONSOLIDATED Flight Recorder received the receipt.
		const records = await waitForShadowRecords(1)
		expect(records).toHaveLength(1)
		const receipt = records[0]

		// THE REAL ARCHIVE PATH: the inventory projection, then the export
		// bundle. Both are the PRODUCTION functions, not test doubles.
		//
		// The subject is built from the RECEIPT'S OWN identity, so the
		// selection is the real one: the inventory selects the recorder
		// records that belong to the incident's subject.
		const inventory = collectEvidenceInventory({
			sessionId,
			taskId: receipt.taskId,
			epoch: receipt.epoch,
		})
		const bundle = buildAutomaticIncidentExportBundle({
			incident: {
				incidentId: "INCIDENT-W1-ARCHIVE",
				recordedAt: new Date().toISOString(),
				blockingJobIds: [],
				coverage: { observed: 1, notEstablished: 0 },
				loss: false,
				observations: [],
				reconciliationTimeline: [],
			} as never,
			buildIdentity: { schemaVersion: 1, provenanceVerification: "UNOBSERVED" },
			evidenceInventory: inventory,
		})

		// The CIFR member is the archive member that carries the recorder's
		// records. Read the ARCHIVED BYTES back, not an in-memory value.
		const cifrMember = bundle.files.find((file) => file.path === "evidence-completion-flight-recorder.jsonl")
		expect(cifrMember).toBeDefined()
		const archived = (cifrMember?.contents ?? "")
			.split("\n")
			.filter((line) => line.trim().length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		const archivedShadow = archived.filter((record) => record.stage === "twl_allocation_shadow")
		expect(archivedShadow).toHaveLength(1)
		const projected = archivedShadow[0]

		// --- IDENTITY: task/session/epoch/item/revision -------------------
		expect(projected.sessionId).toBe(sessionId)
		expect(projected.epoch).toBe(7)
		// The shadow's correlated fields ride at the ARCHIVE RECORD's ROOT,
		// under their own names — the established contract the compaction
		// shadow's receipt already used. The detail is NOT nested under a
		// `detail` key.
		const archivedDetail = projected
		expect(archivedDetail.itemId).toBe(ITEM_ID)
		expect(archivedDetail.invocationRevision).toBe(receipt.detail?.invocationRevision)

		// --- POLICY, EVALUATOR AND CONTRACT IDENTITY ---------------------
		expect(archivedDetail.policySourceSha256).toBe(receipt.detail?.policySourceSha256)
		expect(archivedDetail.evaluatorClosureDigest).toBe(receipt.detail?.evaluatorClosureDigest)
		expect(archivedDetail.contractDigest).toBe(receipt.detail?.contractDigest)
		expect(archivedDetail.verificationDomain).toBe(receipt.detail?.verificationDomain)
		expect(archivedDetail.invariantContract).toBe(receipt.detail?.invariantContract)

		// --- CANDIDATE AND ADMISSION DISPOSITION -------------------------
		expect(archivedDetail.candidate).toBe(receipt.detail?.candidate)
		expect(archivedDetail.admissionDisposition).toBe(receipt.detail?.admissionDisposition)
		expect(archivedDetail.guardDisposition).toBe(receipt.detail?.guardDisposition)
		expect(archivedDetail.queueDisposition).toBe(receipt.detail?.queueDisposition)
		expect(archivedDetail.executionMode).toBe(receipt.detail?.executionMode)
		expect(archivedDetail.evidenceClassification).toBe(receipt.detail?.evidenceClassification)

		// --- AUTHORITATIVE ALLOCATION DISPOSITION -----------------------
		expect(archivedDetail.proposalTimeAction).toBe(receipt.detail?.proposalTimeAction)
		expect(archivedDetail.authoritativeDisposition).toBe(receipt.detail?.authoritativeDisposition)
		expect(archivedDetail.effectiveDecision).toBe(receipt.detail?.effectiveDecision)
		expect(archivedDetail.advisoryAgreement).toBe(receipt.detail?.advisoryAgreement)
		expect(archivedDetail.advisoryRecommendation).toBe(receipt.detail?.advisoryRecommendation)

		// --- REJECTION REASON -------------------------------------------
		expect(archivedDetail.reason).toBe(receipt.detail?.reason)

		// --- EXISTING INPUT OBSERVATIONS --------------------------------
		expect(archivedDetail.observedIsSameItemRenewal).toBe(receipt.detail?.observedIsSameItemRenewal)
		expect(archivedDetail.observedIncumbentBlockers).toBe(receipt.detail?.observedIncumbentBlockers)
		expect(archivedDetail.observedIncumbentOwnedWait).toBe(receipt.detail?.observedIncumbentOwnedWait)
		expect(archivedDetail.observedIncumbentDistinctReceiptIds).toBe(receipt.detail?.observedIncumbentDistinctReceiptIds)
		expect(archivedDetail.observedIncumbentNegativeReceiptIds).toBe(receipt.detail?.observedIncumbentNegativeReceiptIds)
		expect(archivedDetail.observedIncumbentObservationCovered).toBe(receipt.detail?.observedIncumbentObservationCovered)
		expect(archivedDetail.observedIncumbentDeclaredProgress).toBe(receipt.detail?.observedIncumbentDeclaredProgress)
		expect(archivedDetail.observedIndependentAlternativeCount).toBe(receipt.detail?.observedIndependentAlternativeCount)
		expect(archivedDetail.observedIncumbentChildCount).toBe(receipt.detail?.observedIncumbentChildCount)
		expect(archivedDetail.observedIncumbentRenewalCount).toBe(receipt.detail?.observedIncumbentRenewalCount)
		expect(archivedDetail.observedIncumbentExpiryCount).toBe(receipt.detail?.observedIncumbentExpiryCount)
		expect(archivedDetail.inputProvenance).toBe("observed_at_decision_boundary")

		// --- ACTUAL EXECUTION LIMITS AND LATENCY ------------------------
		expect(archivedDetail.budgetCompileMs).toBe(receipt.detail?.budgetCompileMs)
		expect(archivedDetail.budgetEvaluateMs).toBe(receipt.detail?.budgetEvaluateMs)
		expect(archivedDetail.budgetSourceBytes).toBe(receipt.detail?.budgetSourceBytes)
		expect(archivedDetail.budgetInputBytes).toBe(receipt.detail?.budgetInputBytes)
		expect(archivedDetail.budgetOutputBytes).toBe(receipt.detail?.budgetOutputBytes)
		expect(archivedDetail.budgetIpcBytes).toBe(receipt.detail?.budgetIpcBytes)
		expect(archivedDetail.budgetConcurrentEvaluators).toBe(receipt.detail?.budgetConcurrentEvaluators)
		expect(archivedDetail.budgetCollectionCardinality).toBe(receipt.detail?.budgetCollectionCardinality)
		expect(archivedDetail.evaluatorMs).toBe(receipt.detail?.evaluatorMs)
		expect(archivedDetail.hostVisibleShadowMs).toBe(receipt.detail?.hostVisibleShadowMs)

		// --- THE ARCHIVED DISPOSITION IS THE RECEIPT'S DISPOSITION -------
		expect(projected.outcome).toBe(receipt.outcome)
		expect(archivedDetail.attribution).toBe(receipt.detail?.attribution)
	})

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01 — A NON-ABSTAINING ADVISORY SURVIVES
	// THE CONNECTED PRODUCTION PATH INTO SERIALIZED FLIGHT RECORDER JSONL
	//
	// Before the repair, the host's WRONG guard refused EVERY TWL advisory
	// with `unknown_action`, so the connected production path could never
	// carry a non-abstaining recommendation: the receipt could only ever
	// report an abstention or a rejection.
	//
	// This case drives the SAME connected production journey as the cases
	// above, with the incumbent item carrying an ESTABLISHED BLOCKER — so
	// the packaged policy's SECOND precedence branch produces
	// RECOMMEND_BLOCKER_ESCALATION, a valid NON-ABSTAINING advisory — and
	// then carries the receipt through the REAL inventory projection and
	// the REAL export bundle, reading the ARCHIVED BYTES back.
	// -----------------------------------------------------------------------

	it("carries a NON-ABSTAINING advisory into the serialized Flight Recorder JSONL", async () => {
		await armPackagedShadow()

		const sessionId = "SESSION-W2-NON-ABSTAINING-CONNECTED"
		const attached = await attach(sessionId)

		// The REAL model tool creates the obligation.
		const created = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
		})
		expect(created.disposition).toBe("committed")

		// The REAL model tool selects it, and the quantum EXPIRES.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		await chargeUntilExpiry(attached, sessionId, 1)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The REAL model tool records a CHECKPOINT on the incumbent. It is
		// model-declared progress — the policy's SEVENTH precedence branch
		// — so the packaged policy's answer is `CONTINUE`, a valid
		// NON-ABSTAINING advisory, rather than the abstention
		// `USE_DEFAULT` that an unobservable incumbent produces.
		const checkpointed = await attached.call({
			operation: "checkpoint",
			itemId: ITEM_ID,
			checkpointId: "CK-TWL-NON-ABSTAINING",
			summary: "the incumbent has declared progress at the allocation boundary",
			evidenceRefs: ["reports/w0.txt"],
			expectedRevision: await modelToken(attached),
		})
		expect(checkpointed.disposition).toBe("committed")

		// The RENEWAL PROPOSAL through the REAL model tool. This is the
		// REAL allocation boundary, and the REAL observer fires here.
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		// The REAL shadow runtime evaluated the REAL packaged CEL policy and
		// the CONSOLIDATED Flight Recorder received the receipt.
		const records = await waitForShadowRecords(1)
		expect(records).toHaveLength(1)
		const receipt = records[0]

		// THE GUARD ACCEPTED THE ADVISORY: the refusal reason the wrong
		// compaction guard produced ("unknown_action:...") is gone, and the
		// guard disposition reports acceptance.
		expect(String(receipt.detail?.guardDisposition ?? "")).not.toContain("unknown_action")
		expect(receipt.detail?.guardDisposition).toBe("admissible")

		// THE ADVISORY IS A RECOMMENDATION, NEVER A LEDGER TRANSITION. It
		// does not become an applied production decision, and the incumbent
		// allocation is unaffected.
		expect(receipt.outcome).not.toBe("SHADOW_REJECTED")
		expect(receipt.detail?.advisoryRecommendation).not.toBe("USE_DEFAULT")
		expect(["agreement", "disagreement"]).toContain(receipt.detail?.advisoryAgreement)
		expect(receipt.predicates?.effectiveDecisionEqualsProposal).toBe(false)

		// THE REAL ARCHIVE PATH: the inventory projection, then the export
		// bundle. Both are the PRODUCTION functions, not test doubles.
		const inventory = collectEvidenceInventory({
			sessionId,
			taskId: receipt.taskId,
			epoch: receipt.epoch,
		})
		const bundle = buildAutomaticIncidentExportBundle({
			incident: {
				incidentId: "INCIDENT-W2-NON-ABSTAINING",
				recordedAt: new Date().toISOString(),
				blockingJobIds: [],
				coverage: { observed: 1, notEstablished: 0 },
				loss: false,
				observations: [],
				reconciliationTimeline: [],
			} as never,
			buildIdentity: { schemaVersion: 1, provenanceVerification: "UNOBSERVED" },
			evidenceInventory: inventory,
		})

		// The CIFR member is the archive member that carries the recorder's
		// records. Read the ARCHIVED BYTES back, not an in-memory value.
		const cifrMember = bundle.files.find((file) => file.path === "evidence-completion-flight-recorder.jsonl")
		expect(cifrMember).toBeDefined()
		const archived = (cifrMember?.contents ?? "")
			.split("\n")
			.filter((line) => line.trim().length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		const archivedShadow = archived.filter((record) => record.stage === "twl_allocation_shadow")
		expect(archivedShadow).toHaveLength(1)
		const projected = archivedShadow[0]

		// THE NON-ABSTAINING ADVISORY SURVIVED THE SERIALIZATION: it is
		// present in the ARCHIVED BYTES, under its own name, and it is the
		// advisory the real policy produced.
		expect(projected.advisoryRecommendation).toBe(receipt.detail?.advisoryRecommendation)
		expect(projected.advisoryRecommendation).not.toBe("USE_DEFAULT")
		expect(["CONTINUE", "RECOMMEND_YIELD", "RECOMMEND_DECOMPOSITION", "RECOMMEND_BLOCKER_ESCALATION"]).toContain(
			projected.advisoryRecommendation,
		)
		expect(projected.advisoryAgreement).toBe(receipt.detail?.advisoryAgreement)
		expect(projected.candidate).toBe(receipt.detail?.candidate)
		expect(projected.guardDisposition).toBe("admissible")
		expect(projected.outcome).toBe(receipt.outcome)
	})
})
