/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1) —
 * the RED-ONLY EXECUTABLE COUNTEREXAMPLES for the demonstrated acquisition
 * integrity defects.
 *
 * EVIDENCE CLASSIFICATION: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL.
 *
 * This file drives the REAL acquisition mechanism — but against the
 * PRESERVED PREIMAGE of the defective implementation:
 *
 *   `provider-request-capture-export.prx01c1.defective-preimage.ts`
 *
 * which is the byte-exact content of
 * `apps/vscode/src/sdk/provider-request-capture-export.ts` at the
 * PRX-01 delivery commit `51a8d5736ae6c75b97fa75144c5bc2f8edebaa67`.
 * The preimage is a COPY, so the repair to the production module cannot
 * silently rewrite this counterexample record.
 *
 * WHAT THIS FILE ASSERTS
 * ----------------------
 * Every assertion states the CURRENT (defective) production behavior and
 * demonstrates that the defect is REAL:
 *
 *   RED-A — a filesystem escape. A provider-request-shaped record OUTSIDE
 *           the authorized capture root is linked into that root through a
 *           SYMBOLIC LINK. The defective acquisition FOLLOWS the link and
 *           exports the external record as TASK_SCOPED / AVAILABLE.
 *
 *   RED-B — unsafe allowlisted values. Synthetic sensitive values placed
 *           inside OTHERWISE PERMITTED metadata fields are admitted and
 *           exported: a non-digest secret sentinel in `summary.sha256`, an
 *           absolute private filesystem path in a provenance `sourceId`, an
 *           invalid `observationStage`, and an invalid-type correlation task
 *           identity.
 *
 *   RED-C — false complete provenance. A persisted carrier claiming
 *           `availability: complete` with a syntactically valid composition
 *           SHA-256 over an EMPTY document inventory (and an invalid
 *           observation stage) is exported as a complete observation; and a
 *           NONEMPTY inventory whose composition digest does not match that
 *           inventory is exported as complete too.
 *
 * THIS FILE IS EXPECTED TO PASS against the preserved preimage.
 * It is NOT part of the post-repair GREEN gate: the repair closes the very
 * defects it demonstrates, so the same assertions FAIL against the repaired
 * production module. The GREEN counterpart is
 * `provider-request-capture-export.prx01c1.test.ts`.
 */

import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
// The PRESERVED PREIMAGE of the defective acquisition module.
import {
	acquireProviderRequestCaptureEvidence,
	type ProviderRequestCaptureAcquisition,
} from "./provider-request-capture-export.prx01c1.defective-preimage"

const SESSION = "prx01c1-session-1796882324022"
const TASK = "prx01c1-task-1796882324022"

/**
 * The synthetic sensitive sentinels.
 *
 * These are the values the ACT names as the sensitive content that must
 * never reach the provider-request projection. They are placed INSIDE
 * otherwise-permitted metadata fields, not inside discarded payloads.
 */
const SENTINELS = {
	secretDigestSentinel: "sentinel-SECRET-DIGEST-3f9a2b",
	absoluteOperatorPath: "/Users/sentinel-operator/private/workspace/AGENTS.md",
	invalidObservationStage: "sentinel-INVALID-STAGE-71ac",
	invalidTaskIdentityType: "not-a-string-task-identity",
}

let tmp: string
let captureRoot: string
let outsideDir: string

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "prx01c1-red-"))
	captureRoot = join(tmp, "provider-request-captures")
	outsideDir = join(tmp, "outside")
	mkdirSync(captureRoot, { recursive: true })
	mkdirSync(outsideDir, { recursive: true })
})

