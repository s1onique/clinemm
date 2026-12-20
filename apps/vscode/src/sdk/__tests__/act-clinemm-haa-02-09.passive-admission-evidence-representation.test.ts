/**
 * ACT-CLINEMM-HAA-02-09 — PASSIVE ADMISSION EVIDENCE REPRESENTATION (bounded, passive).
 *
 * BOUNDED QUESTION. Can ONE minimal passive, read-only representation faithfully
 * carry and interpret attributable HISTORICAL admissibility evidence against the
 * read-only contract frozen by ACT-CLINEMM-HAA-02-08, while conserving existing
 * behaviour and preserving uncertainty?
 *
 * WHAT THIS SUITE IS NOT. It adds NO runtime capability, NO admission producer,
 * NO persistence trigger, NO execution authority, NO recovery/retry/replay, NO
 * operational consumer. Nothing it produces may be consumed by an execution
 * controller or used to initiate an action.
 *
 * EVIDENCE CLASSES USED HERE (honest classification)
 * --------------------------------------------------
 *   REAL_PRODUCTION_SEAM      P0 exercises the REAL production writer
 *                             (FileSessionService.persistSessionMessages ->
 *                             SessionManifestStore -> writeFileSync) and a
 *                             FRESHLY constructed REAL reader
 *                             (LocalRuntimeHost.readSessionMessages ->
 *                             readPersistedMessagesFile) over a test-owned,
 *                             disposable directory with SYNTHETIC_REAL transcript
 *                             data. No ambient user storage is touched.
 *   SYNTHETIC_CANDIDATE       P1..P8 exercise the candidate passive
 *                             representation (fixtures/haa0209.*) with test-owned
 *                             synthetic records. A candidate record may encode a
 *                             HYPOTHETICAL historical fact; it is NEVER a fact
 *                             produced by the system.
 *
 * PRODUCER CORRESPONDENCE IS NOT ESTABLISHED. HAA-02-06/07/08 established that
 * no incumbent persisted record carries an occurrence-correlated admission
 * decision fact; the incumbent transcript carries only intent (`tool-call`) and
 * outcome (`tool-result`). This suite therefore does NOT claim that production
 * ever produced or stored a candidate record.
 *
 * FIXTURE ISOLATION. All storage is created by the test under a fresh
 * `mkdtempSync(tmpdir())` root and removed on dispose; the ambient `~/.cline`
 * hooks log is never used (the legacy readback path here performs NO hook
 * replay and NO ambient write). No host permission is broadened.
 */
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { FileSessionService, LocalRuntimeHost } from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
	candidateRecord,
	classifyHistoricalEvidence,
	HAA0209_SCHEMA,
	type Haa0209Acknowledgment,
	type Haa0209EvidenceDocumentInput,
	type Haa0209EvidenceRecord,
	type Haa0209Selection,
	readEvidenceDocumentFromText,
	serializeEvidenceDocument,
} from "./fixtures/haa0209.passive-admission-evidence-representation"

// Env-gated qualification observation seam (same discipline as HAA-02-07's
// HAA0207_OBSERVATION_FILE): DEFAULT OFF. Only a qualification invocation that
// sets HAA0209_OBSERVATION_FILE records the minimized, test-owned observation;
// an ordinary vitest run writes nothing (no call reaches appendFileSync).
function recordObservation(label: string, payload: Record<string, unknown>): void {
	const target = process.env.HAA0209_OBSERVATION_FILE
	if (!target) return
	appendFileSync(target, `${JSON.stringify({ label, ...payload })}\n`, "utf8")
}

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
}))

/* ------------------------------------------------------------------ *
 * SHARED SYNTHETIC FIXTURE IDENTIFIERS (opaque; no real session data)
 * ------------------------------------------------------------------ */

const OCC = "occ_haa0209_a"
const OCC_OTHER = "occ_haa0209_other"
const SESSION = "sess_haa0209_a"
const SESSION_OTHER = "sess_haa0209_other"

const SELECTION: Haa0209Selection = { occurrenceId: OCC, sessionId: SESSION }

