/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02 (W4) — the CONNECTED JOURNEY witnesses J1–J8.
 *
 *   J1 — the positive connected journey through the REAL runtime and tool dispatch.
 *   J2 — foreign command/job evidence is refused.
 *   J3 — a stale or foreign artifact cannot satisfy the current invocation.
 *   J4 — a missing or contradictory terminal observation cannot certify the journey.
 *   J5 — an unsettled TWL obligation cannot be presented as verified completion.
 *   J6 — the durable state and the verification receipt agree.
 *   J7 — repeated execution from a fresh isolated session preserves the earlier evidence
 *         and obtains an INDEPENDENT PASS.
 *   J8 — the connected capability retains its cleanup and environment-conservation
 *         guarantees.
 *
 * J1/J6/J7/J8 are LIVE runs of the REAL production boundaries. J2–J5 are SYNTHETIC
 * counterexamples over a captured record: they qualify the verifier's rejection, not a
 * live application failure.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { StateManager } from "@/core/storage/StateManager"
import {
	CONNECTED_TWL_ITEM_ID,
	connectedJourneyArtifactMarkers,
	runConnectedJourney,
	verifyConnectedJourneyEvidence,
	type ConnectedJourneyEvidence,
	type ConnectedJourneyExpectations,
} from "../connected-journey"
import { extensionVersion, repositoryHead, sdkBuildDigest, twlKernelDigest } from "../identity"

let hostRoot = ""
let evidenceDir = ""

beforeAll(async () => {
	hostRoot = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av2-host-XXXXXX")], {
		encoding: "utf8",
	}).trim()
	process.env.CLINE_DIR = join(hostRoot, ".cline")
	HostProvider.initialize(
		() => ({}) as never,
		() => ({}) as never,
		() => ({}) as never,
		{
			workspaceClient: {} as never,
			envClient: {
				getTelemetrySettings: async () => ({ isEnabled: false }),
				subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
				getEnvironmentDetails: async () => ({}),
				getHostVersion: async () => ({
					version: "test-host-version",
					clineVersion: "test-cline-version",
					platform: process.platform,
					clineType: "cline",
				}),
			} as never,
			windowClient: {} as never,
			diffClient: {} as never,
		} as never,
		() => {},
		async () => "",
		async () => "",
		hostRoot,
		hostRoot,
	)
	await StateManager.initialize(
		createStorageContext({ clineDir: join(hostRoot, ".cline"), workspacePath: hostRoot }),
	)
	// `VERIFY_CLINEMM_EVIDENCE_DIR` pins the evidence destination to a durable,
	// repository-owned location so a qualification run leaves a reviewable artifact
	// behind; otherwise the destination is a per-suite temporary directory.
	const pinnedEvidenceDir = process.env.VERIFY_CLINEMM_EVIDENCE_DIR
	evidenceDir = pinnedEvidenceDir ?? execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av2-cj-evidence-XXXXXX")], {
		encoding: "utf8",
	}).trim()
	mkdirSync(evidenceDir, { recursive: true })
})

afterAll(() => {
	rmSync(hostRoot, { recursive: true, force: true })
	if (!process.env.VERIFY_CLINEMM_EVIDENCE_DIR) {
		rmSync(evidenceDir, { recursive: true, force: true })
	}
})

/**
 * Run ONE connected journey with a caller-allocated invocation identity and namespace.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): the expectations
 * are FROZEN BEFORE the drive. The predecessor derived the artifact markers
 * from the CAPTURED record (`result.evidence.command?.marker`), which made a
 * substituted artifact indistinguishable from a genuine one; they are now
 * derived from the caller-allocated invocation identity alone, before any
 * evidence exists.
 */
