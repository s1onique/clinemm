/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1) —
 * the GREEN witness for the repaired acquisition.
 *
 * EVIDENCE CLASSIFICATION: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL.
 *
 * This file drives the REAL repaired acquisition
 * (`acquireProviderRequestCaptureEvidence`) and the REAL consolidated
 * incident export path (`collectEvidenceInventory` +
 * `buildAutomaticIncidentExportBundle` + `writeAutomaticIncidentZip`),
 * and inspects the DECOMPRESSED archive. The provider activity itself is
 * synthetic; the acquisition and export mechanisms are real.
 *
 * THE OBLIGATIONS
 * ---------------
 *   G1 — GREEN-A: a symlinked EXTERNAL record is neither read nor exported,
 *        the rejection is accounted for, and no source file or link is
 *        modified.
 *   G2 — GREEN-B: invalid allowlisted values are rejected or conservatively
 *        omitted; invalid essential correlation cannot establish subject
 *        membership; no absolute operator path or sensitive sentinel reaches
 *        the projection; valid incumbent metadata is unchanged.
 *   G3 — GREEN-C: invalid carriers degrade to unavailable, no composition
 *        identity survives rejection, and valid complete/partial carriers
 *        preserve their qualified AG-04 semantics.
 *   G4 — the acquisition ACCOUNTING preserves every distinction, and the
 *        ACQUISITION BOUND is enforced.
 *   G5 — the source capture records are UNCHANGED by the export.
 *
 * The RED counterparts live in
 * `provider-request-capture-export.prx01c1.red.test.ts`, which drives the
 * preserved preimage of the defective implementation.
 */

import { execFileSync } from "node:child_process"
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeCompositionSha256, validateInstructionProvenanceCarrier } from "@cline/shared"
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
// The REPAIRED production acquisition module.
import {
	acquireProviderRequestCaptureEvidence,
	PROVIDER_REQUEST_CAPTURE_MAX_RECORDS,
	PROVIDER_REQUEST_CAPTURE_MAX_SCANNED_CANDIDATES,
	type ProviderRequestCaptureAcquisition,
} from "@/sdk/provider-request-capture-export"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION = "prx01c1-session-1796882324022"
const TASK = "prx01c1-task-1796882324022"
const OTHER_SESSION = "prx01c1-other-session-1796882324022"
const PROVIDER_MEMBER = "evidence-provider-request-captures.jsonl"

/**
 * The synthetic sensitive sentinels.
 *
 * These are placed INSIDE otherwise-permitted metadata fields, not inside
 * discarded payloads.
 */
const SENTINELS = {
	secretDigestSentinel: "sentinel-SECRET-DIGEST-3f9a2b",
	absoluteOperatorPath: "/Users/sentinel-operator/private/workspace/AGENTS.md",
	invalidObservationStage: "sentinel-INVALID-STAGE-71ac",
}

let tmp: string
let captureRoot: string
let outsideDir: string
let savedMode: string | undefined
let savedDir: string | undefined
let savedCleanup: string | undefined

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "prx01c1-green-"))
	captureRoot = join(tmp, "provider-request-captures")
	outsideDir = join(tmp, "outside")
	mkdirSync(captureRoot, { recursive: true })
	mkdirSync(outsideDir, { recursive: true })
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
 * The armed environment the acquisition boundary observes.
 */
function armedEnv(): NodeJS.ProcessEnv {
	return {
		CLINE_CAPTURE_PROVIDER_REQUEST: "summary",
		CLINE_CAPTURE_DIR: captureRoot,
	}
}

/**
 * A provider-request-shaped record with the subject's identity.
 */
function subjectRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		timestamp: "2026-01-01T00:00:00.000Z",
		captureStage: "ai_sdk_prompt",
		mode: "summary",
		attempt: 1,
		correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
		summary: { payloadBytes: 10, estimatedTokens: 3, sha256: "a".repeat(64) },
		instructionProvenance: { availability: "unavailable", documents: [] },
		...overrides,
	}
}

/**
 * Write a record file INTO the capture root.
 */
function writeInRoot(name: string, record: unknown): string {
	const path = join(captureRoot, name)
	writeFileSync(path, JSON.stringify(record), "utf8")
	return path
}

/**
 * ACQUIRE against the real capture root.
 */
