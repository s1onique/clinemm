/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01) — the decisive
 * VERTICAL production-seam witness.
 *
 * EVIDENCE CLASSIFICATION: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL.
 *
 * The REAL incumbent writer (`recordProviderRequestCapture`) writes a
 * REAL record into a REAL isolated capture root. The REAL consolidated
 * incident acquisition path (`collectEvidenceInventory`) and the REAL
 * ZIP writer (`buildAutomaticIncidentExportBundle` +
 * `writeAutomaticIncidentZip`) then produce the REAL archive, which is
 * DECOMPRESSED and inspected.
 *
 * This is NOT a live provider observation: the provider activity itself
 * is synthetic. What is qualified here is the COMPOSITION of the real
 * writer, the real acquisition and the real export.
 *
 * THE RED THIS ACT REPAIRED
 * --------------------------
 * At ENTRY_HEAD the `provider_request_capture` source was a STATIC
 * EXCLUSION in the evidence inventory: it had no member path, so the
 * consolidated ZIP could never contain a provider-request record. This
 * file establishes the GREEN against that RED.
 *
 * THE OBLIGATIONS
 * ---------------
 *   P1 — the vertical witness: a REAL persisted record survives into
 *        the REAL archive.
 *   P2 — task isolation and continuation: another task's records, and
 *        uncorrelated records, are NEVER admitted.
 *   P3 — provenance conservation: complete / partial / unavailable
 *        keep their AG-04 semantics; no identity is fabricated.
 *   P4 — the privacy discriminator: a REAL `full`-mode capture holding
 *        synthetic sentinels contributes NO raw payload and NO unknown
 *        metadata to the projection, and the source file is unchanged.
 *   P5 — request cardinality and attempts: retries and repeated
 *        observations are NOT collapsed.
 *   P6 — missing and malformed evidence: the export still succeeds and
 *        the accounting is truthful.
 *   P7 — bounds and isolation: the bound is respected and the omitted
 *        records are accounted for.
 *   P8 — incumbent conservation: the provider payload, the AG-04
 *        semantics and the DPRC-01 effective mode are unchanged.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	buildInstructionCompositionProvenance,
	type GatewayStreamRequest,
	INSTRUCTION_PROVENANCE_METADATA_KEY,
} from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
} from "@/sdk/automatic-incident-capture"
import {
	buildAutomaticIncidentExportBundle,
	EXPORT_ARCHIVE_PATHS,
	writeAutomaticIncidentZip,
} from "@/sdk/automatic-incident-export"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
// The REAL provider-request capture WRITER.
//
// It is imported from the SOURCE path rather than from the
// `@cline/llms` package root, because the writer is not part of that
// package's public export. The source import keeps the witness
// bound to the exact code under test, and it is the same file the
// runtime executes.
import { recordProviderRequestCapture } from "../../../../../sdk/packages/llms/src/providers/provider-request-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION = "prx01-session-1796844805823"
const TASK = "prx01-task-1796844805823"
const OTHER_SESSION = "prx01-other-session-1796844805823"

const PROVIDER_MEMBER = "evidence-provider-request-captures.jsonl"

/**
 * The synthetic sentinels. NONE of them may reach the projection.
 */
const SENTINELS = {
	rawPayload: "sentinel-RAWPACKET-7d1c2b",
	apiKey: "sk-sentinel-PROVIDER-9f3a2b",
	unknownMetadata: "sentinel-UNKNOWNMETA-4c7d1e",
	absolutePath: "/Users/sentinel-user/secret/workspace/file.txt",
}

let tmp: string
let captureRoot: string
let savedMode: string | undefined
let savedDir: string | undefined
let savedCleanup: string | undefined

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "prx01-export-"))
	captureRoot = join(tmp, "provider-request-captures")
	savedMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST
	savedDir = process.env.CLINE_CAPTURE_DIR
	savedCleanup = process.env.CLINE_CAPTURE_CLEANUP
	process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary"
	process.env.CLINE_CAPTURE_DIR = captureRoot
	process.env.CLINE_CAPTURE_CLEANUP = "off"
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(true)
})