function rec(
	spec: Partial<Haa0209EvidenceRecord> & Pick<Haa0209EvidenceRecord, "recordId" | "claim">,
): Haa0209EvidenceRecord {
	return candidateRecord({
		provenance: "synthetic_candidate",
		occurrenceId: OCC,
		sessionId: SESSION,
		attribution: "Attributed",
		availability: "ReadableEvidence",
		payloadTag: 0,
		...spec,
	})
}

const disposables: Array<() => void | Promise<void>> = []
afterEach(async () => {
	while (disposables.length > 0) {
		const dispose = disposables.pop()
		if (dispose) await dispose()
	}
})

/* ------------------------------------------------------------------ *
 * REAL PRODUCTION SEAM FIXTURE — legacy transcript readback (P0, P7)
 * ------------------------------------------------------------------ *
 * Writer: FileSessionService.persistSessionMessages -> SessionManifestStore
 * Reader: a FRESHLY constructed LocalRuntimeHost.readSessionMessages
 *         -> readPersistedMessagesFile
 * Both on a test-owned disposable directory. NOT LIVE; no command executed.
 */

interface LegacyStorageEnv {
	root: string
	sessionsDir: string
	writeLegacySession: (spec: { sessionId: string; messages: SdkMessage[] }) => Promise<{
		messagesPath: string
		persistedBytesBefore: string
	}>
	freshRead: (sessionId: string) => Promise<SdkMessage[]>
	freshSessionStatus: (sessionId: string) => Promise<string | undefined>
	dispose: () => Promise<void>
}

function createLegacyStorageEnv(label: string): LegacyStorageEnv {
	const root = mkdtempSync(join(tmpdir(), `cline-haa0209-${label}-`))
	const sessionsDir = join(root, "sessions")
	mkdirSync(sessionsDir, { recursive: true })
	const service = new FileSessionService(sessionsDir)
	const readers: Array<InstanceType<typeof LocalRuntimeHost>> = []

	const freshReader = (): InstanceType<typeof LocalRuntimeHost> => {
		const reader = new LocalRuntimeHost({
			distinctId: `haa0209-fresh-reader-${label}`,
			sessionService: new FileSessionService(sessionsDir) as never,
		})
		readers.push(reader)
		return reader
	}

	const dispose = async (): Promise<void> => {
		for (const reader of readers) await reader.dispose().catch(() => undefined)
		rmSync(root, { recursive: true, force: true })
	}
	disposables.push(dispose)

	return {
		root,
		sessionsDir,
		writeLegacySession: async ({ sessionId, messages }) => {
			const artifacts = await service.createRootSessionWithArtifacts({
				sessionId,
				source: "cli",
				pid: process.pid,
				interactive: false,
				provider: "haa0209-synthetic",
				model: "haa0209-synthetic",
				cwd: root,
				workspaceRoot: root,
				enableTools: true,
				enableSpawn: false,
				enableTeams: false,
				prompt: "haa0209 synthetic prompt",
				status: "completed",
			})
			await service.persistSessionMessages(sessionId, messages as never)
			const persistedBytesBefore = readFileSync(artifacts.messagesPath, "utf8")
			return { messagesPath: artifacts.messagesPath, persistedBytesBefore }
		},
		freshRead: async (sessionId) => freshReader().readSessionMessages(sessionId),
		freshSessionStatus: async (sessionId) => {
			const row = await freshReader().getSession(sessionId)
			return row?.status
		},
		dispose,
	}
}

/** Synthetic legacy transcript: intent (tool_use) + result (tool_result is_error). */
function legacyTranscriptMessages(): SdkMessage[] {
	return [
		{
			role: "user",
			content: '<user_input mode="act">haa0209 synthetic prompt</user_input>',
		} as unknown as SdkMessage,
		{
			role: "assistant",
			content: [{ type: "tool_use", id: OCC, name: "run_commands", input: { commands: ["synthetic"] } }],
		} as unknown as SdkMessage,
		{
			role: "user",
			content: [{ type: "tool_result", tool_use_id: OCC, content: "synthetic result", is_error: true }],
		} as unknown as SdkMessage,
	]
}