function acquire(extra: Record<string, unknown> = {}): ProviderRequestCaptureAcquisition {
	return acquireProviderRequestCaptureEvidence({
		subject: { sessionId: SESSION, taskId: TASK },
		captureRoot,
		env: armedEnv(),
		...extra,
	})
}

/**
 * The REAL consolidated export, decompressed.
 */
async function exportMembers(): Promise<{
	members: Record<string, string>
	providerRecords: Array<Record<string, unknown>>
	indexEntries: Array<Record<string, unknown>>
}> {
	const incident = captureAutomaticIncident({
		identity: {
			sessionId: SESSION,
			taskId: TASK,
			epoch: 1,
			barrierId: "prx01c1-barrier",
			coordinatorInstanceId: "prx01c1-coord",
			extensionHostInstanceId: "prx01c1-host",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: { holdReason: "unresolved_containment_failure" },
		blockingJobIds: [],
	})
	expect(incident).toBeDefined()
	const inventory = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION })
	const bundle = buildAutomaticIncidentExportBundle({
		incident: incident!,
		buildIdentity: {
			schemaVersion: 1,
			provenanceVerification: "UNOBSERVED",
			runtimeInstanceId: "prx01c1-test",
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
	const indexEntries = (JSON.parse(members["evidence-index.json"]) as { entries: Array<Record<string, unknown>> }).entries
	return { members, providerRecords, indexEntries }
}

describe("PRX-01-C1 GREEN-A: the repaired acquisition stays inside the authorized capture root", () => {
	it("G1 — a SYMLINKED external record is neither read nor exported, and the rejection is accounted for", () => {
		const externalPath = join(outsideDir, "external.provider-request.json")
		writeFileSync(externalPath, JSON.stringify(subjectRecord({ summary: { payloadBytes: 999 } })), "utf8")
		const linkPath = join(captureRoot, "cap_linked.ai_sdk_prompt.1.provider-request.json")
		symlinkSync(externalPath, linkPath)
		expect(lstatSync(linkPath).isSymbolicLink()).toBe(true)

		const acquisition = acquire()

		// The external file is NOT read and NOT exported.
		expect(acquisition.includedRecordCount).toBe(0)
		expect(acquisition.records.length).toBe(0)
		expect(JSON.stringify(acquisition.records)).not.toContain("999")
		// The rejection IS accounted for, as an INACCESSIBLE candidate.
		expect(acquisition.inaccessibleRecordCount).toBe(1)
		expect(acquisition.invalidRecordCount).toBe(0)
		expect(acquisition.excludedByScopeCount).toBe(0)
	})

	it("G1b — a legitimate regular record alongside the symlink still survives, and no source file or link is modified", () => {
		const externalPath = join(outsideDir, "external.provider-request.json")
		const externalBody = JSON.stringify(subjectRecord({ summary: { payloadBytes: 999 } }))
		writeFileSync(externalPath, externalBody, "utf8")
		const linkPath = join(captureRoot, "cap_linked.ai_sdk_prompt.1.provider-request.json")
		symlinkSync(externalPath, linkPath)
		const regularPath = writeInRoot(
			"cap_ok.ai_sdk_prompt.2.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 }, summary: { payloadBytes: 7 } }),
		)
		const regularBefore = readFileSync(regularPath, "utf8")
		const linkInoBefore = lstatSync(linkPath).ino

		const acquisition = acquire()

		expect(acquisition.includedRecordCount).toBe(1)
		expect((acquisition.records[0] as Record<string, unknown>).summary).toEqual({ payloadBytes: 7 })
		expect(acquisition.inaccessibleRecordCount).toBe(1)

		// NO source file or link is modified.
		expect(readFileSync(externalPath, "utf8")).toBe(externalBody)
		expect(readFileSync(regularPath, "utf8")).toBe(regularBefore)
		expect(lstatSync(linkPath).isSymbolicLink()).toBe(true)
		expect(lstatSync(linkPath).ino).toBe(linkInoBefore)
	})

	it("G1c — the symlinked external record never reaches the REAL archive", async () => {
		const externalPath = join(outsideDir, "external.provider-request.json")
		writeFileSync(externalPath, JSON.stringify(subjectRecord({ summary: { payloadBytes: 999 } })), "utf8")
		symlinkSync(externalPath, join(captureRoot, "cap_linked.ai_sdk_prompt.1.provider-request.json"))
		writeInRoot(
			"cap_ok.ai_sdk_prompt.2.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 } }),
		)

		const { members, providerRecords } = await exportMembers()

		expect(providerRecords.length).toBe(1)
		expect(members[PROVIDER_MEMBER]).not.toContain("999")
	})
})

describe("PRX-01-C1 GREEN-B: unsafe allowlisted values never reach the projection", () => {
	it("G2 — a non-digest secret sentinel in summary.sha256 is rejected and the valid metadata is unchanged", () => {
		writeInRoot(
			"cap_badsum.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ summary: { payloadBytes: 10, estimatedTokens: 3, sha256: SENTINELS.secretDigestSentinel } }),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		// The sentinel is REJECTED (the digest contract).
		expect((projected.summary as Record<string, unknown>).sha256).toBeUndefined()
		expect(JSON.stringify(acquisition.records)).not.toContain(SENTINELS.secretDigestSentinel)
		// The VALID incumbent metadata is UNCHANGED.
		expect((projected.summary as Record<string, unknown>).payloadBytes).toBe(10)
		expect((projected.summary as Record<string, unknown>).estimatedTokens).toBe(3)
	})

	it("G2b — an ABSOLUTE operator path in a provenance sourceId never reaches the projection", () => {
		writeInRoot(
			"cap_badpath.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: "b".repeat(64),
					documents: [{ sourceId: SENTINELS.absoluteOperatorPath, scope: "workspace", contentSha256: "c".repeat(64) }],
				},
			}),
		)
		const acquisition = acquire()
		expect(JSON.stringify(acquisition.records)).not.toContain(SENTINELS.absoluteOperatorPath)
		// The carrier DEGRADES to unavailable.
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("unavailable")
		expect(provenance.compositionSha256).toBeUndefined()
	})

	it("G2c — an invalid observationStage is rejected", () => {
		writeInRoot(
			"cap_badstage.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "partial",
					observationStage: SENTINELS.invalidObservationStage,
					documents: [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "d".repeat(64) }],
				},
			}),
		)
		const acquisition = acquire()
		expect(JSON.stringify(acquisition.records)).not.toContain(SENTINELS.invalidObservationStage)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("unavailable")
	})

	it("G2d — an invalid-type correlation task identity CANNOT establish subject membership", () => {
		for (const [label, invalidTaskId] of [
			["number", 12345],
			["boolean", true],
			["object", { nested: "value" }],
			["null", null],
			["array", ["array"]],
		] as const) {
			writeInRoot(
				`cap_badtask_${label}.ai_sdk_prompt.1.provider-request.json`,
				subjectRecord({ correlation: { sessionId: SESSION, taskId: invalidTaskId, iteration: 1 } }),
			)
		}
		const acquisition = acquire()
		expect(acquisition.matchedRecordCount).toBe(0)
		expect(acquisition.includedRecordCount).toBe(0)
		expect(acquisition.excludedByScopeCount).toBe(5)
	})

	it("G2f — a HISTORICAL writer record that carries NO taskId is admitted on its session identity alone, with NO fabricated task attribution", () => {
		// PRX-01-C1 (terminal micro-amendment): the ACTUAL historical
		// writer record shape.
		//
		// The incumbent writer's `captureCorrelation` SPREADS the request
		// metadata, so a record carries a task identity ONLY when the
		// request metadata carried one. A historical record therefore
		// legitimately carries a session identity and NO task identity.
		//
		// The subject here carries a task identity (the normal case), and
		// the record does NOT. Before the amendment the record was
		// rejected outright — the reader could not export the operator's
		// own historical captures at all.
		writeInRoot(
			"cap_historical.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, iteration: 1 } }),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		expect(acquisition.matchedRecordCount).toBe(1)
		expect(acquisition.excludedByScopeCount).toBe(0)
		const correlation = (acquisition.records[0] as Record<string, unknown>).correlation as Record<string, unknown>
		// The SESSION identity is carried exactly.
		expect(correlation.sessionId).toBe(SESSION)
		// The task attribution the record did NOT carry is NOT
		// fabricated: the key is absent, not filled with the subject's.
		expect("taskId" in correlation).toBe(false)
		expect(correlation.taskId).toBeUndefined()
		expect(JSON.stringify(acquisition.records)).not.toContain(TASK)
	})

	it("G2g — a CONFLICTING task identity is still a scope exclusion", () => {
		writeInRoot(
			"cap_conflict.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: "other-task", iteration: 1 } }),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(0)
		expect(acquisition.excludedByScopeCount).toBe(1)
	})

	it("G2h — a subject with NO task identity admits a session-bound historical record", () => {
		writeInRoot(
			"cap_historical2.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, iteration: 1 } }),
		)
		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION },
			captureRoot,
			env: armedEnv(),
		})
		expect(acquisition.includedRecordCount).toBe(1)
		const correlation = (acquisition.records[0] as Record<string, unknown>).correlation as Record<string, unknown>
		expect(correlation.sessionId).toBe(SESSION)
		expect("taskId" in correlation).toBe(false)
	})

	it("G2e — exact TASK and SESSION isolation is preserved", () => {
		writeInRoot(
			"cap_mine.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 } }),
		)
		writeInRoot(
			"cap_othertask.ai_sdk_prompt.2.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: "other-task", iteration: 2 } }),
		)
		writeInRoot(
			"cap_othersession.ai_sdk_prompt.3.provider-request.json",
			subjectRecord({ correlation: { sessionId: OTHER_SESSION, taskId: TASK, iteration: 3 } }),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		expect(acquisition.excludedByScopeCount).toBe(2)
		const correlation = (acquisition.records[0] as Record<string, unknown>).correlation as Record<string, unknown>
		expect(correlation.sessionId).toBe(SESSION)
		expect(correlation.taskId).toBe(TASK)
	})
})