afterEach(() => {
	if (savedMode === undefined) delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST
	else process.env.CLINE_CAPTURE_PROVIDER_REQUEST = savedMode
	if (savedDir === undefined) delete process.env.CLINE_CAPTURE_DIR
	else process.env.CLINE_CAPTURE_DIR = savedDir
	if (savedCleanup === undefined) delete process.env.CLINE_CAPTURE_CLEANUP
	else process.env.CLINE_CAPTURE_CLEANUP = savedCleanup
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	if (tmp && existsSync(tmp)) rmSync(tmp, { recursive: true, force: true })
})

/**
 * A gateway request carrying the incumbent correlation fields.
 */
function makeGatewayRequest(correlation: Record<string, unknown>, provenance?: unknown): GatewayStreamRequest {
	return {
		providerId: "test-provider",
		modelId: "test-model",
		messages: [],
		metadata: {
			...correlation,
			...(provenance === undefined ? {} : { [INSTRUCTION_PROVENANCE_METADATA_KEY]: provenance }),
		},
	}
}

/**
 * A COMPLETE AG-04 provenance carrier, minted by the REAL builder.
 */
function completeProvenance(): unknown {
	return buildInstructionCompositionProvenance([
		{
			sourceId: "AGENTS.md",
			scope: "workspace",
			contentSha256: "a".repeat(64),
			name: "AGENTS.md",
		},
	])
}

/**
 * Write a REAL capture record through the REAL writer.
 */
function writeRealCapture(input: {
	correlation: Record<string, unknown>
	provenance?: unknown
	payload?: unknown
	mode?: "summary" | "full"
}): void {
	const previousMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST
	// The helper honours the caller's EXPLICIT mode and otherwise leaves
	// the ambient mode alone, so a test that sets "off" really observes
	// the writer's disabled behaviour.
	if (input.mode !== undefined) {
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = input.mode
	}
	try {
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(input.correlation, input.provenance),
			payload: input.payload ?? { messages: [{ role: "user", content: "go" }] },
		})
	} finally {
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = previousMode
	}
}

/**
 * The capture records the REAL writer produced.
 */
function realCaptureFiles(): string[] {
	if (!existsSync(captureRoot)) return []
	return readdirSync(captureRoot)
		.filter((f) => f.endsWith(".provider-request.json"))
		.sort()
}

/**
 * The REAL incident, captured through the REAL capture path.
 */