afterEach(() => {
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
 *
 * The shape matches the incumbent writer's record shape so the
 * acquisition treats it exactly as it treats a real persisted record.
 */
function subjectRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		timestamp: "2026-01-01T00:00:00.000Z",
		captureStage: "ai_sdk_prompt",
		mode: "summary",
		attempt: 1,
		correlation: {
			sessionId: SESSION,
			taskId: TASK,
			iteration: 1,
		},
		summary: { payloadBytes: 10, estimatedTokens: 3, sha256: "a".repeat(64) },
		instructionProvenance: {
			availability: "unavailable",
			documents: [],
		},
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

describe("PRX-01-C1 RED-A: the defective acquisition escapes the authorized capture root", () => {
	it("RED-A — a SYMLINKED external record is FOLLOWED, read and exported as TASK_SCOPED / AVAILABLE", () => {
		// The external record lives OUTSIDE the authorized capture root.
		const externalPath = join(outsideDir, "external.provider-request.json")
		writeFileSync(externalPath, JSON.stringify(subjectRecord({ summary: { payloadBytes: 999 } })), "utf8")

		// It is linked INTO the capture root under the incumbent naming
		// contract, so the acquisition's candidate filter admits it.
		const linkPath = join(captureRoot, "cap_linked.ai_sdk_prompt.1.provider-request.json")
		symlinkSync(externalPath, linkPath)

		// The link really is a symbolic link pointing outside the root.
		expect(lstatSync(linkPath).isSymbolicLink()).toBe(true)

		const acquisition: ProviderRequestCaptureAcquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the external record was FOLLOWED and exported.
		expect(acquisition.availability).toBe("AVAILABLE")
		expect(acquisition.identityScope).toBe("TASK_SCOPED")
		expect(acquisition.includedRecordCount).toBe(1)
		expect(acquisition.records.length).toBe(1)
		expect((acquisition.records[0] as Record<string, unknown>).captureStage).toBe("ai_sdk_prompt")

		// The external CONTENT reached the projection.
		const projected = acquisition.records[0] as Record<string, unknown>
		expect((projected.summary as Record<string, unknown>).payloadBytes).toBe(999)

		// And the rejection was NOT accounted for: the candidate was
		// counted as a normal, eligible, included record.
		expect(acquisition.inaccessibleRecordCount).toBe(0)
		expect(acquisition.excludedByScopeCount).toBe(0)
		expect(acquisition.invalidRecordCount).toBe(0)

		// The source file and the link are NOT modified.
		expect(existsSync(externalPath)).toBe(true)
		expect(lstatSync(linkPath).isSymbolicLink()).toBe(true)
	})
})

describe("PRX-01-C1 RED-B: the defective acquisition admits unsafe allowlisted values", () => {
	it("RED-B1 — a non-digest secret sentinel in summary.sha256 is exported", () => {
		writeInRoot(
			"cap_badsum.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({ summary: { payloadBytes: 10, sha256: SENTINELS.secretDigestSentinel } }),
		)

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the secret sentinel is admitted and exported.
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		expect((projected.summary as Record<string, unknown>).sha256).toBe(SENTINELS.secretDigestSentinel)
		expect(JSON.stringify(acquisition.records)).toContain(SENTINELS.secretDigestSentinel)
	})

	it("RED-B2 — an ABSOLUTE operator path in a provenance sourceId is exported", () => {
		writeInRoot(
			"cap_badpath.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "complete",
					compositionSha256: "b".repeat(64),
					documents: [
						{
							sourceId: SENTINELS.absoluteOperatorPath,
							scope: "workspace",
							contentSha256: "c".repeat(64),
						},
					],
				},
			}),
		)

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the absolute operator path reaches the projection.
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		const provenance = projected.instructionProvenance as Record<string, unknown>
		const documents = provenance.documents as Array<Record<string, unknown>>
		expect(documents[0].sourceId).toBe(SENTINELS.absoluteOperatorPath)
		expect(JSON.stringify(acquisition.records)).toContain(SENTINELS.absoluteOperatorPath)
	})

	it("RED-B3 — an invalid observationStage is exported", () => {
		writeInRoot(
			"cap_badstage.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				instructionProvenance: {
					availability: "partial",
					observationStage: SENTINELS.invalidObservationStage,
					documents: [
						{ sourceId: "AGENTS.md", scope: "workspace", contentSha256: "d".repeat(64) },
					],
				},
			}),
		)

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the invalid stage is admitted and exported.
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		const provenance = projected.instructionProvenance as Record<string, unknown>
		expect(provenance.observationStage).toBe(SENTINELS.invalidObservationStage)
	})

	it("RED-B4 — an invalid-type correlation task identity ESTABLISHES SUBJECT MEMBERSHIP", () => {
		// A task identity of the WRONG TYPE. The incumbent subject rule
		// compares the task identity ONLY when it is a non-empty STRING,
		// so a non-string task identity SILENTLY BYPASSES the comparison
		// and the record is admitted as the subject's own.
		writeInRoot(
			"cap_badtask.ai_sdk_prompt.1.provider-request.json",
			subjectRecord({
				correlation: {
					sessionId: SESSION,
					taskId: 12345,
					iteration: 1,
				},
			}),
		)

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the record was MATCHED and INCLUDED, even though
		// its task identity is neither the subject's nor a valid identity.
		expect(acquisition.matchedRecordCount).toBe(1)
		expect(acquisition.includedRecordCount).toBe(1)
		expect(acquisition.excludedByScopeCount).toBe(0)
		expect(acquisition.invalidRecordCount).toBe(0)

		// The invalid identity VALUE is carried into the projection.
		const projected = acquisition.records[0] as Record<string, unknown>
		expect((projected.correlation as Record<string, unknown>).taskId).toBe(12345)
	})

	it("RED-B4b — a task identity of a NON-STRING type is carried verbatim into the projection", () => {
		// Every non-string task identity shape is admitted the same way:
		// the subject's task identity is never enforced against it.
		for (const [label, invalidTaskId] of [
			["number", 12345],
			["boolean", true],
			["object", { nested: "value" }],
			["null", null],
			["array", ["array"]],
		] as const) {
			writeInRoot(
				`cap_badtask_${label}.ai_sdk_prompt.1.provider-request.json`,
				subjectRecord({
					correlation: {
						sessionId: SESSION,
						taskId: invalidTaskId,
						iteration: 1,
					},
				}),
			)
		}

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: ALL FIVE records established subject membership.
		expect(acquisition.matchedRecordCount).toBe(5)
		expect(acquisition.includedRecordCount).toBe(5)
		expect(acquisition.excludedByScopeCount).toBe(0)
	})
})