describe("PRX-01-C1 GREEN-C: the canonical AG-04 validation governs the projection", () => {
	it("G3 — a complete carrier over an EMPTY inventory degrades to unavailable and no identity survives", () => {
		writeInRoot(
			"cap_emptycomplete.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: "e".repeat(64),
					observationStage: SENTINELS.invalidObservationStage,
					documents: [],
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("unavailable")
		expect(provenance.compositionSha256).toBeUndefined()
		expect((provenance.documents as unknown[]).length).toBe(0)
		expect(JSON.stringify(acquisition.records)).not.toContain(SENTINELS.invalidObservationStage)
	})

	it("G3b — a NONEMPTY inventory whose composition digest does NOT match it degrades to unavailable", () => {
		writeInRoot(
			"cap_mismatchcomplete.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: "f".repeat(64),
					documents: [
						{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64) },
						{ sourceId: "CLAUDE.md", scope: "global", contentSha256: "b".repeat(64) },
					],
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("unavailable")
		expect(provenance.compositionSha256).toBeUndefined()
	})

	it("G3c — a VALID complete carrier is preserved EXACTLY, including its composition identity", () => {
		const documents = [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: "AGENTS.md" }]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_validcomplete.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("complete")
		expect(provenance.compositionSha256).toBe(digest)
		expect(provenance.observationStage).toBe("ai_sdk_prompt")
		const projectedDocuments = provenance.documents as Array<Record<string, unknown>>
		expect(projectedDocuments.length).toBe(1)
		expect(projectedDocuments[0].sourceId).toBe("AGENTS.md")
		expect(projectedDocuments[0].scope).toBe("workspace")
		expect(projectedDocuments[0].contentSha256).toBe("a".repeat(64))
		expect(projectedDocuments[0].name).toBe("AGENTS.md")
	})

	it("G3f — a DIGEST-BEARING document property is never dropped while the composition identity is retained", () => {
		// PRX-01-C1 (terminal micro-amendment): the DISCRIMINATING witness.
		//
		// The AG-04 composition digest COVERS each document's rendered
		// NAME (`computeCompositionSha256` includes `document.name ?? ""`),
		// so the name is a DIGEST-BEARING property.
		//
		// The incumbent projection OMITTED a name it could not carry
		// safely (here: an over-long name) while RETAINING the original
		// `compositionSha256`. The exported carrier then described an
		// inventory it no longer matched — re-validating it under the
		// canonical validator REJECTED it.
		const documents = [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: "N".repeat(300) }]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_longname.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		// The carrier is DEGRADED: no identity survives a rejection.
		expect(provenance.availability).toBe("unavailable")
		expect(provenance.compositionSha256).toBeUndefined()
		expect((provenance.documents as unknown[]).length).toBe(0)
	})

	it("G3f2 — a WHITESPACE-BEARING digest-bearing property is never rewritten while the composition identity is retained", () => {
		// PRX-01-C1 (terminal inline amendment): the WHITESPACE extension of
		// G3f.
		//
		// G3f covers a name that is REJECTED outright (an over-long name).
		// This witness covers the other digest-bearing case the incumbent
		// implementation mishandled: a name that IS carryable but whose
		// value the incumbent NORMALIZED (trimmed).
		//
		// Trimming a digest-bearing property while RETAINING the original
		// `compositionSha256` exports a carrier that describes an inventory
		// it no longer matches. The exported provenance must therefore
		// either remain EXACTLY CONSERVED and VALID, or degrade to
		// unavailable — never carry a rewritten property beside the
		// original identity.
		const whitespaceName = "AGENTS.md  "
		const documents = [
			{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: whitespaceName },
			{ sourceId: "CLAUDE.md", scope: "global", contentSha256: "b".repeat(64), name: "CLAUDE.md" },
		]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_whitespace_g3f2.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		const projectedDocuments = (provenance.documents as Array<Record<string, unknown>> | undefined) ?? []
		if (provenance.availability === "unavailable") {
			// DEGRADED: no identity, no documents.
			expect(provenance.compositionSha256).toBeUndefined()
			expect(projectedDocuments.length).toBe(0)
		} else {
			// EXACTLY CONSERVED and VALID.
			expect(provenance.availability).toBe("complete")
			expect(provenance.compositionSha256).toBe(digest)
			expect(projectedDocuments[0].name).toBe(whitespaceName)
			const revalidation = validateInstructionProvenanceCarrier(provenance)
			expect(revalidation.valid).toBe(true)
			if (revalidation.valid) {
				expect(revalidation.compositionSha256).toBe(digest)
			}
		}
		// The forbidden middle case is NEVER reached.
		expect(validateInstructionProvenanceCarrier(provenance).valid || provenance.availability === "unavailable").toBe(true)
	})

	it("G3g — a PROJECTED complete carrier RE-VALIDATES as valid under the canonical validator", () => {
		const documents = [
			{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: "AGENTS.md" },
			{ sourceId: "CLAUDE.md", scope: "global", contentSha256: "b".repeat(64), name: "CLAUDE.md" },
		]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_revalidate.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("complete")
		// The PROJECTED carrier — exactly as exported — passes the
		// canonical validator.
		const revalidation = validateInstructionProvenanceCarrier(provenance)
		expect(revalidation.valid).toBe(true)
		expect(revalidation.availability).toBe("complete")
		expect(revalidation.documents.length).toBe(2)
		if (revalidation.valid) {
			expect(revalidation.compositionSha256).toBe(digest)
		}
	})

	it("G3h — a WHITESPACE-BEARING document property is either conserved EXACTLY or degrades to unavailable", () => {
		// PRX-01-C1 (terminal inline amendment): the WHITESPACE discriminator.
		//
		// The canonical AG-04 validator preserves a document's rendered NAME
		// VERBATIM (`projected.name = name`) and `computeCompositionSha256`
		// digests `document.name ?? ""` verbatim. A name that bears
		// whitespace is therefore a VALID, digest-bearing property of the
		// composition.
		//
		// The incumbent projection TRIMMED the name while RETAINING the
		// original `compositionSha256`. The exported carrier then described
		// an inventory it no longer matched, so re-validating it under the
		// canonical validator REJECTED it.
		//
		// The contract is a DISJUNCTION, and this witness asserts it:
		//
		//   - either the exported provenance REMAINS EXACTLY CONSERVED and
		//     VALID — the whitespace-bearing property is carried byte for
		//     byte, the composition identity is the one the source carried,
		//     and the exported carrier re-validates; or
		//   - or it DEGRADES TO UNAVAILABLE — no identity, no documents.
		//
		// What must NEVER happen is the middle case: a REWRITTEN property
		// carried alongside the ORIGINAL composition identity.
		const whitespaceName = "AGENTS.md "
		const documents = [
			{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: whitespaceName },
			{ sourceId: "CLAUDE.md", scope: "global", contentSha256: "b".repeat(64), name: "CLAUDE.md" },
		]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_whitespace.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>

		const projectedDocuments = (provenance.documents as Array<Record<string, unknown>> | undefined) ?? []
		if (provenance.availability === "unavailable") {
			// DEGRADED: no identity, no documents.
			expect(provenance.compositionSha256).toBeUndefined()
			expect(projectedDocuments.length).toBe(0)
		} else {
			// CONSERVED EXACTLY: the whitespace-bearing property is carried
			// byte for byte, the ORIGINAL composition identity is retained,
			// and the exported carrier is VALID under the canonical
			// validator.
			expect(provenance.availability).toBe("complete")
			expect(provenance.compositionSha256).toBe(digest)
			expect(projectedDocuments.length).toBe(2)
			expect(projectedDocuments[0].name).toBe(whitespaceName)
			const revalidation = validateInstructionProvenanceCarrier(provenance)
			expect(revalidation.valid).toBe(true)
			expect(revalidation.availability).toBe("complete")
			if (revalidation.valid) {
				expect(revalidation.compositionSha256).toBe(digest)
			}
		}
		// The forbidden middle case is NEVER reached: the exported carrier
		// never carries a REWRITTEN property alongside the ORIGINAL
		// composition identity. If it survived, it is exactly the source
		// carrier — so it re-validates.
		if (provenance.availability !== "unavailable") {
			expect(validateInstructionProvenanceCarrier(provenance).valid).toBe(true)
		}
	})

	it("G3i — a whitespace-bearing document property is CONSERVED EXACTLY, and never rewritten", () => {
		// PRX-01-C1 (terminal inline amendment): the POSITIVE discriminator.
		//
		// The whitespace-bearing name is a VALID AG-04 document property, so
		// the reader CONSERVES it byte for byte and retains the ORIGINAL
		// composition identity. It is not normalized, not trimmed and not
		// silently dropped.
		const whitespaceName = "AGENTS.md\t"
		const documents = [
			{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: whitespaceName },
			{ sourceId: "CLAUDE.md", scope: "global", contentSha256: "b".repeat(64), name: "CLAUDE.md" },
		]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_whitespace_exact.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		const acquisition = acquire()
		expect(acquisition.includedRecordCount).toBe(1)
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("complete")
		expect(provenance.compositionSha256).toBe(digest)
		const projectedDocuments = provenance.documents as Array<Record<string, unknown>>
		expect(projectedDocuments.length).toBe(2)
		// EXACTLY the source value — not the trimmed form.
		expect(projectedDocuments[0].name).toBe(whitespaceName)
		expect(projectedDocuments[0].name).not.toBe(whitespaceName.trim())
		// The exported carrier — exactly as exported — is VALID and carries
		// the ORIGINAL composition identity.
		const revalidation = validateInstructionProvenanceCarrier(provenance)
		expect(revalidation.valid).toBe(true)
		expect(revalidation.availability).toBe("complete")
		if (revalidation.valid) {
			expect(revalidation.compositionSha256).toBe(digest)
		}
	})

	it("G3d — a VALID partial carrier is preserved with NO identity", () => {
		writeInRoot(
			"cap_validpartial.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "partial",
					observationStage: "ai_sdk_prompt",
					documents: [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "b".repeat(64) }],
				},
			}),
		)
		const acquisition = acquire()
		const provenance = (acquisition.records[0] as Record<string, unknown>).instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("partial")
		expect(provenance.compositionSha256).toBeUndefined()
		expect((provenance.documents as unknown[]).length).toBe(1)
	})

	it("G3e — the complete/partial/unavailable semantics survive into the REAL archive", async () => {
		const documents = [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "a".repeat(64), name: "AGENTS.md" }]
		const digest = computeCompositionSha256(documents as never)
		writeInRoot(
			"cap_c1.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 },
				instructionProvenance: {
					availability: "complete",
					compositionSha256: digest,
					observationStage: "ai_sdk_prompt",
					documents,
				},
			}),
		)
		writeInRoot(
			"cap_c2.ai_sdk_prompt.2.provider-request.json",
			subjectRecord({
				correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 },
				instructionProvenance: {
					availability: "partial",
					observationStage: "ai_sdk_prompt",
					documents: [{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "b".repeat(64) }],
				},
			}),
		)
		writeInRoot(
			"cap_c3.ai_sdk_prompt.3.provider-request.json",
			subjectRecord({
				correlation: { sessionId: SESSION, taskId: TASK, iteration: 3 },
				instructionProvenance: { availability: "unavailable", documents: [] },
			}),
		)

		const { providerRecords } = await exportMembers()
		expect(providerRecords.length).toBe(3)
		const byIteration = new Map(
			providerRecords.map((record) => [(record.correlation as Record<string, unknown>).iteration, record]),
		)
		const complete = byIteration.get(1)?.instructionProvenance as Record<string, unknown>
		expect(complete.availability).toBe("complete")
		expect(complete.compositionSha256).toBe(digest)
		const partial = byIteration.get(2)?.instructionProvenance as Record<string, unknown>
		expect(partial.availability).toBe("partial")
		expect(partial.compositionSha256).toBeUndefined()
		const unavailable = byIteration.get(3)?.instructionProvenance as Record<string, unknown>
		expect(unavailable.availability).toBe("unavailable")
		expect(unavailable.compositionSha256).toBeUndefined()
	})
})

