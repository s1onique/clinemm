/**
 * ACT-CLINEMM-HAA-04-03-C7-C2 — END-TO-END EXACT SCOPE QUALIFICATION.
 *
 * PREPARATION IDENTITY -> CERTIFIED SUBMISSION -> INCIDENT ARCHIVE ASSOCIATION.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Synthetic, inert data is driven through the
 * ACTUAL production ingress (the TDP consumer ingress
 * `observeDispatchFromProviderSubmission`, the HAA retained preparation ring
 * `observePreparationAttribution`, the operator capture
 * `captureManualIncident`, the export preparation
 * `prepareAutomaticIncidentExport` and the ACTUAL archive writer
 * `writeAutomaticIncidentZip`), and the assertions read the ACTUAL written ZIP
 * members (`cache-evidence-projection-attribution.jsonl` and
 * `cache-evidence-summary.json`). No provider invocation, no network, no
 * credential, no paid inference.
 *
 * THE QUESTION THIS WITNESSES
 * ---------------------------
 * The incident's retained preparation row is selected by the incident's OWN
 * session AND task (task-A). The TDP projection the archive join reads is the
 * session's AUTHORITATIVE scope — the binding resolver's CURRENT task (here
 * task-B). If the join compares only the preparation identity, a task-B
 * certified invocation with the same session + preparation identity is
 * associated with the task-A retained row, and the archive contradicts the
 * qualified runtime decision that REFUSED that foreign submission.
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	clearRetainedCacheUsage,
	recordRetainedCacheUsage,
	setRetainedCacheUsageCaptureArmed,
} from "@/sdk/cache-usage-evidence-source"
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

const SESSION = "SESSION-HAA0403C7C2"
const TASK_A = "TASK-HAA0403C7C2-A"
const TASK_B = "TASK-HAA0403C7C2-B"
const PREP = "prep-haa0403c7c2"
const ATTEMPT = "attempt-haa0403c7c2"
const FINGERPRINT = "a".repeat(64)

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c7c2",
	extensionVersion: "0.0.0-haa0403c7c2",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C7-C2 witness - no build provenance artifact was present",
}

let root = ""
let storage = ""
let now = 0

beforeEach(() => {
	clearPreparationAttribution()
	clearManualIncidents()
	clearRetainedCacheUsage()
	root = mkdtempSync(join(tmpdir(), "haa0403c7c2-"))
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

/** ONE pending HAA preparation row for the given task. */
function preparation(taskId: string, preparationId: string = PREP, sessionId: string = SESSION): void {
	observePreparationAttribution({
		context: {
			sessionId,
			taskId,
			preparationRequestId: preparationId,
			modelId: "claude-3-5-sonnet",
			providerId: "anthropic",
		},
		originalBytes: 5,
		projectedBytes: 5,
		compositeEdge: false,
		observedAt: 1,
	} as never)
}

/** ONE usage receipt against the certified logical invocation of a task. */
function receipt(over: Partial<UsageReceipt> = {}, taskId: string = TASK_A): UsageReceipt {
	return {
		receiptId: "rcpt-c7c2",
		receiptRevision: "1",
		key: {
			sessionId: SESSION,
			taskId,
			observationEpoch: 1,
			runId: "r",
			iteration: 1,
			preparationRequestId: PREP,
		},
		providerAttemptId: ATTEMPT,
		serviceDurationMs: knownMetric(10),
		finality: "final",
		revisionSemantics: "cumulative_replacement",
		metrics: {
			inputTokens: knownMetric(0),
			outputTokens: knownMetric(0),
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId: "anthropic",
		},
		...over,
	}
}

/** ONE certified physical attempt through the ACTUAL TDP consumer ingress. */
function submission(over: Record<string, unknown> = {}): void {
	observeDispatchFromProviderSubmission({
		sessionId: SESSION,
		runId: "r",
		iteration: 1,
		preparationRequestId: PREP,
		modelRequestId: ATTEMPT,
		providerId: "anthropic",
		payload: {
			modelId: "claude-3-5-sonnet",
			finalProjectionFingerprint: FINGERPRINT,
			finalProjectionRepresentation: "final",
			finalProjectionRepresentationVersion: 1,
			finalProjectionFingerprintProducer: "computeFinalProjectionFingerprint",
		},
		...over,
	} as never)
}

function rowFor(taskId: string) {
	return getPreparationAttributionRecords().find((record) => record.taskId === taskId)
}

