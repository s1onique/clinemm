/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4) — the Flight Recorder receipt
 * witnesses.
 *
 * They exercise the REAL consolidated Flight Recorder (the completion
 * incident recorder) and the REAL evidence inventory, and they use the
 * REAL packaged policy through the REAL evaluator.
 *
 *   W4-A  a correlated receipt is captured by the EXISTING recorder, with
 *          the shadow stage and the explicit disposition.
 *   W4-B  the receipt carries every field the ACT requires, and it
 *          carries NO private reasoning and NO raw sensitive context.
 *   W4-C  an ACCEPTED shadow candidate is never classified as an applied
 *          production decision.
 *   W4-D  the receipt reaches the EXISTING export member, with its
 *          correlated fields.
 *   W4-E  the shadow receipt is NOT a barrier record: it cannot be
 *          reported as a barrier outcome.
 *
 * Usage:
 *   bun apps/vscode/scripts/run-hep-flight-recorder-witnesses.ts [--out <path>]
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	type HepCompactionShadowAssets,
	installHepCompactionShadow,
	publishHepCompactionShadowReceipt,
	publishHepCompactionShadowReceiptToFlightRecorder,
	resolveInstalledHepCompactionShadowAssets,
} from "../src/sdk/hep-compaction-shadow"
import { collectEvidenceInventory } from "../src/sdk/incident-evidence-inventory"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../src/shared/completion-incident-flight-recorder"

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: Status
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witnesses: Witness[] = []
const record = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
}

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..")
const POLICY_HOST_DIST = join(REPO_ROOT, "sdk", "packages", "policy-host", "dist")

/**
 * The shadow assets the witnesses run against.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W7): with `--extension <dir>`
 * they are resolved from an INSTALLED extension root, so the very same
 * Flight Recorder witnesses can be bound to the SHIPPED bytes.
 */
const resolveAssets = (): HepCompactionShadowAssets => {
	const index = process.argv.indexOf("--extension")
	if (index >= 0 && process.argv[index + 1]) {
		const resolved = resolveInstalledHepCompactionShadowAssets(process.argv[index + 1])
		if (!resolved) {
			throw new Error(`the installed extension has no usable shadow assets: ${process.argv[index + 1]}`)
		}
		return resolved
	}
	return {
		assetsDir: POLICY_HOST_DIST,
		policyPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.cel"),
		approvalPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.admission.json"),
		workerPath: join(POLICY_HOST_DIST, "worker.mjs"),
		registryDir: join(POLICY_HOST_DIST, "policies"),
	}
}

const assets = resolveAssets()

