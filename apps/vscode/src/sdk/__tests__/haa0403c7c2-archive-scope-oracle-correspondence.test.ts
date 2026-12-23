/**
 * ACT-CLINEMM-HAA-04-03-C7-C2-C1 — TRANSLATED-ORACLE CORRESPONDENCE (archive
 * scope qualification).
 *
 * The oracle rows come from EXECUTING the verified C7-C2 archive scope model
 * (`tools/formal-verification/verification/haa0403c7c2.harness.dfy`, translated
 * with `dafny translate js --include-runtime`). This suite decides EVERY row
 * through the REAL production archive consumer:
 *
 *   observePreparationAttribution            (the retained HAA preparation row)
 *   observeDispatchFromProviderSubmission     (the certified TDP invocation)
 *   admitUsageReceiptForDispatch              (the admitted usage receipt)
 *   captureManualIncident                     (the incident identity)
 *   prepareAutomaticIncidentExport            (joinAutomaticIncidentExportSources
 *     -> joinCacheEvidence -> joinPreparationDispatchBindings, then
 *     buildCacheEvidence)
 *
 * and reads the ACTUAL archive members `cache-evidence-projection-attribution.jsonl`
 * (the per-row dispatch association) and `cache-evidence-summary.json` (the
 * `dispatchBinding` disclosure aggregates).
 *
 * Without `HAA0403C7C2_ORACLE_PATH` the suite is SKIPPED (it never pretends to
 * have executed the oracle). With it, a missing/extra/duplicate row fails.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Synthetic, inert data driven through the
 * actual production seams; no provider, no network, no credential.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { clearPreparationAttribution, observePreparationAttribution, setPreparationAttributionCaptureArmed } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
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

const ORACLE_PATH = process.env.HAA0403C7C2_ORACLE_PATH ?? ""
const HAS_ORACLE = ORACLE_PATH.length > 0
/** The DECLARED roster size — the oracle must be EXACTLY this population. */
const DECLARED_ROSTER = 13

const SESSION = "S-HAA"
const TASK_A = "task-A"
const TASK_B = "task-B"
const PREP1 = "prep-1"
const PREP2 = "prep-2"
const PREP_EXT = "prep-1-EXTENDED"
const FINGERPRINT = "a".repeat(64)

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c7c2-corr",
	extensionVersion: "0.0.0-haa0403c7c2-corr",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C7-C2-C1 correspondence - no build provenance artifact was present",
}

type UsageSpec = { readonly kind: "unknown" } | { readonly kind: "known"; readonly input: number }

interface AttemptSpec {
	readonly attemptId: string
	readonly usage: UsageSpec
}

interface CandidateSpec {
	readonly taskId: string
	readonly prep: string
	readonly iteration: number
	readonly attempts: readonly AttemptSpec[]
}

interface ArchiveSpec {
	readonly candidates: readonly CandidateSpec[]
	/** Replay the FIRST physical attempt a second time (identical modelRequestId). */
	readonly duplicateReplay?: boolean
	/** Admit the FIRST usage receipt a second time (identical receipt identity). */
	readonly duplicateReceipt?: boolean
}

let storage = ""
let root = ""