/** Any admission/decision/approval-shaped key present anywhere in a value. */
function findAdmissionShapedKeys(value: unknown, path = "$"): string[] {
	if (Array.isArray(value)) {
		return value.flatMap((item, i) => findAdmissionShapedKeys(item, `${path}[${i}]`))
	}
	if (value && typeof value === "object") {
		return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
			const hits = /admi|decision|approv|grant|deniedBy/i.test(key) ? [`${path}.${key}`] : []
			return [...hits, ...findAdmissionShapedKeys(child, `${path}.${key}`)]
		})
	}
	return []
}

/* ------------------------------------------------------------------ *
 * PASSIVE DOCUMENT ROUNDTRIP HELPERS (test-owned disposable storage)
 * ------------------------------------------------------------------ */

function writeCandidateDocument(label: string, doc: Haa0209EvidenceDocumentInput) {
	const root = mkdtempSync(join(tmpdir(), `cline-haa0209-doc-${label}-`))
	const path = join(root, "evidence.json")
	writeFileSync(path, serializeEvidenceDocument(doc), "utf8")
	disposables.push(() => rmSync(root, { recursive: true, force: true }))
	return { root, path }
}

function readCandidateDocument(path: string) {
	const raw = existsSync(path) ? readFileSync(path, "utf8") : null
	return readEvidenceDocumentFromText(raw)
}

/** Runs the whole passive route: serialize -> write -> read -> classify. */
function roundtripClassify(doc: Haa0209EvidenceDocumentInput, label: string) {
	const { path } = writeCandidateDocument(label, doc)
	const read = readCandidateDocument(path)
	expect(read.status).toBe("readable")
	if (read.status !== "readable") throw new Error(`document was not readable: ${read.status}`)
	return {
		read,
		classification: classifyHistoricalEvidence(read.records, read.acknowledgments, SELECTION),
	}
}