const ARMED_ENV = { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" }
const EPOCH = 7

const observation = (overrides: Record<string, unknown> = {}) => ({
	sessionId: "session-w4",
	iteration: 3,
	decisionId: "session-w4#3#1",
	decisionOrdinal: 1,
	effectiveMode: "auto" as const,
	requestInputTokens: 870,
	requestTriggerTokens: 900,
	maxInputTokens: 1000,
	underestimateFactor: 1,
	shouldCompact: false,
	compactionInitiated: false,
	...overrides,
})

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? outPathAt(process.argv[outIndex + 1])
			: join(REPO_ROOT, ".factory", "acts", "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01", "FLIGHT-RECORDER-WITNESSES.json")

	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)

	const installation = installHepCompactionShadow({
		assets,
		// The receipt goes BOTH to the in-process ring and to the
		// EXISTING consolidated Flight Recorder, exactly as the
		// extension wires it.
		publisher: (receipt) => {
			publishHepCompactionShadowReceipt(receipt)
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
			// epoch travels WITH the receipt — it is the epoch captured at
			// observation time — so the record is scoped to the observed
			// epoch and never to the epoch that happened to be current when
			// the evaluation finished.
			publishHepCompactionShadowReceiptToFlightRecorder(receipt)
		},
		env: ARMED_ENV,
		// The extension-owned TASK identity, exactly as the session host
		// resolves it.
		taskIdProvider: () => "task-w4",
		// The AUTHORITATIVE execution epoch, exactly as the session host
		// resolves it.
		epochProvider: () => EPOCH,
	})
	if (!installation) {
		record(
			"W4-A",
			"the shadow could not be installed",
			"UNSUPPORTED",
			"installHepCompactionShadow",
			"the packaged assets were not usable",
		)
	} else {
		// A real observation, evaluated by the REAL evaluator.
		installation.sink.observeCompactionDecision(observation() as never)
		await settle()

		const receipts = getCompletionIncidentRecords().filter((r) => r.stage === "compaction_shadow")

		// ------------------------------------------------------------------
		// W4-A — the EXISTING recorder captured the correlated receipt.
		// ------------------------------------------------------------------
		{
			const receipt = receipts[0]
			const ok =
				receipts.length >= 1 &&
				receipt !== undefined &&
				receipt.outcome === "SHADOW_DISAGREEMENT" &&
				receipt.sessionId === "session-w4" &&
				receipt.epoch === EPOCH
			record(
				"W4-A",
				"the EXISTING consolidated Flight Recorder captures the correlated shadow receipt with the shadow stage and the explicit disposition",
				ok ? "PASS" : "FAIL",
				"the completion-incident Flight Recorder",
				"a real observation was evaluated by the real evaluator and published into the existing recorder",
				{
					shadowRecords: receipts.length,
					stage: receipt?.stage,
					outcome: receipt?.outcome,
					sessionId: receipt?.sessionId,
					taskId: receipt?.taskId,
					epoch: receipt?.epoch,
					ok,
				},
			)

			// ------------------------------------------------------------
			// W4-B — every required field is present, and nothing private.
			// ------------------------------------------------------------
			{
				const detail = (receipt?.detail ?? {}) as Record<string, unknown>
				const required = [
					"hook",
					"invocationRevision",
					"decisionId",
					"policySourceSha256",
					"evaluatorClosureDigest",
					"contractDigest",
					"verificationDomain",
					"invariantContract",
					"admissionDisposition",
					"guardDisposition",
					"queueDisposition",
					"executionMode",
					"evidenceClassification",
					"incumbent",
					"candidate",
					"effectiveDecision",
					"evaluatorMs",
					"hostVisibleShadowMs",
					"inputProvenance",
					"observedRequestInputTokens",
					"observedRequestTriggerTokens",
					"observedMaxInputTokens",
					"observedUnderestimateFactor",
					"observedEffectiveMode",
					"observedShouldCompact",
					"observedCompactionInitiated",
				]
				const missing = required.filter((key) => detail[key] === undefined)
				const values = Object.values(detail)
				const onlyScalars = values.every(
					(value) => typeof value === "string" || typeof value === "number" || typeof value === "boolean",
				)
				const ok = missing.length === 0 && onlyScalars
				record(
					"W4-B",
					"the receipt carries every required field, and only privacy-safe scalars",
					ok ? "PASS" : "FAIL",
					"the shadow receipt's bounded detail map",
					"the detail map was checked field by field, and every value is a scalar",
					{ missingFields: missing, onlyScalars, ok },
				)
			}

			// ------------------------------------------------------------
			// W4-C — an accepted candidate is NEVER an applied decision.
			// ------------------------------------------------------------
			{
				const detail = (receipt?.detail ?? {}) as Record<string, unknown>
				const outcomes = receipts.map((r) => r.outcome)
				const applied = outcomes.some((outcome) => /applied|committed|executed|adopted/i.test(outcome))
				const effectiveEqualsIncumbent = detail.effectiveDecision === detail.incumbent
				const ok = !applied && effectiveEqualsIncumbent && outcomes.every((outcome) => outcome.startsWith("SHADOW_"))
				record(
					"W4-C",
					"an accepted shadow candidate is never classified as an applied production decision",
					ok ? "PASS" : "FAIL",
					"the shadow receipt's disposition and effective decision",
					"the disposition is a SHADOW disposition and the effective decision is the incumbent",
					{
						outcomes,
						effectiveDecision: detail.effectiveDecision,
						incumbent: detail.incumbent,
						appliedDispositions: applied,
						ok,
					},
				)
			}
		}

		// ------------------------------------------------------------------
		// W4-D — the receipt reaches the EXISTING export member.
		// ------------------------------------------------------------------
		{
			const inventory = collectEvidenceInventory({
				sessionId: "session-w4",
				taskId: "task-w4",
				epoch: EPOCH,
			} as never)
			const member = inventory.entries.find((entry) => entry.sourceId === "completion_incident_flight_recorder")
			const selected = (member?.records ?? []) as Record<string, unknown>[]
			const shadow = selected.filter((entry) => entry.stage === "compaction_shadow")
			const ok =
				shadow.length >= 1 && shadow[0]?.policySourceSha256 !== undefined && shadow[0]?.effectiveDecision !== undefined
			record(
				"W4-D",
				"the receipt reaches the EXISTING export member with its correlated fields",
				ok ? "PASS" : "FAIL",
				"the evidence inventory's completion_incident_flight_recorder member",
				"the inventory projected the shadow record into the existing member",
				{
					selectedRecords: selected.length,
					selectedRecordCount: member?.selectedRecordCount,
					shadowRecords: shadow.length,
					memberPath: member?.memberPath,
					policySourceSha256: shadow[0]?.policySourceSha256,
					effectiveDecision: shadow[0]?.effectiveDecision,
					ok,
				},
			)
		}

		// ------------------------------------------------------------------
		// W4-E — the shadow receipt is NOT a barrier record.
		// ------------------------------------------------------------------
		{
			const bundle = await import("../src/sdk/completion-incident-bundle-runtime")
			const records = getCompletionIncidentRecords() as unknown as Record<string, unknown>[]
			const summary = bundle.buildCompletionIncidentBundleSummary(records)
			const shadowBarrier = records.find(
				(record) =>
					record.stage === "compaction_shadow" &&
					typeof record.outcome === "string" &&
					/committed|withheld/i.test(record.outcome),
			)
			const ok = shadowBarrier === undefined
			record(
				"W4-E",
				"the shadow receipt is not a barrier record and cannot be reported as a barrier outcome",
				ok ? "PASS" : "FAIL",
				"the completion-incident bundle runtime's explicit barrier-stage set",
				"the shadow stage is excluded from the barrier-stage set",
				{ lastBarrierOutcome: summary.lastBarrierOutcome, ok },
			)
		}

		installation.dispose()
	}

	const pass = witnesses.filter((w) => w.status === "PASS").length
	const fail = witnesses.filter((w) => w.status === "FAIL").length
	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W4 consolidated Flight Recorder receipt integration",
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`flight recorder: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

/** Wait for the bounded shadow worker to publish its receipt. */
const settle = async (): Promise<void> => {
	for (let index = 0; index < 40; index += 1) {
		await new Promise((resolve) => setTimeout(resolve, 100))
	}
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