async function runJourney(runId: string, invocationId: string) {
	const namespace = join(evidenceDir, invocationId)
	const sessionId = `SESSION-AV2-${invocationId}`
	const taskId = `TASK-AV2-${invocationId}`
	// FROZEN, BEFORE the drive: derived from the invocation identity and the
	// AUTHORITATIVE repository/build identities alone.
	const expectations: ConnectedJourneyExpectations = {
		runId,
		invocationId,
		evidenceNamespace: namespace,
		sessionId,
		taskId,
		twlItemId: CONNECTED_TWL_ITEM_ID,
		artifactMarkers: connectedJourneyArtifactMarkers(invocationId),
		expectedTerminalState: "exited",
		expectedExitCode: 0,
		expectedVerdict: "verified",
		expectedItemState: "verified",
		foreignSessionIds: [],
		evidenceRoot: evidenceDir,
		foreignEvidenceNamespaces: [],
		subject: {
			sourceHead: repositoryHead(),
			extensionVersion: extensionVersion(),
			twlKernelSha256: twlKernelDigest(),
			sdkBuildSha256: sdkBuildDigest(),
		},
		expectedTerminalDisposition: "completed",
		expectedTerminalReason: "parent_completion_authorized",
	}
	const result = await runConnectedJourney({
		runId,
		invocationId,
		evidenceNamespace: namespace,
		sessionId,
		taskId,
		evidenceDir,
	})
	return { ...result, expectations }
}

describe("W4 — J1: the positive connected journey", () => {
	it("J1.1 ONE task traverses the real runtime, tool dispatch, command-job settlement, TWL verification and completion", async () => {
		const { evidence, evidencePath, expectations, cleanupErrors } = await runJourney("j1-positive", "j1-invocation")

		// The REAL boundaries really executed.
		expect(evidence.toolCalls.some((call) => call.toolName === "task_work_ledger")).toBe(true)
		const runCall = evidence.toolCalls.find((call) => call.toolName === "run_commands")
		expect(runCall?.jobId).toBeTruthy()
		expect(runCall?.toolCallId).toBeTruthy()
		// The wait budget expired before the command finished: the model saw RUNNING.
		expect(evidence.command?.initialState).toBe("running")
		// The application CONSUMED the terminal outcome through the ordinary tool protocol.
		const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
		expect(statusCall?.observedJobId).toBe(evidence.command?.jobId)
		expect(statusCall?.terminalState).toBe("exited")
		expect(statusCall?.exitCode).toBe(0)
		// The REAL host verifier settled the obligation.
		expect(evidence.twl?.verdict).toBe("verified")
		expect(evidence.twl?.itemState).toBe("verified")
		expect(evidence.twl?.receiptCount).toBeGreaterThan(0)
		// The durable committed state agrees.
		expect(evidence.twl?.durable.available).toBe(true)
		expect(evidence.twl?.durable.revision).toBe(evidence.twl?.committedRevision)
		expect(evidence.twl?.durable.itemState).toBe("verified")
		// The artifact really exists with this invocation's run-unique markers.
		const artifactPath = evidence.command?.artifactPath ?? ""
		expect(existsSync(artifactPath)).toBe(true)
		expect(readFileSync(artifactPath, "utf8")).toContain(`${evidence.command?.marker}-EXIT`)
		// The application reached a terminal state.
		expect(evidence.application.finishReason).not.toBe("unknown")
		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W0, RED).
		//
		// The MISSING ASSERTION of the predecessor: a runtime that reached its own
		// terminal state is NOT an application-task completion. The ledger's
		// completion authority must have ACCEPTED the completion, not merely
		// held it. This assertion is RED against the predecessor driver.
		expect(evidence.application.completionHeld).toBe(false)
		// Cleanup was clean.
		expect(cleanupErrors).toEqual([])

		// THE INDEPENDENT VERIFIER judges the captured record.
		const result = verifyConnectedJourneyEvidence(evidence, expectations)
		expect(result.failures.map((failure) => `${failure.code}: ${failure.message}`)).toEqual([])
		expect(result.result).toBe("PASS")

		// The evidence record survives the run and reads back.
		expect(existsSync(evidencePath)).toBe(true)
		const reread = JSON.parse(readFileSync(evidencePath, "utf8")) as ConnectedJourneyEvidence
		expect(reread.invocationId).toBe(evidence.invocationId)
		expect(reread.command?.jobId).toBe(evidence.command?.jobId)
	}, 300_000)
})