function certifiedKeys() {
	const projection = dispatchAttributionProjectionForSession(SESSION)
	if (!projection) return []
	return projection.invocations.map((view) => view.record.key)
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${zipPath.replace(/[^A-Za-z0-9.]/g, "_")}`)
	execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

/**
 * Capture ONE incident for the incident's own (session, task) identity and
 * export the ACTUAL archive, returning its ACTUAL members.
 */
async function exportArchive(incidentTaskId: string, zipName: string): Promise<Record<string, string>> {
	const captured = await captureManualIncident({
		operatorObservedTaskId: incidentTaskId,
		hostResolvedTaskId: incidentTaskId,
		operatorObservedSessionId: SESSION,
		hostResolvedSessionId: SESSION,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: storage } },
		activeTaskId: incidentTaskId,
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

function jsonl(member: string | undefined): Record<string, unknown>[] {
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

describe("ACT-CLINEMM-HAA-04-03-C7-C2 — exact task scope at the incident archive association", () => {
	it("C7C2-X01: a task-B certified invocation is NOT associated with the incident's task-A preparation row", async () => {
		preparation(TASK_A)
		bind(TASK_B, 1)
		now = 100
		submission()

		const keys = certifiedKeys()
		expect(keys).toHaveLength(1)
		expect(keys[0]?.taskId).toBe(TASK_B)
		expect(keys[0]?.sessionId).toBe(SESSION)
		expect(keys[0]?.preparationRequestId).toBe(PREP)

		const row = rowFor(TASK_A)
		expect(row?.submitted).toBe(false)
		expect(row?.classification).toBe("unknown")

		const members = await exportArchive(TASK_A, "haa0403c7c2-x01.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const archiveRow = rows[0] as Record<string, unknown>
		expect(archiveRow.preparationRequestId).toBe(PREP)
		expect(archiveRow.submitted).toBe(false)

		const dispatch = archiveRow.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("unjoined")
		expect(dispatch.attempts).toBeUndefined()

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.unjoinedPreparations).toBe(1)
		expect(binding.certifiedAttempts).toBe(0)
		expect(binding.attemptsWithKnownUsage).toBe(0)
	}, 60000)

	it("C7C2-X02: the SAME task + preparation identity joins its own certified attempt once, with its usage", async () => {
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()

		const row = rowFor(TASK_A)
		expect(row?.submitted).toBe(true)
		expect(certifiedKeys()[0]?.taskId).toBe(TASK_A)

		const members = await exportArchive(TASK_A, "haa0403c7c2-x02.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const archiveRow = rows[0] as Record<string, unknown>
		const dispatch = archiveRow.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(1)
		expect(attempts[0].attemptId).toBe(ATTEMPT)

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(1)
		expect(binding.unjoinedPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(1)
	}, 60000)

	it("C7C2-X03: wrong preparation, prefix-only identity and a foreign session never associate", async () => {
		// A preparation row whose PREPARATION identity differs from the certified
		// key: the same session and task are not enough.
		preparation(TASK_A, "prep-haa0403c7c2")
		bind(TASK_A, 1)
		now = 100
		// The certified invocation carries a LONGER preparation id whose prefix
		// is the retained one (prefix-only, never equality).
		submission({ preparationRequestId: "prep-haa0403c7c2-EXTENDED" })

		const members = await exportArchive(TASK_A, "haa0403c7c2-x03.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("unjoined")
		expect(dispatch.attempts).toBeUndefined()

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.unjoinedPreparations).toBe(1)
		expect(binding.certifiedAttempts).toBe(0)
	}, 60000)

	it("C7C2-X03b: a retained row of a FOREIGN SESSION is never selected for the incident", async () => {
		// Same task id, same preparation id — but the row belongs to another session.
		preparation(TASK_A, PREP, "SESSION-HAA0403C7C2-OTHER")
		bind(TASK_A, 1)
		now = 100
		submission()

		const members = await exportArchive(TASK_A, "haa0403c7c2-x03b.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(0)

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		expect(disclosure.preparationsObserved).toBe(0)
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(0)
	}, 60000)

	it("C7C2-X04: TWO eligible same-task candidates are AMBIGUOUS, never heuristically selected", async () => {
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		// TWO distinct certified logical invocations, both task-A, same session
		// and same preparation identity (distinct iteration).
		submission({ iteration: 1 })
		submission({ iteration: 2, modelRequestId: `${ATTEMPT}-2` })
		expect(certifiedKeys()).toHaveLength(2)

		const members = await exportArchive(TASK_A, "haa0403c7c2-x04.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("ambiguous")
		expect(dispatch.attempts).toBeUndefined()
	}, 60000)

	it("C7C2-X04b: a FOREIGN authoritative projection supplies NO eligible candidate for the task-A row", async () => {
		// The TDP projection is SINGLE-SCOPE (the session's authoritative
		// task/epoch), so a same-projection foreign candidate is structurally
		// unreachable through the actual archive ingress. What IS reachable:
		// the authoritative scope switches to task-B — the task-A invocation is
		// then no longer in the projection, and the task-B invocation (same
		// session + preparation identity) must NOT become the eligible candidate.
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()
		// The authoritative scope is now the FOREIGN task-B: a task-B certified
		// invocation with the SAME session + preparation identity is retained
		// under its own scope.
		bind(TASK_B, 1)
		now = 200
		submission({ iteration: 2, modelRequestId: `${ATTEMPT}-foreign` })
		expect(certifiedKeys().every((key) => key.taskId === TASK_B)).toBe(true)

		const members = await exportArchive(TASK_A, "haa0403c7c2-x04b.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("unjoined")
		expect(dispatch.attempts).toBeUndefined()

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(0)
	}, 60000)

	it("C7C2-X05: distinct certified attempts are conserved; a duplicate replay is not counted twice", async () => {
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()
		submission()
		submission({ modelRequestId: `${ATTEMPT}-2` })

		const members = await exportArchive(TASK_A, "haa0403c7c2-x05.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(2)
		const ids = attempts.map((attempt) => attempt.attemptId)
		expect(ids).toContain(ATTEMPT)
		expect(ids).toContain(`${ATTEMPT}-2`)
		// No usage receipt was admitted: usage is UNKNOWN, never zero.
		expect(attempts.every((attempt) => attempt.usageStatus === "unknown")).toBe(true)

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.certifiedAttempts).toBe(2)
		expect(binding.attemptsWithKnownUsage).toBe(0)
		expect(binding.attemptsWithUnknownUsage).toBe(2)
	}, 60000)

	it("C7C2-X05b: a KNOWN-ZERO receipt is conserved as known while an unreceipted attempt stays unknown", async () => {
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()
		submission({ modelRequestId: `${ATTEMPT}-2` })
		const admission = admitUsageReceiptForDispatch(receipt())
		expect(admission?.kind).toBe("applied")

		const members = await exportArchive(TASK_A, "haa0403c7c2-x05b.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		const dispatch = rows[0].dispatch as Record<string, unknown>
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(2)
		const knownAttempt = attempts.find((attempt) => attempt.attemptId === ATTEMPT)
		expect(knownAttempt?.usageStatus).toBe("known")
		expect(knownAttempt?.inputTokens).toBe(0)
		expect(knownAttempt?.outputTokens).toBe(0)
		const unknownAttempt = attempts.find((attempt) => attempt.attemptId === `${ATTEMPT}-2`)
		expect(unknownAttempt?.usageStatus).toBe("unknown")
		expect(unknownAttempt?.inputTokens).toBeUndefined()

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.certifiedAttempts).toBe(2)
		expect(binding.attemptsWithKnownUsage).toBe(1)
		expect(binding.attemptsWithUnknownUsage).toBe(1)
	}, 60000)

	it("C7C2-X06: the cache-usage producer PRESENT branch applies the identical task-exact association", async () => {
		// The cache-usage producer IS present for this task: the archive takes
		// the OTHER joinCacheEvidence branch, which must apply the same exact
		// session/task/preparation discipline.
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 10,
				cacheReads: 0,
				cacheWrites: 0,
				tokensOut: 5,
				totalInputTokens: 10,
			},
			identity: { sessionId: SESSION, taskId: TASK_A, receiptId: "usage-r1" },
		})
		preparation(TASK_A)
		bind(TASK_B, 1)
		now = 100
		submission()

		const members = await exportArchive(TASK_A, "haa0403c7c2-x06.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		// The foreign task-B invocation still contributes NO association.
		expect(dispatch.status).toBe("unjoined")
		expect(dispatch.attempts).toBeUndefined()
		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(0)
	}, 60000)

	it("C7C2-X06b: the ABSENT producer branch keeps the E2 row and fabricates no usage", async () => {
		preparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()

		const members = await exportArchive(TASK_A, "haa0403c7c2-x06b.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const archiveRow = rows[0] as Record<string, unknown>
		// The E2 row survives a missing cache-usage producer.
		expect(archiveRow.preparationRequestId).toBe(PREP)
		expect(archiveRow.submitted).toBe(true)
		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		expect(disclosure.preparationsObserved).toBe(1)
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(1)
		// The absent usage producer does NOT fabricate a known usage.
		expect(binding.attemptsWithKnownUsage).toBe(0)
		expect(binding.certifiedAttempts).toBe(1)
	}, 60000)

	it("C7C2-X08: no certified submission means no association through this route", async () => {
		// A refused / denied physical submission emits NO TDP submission, so no
		// certified key exists; the archive cannot associate anything.
		preparation(TASK_A)
		bind(TASK_B, 1)
		now = 100

		const members = await exportArchive(TASK_A, "haa0403c7c2-x08.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const dispatch = rows[0].dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("unjoined")
		expect(dispatch.attempts).toBeUndefined()
		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(0)
	}, 60000)
})