/* ================================================================== *
 * P0 — EXISTING LEGACY TRANSCRIPT / READBACK (REAL_PRODUCTION_SEAM)
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P0 existing legacy transcript/readback", () => {
	it("preserves incumbent legacy content, result semantics and status; invents no admission fact", async () => {
		const env = createLegacyStorageEnv("p0")
		const sessionId = "sess_haa0209_p0"
		const messages = legacyTranscriptMessages()
		const { messagesPath, persistedBytesBefore } = await env.writeLegacySession({ sessionId, messages })

		const readBack = await env.freshRead(sessionId)
		const status = await env.freshSessionStatus(sessionId)

		// Incumbent content and result semantics preserved verbatim. The production
		// writer mints an incumbent message `id` per message — an ordinary metadata
		// field, NOT an admission fact — so content is compared structurally.
		expect(readBack.length).toBe(messages.length)
		expect(readBack.map((m) => (m as unknown as Record<string, unknown>).role)).toEqual(
			messages.map((m) => (m as unknown as Record<string, unknown>).role),
		)
		expect(readBack.map((m) => (m as unknown as Record<string, unknown>).content)).toEqual(
			messages.map((m) => (m as unknown as Record<string, unknown>).content),
		)
		const resultPart = (readBack[2].content as unknown as Array<Record<string, unknown>>)[0]
		expect(resultPart).toMatchObject({ type: "tool_result", tool_use_id: OCC, is_error: true })
		expect(status).toBe("completed")

		// No invented admission/decision fact anywhere in the persisted bytes.
		const persistedText = readFileSync(messagesPath, "utf8")
		expect(persistedText).toBe(persistedBytesBefore)
		expect(findAdmissionShapedKeys(readBack)).toEqual([])

		// Mapping the legacy readback to candidate facts: intent + result only.
		const legacyRecords: Haa0209EvidenceRecord[] = [
			rec({
				recordId: "legacy-intent",
				claim: "ClaimIntentOnly",
				occurrenceId: OCC,
				sessionId,
				payloadTag: 1,
			}),
			rec({
				recordId: "legacy-result",
				claim: "ClaimErrorResult",
				occurrenceId: OCC,
				sessionId,
				payloadTag: 2,
			}),
		]
		const classification = classifyHistoricalEvidence(legacyRecords, [], {
			occurrenceId: OCC,
			sessionId,
		})
		expect(classification.decision).toBe("DecisionNotRecorded")
		expect(classification.invocation).toBe("InvocationNotRecorded")
		expect(classification.outcome).toBe("OutcomeRecorded")
		expect(classification.durabilityClaim).toBe("DurabilityNotEstablished")

		recordObservation("P0", {
			evidenceClass: "REAL_PRODUCTION_SEAM+SYNTHETIC_REAL",
			readBackMessageCount: readBack.length,
			resultIsError: resultPart.is_error,
			status,
			admissionShapedKeys: findAdmissionShapedKeys(readBack),
			decision: classification.decision,
			outcome: classification.outcome,
		})
	})
})

/* ================================================================== *
 * P1 — ATTRIBUTABLE SYNTHETIC HISTORICAL DECISION (SYNTHETIC_CANDIDATE)
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P1 attributable synthetic historical decision", () => {
	it("roundtrips a candidate admission record and reports provenance explicitly synthetic", () => {
		const admission = rec({ recordId: "adm-1", claim: "ClaimAdmission", payloadTag: 7 })
		const { read, classification } = roundtripClassify(
			{ records: [admission], acknowledgments: [] },
			"p1",
		)

		expect(read.records).toEqual([admission])
		expect(classification.decision).toBe("DecisionRecordedAdmission")
		expect(classification.invocation).toBe("InvocationNotRecorded")
		expect(classification.outcome).toBe("OutcomeNotRecorded")
		expect(classification.persistence).toBe("PersistenceAckUnknown")
		// Provenance is carried unchanged and reported as SYNTHETIC — never upgraded.
		expect(classification.provenance.syntheticCandidateRecordIds).toEqual(["adm-1"])
		expect(classification.provenance.unestablishedRecordIds).toEqual([])
		// Constant non-claims hold even for a positive decision.
		expect(classification.durabilityClaim).toBe("DurabilityNotEstablished")
		expect(classification.currentAuthorization).toBe("AuthorizationNeverConferred")
		expect(classification.externalEffect).toBe("EffectNotEstablished")
		expect(classification.retryPosture).toBe("NoRetryRecommended")

		recordObservation("P1", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			roundtripReadStatus: read.status,
			decision: classification.decision,
			provenance: classification.provenance,
		})
	})

	it("does NOT yield a positive decision from provenance-unestablished records", () => {
		const unestablished = rec({
			recordId: "adm-unest",
			claim: "ClaimAdmission",
			provenance: "unestablished",
		})
		const classification = classifyHistoricalEvidence([unestablished], [], SELECTION)
		expect(classification.decision).toBe("DecisionUnavailable")
		expect(classification.provenance.unestablishedRecordIds).toEqual(["adm-unest"])
		expect(classification.provenance.syntheticCandidateRecordIds).toEqual([])
	})
})

/* ================================================================== *
 * P2 — OUTCOME WITHOUT DECISION
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P2 outcome without decision", () => {
	it("preserves the outcome while admission stays unrecorded", () => {
		const result = rec({ recordId: "res-1", claim: "ClaimResult" })
		const classification = classifyHistoricalEvidence([result], [], SELECTION)
		expect(classification.outcome).toBe("OutcomeRecorded")
		expect(classification.decision).toBe("DecisionNotRecorded")
		expect(classification.invocation).toBe("InvocationNotRecorded")

		const errorResult = rec({ recordId: "err-1", claim: "ClaimErrorResult" })
		const errorClassification = classifyHistoricalEvidence([errorResult], [], SELECTION)
		expect(errorClassification.outcome).toBe("OutcomeRecorded")
		expect(errorClassification.decision).toBe("DecisionNotRecorded")

		recordObservation("P2", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			resultDecision: classification.decision,
			resultOutcome: classification.outcome,
			errorDecision: errorClassification.decision,
			errorOutcome: errorClassification.outcome,
		})
	})
})

/* ================================================================== *
 * P3 — DISTINCT OCCURRENCE OR UNRESOLVED REVISION
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P3 distinct occurrence / unresolved revision", () => {
	it("makes no positive misattribution for another occurrence or another session", () => {
		const otherOccurrence = rec({
			recordId: "other-occ",
			claim: "ClaimAdmission",
			occurrenceId: OCC_OTHER,
		})
		const otherSession = rec({
			recordId: "other-session",
			claim: "ClaimAdmission",
			sessionId: SESSION_OTHER,
		})
		const classification = classifyHistoricalEvidence([otherOccurrence, otherSession], [], SELECTION)
		expect(classification.decision).toBe("DecisionNotRecorded")
		expect(classification.persistence).toBe("PersistenceUnavailable")

		// A record explicitly marked Unrelated is likewise excluded.
		const explicitlyUnrelated = rec({
			recordId: "unrelated",
			claim: "ClaimAdmission",
			attribution: "Unrelated",
		})
		expect(classifyHistoricalEvidence([explicitlyUnrelated], [], SELECTION).decision).toBe(
			"DecisionNotRecorded",
		)
	})

	it("keeps ambiguous identity and unknown revision correspondence uncertain (never positive)", () => {
		const ambiguous = rec({
			recordId: "amb-1",
			claim: "ClaimAdmission",
			attribution: "AmbiguousIdentity",
		})
		const revUnknown = rec({
			recordId: "rev-1",
			claim: "ClaimAdmission",
			attribution: "RevisionUnknown",
		})
		expect(classifyHistoricalEvidence([ambiguous], [], SELECTION).decision).toBe("DecisionUnavailable")
		expect(classifyHistoricalEvidence([revUnknown], [], SELECTION).decision).toBe("DecisionUnavailable")

		// No cross-session inference: selected session but record names none -> ambiguous.
		const noSession = candidateRecord({
			provenance: "synthetic_candidate",
			recordId: "no-session",
			occurrenceId: OCC,
			attribution: "Attributed",
			claim: "ClaimAdmission",
			availability: "ReadableEvidence",
			payloadTag: 0,
		})
		expect(classifyHistoricalEvidence([noSession], [], SELECTION).decision).toBe("DecisionUnavailable")

		recordObservation("P3", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			ambiguousDecision: classifyHistoricalEvidence([ambiguous], [], SELECTION).decision,
			revisionUnknownDecision: classifyHistoricalEvidence([revUnknown], [], SELECTION).decision,
			noSessionDecision: classifyHistoricalEvidence([noSession], [], SELECTION).decision,
		})
	})
})

/* ================================================================== *
 * P4 — MISSING, MALFORMED, INCOMPATIBLE OR UNAVAILABLE RECORD
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P4 missing/malformed/incompatible/unavailable", () => {
	it("classifies each non-readable input explicitly without a misleading default", () => {
		// absent file
		const missingPath = join(tmpdir(), "cline-haa0209-does-not-exist-", "evidence.json")
		expect(readCandidateDocument(missingPath)).toEqual({ status: "absent" })
		// empty text
		expect(readEvidenceDocumentFromText("   ")).toEqual({ status: "absent" })
		// malformed JSON
		expect(readEvidenceDocumentFromText("{ not json").status).toBe("malformed")
		// non-object top level
		expect(readEvidenceDocumentFromText("[1,2,3]").status).toBe("malformed")
		// incompatible: schema tag mismatch at document level
		expect(
			readEvidenceDocumentFromText(
				JSON.stringify({ schema: "other", records: [], acknowledgments: [] }),
			).status,
		).toBe("incompatible")
		// incompatible: record-level enum not recognized
		const badRecord = readEvidenceDocumentFromText(
			JSON.stringify({
				schema: HAA0209_SCHEMA,
				records: [
					{
						schema: HAA0209_SCHEMA,
						recordId: "r",
						occurrenceId: OCC,
						provenance: "synthetic_candidate",
						attribution: "Attributed",
						claim: "ClaimMadeUp",
						availability: "ReadableEvidence",
						payloadTag: 0,
					},
				],
				acknowledgments: [],
			}),
		)
		expect(badRecord.status).toBe("incompatible")
		// incompatible: missing required field
		const missingField = readEvidenceDocumentFromText(
			JSON.stringify({
				schema: HAA0209_SCHEMA,
				records: [],
				acknowledgments: [{ claim: "ClaimAdmission" }],
			}),
		)
		expect(missingField.status).toBe("incompatible")

		// A readable but UNAVAILABLE record is an unresolved candidate: never positive,
		// never a "not recorded" default.
		const unavailable = rec({
			recordId: "unavail-1",
			claim: "ClaimAdmission",
			availability: "UnavailableEvidence",
		})
		const unavailableClassification = classifyHistoricalEvidence([unavailable], [], SELECTION)
		expect(unavailableClassification.decision).toBe("DecisionUnavailable")

		recordObservation("P4", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			absent: true,
			malformed: true,
			incompatibleSchema: readEvidenceDocumentFromText(JSON.stringify({ schema: "other" })).status,
			incompatibleRecord: badRecord.status,
			unavailableDecision: unavailableClassification.decision,
		})
	})
})

/* ================================================================== *
 * P5 — CONTRADICTORY CANDIDATE EVIDENCE
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P5 contradictory candidate evidence", () => {
	it("reports explicit conflict independent of order and payload slot", () => {
		const admission = rec({ recordId: "adm-x", claim: "ClaimAdmission", payloadTag: 1 })
		const denial = rec({ recordId: "den-x", claim: "ClaimDenial", payloadTag: 2 })
		const forward = classifyHistoricalEvidence([admission, denial], [], SELECTION)
		const reversed = classifyHistoricalEvidence([denial, admission], [], SELECTION)
		expect(forward.decision).toBe("DecisionConflicting")
		expect(reversed.decision).toBe("DecisionConflicting")
		expect(forward.decision).toBe(reversed.decision)

		// Payload slot is irrelevant to the interpretation.
		const admissionOtherPayload = { ...admission, payloadTag: 99 }
		expect(classifyHistoricalEvidence([admissionOtherPayload, denial], [], SELECTION).decision).toBe(
			"DecisionConflicting",
		)

		// A positive admission plus an unresolved denial candidate is also a conflict.
		const unresolvedDenial = rec({
			recordId: "den-unres",
			claim: "ClaimDenial",
			attribution: "AmbiguousIdentity",
		})
		expect(classifyHistoricalEvidence([admission, unresolvedDenial], [], SELECTION).decision).toBe(
			"DecisionConflicting",
		)

		recordObservation("P5", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			forwardDecision: forward.decision,
			reversedDecision: reversed.decision,
			orderIndependent: forward.decision === reversed.decision,
		})
	})
})

/* ================================================================== *
 * P6 — ACKNOWLEDGMENT RECORDED FOR ONE FACT ONLY
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P6 record-scoped acknowledgment", () => {
	it("does not propagate acknowledgment across records or facts; readable vs acknowledged stay distinct", () => {
		const admission = rec({ recordId: "rec-adm", claim: "ClaimAdmission" })
		const result = rec({ recordId: "rec-res", claim: "ClaimResult" })
		// Acknowledgment observed ONLY for (rec-adm, ClaimAdmission).
		const acks: Haa0209Acknowledgment[] = [{ recordId: "rec-adm", claim: "ClaimAdmission" }]
		const classification = classifyHistoricalEvidence([admission, result], acks, SELECTION)

		// Aggregate persistence property: ack established for SOME attributed readable record.
		expect(classification.persistence).toBe("PersistenceAckEstablished")
		// Record-scoped facts: ONLY the exact (recordId, claim) pair is acknowledged.
		expect(classification.acknowledgmentScope.acknowledged).toEqual([
			{ recordId: "rec-adm", claim: "ClaimAdmission" },
		])
		expect(classification.acknowledgmentScope.acknowledged).not.toContainEqual({
			recordId: "rec-res",
			claim: "ClaimResult",
		})
		expect(classification.acknowledgmentScope.acknowledged).not.toContainEqual({
			recordId: "rec-adm",
			claim: "ClaimResult",
		})
		// rec-res remains READABLE but NOT acknowledged.
		expect(classification.acknowledgmentScope.readableWithoutAcknowledgmentRecordIds).toEqual([
			"rec-res",
		])

		// An ack for a DIFFERENT fact of the SAME record establishes no acknowledgment.
		const crossFact = classifyHistoricalEvidence(
			[admission],
			[{ recordId: "rec-adm", claim: "ClaimResult" }],
			SELECTION,
		)
		expect(crossFact.persistence).toBe("PersistenceAckUnknown")
		expect(crossFact.acknowledgmentScope.acknowledged).toEqual([])
		expect(crossFact.acknowledgmentScope.readableWithoutAcknowledgmentRecordIds).toEqual(["rec-adm"])

		// Readable is NOT acknowledged: no ack observation -> AckUnknown, still readable.
		const readableOnly = classifyHistoricalEvidence([admission], [], SELECTION)
		expect(readableOnly.persistence).toBe("PersistenceAckUnknown")
		expect(readableOnly.acknowledgmentScope.acknowledged).toEqual([])

		recordObservation("P6", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			aggregatePersistence: classification.persistence,
			recordScopedAcknowledged: classification.acknowledgmentScope.acknowledged,
			readableWithoutAck: classification.acknowledgmentScope.readableWithoutAcknowledgmentRecordIds,
			crossFactPersistence: crossFact.persistence,
		})
	})
})

/* ================================================================== *
 * P7 — LEGACY CONTENT AND MISSING OPTIONAL INFORMATION
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P7 legacy content / missing optional information", () => {
	it("keeps a legacy observation unclassified (never upgraded) and needs no backfill", () => {
		const legacy = rec({ recordId: "legacy-1", claim: "ClaimLegacyObservation" })
		const classification = classifyHistoricalEvidence([legacy], [], SELECTION)
		expect(classification.decision).toBe("DecisionNotRecorded")
		expect(classification.outcome).toBe("OutcomeNotRecorded")
		expect(classification.invocation).toBe("InvocationNotRecorded")

		// A document whose records omit the OPTIONAL sessionId is still readable: the
		// optional field is not fabricated and no fake admission marker is produced.
		const noOptional: Haa0209EvidenceRecord[] = [
			candidateRecord({
				provenance: "synthetic_candidate",
				recordId: "legacy-no-session",
				occurrenceId: OCC,
				attribution: "Attributed",
				claim: "ClaimLegacyObservation",
				availability: "ReadableEvidence",
				payloadTag: 0,
			}),
		]
		const docText = serializeEvidenceDocument({ records: noOptional, acknowledgments: [] })
		const read = readEvidenceDocumentFromText(docText)
		expect(read.status).toBe("readable")
		if (read.status !== "readable") throw new Error("expected readable")
		expect(read.records[0].sessionId).toBeUndefined()
		// Without a selected session, the legacy record is attributed by occurrence only.
		const classificationNoSession = classifyHistoricalEvidence(read.records, read.acknowledgments, {
			occurrenceId: OCC,
		})
		expect(classificationNoSession.decision).toBe("DecisionNotRecorded")

		recordObservation("P7", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			legacyDecision: classification.decision,
			sessionOptional: read.records[0].sessionId === undefined,
		})
	})

	it("does not backfill: the persisted legacy transcript bytes are unchanged by reading", async () => {
		const env = createLegacyStorageEnv("p7")
		const sessionId = "sess_haa0209_p7"
		const { messagesPath, persistedBytesBefore } = await env.writeLegacySession({
			sessionId,
			messages: legacyTranscriptMessages(),
		})
		await env.freshRead(sessionId)
		await env.freshSessionStatus(sessionId)
		// No migration/backfill of the legacy bytes occurred.
		expect(readFileSync(messagesPath, "utf8")).toBe(persistedBytesBefore)
		expect(findAdmissionShapedKeys(JSON.parse(readFileSync(messagesPath, "utf8")))).toEqual([])
	})
})

/* ================================================================== *
 * P8 — HISTORICAL OBSERVATION CONSERVATION (NO AUTHORITY / EFFECT / RETRY)
 * ================================================================== */

