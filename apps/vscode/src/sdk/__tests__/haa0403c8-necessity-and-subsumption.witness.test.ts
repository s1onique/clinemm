/**
 * ACT-CLINEMM-HAA-04-03-C8 — FINAL-SURFACE LINEAGE NECESSITY AND SUBSUMPTION.
 *
 * THE QUESTION THIS WITNESSES
 * ---------------------------
 * The shipped producer supplies only three of the nine required comparability
 * scope facts, derives the gate surface ONLY from whole final-representation
 * equality, and reports the final-representation relation as
 * equal/differs/unknown. This ACT determines whether a RICHER E3 classification
 * (append/replaced, same-task supersession, full scope facts) is actually
 * required by a real consumer — or whether the existing conservative `unknown`
 * plus the attributed usage/E2 measurement already answers the bounded
 * economics question.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. No mocks, no network, no credential, no paid
 * inference. REAL seams driven:
 *   - the ACTUAL retained preparation ring (`observePreparationAttribution`);
 *   - the ACTUAL TDP consumer ingress (`observeDispatchFromProviderSubmission`,
 *     which forwards an eligible certified submission to
 *     `observeSubmittedRequestLineage` — the ACTUAL C7 lineage authority);
 *   - the ACTUAL usage-receipt admission (`admitUsageReceiptForDispatch`);
 *   - the ACTUAL archive consumer (`captureManualIncident` ->
 *     `prepareAutomaticIncidentExport` -> `writeAutomaticIncidentZip`) and the
 *     ACTUAL ZIP member readback (`cache-evidence-projection-attribution.jsonl`,
 *     `cache-evidence-summary.json`).
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { clearRetainedCacheUsage } from "@/sdk/cache-usage-evidence-source"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { knownMetric, type UsageReceipt } from "../task-work-ledger/dispatch-attribution"
import {
	admitUsageReceiptForDispatch,
	dispatchAttributionProjectionForSession,
	observeDispatchFromProviderSubmission,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	setDispatchAttributionMonotonicClock,
} from "../task-work-ledger/dispatch-attribution-runtime"

const SESSION = "SESSION-HAA0403C8"
const TASK = "TASK-HAA0403C8"
const PREP_A = "prep-haa0403c8-a"
const PREP_B = "prep-haa0403c8-b"
const PREP_C = "prep-haa0403c8-c"
const ATT_A = "attempt-haa0403c8-a"
const ATT_B = "attempt-haa0403c8-b"
const ATT_C = "attempt-haa0403c8-c"
const FP_EQUAL = "a".repeat(64)
const FP_OTHER = "b".repeat(64)
const MODEL = "claude-3-5-sonnet"
const PROVIDER = "anthropic"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c8",
	extensionVersion: "0.0.0-haa0403c8",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C8 witness - no build provenance artifact was present",
}

let root = ""
let storage = ""
let now = 0

beforeEach(() => {
	clearPreparationAttribution()
	clearManualIncidents()
	clearRetainedCacheUsage()
	root = mkdtempSync(join(tmpdir(), "haa0403c8-"))
	storage = join(root, "storage")
	mkdirSync(storage, { recursive: true })
	setPreparationAttributionCaptureArmed(true)
	setDispatchAttributionMonotonicClock(() => now)
})

afterEach(() => {
	releaseDispatchAttributionForSession(SESSION)
	setDispatchAttributionBindingResolver(undefined)
	setDispatchAttributionMonotonicClock(undefined)
	clearPreparationAttribution()
	clearManualIncidents()
	clearRetainedCacheUsage()
	rmSync(root, { recursive: true, force: true })
})

/** Bind the TDP authoritative scope of the session to ONE task. */
function bind(taskId: string, epoch = 1): void {
	setDispatchAttributionBindingResolver((sessionId) =>
		sessionId === SESSION
			? {
					taskId,
					observationEpoch: epoch,
					committedLedgerRevision: 1,
					activeItemId: null,
					bindingReadable: true,
				}
			: null,
	)
}

/** ONE pending HAA preparation row. */
function preparation(preparationId: string, over: Record<string, unknown> = {}, sessionId: string = SESSION): void {
	observePreparationAttribution({
		context: {
			sessionId,
			taskId: TASK,
			preparationRequestId: preparationId,
			modelId: MODEL,
			providerId: PROVIDER,
		},
		originalBytes: 10,
		projectedBytes: 8,
		compositeEdge: false,
		observedAt: 1,
		...over,
	} as never)
}