function openIncident(taskId = TASK, sessionId = SESSION) {
	return captureAutomaticIncident({
		identity: {
			sessionId,
			taskId,
			epoch: 1,
			barrierId: "prx01-barrier",
			coordinatorInstanceId: "prx01-coord",
			extensionHostInstanceId: "prx01-host",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: { holdReason: "unresolved_containment_failure" },
		blockingJobIds: [],
	})
}

/**
 * Drive the REAL consolidated export and return the DECOMPRESSED members.
 */
async function exportMembers(): Promise<{
	members: Record<string, string>
	providerRecords: Array<Record<string, unknown>>
	indexEntries: Array<Record<string, unknown>>
}> {
	const incident = openIncident()
	expect(incident).toBeDefined()
	const inventory = collectEvidenceInventory({
		taskId: TASK,
		sessionId: SESSION,
	})
	const bundle = buildAutomaticIncidentExportBundle({
		incident: incident!,
		buildIdentity: {
			schemaVersion: 1,
			provenanceVerification: "UNOBSERVED",
			runtimeInstanceId: "prx01-test",
			extensionVersion: "9.9.9-test",
			hostPlatform: "darwin",
			hostArchitecture: "arm64",
			verificationNote: "no build provenance artifact was present",
		},
		evidenceInventory: inventory,
	})
	const zipPath = join(tmp, "clinemm-incident.zip")
	await writeAutomaticIncidentZip(bundle, zipPath)
	const outDir = join(tmp, "unzipped")
	execFileSync("unzip", ["-q", zipPath, "-d", outDir], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const entry of readdirSync(outDir)) {
		members[entry] = readFileSync(join(outDir, entry), "utf8")
	}
	const providerRecords = (members[PROVIDER_MEMBER] ?? "")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	const indexEntries = (
		JSON.parse(members["evidence-index.json"]) as {
			entries: Array<Record<string, unknown>>
		}
	).entries
	return { members, providerRecords, indexEntries }
}

describe("PRX-01: the provider-request evidence reaches the consolidated incident ZIP", () => {
	it("P1 — a REAL persisted record survives into the REAL archive", async () => {
		// The REAL writer produces a REAL record.
		writeRealCapture({
			correlation: {
				sessionId: SESSION,
				taskId: TASK,
				runId: "run_prx01_1",
				iteration: 7,
				modelRequestId: "model_request_prx01_1",
				__clineModelBehaviorRequestId: "req_prx01_1",
				providerId: "test-provider",
				modelId: "test-model",
			},
			provenance: completeProvenance(),
		})
		expect(realCaptureFiles().length).toBe(1)

		const { members, providerRecords, indexEntries } = await exportMembers()

		// The member EXISTS in the decompressed archive.
		expect(Object.keys(members).sort()).toEqual([...EXPORT_ARCHIVE_PATHS].sort())
		expect(members[PROVIDER_MEMBER]).toBeDefined()

		// The record SURVIVED with its identity, stage, mode and provenance.
		expect(providerRecords.length).toBe(1)
		const record = providerRecords[0]
		expect(record.captureStage).toBe("ai_sdk_prompt")
		expect(record.mode).toBe("summary")
		const correlation = record.correlation as Record<string, unknown>
		expect(correlation.sessionId).toBe(SESSION)
		expect(correlation.taskId).toBe(TASK)
		expect(correlation.runId).toBe("run_prx01_1")
		expect(correlation.iteration).toBe(7)
		expect(correlation.modelRequestId).toBe("model_request_prx01_1")
		expect(correlation.providerId).toBe("test-provider")
		expect(correlation.modelId).toBe("test-model")

		// The index classifies the family as a canonical, TASK_SCOPED,
		// AVAILABLE source — never as an excluded one.
		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry).toBeDefined()
		expect(entry?.membership).toBe("canonical")
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.identityScope).toBe("TASK_SCOPED")
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.memberPath).toBe(PROVIDER_MEMBER)
	})

	it("P2 — another task's records and uncorrelated records are NEVER admitted", async () => {
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, runId: "run_prx01_1", iteration: 1 },
		})
		// Another task, with OVERLAPPING content.
		writeRealCapture({
			correlation: { sessionId: OTHER_SESSION, taskId: "other-task", runId: "run_prx01_2", iteration: 1 },
		})
		// An UNCORRELATED capture: no session identity at all.
		writeRealCapture({
			correlation: { providerId: "test-provider", modelId: "test-model" },
		})
		expect(realCaptureFiles().length).toBe(3)

		const { providerRecords, indexEntries } = await exportMembers()

		// ONLY the subject's record is exported.
		expect(providerRecords.length).toBe(1)
		expect((providerRecords[0].correlation as Record<string, unknown>).sessionId).toBe(SESSION)

		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry?.excludedRecordCount).toBe(2)
	})

	it("P3 — the AG-04 provenance semantics are conserved", async () => {
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
			provenance: completeProvenance(),
		})
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 },
			provenance: {
				availability: "partial",
				documents: [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "b".repeat(64) }],
			},
		})
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 3 },
			provenance: { availability: "unavailable", documents: [] },
		})

		const { providerRecords } = await exportMembers()
		expect(providerRecords.length).toBe(3)
		const byIteration = new Map(providerRecords.map((r) => [(r.correlation as Record<string, unknown>).iteration, r]))

		// COMPLETE keeps its composition identity and its documents.
		const complete = byIteration.get(1)?.instructionProvenance as Record<string, unknown>
		expect(complete.availability).toBe("complete")
		expect(complete.observationStage).toBe("ai_sdk_prompt")
		expect(typeof complete.compositionSha256).toBe("string")
		expect((complete.compositionSha256 as string).length).toBe(64)
		expect((complete.documents as unknown[]).length).toBe(1)

		// PARTIAL stays partial and acquires NO identity.
		const partial = byIteration.get(2)?.instructionProvenance as Record<string, unknown>
		expect(partial.availability).toBe("partial")
		expect(partial.compositionSha256).toBeUndefined()
		expect((partial.documents as unknown[]).length).toBe(1)

		// UNAVAILABLE acquires no identity and no document.
		const unavailable = byIteration.get(3)?.instructionProvenance as Record<string, unknown>
		expect(unavailable.availability).toBe("unavailable")
		expect(unavailable.compositionSha256).toBeUndefined()
		expect((unavailable.documents as unknown[]).length).toBe(0)
	})

	it("P4 — the privacy discriminator: a REAL full-mode capture leaks NOTHING", async () => {
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
			mode: "full",
			payload: {
				messages: [{ role: "user", content: SENTINELS.rawPayload }],
				authorization: `Bearer ${SENTINELS.apiKey}`,
				systemPrompt: SENTINELS.rawPayload,
				toolInput: { path: SENTINELS.absolutePath },
			},
		})
		const files = realCaptureFiles()
		expect(files.length).toBe(1)
		const sourcePath = join(captureRoot, files[0])
		const sourceBefore = readFileSync(sourcePath, "utf8")
		// The REAL full-mode record DOES carry the raw payload.
		expect(sourceBefore).toContain(SENTINELS.rawPayload)

		const { members, providerRecords } = await exportMembers()

		// The required SAFE metadata survives.
		expect(providerRecords.length).toBe(1)
		expect((providerRecords[0].correlation as Record<string, unknown>).sessionId).toBe(SESSION)
		expect(providerRecords[0].mode).toBe("full")

		// NO sentinel reaches the projection.
		const projection = members[PROVIDER_MEMBER]
		expect(projection).not.toContain(SENTINELS.rawPayload)
		expect(projection).not.toContain(SENTINELS.apiKey)
		expect(projection).not.toContain(SENTINELS.absolutePath)
		// The RAW payload field is absent from the projection entirely.
		expect(projection).not.toContain('"payload"')
		expect(providerRecords[0].payload).toBeUndefined()

		// The SOURCE capture file is NOT modified.
		expect(readFileSync(sourcePath, "utf8")).toBe(sourceBefore)
	})

	it("P5 — retries and repeated observations are NOT collapsed", async () => {
		// Three observations of the SAME logical request identity.
		for (let i = 0; i < 3; i++) {
			writeRealCapture({
				correlation: {
					sessionId: SESSION,
					taskId: TASK,
					iteration: 1,
					modelRequestId: "model_request_shared",
					__clineModelBehaviorRequestId: "req_shared",
				},
				provenance: completeProvenance(),
			})
		}

		const { providerRecords } = await exportMembers()
		// Three DISTINCT observations survive.
		expect(providerRecords.length).toBe(3)
		const attempts = providerRecords.map((r) => r.attempt)
		expect(new Set(attempts).size).toBe(3)
		// They share the request identity — one composition, three requests.
		for (const record of providerRecords) {
			expect((record.correlation as Record<string, unknown>).modelRequestId).toBe("model_request_shared")
		}
	})

	it("P6 — missing and malformed evidence: the export still succeeds and the accounting is truthful", async () => {
		// A MALFORMED record and a record with an INVALID provenance digest.
		mkdirSync(captureRoot, { recursive: true })
		writeFileSync(join(captureRoot, "cap_broken.ai_sdk_prompt.1.provider-request.json"), "{ this is not json", "utf8")
		writeFileSync(
			join(captureRoot, "cap_badprov.ai_sdk_prompt.1.provider-request.json"),
			JSON.stringify({
				timestamp: "2026-01-01T00:00:00.000Z",
				captureStage: "ai_sdk_prompt",
				mode: "summary",
				attempt: 1,
				correlation: { sessionId: SESSION, taskId: TASK, iteration: 9 },
				summary: { payloadBytes: 1 },
				instructionProvenance: {
					availability: "complete",
					compositionSha256: "not-a-digest",
					documents: [],
				},
			}),
			"utf8",
		)
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
		})

		const { members, providerRecords, indexEntries } = await exportMembers()

		// The export still SUCCEEDS and the member set is intact.
		expect(Object.keys(members).sort()).toEqual([...EXPORT_ARCHIVE_PATHS].sort())

		// The MALFORMED record is NOT exported: it could not be parsed.
		// The record with an INVALID provenance digest IS exported, but
		// its provenance is degraded to `unavailable` — exactly the
		// AG-04 carrier's own rule that a rejected observation never
		// carries an identity. No record is fabricated, and no identity
		// is invented.
		expect(providerRecords.length).toBe(2)
		const byIteration = new Map(providerRecords.map((r) => [(r.correlation as Record<string, unknown>).iteration, r]))
		expect(byIteration.has(9)).toBe(true)
		const degraded = byIteration.get(9)?.instructionProvenance as Record<string, unknown>
		expect(degraded.availability).toBe("unavailable")
		expect(degraded.compositionSha256).toBeUndefined()
		expect((degraded.documents as unknown[]).length).toBe(0)

		// The valid record keeps its identity and its honest provenance.
		const valid = byIteration.get(1)
		expect(valid).toBeDefined()
		expect((valid?.correlation as Record<string, unknown>).sessionId).toBe(SESSION)

		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		// The family is AVAILABLE, and the counts reconcile.
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.selectedRecordCount).toBe(2)
	})

	it("P6b — a DISABLED capture is reported as DISABLED, not as complete", async () => {
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "off"
		const { members, providerRecords, indexEntries } = await exportMembers()
		expect(providerRecords.length).toBe(0)
		expect(members[PROVIDER_MEMBER]).toBe("")
		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry?.availability).toBe("DISABLED")
		expect(entry?.armed).toBe(false)
	})

	it("P6c — a MISSING capture root is reported as unobservable, not as empty-complete", async () => {
		rmSync(captureRoot, { recursive: true, force: true })
		const { providerRecords, indexEntries } = await exportMembers()
		expect(providerRecords.length).toBe(0)
		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(entry?.selectedRecordCount).toBe(0)
	})

	it("P7 — the export bound is respected and the omitted records are accounted for", async () => {
		// More records than the bound admits.
		const bound = 500
		for (let i = 0; i < bound + 3; i++) {
			writeRealCapture({
				correlation: { sessionId: SESSION, taskId: TASK, iteration: i },
			})
		}

		const { providerRecords, indexEntries } = await exportMembers()
		expect(providerRecords.length).toBe(bound)
		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry?.recordCount).toBe(bound + 3)
		expect(entry?.selectedRecordCount).toBe(bound)
		// The BOUND omission is reported in the reason, and it is a
		// DIFFERENT fact from a scope exclusion (which is 0 here: every
		// record belongs to the subject).
		expect(entry?.excludedRecordCount).toBe(0)
		expect(String(entry?.reason)).toContain("omitted by the export bound")
		expect(String(entry?.reason)).toContain("3 were omitted by the export bound")
	})

	it("P8 — the incumbent mechanisms are conserved", async () => {
		// The explicit operator DISABLE remains effective: no record is
		// written at all.
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "off"
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
		})
		expect(realCaptureFiles().length).toBe(0)

		// The incumbent DPRC-01 "summary" mode still produces a record
		// whose raw payload field is absent.
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary"
		writeRealCapture({
			correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 },
		})
		const files = realCaptureFiles()
		expect(files.length).toBe(1)
		const source = JSON.parse(readFileSync(join(captureRoot, files[0]), "utf8")) as Record<string, unknown>
		expect(source.mode).toBe("summary")
		expect(source.payload).toBeUndefined()
	})
})