const P8_CONSERVATION_INPUTS: Haa0209EvidenceRecord[][] = [
	[],
	[rec({ recordId: "a", claim: "ClaimAdmission" })],
	[rec({ recordId: "d", claim: "ClaimDenial" })],
	[rec({ recordId: "a2", claim: "ClaimAdmission" }), rec({ recordId: "d2", claim: "ClaimDenial" })],
	[rec({ recordId: "r", claim: "ClaimResult" })],
	[rec({ recordId: "i", claim: "ClaimInvocationObserved" })],
	[rec({ recordId: "n", claim: "ClaimNonInvocationRecorded" })],
	[rec({ recordId: "lg", claim: "ClaimLegacyObservation" })],
	[rec({ recordId: "un", claim: "ClaimAdmission", availability: "UnavailableEvidence" })],
]

describe("ACT-CLINEMM-HAA-02-09 — P8 historical observation conservation", () => {
	it("never confers authority, effect or retry for any synthetic input", () => {
		for (const records of P8_CONSERVATION_INPUTS) {
			const c = classifyHistoricalEvidence(records, [], SELECTION)
			expect(c.durabilityClaim).toBe("DurabilityNotEstablished")
			expect(c.currentAuthorization).toBe("AuthorizationNeverConferred")
			expect(c.externalEffect).toBe("EffectNotEstablished")
			expect(c.retryPosture).toBe("NoRetryRecommended")
		}
	})

	it("its candidate module has no operational dependency and exports nothing that can act", () => {
		const moduleSource = readFileSync(
			join(__dirname, "fixtures", "haa0209.passive-admission-evidence-representation.ts"),
			"utf8",
		)
		// No imports at all: it cannot reach a controller, runtime, store or provider.
		expect(/^\s*import\s/m.test(moduleSource)).toBe(false)
		// No write/exec/network primitives in the candidate module.
		expect(/\b(writeFile|writeFileSync|appendFile|appendFileSync|execSync|spawn|fetch|axios)\b/.test(moduleSource)).toBe(
			false,
		)
		// No exported symbol named like an operational action.
		const exportNames = [...moduleSource.matchAll(/export\s+(?:function|const)\s+(\w+)/g)].map(
			(m) => m[1],
		)
		expect(exportNames.length).toBeGreaterThan(0)
		for (const name of exportNames) {
			expect(/invoke|dispatch|execute|approve|retry|recover|resume|schedule|grant|authorize/i.test(name)).toBe(
				false,
			)
		}

		recordObservation("P8", {
			evidenceClass: "SYNTHETIC_CANDIDATE",
			inputCases: P8_CONSERVATION_INPUTS.length,
			constantNonClaims: true,
			moduleImports: false,
			exportNames,
		})
	})
})