describe("PRX-01-C1 accounting and acquisition bounds", () => {
	it("G4 — a clean zero-match is a CLEAN disposition, and an incomplete observation is not", () => {
		// A clean, fully-scanned, fully-readable population.
		const clean = acquire()
		expect(clean.availability).toBe("ENABLED_NO_EVENTS")
		expect(clean.unscannedCandidateCount).toBe(0)
		expect(clean.invalidRecordCount).toBe(0)
		expect(clean.inaccessibleRecordCount).toBe(0)

		// A MALFORMED unrelated file is an INVALID record, never a
		// confirmed target-task loss.
		writeFileSync(join(captureRoot, "cap_broken.ai_sdk_prompt.1.provider-request.json"), "{ this is not json", "utf8")
		const withInvalid = acquire()
		expect(withInvalid.invalidRecordCount).toBe(1)
		expect(withInvalid.availability).toBe("LIVE_UNOBSERVABLE")
		expect(withInvalid.reason).toContain("not evidence that no events occurred")
	})

	it("G4b — an INACCESSIBLE candidate is accounted separately from an invalid record", () => {
		const externalPath = join(outsideDir, "external.provider-request.json")
		writeFileSync(externalPath, JSON.stringify(subjectRecord()), "utf8")
		symlinkSync(externalPath, join(captureRoot, "cap_linked.ai_sdk_prompt.1.provider-request.json"))
		const acquisition = acquire()
		expect(acquisition.inaccessibleRecordCount).toBe(1)
		expect(acquisition.invalidRecordCount).toBe(0)
		expect(acquisition.includedRecordCount).toBe(0)
		expect(acquisition.availability).toBe("LIVE_UNOBSERVABLE")
	})

	it("G4c — the ARCHIVE bound omission stays distinct from the ACQUISITION scan bound", () => {
		for (let i = 0; i < 4; i++) {
			writeInRoot(
				`cap_${i}.ai_sdk_prompt.${i}.provider-request.json`,
				subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: i } }),
			)
		}
		const archiveBound = acquire({ maxRecords: 2 })
		expect(archiveBound.eligibleRecordCount).toBe(4)
		expect(archiveBound.includedRecordCount).toBe(2)
		expect(archiveBound.omittedByBoundCount).toBe(2)
		expect(archiveBound.unscannedCandidateCount).toBe(0)
		expect(archiveBound.reason).toContain("omitted by the export bound")

		const scanBound = acquire({ maxScannedCandidates: 2 })
		expect(scanBound.discoveredFileCount).toBe(4)
		expect(scanBound.parsedFileCount).toBe(2)
		expect(scanBound.unscannedCandidateCount).toBe(2)
		expect(scanBound.reason).toContain("not scanned")
	})

	it("G4e — the bounded scan window is RECENT-PRIORITIZED, not an arbitrary historical prefix", () => {
		// PRX-01-C1 (terminal micro-amendment): the incumbent selected the
		// FIRST `maxScannedCandidates` of the NAME-sorted candidate list.
		//
		// The writer names a record
		// `<captureId>.<stage>.<attempt>.provider-request.json` and the
		// `captureId` is a HASH of the correlation — so the name carries
		// NO chronological component and a name-sorted prefix is an
		// ARBITRARY subset of the population.
		//
		// Here the NEWEST record is named so that it sorts LAST, and an
		// OLDER record is named so that it sorts FIRST. A name-ordered
		// window would therefore miss the subject's newest record
		// entirely.
		const older = writeInRoot(
			"cap_aaa_old.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 } }),
		)
		const newer = writeInRoot(
			"cap_zzz_new.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 2 } }),
		)
		// Make the mtimes unambiguous and distinct.
		const old = new Date(Date.now() - 3 * 60 * 60 * 1000)
		utimesSync(older, old, old)
		const fresh = new Date()
		utimesSync(newer, fresh, fresh)

		// A scan window of ONE candidate: a name-ordered selection picks
		// `cap_aaa_old...`; a recency-prioritized selection picks the
		// newest record.
		const acquisition = acquire({ maxScannedCandidates: 1 })
		expect(acquisition.discoveredFileCount).toBe(2)
		expect(acquisition.unscannedCandidateCount).toBe(1)
		expect(acquisition.parsedFileCount).toBe(1)
		expect(acquisition.includedRecordCount).toBe(1)
		const correlation = (acquisition.records[0] as Record<string, unknown>).correlation as Record<string, unknown>
		expect(correlation.iteration).toBe(2)
	})

	it("G4f — the acquisition INCOMPLETENESS survives into the canonical evidence inventory", () => {
		// PRX-01-C1 (terminal micro-amendment): the acquisition's
		// incomplete observation must reach the canonical inventory as a
		// STRUCTURED fact, not only as prose in the reason.
		writeInRoot(
			"cap_a.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 } }),
		)
		// A candidate that DISAPPEARS between the directory read and the
		// open is INACCESSIBLE: the acquisition did NOT observe it. The
		// inventory must therefore report a non-zero count.
		const externalPath = join(outsideDir, "external.provider-request.json")
		writeFileSync(externalPath, JSON.stringify(subjectRecord()), "utf8")
		symlinkSync(externalPath, join(captureRoot, "cap_linked.ai_sdk_prompt.2.provider-request.json"))

		const inventory = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION })
		const entry = inventory.entries.find((candidate) => candidate.sourceId === "provider_request_capture")
		expect(entry).toBeDefined()
		// The observation was INCOMPLETE (a candidate could not be
		// observed), so the inventory carries the structured count.
		expect(entry?.unobservedCandidateCount).toBeGreaterThan(0)
	})

	it("G4g — a COMPLETE observation carries NO incompleteness count in the inventory", () => {
		writeInRoot(
			"cap_only.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ correlation: { sessionId: SESSION, taskId: TASK, iteration: 1 } }),
		)
		const inventory = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION })
		const entry = inventory.entries.find((candidate) => candidate.sourceId === "provider_request_capture")
		expect(entry).toBeDefined()
		// A complete observation is complete: no incompleteness count.
		expect(entry?.unobservedCandidateCount).toBeUndefined()
	})

	it("G4d — the incumbent ARCHIVE bound and the new ACQUISITION scan bound are both exported", () => {
		expect(PROVIDER_REQUEST_CAPTURE_MAX_RECORDS).toBe(500)
		expect(PROVIDER_REQUEST_CAPTURE_MAX_SCANNED_CANDIDATES).toBe(5000)
	})
})