beforeEach(() => {
	clearPreparationAttribution()
	clearManualIncidents()
	clearRetainedCacheUsage()
	releaseDispatchAttributionForSession(SESSION)
	setDispatchAttributionBindingResolver(undefined)
	setDispatchAttributionMonotonicClock(() => 100)
	setPreparationAttributionCaptureArmed(true)
	root = mkdtempSync(join(tmpdir(), "haa0403c7c2-corr-"))
	storage = join(root, "storage")
	mkdirSync(storage, { recursive: true })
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

/** Bind the session's AUTHORITATIVE TDP scope to ONE task. */
function bind(taskId: string): void {
	setDispatchAttributionBindingResolver((sessionId) =>
		sessionId === SESSION
			? {
					taskId,
					observationEpoch: 1,
					committedLedgerRevision: 1,
					activeItemId: null,
					bindingReadable: true,
				}
			: null,
	)
}

/** ONE usage receipt against a certified logical invocation attempt. */
function receipt(candidate: CandidateSpec, attemptId: string, input: number): UsageReceipt {
	return {
		receiptId: `rcpt-${candidate.prep}-${candidate.iteration}-${attemptId}`,
		receiptRevision: "1",
		key: {
			sessionId: SESSION,
			taskId: candidate.taskId,
			observationEpoch: 1,
			runId: "r",
			iteration: candidate.iteration,
			preparationRequestId: candidate.prep,
		},
		providerAttemptId: attemptId,
		serviceDurationMs: knownMetric(10),
		finality: "final",
		revisionSemantics: "cumulative_replacement",
		metrics: {
			inputTokens: knownMetric(input),
			outputTokens: knownMetric(0),
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId: "anthropic",
		},
	}
}

/** ONE certified physical attempt through the ACTUAL TDP consumer ingress. */
function submission(candidate: CandidateSpec, attemptId: string): void {
	observeDispatchFromProviderSubmission({
		sessionId: SESSION,
		runId: "r",
		iteration: candidate.iteration,
		preparationRequestId: candidate.prep,
		modelRequestId: attemptId,
		providerId: "anthropic",
		payload: {
			modelId: "claude-3-5-sonnet",
			finalProjectionFingerprint: FINGERPRINT,
			finalProjectionRepresentation: "final",
			finalProjectionRepresentationVersion: 1,
			finalProjectionFingerprintProducer: "computeFinalProjectionFingerprint",
		},
	} as never)
}

function jsonl(member: string | undefined): Record<string, unknown>[] {
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** The decision code of ONE observed `PreparationDispatchBinding`. */
function decisionCode(dispatch: Record<string, unknown>): string {
	const status = dispatch.status
	if (status === "unjoined") return "unjoined"
	if (status === "ambiguous") return "ambiguous"
	if (status !== "joined") throw new Error(`unrecognized dispatch status ${String(status)}`)
	const attempts = (dispatch.attempts as Array<Record<string, unknown>> | undefined) ?? []
	const parts = attempts.map((attempt) => {
		const usage = attempt.usageStatus === "known" ? `known(${String(attempt.inputTokens)})` : "unknown"
		return `${String(attempt.attemptId)}:${usage}`
	})
	return `joined:${parts.join(",")}`
}

/**
 * Drive ONE scenario through the ACTUAL production archive consumer and return
 * the canonical row value:
 *
 *   <incSess>|<incTask>|<rowSess>|<rowTask>|<rowPrep>|<rowSubmitted>|
 *   <candidateCount>|<decision>|<joinedP>|<unjoinedP>|<ambiguousP>|
 *   <unknownIdP>|<certified>|<knownUsage>|<unknownUsage>
 */
async function decide(tag: string, spec: ArchiveSpec): Promise<string> {
	// 1. the retained preparation row of the incident's OWN session and task.
	observePreparationAttribution({
		context: {
			sessionId: SESSION,
			taskId: TASK_A,
			preparationRequestId: PREP1,
			modelId: "claude-3-5-sonnet",
			providerId: "anthropic",
		},
		originalBytes: 5,
		projectedBytes: 5,
		compositeEdge: false,
		observedAt: 1,
	} as never)

	// 2. the certified TDP logical invocations of the scenario.
	for (const candidate of spec.candidates) {
		bind(candidate.taskId)
		for (const attempt of candidate.attempts) {
			submission(candidate, attempt.attemptId)
			// a09 — a REPLAYED physical attempt carries the SAME modelRequestId.
			if (spec.duplicateReplay === true && attempt === candidate.attempts[0]) {
				submission(candidate, attempt.attemptId)
			}
			if (attempt.usage.kind === "known") {
				const admitted = receipt(candidate, attempt.attemptId, attempt.usage.input)
				const admission = admitUsageReceiptForDispatch(admitted)
				expect(admission?.kind, `${tag}: receipt admission`).toBe("applied")
				// a10 — a DUPLICATE receipt is admitted again and must be a no-op.
				if (spec.duplicateReceipt === true && attempt === candidate.attempts[0]) {
					const again = admitUsageReceiptForDispatch(admitted)
					expect(again?.kind, `${tag}: duplicate receipt`).toBe("duplicate")
				}
			}
		}
	}

	// 3. the incident identity (the incident's OWN session and task).
	const captured = await captureManualIncident({
		operatorObservedTaskId: TASK_A,
		hostResolvedTaskId: TASK_A,
		operatorObservedSessionId: SESSION,
		hostResolvedSessionId: SESSION,
	})
	expect(captured.incident, `${tag}: incident`).toBeDefined()

	// 4. the ACTUAL archive consumer.
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: storage } },
		activeTaskId: TASK_A,
		buildIdentity: BUILD_IDENTITY,
	})
	expect(prepared.ok, `${tag}: preparation ok`).toBe(true)
	const bundle = prepared.bundle
	if (bundle === undefined) throw new Error(`${tag}: the export preparation produced no bundle`)
	const members = new Map(bundle.files.map((file) => [file.path, file.contents]))

	const rows = jsonl(members.get("cache-evidence-projection-attribution.jsonl"))
	expect(rows, `${tag}: the retained row is exported`).toHaveLength(1)
	const row = rows[0] as Record<string, unknown>
	const dispatch = row.dispatch as Record<string, unknown>
	if (dispatch === undefined) throw new Error(`${tag}: the archive row carries no dispatch`)

	const summary = JSON.parse(members.get("cache-evidence-summary.json") ?? "{}") as Record<string, unknown>
	const disclosure = summary.projectionAttribution as Record<string, unknown>
	const binding = disclosure.dispatchBinding as Record<string, unknown>

	const projection = dispatchAttributionProjectionForSession(SESSION)
	const candidateCount = projection?.invocations.length ?? 0

	return [
		String(summary.sessionId),
		String(summary.taskId),
		String(row.sessionId),
		String(row.taskId),
		String(row.preparationRequestId),
		row.submitted === true ? "T" : "F",
		String(candidateCount),
		decisionCode(dispatch),
		String(binding.joinedPreparations),
		String(binding.unjoinedPreparations),
		String(binding.ambiguousPreparations),
		String(binding.unknownIdentityPreparations),
		String(binding.certifiedAttempts),
		String(binding.attemptsWithKnownUsage),
		String(binding.attemptsWithUnknownUsage),
	].join("|")
}