/** ONE certified physical attempt through the ACTUAL TDP consumer ingress. */
function submission(over: Record<string, unknown> = {}, fingerprint: string = FP_EQUAL): void {
	observeDispatchFromProviderSubmission({
		sessionId: SESSION,
		runId: "r",
		iteration: 1,
		preparationRequestId: PREP_A,
		modelRequestId: ATT_A,
		providerId: PROVIDER,
		payload: {
			modelId: MODEL,
			finalProjectionFingerprint: fingerprint,
			finalProjectionRepresentation: "final",
			finalProjectionRepresentationVersion: 1,
			finalProjectionFingerprintProducer: "computeFinalProjectionFingerprint",
		},
		...over,
	} as never)
}

function rowFor(preparationId: string) {
	return getPreparationAttributionRecords().find((record) => record.preparationRequestId === preparationId)
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${zipPath.replace(/[^A-Za-z0-9.]/g, "_")}`)
	execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) members[name] = readFileSync(join(out, name), "utf8")
	return members
}

function jsonl(member: string | undefined): Record<string, unknown>[] {
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** Capture ONE incident and export the ACTUAL archive, returning its members. */
async function exportArchive(taskId: string, zipName: string): Promise<Record<string, string>> {
	const captured = await captureManualIncident({
		operatorObservedTaskId: taskId,
		hostResolvedTaskId: taskId,
		operatorObservedSessionId: SESSION,
		hostResolvedSessionId: SESSION,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: storage } },
		activeTaskId: taskId,
		buildIdentity: BUILD_IDENTITY,
	})
	expect(prepared.ok).toBe(true)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, zipName)
	await writeAutomaticIncidentZip(bundle, zipPath)
	expect(existsSync(zipPath)).toBe(true)
	return membersOf(zipPath)
}

function bindingCounts(members: Record<string, string>): Record<string, unknown> {
	const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
	const disclosure = summary.projectionAttribution as Record<string, unknown>
	return disclosure.dispatchBinding as Record<string, unknown>
}

function receipt(attemptId: string, inputTokens: number, outputTokens: number): UsageReceipt {
	return {
		receiptId: `rcpt-haa0403c8-${attemptId}`,
		receiptRevision: "1",
		key: {
			sessionId: SESSION,
			taskId: TASK,
			observationEpoch: 1,
			runId: "r",
			iteration: 1,
			preparationRequestId: PREP_A,
		},
		providerAttemptId: attemptId,
		serviceDurationMs: knownMetric(10),
		finality: "final",
		revisionSemantics: "cumulative_replacement",
		metrics: {
			inputTokens: knownMetric(inputTokens),
			outputTokens: knownMetric(outputTokens),
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId: PROVIDER,
		},
	}
}

describe("ACT-CLINEMM-HAA-04-03-C8 — N01..N07 executed discriminator", () => {
	it("C8-N01: ONE actual eligible submission is first-observation only with genuinely no prior history, and its E2 + exact dispatch/usage association survive the actual archive readback", async () => {
		preparation(PREP_A)
		bind(TASK, 1)
		now = 100
		submission()

		const row = rowFor(PREP_A)
		expect(row?.submitted).toBe(true)
		expect(row?.predecessor).toBe("none")
		expect(row?.classification).toBe("first-observation")
		expect(row?.finalRepresentationRelation).toBe("unknown")
		expect(row?.stageExact).toBe(true)
		expect(row?.stageNet).toBe(2)
		expect(row?.originalBytes).toBe(10)
		expect(row?.projectedBytes).toBe(8)

		expect(admitUsageReceiptForDispatch(receipt(ATT_A, 120, 30))?.kind).toBe("applied")

		const members = await exportArchive(TASK, "haa0403c8-n01.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		expect(rows[0]?.classification).toBe("first-observation")
		const dispatch = rows[0]?.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(1)
		expect(attempts[0].attemptId).toBe(ATT_A)
		expect(attempts[0].usageStatus).toBe("known")
		expect(attempts[0].inputTokens).toBe(120)
		expect(attempts[0].outputTokens).toBe(30)

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		expect(disclosure.stagesExact).toBe(1)
		expect(disclosure.classifications).toEqual({ "first-observation": 1 })
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(1)
		expect(binding.certifiedAttempts).toBe(1)
		expect(binding.attemptsWithKnownUsage).toBe(1)
	}, 60000)

	it("C8-N02: two same-scope submissions with EQUAL whole fingerprints disclose `equal` yet E3 stays `unknown` because the required scope facts are absent — equality is not a retry and not a cache reuse", async () => {
		preparation(PREP_A)
		preparation(PREP_B)
		bind(TASK, 1)
		now = 100
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)
		now = 200
		submission({ preparationRequestId: PREP_B, modelRequestId: ATT_B }, FP_EQUAL)

		const first = rowFor(PREP_A)
		expect(first?.classification).toBe("first-observation")
		const second = rowFor(PREP_B)
		expect(second?.submitted).toBe(true)
		expect(second?.predecessor).toBe("observed")
		expect(second?.identity).toBe("distinct")
		expect(second?.finalRepresentationRelation).toBe("equal")
		expect(second?.surface).toBe("equal")
		expect(second?.scope).toBe("unknown")
		expect(second?.classification).toBe("unknown")

		const members = await exportArchive(TASK, "haa0403c8-n02.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(2)
		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		expect(disclosure.classifications).toEqual({ "first-observation": 1, unknown: 1 })
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(2)
		expect(binding.certifiedAttempts).toBe(2)
	}, 60000)

	it("C8-N03: a differing whole fingerprint is disclosed as `differs` with surface `unknown` — never an append/replaced assertion from a whole digest alone", async () => {
		preparation(PREP_A)
		preparation(PREP_C)
		bind(TASK, 1)
		now = 100
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)
		now = 200
		submission({ preparationRequestId: PREP_C, modelRequestId: ATT_C }, FP_OTHER)

		const row = rowFor(PREP_C)
		expect(row?.submitted).toBe(true)
		expect(row?.predecessor).toBe("observed")
		expect(row?.finalRepresentationRelation).toBe("differs")
		expect(row?.surface).toBe("unknown")
		expect(row?.classification).toBe("unknown")

		const members = await exportArchive(TASK, "haa0403c8-n03.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(2)
		const differing = rows.find((r) => r.preparationRequestId === PREP_C)
		expect(differing?.finalRepresentationRelation).toBe("differs")
		expect(differing?.surface).toBe("unknown")
		expect(differing?.classification).toBe("unknown")
	}, 60000)

	it("C8-N04: a known model scope change dominates missing facts (scope-changed), while absent-both dimensions stay unknown and never agreement", async () => {
		preparation(PREP_A)
		bind(TASK, 1)
		now = 100
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)

		preparation(PREP_B, {
			context: {
				sessionId: SESSION,
				taskId: TASK,
				preparationRequestId: PREP_B,
				modelId: "claude-3-7-sonnet",
				providerId: PROVIDER,
			},
		})
		now = 200
		submission(
			{
				preparationRequestId: PREP_B,
				modelRequestId: ATT_B,
				payload: {
					modelId: "claude-3-7-sonnet",
					finalProjectionFingerprint: FP_EQUAL,
					finalProjectionRepresentation: "final",
					finalProjectionRepresentationVersion: 1,
					finalProjectionFingerprintProducer: "computeFinalProjectionFingerprint",
				},
			},
			FP_EQUAL,
		)
		const changed = rowFor(PREP_B)
		expect(changed?.scope).toBe("changed")
		expect(changed?.classification).toBe("scope-changed")

		// Absent-both dimensions in a FRESH scope (no known disagreement exists):
		// the shipped producer supplies only task/model/requested-provider, so the
		// six unobserved dimensions make comparability UNKNOWN — never compatible.
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		preparation(PREP_A)
		preparation(PREP_C)
		now = 400
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)
		now = 500
		submission({ preparationRequestId: PREP_C, modelRequestId: ATT_C }, FP_EQUAL)
		const missingBoth = rowFor(PREP_C)
		expect(missingBoth?.scope).toBe("unknown")
		expect(missingBoth?.classification).toBe("unknown")
	}, 60000)

	it("C8-N05: a non-submitted preparation never advances the submitted predecessor, and distinct retry attempts conserve ONE E2 row and the actual attempts", async () => {
		bind(TASK, 1)
		preparation("prep-haa0403c8-stopped")
		const stopped = rowFor("prep-haa0403c8-stopped")
		expect(stopped?.submitted).toBe(false)
		expect(stopped?.classification).toBe("unknown")

		preparation(PREP_A)
		now = 100
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)
		const first = rowFor(PREP_A)
		expect(first?.submitted).toBe(true)
		expect(first?.predecessor).toBe("none")
		expect(first?.classification).toBe("first-observation")

		now = 200
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_B }, FP_EQUAL)
		now = 300
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_B }, FP_EQUAL)

		expect(getPreparationAttributionRecords()).toHaveLength(2)
		expect(rowFor(PREP_A)?.classification).toBe("first-observation")
		const attempts = dispatchAttributionProjectionForSession(SESSION)?.invocations.flatMap((view) => view.attempts ?? [])
		expect((attempts ?? []).map((attempt) => attempt.attemptId).sort()).toEqual([ATT_A, ATT_B].sort())

		const members = await exportArchive(TASK, "haa0403c8-n05.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(2)
		const binding = bindingCounts(members)
		expect(binding.certifiedAttempts).toBe(2)
		const stoppedArchive = rows.find((r) => r.preparationRequestId === "prep-haa0403c8-stopped")
		expect((stoppedArchive?.dispatch as Record<string, unknown>).status).toBe("unjoined")
	}, 60000)

	it("C8-N06: a bounded scope-history eviction makes the predecessor UNKNOWN — never a fabricated first-observation and never a positive comparison; the observation contract carries no epoch fact", async () => {
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		const base = { modelId: MODEL, providerId: PROVIDER }
		const fp = {
			fingerprint: FP_EQUAL,
			representation: "final",
			representationVersion: 1,
			producer: "computeFinalProjectionFingerprint",
		}
		const prepare = (scope: number, prepId: string) =>
			observePreparationAttribution({
				context: {
					...base,
					sessionId: SESSION,
					taskId: `TASK-HAA0403C8-${scope}`,
					preparationRequestId: prepId,
				},
				originalBytes: 10,
				projectedBytes: 8,
				compositeEdge: false,
				observedAt: 1,
			})
		const submit = (scope: number, prepId: string, attemptId: string) =>
			observeSubmittedRequestLineage({
				...base,
				sessionId: SESSION,
				taskId: `TASK-HAA0403C8-${scope}`,
				preparationRequestId: prepId,
				attemptId,
				finalRepresentation: fp,
				observedAt: 2,
			} as never)

		prepare(0, "P0")
		expect(submit(0, "P0", "A0")).toBe(true)
		expect(rowFor("P0")?.classification).toBe("first-observation")

		// Fill the bounded scope scratch past its capacity (32) so scope-0 is LOST.
		for (let scope = 1; scope <= 32; scope++) {
			prepare(scope, `P${scope}`)
			expect(submit(scope, `P${scope}`, `A${scope}`)).toBe(true)
		}

		prepare(0, "P0-AGAIN")
		expect(submit(0, "P0-AGAIN", "A0-AGAIN")).toBe(true)
		const evicted = rowFor("P0-AGAIN")
		expect(evicted?.submitted).toBe(true)
		expect(evicted?.predecessor).toBe("unknown")
		expect(evicted?.classification).toBe("unknown")

		// The production observation contract carries no epoch fact on either side.
		expect(Object.keys(evicted ?? {})).not.toContain("contextEpoch")
		expect(Object.keys(evicted ?? {})).not.toContain("observationEpoch")
	}, 60000)

	it("C8-N07: known-zero / unknown / known usage and the E2 projection measurement continue to answer the bounded economic observation without depending on a positive E3 prefix class", async () => {
		preparation(PREP_A)
		bind(TASK, 1)
		now = 100
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_A }, FP_EQUAL)
		now = 200
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_B }, FP_EQUAL)
		now = 300
		submission({ preparationRequestId: PREP_A, modelRequestId: ATT_C }, FP_EQUAL)

		expect(admitUsageReceiptForDispatch(receipt(ATT_A, 0, 0))?.kind).toBe("applied")
		expect(admitUsageReceiptForDispatch(receipt(ATT_B, 120, 30))?.kind).toBe("applied")

		const row = rowFor(PREP_A)
		expect(row?.classification).toBe("first-observation")
		expect(row?.stageExact).toBe(true)
		expect(row?.stageNet).toBe(2)

		const members = await exportArchive(TASK, "haa0403c8-n07.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0]?.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(3)
		const zero = attempts.find((attempt) => attempt.attemptId === ATT_A)
		expect(zero?.usageStatus).toBe("known")
		expect(zero?.inputTokens).toBe(0)
		expect(zero?.outputTokens).toBe(0)
		const knownUsage = attempts.find((attempt) => attempt.attemptId === ATT_B)
		expect(knownUsage?.usageStatus).toBe("known")
		expect(knownUsage?.inputTokens).toBe(120)
		const unknownUsage = attempts.find((attempt) => attempt.attemptId === ATT_C)
		expect(unknownUsage?.usageStatus).toBe("unknown")
		expect(unknownUsage?.inputTokens).toBeUndefined()

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		expect(disclosure.stagesExact).toBe(1)
		expect(disclosure.stagesUnknown).toBe(0)
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.certifiedAttempts).toBe(3)
		expect(binding.attemptsWithKnownUsage).toBe(2)
		expect(binding.attemptsWithUnknownUsage).toBe(1)
	}, 60000)
})