describe("PRX-01-C1 the export does not mutate the operator's evidence", () => {
	it("G5 — the SOURCE capture records are UNCHANGED by the REAL export", async () => {
		const sourcePath = writeInRoot(
			"cap_source.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				summary: { payloadBytes: 10, estimatedTokens: 3, sha256: "a".repeat(64) },
				instructionProvenance: { availability: "unavailable", documents: [] },
			}),
		)
		const before = readFileSync(sourcePath, "utf8")
		const beforeStat = lstatSync(sourcePath)

		const { members, providerRecords, indexEntries } = await exportMembers()

		// The record reached the archive.
		expect(providerRecords.length).toBe(1)
		expect(Object.keys(members).sort()).toEqual([...EXPORT_ARCHIVE_PATHS].sort())
		const entry = indexEntries.find((e) => e.sourceId === "provider_request_capture")
		expect(entry?.membership).toBe("canonical")
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.identityScope).toBe("TASK_SCOPED")
		expect(entry?.selectedRecordCount).toBe(1)

		// The SOURCE file is byte-for-byte UNCHANGED, and no new file
		// was created in the capture root.
		expect(readFileSync(sourcePath, "utf8")).toBe(before)
		expect(lstatSync(sourcePath).size).toBe(beforeStat.size)
		expect(readdirSync(captureRoot).length).toBe(1)
	})
})