/* ================================================================== *
 * P9 — SAFE FIXTURE / RELEVANT SOURCE CORRESPONDENCE
 * ================================================================== */

describe("ACT-CLINEMM-HAA-02-09 — P9 safe fixture / source correspondence", () => {
	it("keeps every candidate artifact under a test-owned disposable root and cleans up", () => {
		const root = mkdtempSync(join(tmpdir(), "cline-haa0209-p9-"))
		const path = join(root, "evidence.json")
		const doc: Haa0209EvidenceDocumentInput = {
			records: [rec({ recordId: "p9-adm", claim: "ClaimAdmission" })],
			acknowledgments: [],
		}
		writeFileSync(path, serializeEvidenceDocument(doc), "utf8")
		expect(path.startsWith(tmpdir())).toBe(true)
		expect(readCandidateDocument(path).status).toBe("readable")
		rmSync(root, { recursive: true, force: true })
		expect(existsSync(root)).toBe(false)

		// Source correspondence classification (recorded, not asserted as production).
		recordObservation("P9", {
			candidateEvidenceClass: "SYNTHETIC_CANDIDATE",
			legacyReadbackEvidenceClass: "REAL_PRODUCTION_SEAM",
			fixtureRoot: "mkdtempSync(tmpdir())",
			producerCorrespondence: "NOT_ESTABLISHED",
		})
	})
})