/**
 * THE INDEPENDENTLY DECLARED ROSTER. Every scenario is realized through the
 * same production seam; the oracle supplies only the EXPECTED value.
 */
const SCENARIOS: Readonly<Record<string, ArchiveSpec>> = {
	// X1 — exact scope.
	a01: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
	},
	a02: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "unknown" } }] },
		],
	},
	a03: {
		candidates: [
			{
				taskId: TASK_A,
				prep: PREP1,
				iteration: 1,
				attempts: [
					{ attemptId: "att-1", usage: { kind: "known", input: 0 } },
					{ attemptId: "att-2", usage: { kind: "unknown" } },
				],
			},
		],
	},
	a04: { candidates: [] },
	a05: {
		candidates: [
			{ taskId: TASK_A, prep: PREP2, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
	},
	a06: {
		candidates: [
			{ taskId: TASK_B, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
	},
	a12: {
		candidates: [
			{
				taskId: TASK_A,
				prep: PREP_EXT,
				iteration: 1,
				attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }],
			},
		],
	},
	// X2 — eligible cardinality.
	a07: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "unknown" } }] },
			{ taskId: TASK_A, prep: PREP1, iteration: 2, attempts: [{ attemptId: "att-2", usage: { kind: "unknown" } }] },
		],
	},
	a08: {
		candidates: [
			{ taskId: TASK_A, prep: PREP2, iteration: 1, attempts: [{ attemptId: "att-9", usage: { kind: "known", input: 7 } }] },
			{ taskId: TASK_A, prep: PREP1, iteration: 2, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
	},
	// X3 — attribution conservation.
	a09: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
		duplicateReplay: true,
	},
	a10: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 0 } }] },
		],
		duplicateReceipt: true,
	},
	a11: {
		candidates: [
			{ taskId: TASK_A, prep: PREP1, iteration: 1, attempts: [{ attemptId: "att-1", usage: { kind: "known", input: 7 } }] },
		],
	},
	// X4 — runtime refusal / archive association consistency, both attempts known.
	a13: {
		candidates: [
			{
				taskId: TASK_A,
				prep: PREP1,
				iteration: 1,
				attempts: [
					{ attemptId: "att-1", usage: { kind: "known", input: 0 } },
					{ attemptId: "att-2", usage: { kind: "known", input: 0 } },
				],
			},
		],
	},
}

interface OracleRow {
	readonly key: string
	readonly value: string
}

function loadOracle(): { readonly rows: Map<string, string>; readonly duplicates: string[] } {
	const rows = new Map<string, string>()
	const duplicates: string[] = []
	for (const raw of readFileSync(ORACLE_PATH, "utf8").split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const fields = line.split("|")
		if (fields[0] !== "ARCHIVE") throw new Error(`unrecognized oracle row: ${line}`)
		const key = `${fields[0]}|${fields[1]}`
		if (rows.has(key)) duplicates.push(key)
		rows.set(key, fields.slice(2).join("|"))
	}
	return { rows, duplicates }
}

const loaded = HAS_ORACLE ? loadOracle() : { rows: new Map<string, string>(), duplicates: [] }
const oracle = loaded.rows
const grid = HAS_ORACLE ? describe : describe.skip

grid("ACT-CLINEMM-HAA-04-03-C7-C2-C1 — translated Dafny oracle vs the actual archive consumer", () => {
	it("ORACLE_ROSTER: the executed model rows are EXACTLY the declared roster", () => {
		expect(loaded.duplicates).toEqual([])
		expect(oracle.size).toBe(DECLARED_ROSTER)
		expect([...oracle.keys()].sort()).toEqual(
			Object.keys(SCENARIOS)
				.map((tag) => `ARCHIVE|${tag}`)
				.sort(),
		)
	})

	for (const tag of HAS_ORACLE ? [...oracle.keys()].map((key) => key.split("|")[1] as string) : []) {
		it(`ARCHIVE|${tag}`, async () => {
			const spec = SCENARIOS[tag]
			if (spec === undefined) throw new Error(`undeclared scenario tag ${tag}`)
			const expected = oracle.get(`ARCHIVE|${tag}`)
			expect(expected, `missing oracle row ARCHIVE|${tag}`).toBeDefined()
			expect(await decide(tag, spec)).toBe(expected)
		}, 60000)
	}
})