describe("PRX-01-C1 RED-C: the defective acquisition exports FALSE COMPLETE provenance", () => {
	it("RED-C1 — availability=complete over an EMPTY inventory with an invalid stage is exported as complete", () => {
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

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: a false COMPLETE observation is exported, with its
		// composition identity and its invalid stage intact.
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		const provenance = projected.instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("complete")
		expect(provenance.compositionSha256).toBe("e".repeat(64))
		expect(provenance.observationStage).toBe(SENTINELS.invalidObservationStage)
		expect((provenance.documents as unknown[]).length).toBe(0)
	})

	it("RED-C2 — a NONEMPTY inventory whose composition digest does NOT match it is exported as complete", () => {
		// The composition digest does NOT correspond to this inventory.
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

		const acquisition = acquireProviderRequestCaptureEvidence({
			subject: { sessionId: SESSION, taskId: TASK },
			captureRoot,
			env: armedEnv(),
		})

		// THE DEFECT: the mismatched identity is exported as a complete
		// observation. Nothing validated the digest against the inventory.
		expect(acquisition.includedRecordCount).toBe(1)
		const projected = acquisition.records[0] as Record<string, unknown>
		const provenance = projected.instructionProvenance as Record<string, unknown>
		expect(provenance.availability).toBe("complete")
		expect(provenance.compositionSha256).toBe("f".repeat(64))
		expect((provenance.documents as unknown[]).length).toBe(2)
	})
})