describe("W4 — J2: foreign command/job evidence is refused", () => {
	it("J2.1 a FOREIGN job id in the terminal observation is refused", async () => {
		const { evidence, expectations } = await runJourney("j2-foreign-job", "j2-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			toolCalls: evidence.toolCalls.map((call) =>
				call.toolName === "command_status" ? { ...call, observedJobId: "cmd_foreign_job" } : call,
			),
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 300_000)

	it("J2.2 a FOREIGN session identity is refused", async () => {
		const { evidence, expectations } = await runJourney("j2-foreign-session", "j2b-invocation")
		const mutated: ConnectedJourneyEvidence = { ...evidence, sessionId: "SESSION-SOMEONE-ELSE" }
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 300_000)
})

describe("W4 — J3: a stale or foreign artifact cannot satisfy the current invocation", () => {
	it("J3.1 an artifact from ANOTHER invocation is refused", async () => {
		const first = await runJourney("j3-first", "j3-invocation-a")
		const second = await runJourney("j3-second", "j3-invocation-b")
		const foreignArtifact = first.evidence.command?.artifactPath ?? ""
		expect(foreignArtifact).not.toBe(second.evidence.command?.artifactPath)

		const mutated: ConnectedJourneyEvidence = {
			...second.evidence,
			command: second.evidence.command
				? { ...second.evidence.command, artifactPath: foreignArtifact }
				: null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, second.expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 600_000)

	it("J3.2 a STALE artifact without this invocation's run-unique marker is refused", async () => {
		const { evidence, expectations } = await runJourney("j3-stale", "j3b-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			command: evidence.command
				? {
						...evidence.command,
						artifactPath: join(expectations.evidenceNamespace, "stale-artifact.txt"),
					}
				: null,
		}
		// The stale file does not exist at all: the re-read refuses it.
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "CONTRADICTION")).toBe(true)
	}, 300_000)
})

describe("W4 — J4: a missing or contradictory terminal observation cannot certify the journey", () => {
	it("J4.1 a MISSING terminal observation cannot certify the journey", async () => {
		const { evidence, expectations } = await runJourney("j4-missing", "j4-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			toolCalls: evidence.toolCalls.filter((call) => call.toolName !== "command_status"),
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "MISSING_OBSERVABLE")).toBe(true)
	}, 300_000)

	it("J4.2 a CONTRADICTORY terminal state cannot certify the journey", async () => {
		const { evidence, expectations } = await runJourney("j4-contradiction", "j4b-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			command: evidence.command ? { ...evidence.command, terminalState: "cancelled" } : null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "ASSERTION_FAILED")).toBe(true)
	}, 300_000)

	it("J4.3 a command that never returned a RUNNING envelope cannot certify the journey", async () => {
		const { evidence, expectations } = await runJourney("j4-no-running", "j4c-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			command: evidence.command ? { ...evidence.command, initialState: "exited" } : null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "ASSERTION_FAILED")).toBe(true)
	}, 300_000)
})

describe("W4 — J5: an unsettled TWL obligation cannot be presented as verified completion", () => {
	it("J5.1 an UNVERIFIED item state cannot be presented as a verified completion", async () => {
		const { evidence, expectations } = await runJourney("j5-unsettled", "j5-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			twl: evidence.twl ? { ...evidence.twl, itemState: "in_progress" } : null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "CONTRADICTION")).toBe(true)
	}, 300_000)

	it("J5.2 a MISSING verification receipt cannot be presented as a verified completion", async () => {
		const { evidence, expectations } = await runJourney("j5-no-receipt", "j5b-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			twl: evidence.twl ? { ...evidence.twl, receiptCount: 0 } : null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "MISSING_OBSERVABLE")).toBe(true)
	}, 300_000)
})

describe("W4 — J6: the durable state and the verification receipt agree", () => {
	it("J6.1 the durable committed state agrees with the receipt", async () => {
		const { evidence, expectations } = await runJourney("j6-durable", "j6-invocation")
		expect(evidence.twl?.durable.available).toBe(true)
		expect(evidence.twl?.durable.revision).toBe(evidence.twl?.committedRevision)
		expect(evidence.twl?.durable.itemState).toBe(evidence.twl?.itemState)
		expect(evidence.twl?.durable.itemState).toBe("verified")
		expect(evidence.twl?.verdict).toBe("verified")
		expect(verifyConnectedJourneyEvidence(evidence, expectations).result).toBe("PASS")
	}, 300_000)

	it("J6.2 a durable revision that DISAGREES with the committed revision is refused", async () => {
		const { evidence, expectations } = await runJourney("j6-conflict", "j6b-invocation")
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			twl: evidence.twl
				? {
						...evidence.twl,
						durable: { ...evidence.twl.durable, revision: (evidence.twl.committedRevision ?? 1) + 5 },
					}
				: null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.code === "CONTRADICTION")).toBe(true)
	}, 300_000)
})

describe("W4 — J7: repeated execution from a fresh isolated session", () => {
	it("J7.1 a second run preserves the earlier evidence and obtains an INDEPENDENT PASS", async () => {
		const first = await runJourney("j7-first", "j7-invocation-a")
		const firstBytes = readFileSync(first.evidencePath, "utf8")
		const second = await runJourney("j7-second", "j7-invocation-b")

		// Distinct invocations: distinct job ids, artifacts, namespaces and sessions.
		expect(first.evidence.command?.jobId).not.toBe(second.evidence.command?.jobId)
		expect(first.evidence.command?.artifactPath).not.toBe(second.evidence.command?.artifactPath)
		expect(first.evidence.evidenceNamespace).not.toBe(second.evidence.evidenceNamespace)
		expect(first.evidence.sessionId).not.toBe(second.evidence.sessionId)

		// The earlier evidence is byte-for-byte intact.
		expect(readFileSync(first.evidencePath, "utf8")).toBe(firstBytes)

		// Both obtain an INDEPENDENT PASS.
		expect(verifyConnectedJourneyEvidence(first.evidence, first.expectations).result).toBe("PASS")
		expect(verifyConnectedJourneyEvidence(second.evidence, second.expectations).result).toBe("PASS")
	}, 600_000)
})

describe("W4 — J8: cleanup and environment conservation", () => {
	it("J8.1 the run removes its own scratch root, keeps the evidence and restores the environment", async () => {
		const before = {
			HOME: process.env.HOME,
			CLINE_DIR: process.env.CLINE_DIR,
			CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
			CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
			CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
			CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
		}
		const { evidencePath, runRoot, cleanupErrors } = await runJourney("j8-cleanup", "j8-invocation")

		expect(cleanupErrors).toEqual([])
		expect(existsSync(runRoot)).toBe(false)
		expect(existsSync(evidencePath)).toBe(true)
		expect(process.env.HOME).toBe(before.HOME)
		expect(process.env.CLINE_DIR).toBe(before.CLINE_DIR)
		expect(process.env.CLINE_SESSION_DATA_DIR).toBe(before.CLINE_SESSION_DATA_DIR)
		expect(process.env.CLINEMM_TASK_WORK_LEDGER).toBe(before.CLINEMM_TASK_WORK_LEDGER)
		expect(process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION).toBe(before.CLINEMM_TWL_SEMANTIC_ATTESTATION)
		expect(process.env.CLINEMM_EXPERIMENTAL_SANDBOX).toBe(before.CLINEMM_EXPERIMENTAL_SANDBOX)
	}, 300_000)
})
