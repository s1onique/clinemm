/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3) — the COMPLETION
 * AUTHORITY witnesses C1–C7.
 *
 *   C1 — the PREDECESSOR's positive record (completionHeld = true) is REFUSED by
 *        the full-completion verifier. Not synthetic: it is the published
 *        predecessor record, read from the immutable predecessor evidence.
 *   C2 — the child obligation verified while the root remains outstanding: the
 *        authoritative completion is HELD. LIVE, through the real production
 *        completion authority.
 *   C3 — after the remaining obligations are legitimately settled, the real
 *        application completion path ACCEPTS the completion. LIVE, through the
 *        real production completion authority.
 *   C4 — a cancelled / errored / non-completed runtime outcome cannot certify a
 *        successful application completion. SYNTHETIC mutation of a live record.
 *   C5 — a contradictory durable snapshot is refused even when the record
 *        carries its MATCHING digest. SYNTHETIC mutation of a live record.
 *   C6 — a foreign artifact with a self-consistent captured marker is refused
 *        by the independently frozen expectations. SYNTHETIC mutation.
 *   C7 — a failed cleanup cannot produce a qualified completion receipt.
 *        SYNTHETIC mutation of a live record.
 *
 * The synthetic witnesses qualify the VERIFIER's rejection. They are labelled as
 * such here and in every assertion; they are not live application failures.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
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
import { sha256OfFile } from "../evidence"

let hostRoot = ""
let evidenceDir = ""
let live: { evidence: ConnectedJourneyEvidence; expectations: ConnectedJourneyExpectations } | null = null

beforeAll(async () => {
	hostRoot = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av02c01-host-XXXXXX")], {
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
	evidenceDir = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av02c01-ev-XXXXXX")], {
		encoding: "utf8",
	}).trim()
	mkdirSync(evidenceDir, { recursive: true })
}, 300_000)

afterAll(() => {
	rmSync(hostRoot, { recursive: true, force: true })
	rmSync(evidenceDir, { recursive: true, force: true })
})

/** The live record, or a thrown error when the live journey did not run. */
function liveRecord(): { evidence: ConnectedJourneyEvidence; expectations: ConnectedJourneyExpectations } {
	if (live === null) throw new Error("the live connected journey did not run")
	return live
}

/**
 * ONE live journey: the positive, authoritatively completed application
 * journey. C2 and C3 read it; C4/C5/C6/C7 mutate it (synthetically).
 */
beforeAll(async () => {
	const invocationId = "c-positive-invocation"
	const namespace = join(evidenceDir, invocationId)
	const sessionId = `SESSION-AV2C01-${invocationId}`
	const taskId = `TASK-AV2C01-${invocationId}`
	const expectations: ConnectedJourneyExpectations = {
		runId: "c-positive-run",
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
		runId: expectations.runId,
		invocationId,
		evidenceNamespace: namespace,
		sessionId,
		taskId,
		evidenceDir,
	})
	live = { evidence: result.evidence, expectations }
}, 300_000)

/** The published predecessor's positive record (immutable historical evidence). */
function predecessorRecord(): ConnectedJourneyEvidence {
	const path = resolve(
		join(
			process.cwd(),
			"../../docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-02/evidence/qualification/j1-invocation/connected.j1-invocation.evidence.json",
		),
	)
	if (!existsSync(path)) throw new Error(`the published predecessor record is missing at ${path}`)
	return JSON.parse(readFileSync(path, "utf8")) as ConnectedJourneyEvidence
}

describe("W3 — C1: the predecessor's held completion is refused", () => {
	it("C1.1 the PREDECESSOR positive record with completionHeld=true is REFUSED by the full-completion verifier", () => {
		const predecessor = predecessorRecord()
		// The predecessor record really does carry the contradiction: the
		// runtime reached its terminal state while the authority HELD.
		expect(predecessor.application.completionHeld).toBe(true)
		expect(predecessor.application.runtimeStatus).toBe("completed")
		// The expectations for that very invocation, established independently.
		const expectations: ConnectedJourneyExpectations = {
			runId: predecessor.runId,
			invocationId: predecessor.invocationId,
			evidenceNamespace: predecessor.evidenceNamespace,
			sessionId: predecessor.sessionId,
			taskId: predecessor.taskId,
			twlItemId: CONNECTED_TWL_ITEM_ID,
			artifactMarkers: connectedJourneyArtifactMarkers(predecessor.invocationId),
			expectedTerminalState: "exited",
			expectedExitCode: 0,
			expectedVerdict: "verified",
			expectedItemState: "verified",
			foreignSessionIds: [],
			evidenceRoot: resolve(
				join(
					process.cwd(),
					"../../docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-02/evidence/qualification",
				),
			),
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
		const result = verifyConnectedJourneyEvidence(predecessor, expectations)
		expect(result.result).toBe("FAIL")
		// The refusal names the COMPLETION AUTHORITY, not some incidental detail.
		expect(
			result.failures.some((failure) =>
				failure.message.includes("completion authority did not ACCEPT the completion"),
			),
		).toBe(true)
	})
})

describe("W3 — C2: the real completion authority holds while root work remains", () => {
	it("C2.1 the child is VERIFIED while the root remains OUTSTANDING, and the authoritative completion is HELD", () => {
		const { evidence } = liveRecord()
		// The hold was delivered to the MODEL — the real authority, at the real
		// runtime/model-request boundary.
		expect(evidence.application.holdObservedAtModelBoundary).toBe(true)
		expect(evidence.application.holdMessageText).toContain("[TASK WORK LEDGER] Completion is HELD")
		// The ledger state AT THE MOMENT the hold was observed: the child was
		// already verified by the real host verifier, and the root was still
		// outstanding.
		const atHold = evidence.application.holdLedgerState
		expect(atHold).not.toBeNull()
		expect(atHold?.childState).toBe("verified")
		expect(atHold?.outstanding).toContain("root")
		expect(atHold?.rootState).not.toBe("verified")
		expect(atHold?.rootState).not.toBe("attested")
	})
})

describe("W3 — C3: the real application completion path accepts the completion", () => {
	it("C3.1 after the remaining obligations are settled, the real completion authority ACCEPTS and the durable state is terminal", () => {
		const { evidence } = liveRecord()
		expect(evidence.application.completionAccepted).toBe(true)
		expect(evidence.application.completionHeld).toBe(false)
		expect(evidence.application.terminalDisposition).toBe("completed")
		expect(evidence.application.terminalReason).toBe("parent_completion_authorized")
		// The DURABLE committed state carries the terminal disposition.
		const snapshotPath = evidence.twl?.durable.snapshotPath ?? ""
		expect(existsSync(snapshotPath)).toBe(true)
		const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as {
			status: { kind: string; disposition?: string; reason?: string }
			items: { itemId: string; state: string }[]
		}
		expect(snapshot.status.kind).toBe("terminal")
		expect(snapshot.status.disposition).toBe("completed")
		expect(snapshot.status.reason).toBe("parent_completion_authorized")
		// The root obligation was settled, the child was verified.
		expect(snapshot.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		expect(snapshot.items.find((item) => item.itemId === CONNECTED_TWL_ITEM_ID)?.state).toBe("verified")
	})
})

describe("W3 — C4: a non-completed runtime outcome cannot certify a completion", () => {
	it("C4.1 a CANCELLED runtime outcome is refused even when the completion authority accepted (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			application: { ...evidence.application, runtimeStatus: "cancelled" },
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("runtime outcome was cancelled"))).toBe(true)
	})

	it("C4.2 an ERRORED runtime outcome is refused (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			application: { ...evidence.application, runtimeStatus: "failed" },
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("runtime outcome was failed"))).toBe(true)
	})
})

describe("W3 — C5: a contradictory durable snapshot is refused even with a matching digest", () => {
	it("C5.1 a CONTRADICTORY durable snapshot is refused although the record carries its MATCHING digest (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const snapshotPath = evidence.twl?.durable.snapshotPath ?? ""
		expect(existsSync(snapshotPath)).toBe(true)
		const original = readFileSync(snapshotPath, "utf8")
		// CONTRADICT the durable state: the item is no longer verified, although
		// the file is otherwise the genuine committed snapshot.
		const parsed = JSON.parse(original) as {
			items: { itemId: string; state: string }[]
		}
		const child = parsed.items.find((item) => item.itemId === CONNECTED_TWL_ITEM_ID)
		expect(child?.state).toBe("verified")
		if (child) child.state = "in_progress"
		const contradictory = JSON.stringify(parsed)
		expect(contradictory).not.toBe(original)
		writeFileSync(snapshotPath, contradictory, "utf8")
		try {
			// The record's captured digest MATCHES the contradictory file: the
			// digest proves only that the file is unchanged.
			const mutated: ConnectedJourneyEvidence = {
				...evidence,
				twl: evidence.twl
					? { ...evidence.twl, durable: { ...evidence.twl.durable, snapshotSha256: sha256OfFile(snapshotPath) } }
					: null,
			}
			const result = verifyConnectedJourneyEvidence(mutated, expectations)
			expect(result.result).toBe("FAIL")
			expect(result.failures.some((failure) => failure.code === "CONTRADICTION")).toBe(true)
		} finally {
			// The live evidence is restored: the mutation is a property of THIS
			// witness only.
			writeFileSync(snapshotPath, original, "utf8")
		}
	})
})

describe("W3 — C6: a foreign artifact with a self-consistent marker is refused", () => {
	it("C6.1 a FOREIGN artifact whose captured marker matches its own content is refused by the frozen expectations (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const foreignMarker = "AV2-some-other-invocation"
		const foreignArtifact = join(expectations.evidenceNamespace, "foreign-artifact.txt")
		writeFileSync(foreignArtifact, `${foreignMarker}-ENTRY\nbody\n${foreignMarker}-EXIT\n`, "utf8")
		// The record is SELF-CONSISTENT about the foreign artifact: the path
		// exists, its digest matches, and its captured marker matches its
		// content. Only the independently FROZEN expectations can refuse it.
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			command: evidence.command
				? {
						...evidence.command,
						artifactPath: foreignArtifact,
						artifactSha256: sha256OfFile(foreignArtifact),
						marker: foreignMarker,
					}
				: null,
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("run-unique marker"))).toBe(true)
	})
})

describe("W3 — C7: a failed cleanup cannot produce a qualified completion receipt", () => {
	it("C7.1 a FAILED cleanup is refused although the completion authority accepted (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			cleanup: { errors: ["synthetic cleanup failure: the scratch root could not be removed"] },
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("did not complete its cleanup obligations"))).toBe(
			true,
		)
	})

	it("C7.2 MISSING cleanup evidence is not interpreted as a successful cleanup (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const { cleanup: _omittedCleanup, ...withoutCleanup } = evidence
		const mutated: ConnectedJourneyEvidence = withoutCleanup
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(
			result.failures.some((failure) => failure.message.includes("did not report its cleanup obligations")),
		).toBe(true)
	})
})

describe("W2 — C8: a missing REQUIRED build digest cannot satisfy the identity equality", () => {
	it("C8.1 a MISSING SDK build digest on both sides is refused, not treated as equal (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			subject: { ...evidence.subject, sdkBuildSha256: null },
		}
		const nullExpectations: ConnectedJourneyExpectations = {
			...expectations,
			subject: { ...expectations.subject, sdkBuildSha256: null },
		}
		const result = verifyConnectedJourneyEvidence(mutated, nullExpectations)
		expect(result.result).toBe("FAIL")
		expect(
			result.failures.some((failure) => failure.message.includes("required SDK build digest is missing")),
		).toBe(true)
	})

	it("C8.2 a MISSING TWL kernel digest on both sides is refused, not treated as equal (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			subject: { ...evidence.subject, twlKernelSha256: null },
		}
		const nullExpectations: ConnectedJourneyExpectations = {
			...expectations,
			subject: { ...expectations.subject, twlKernelSha256: null },
		}
		const result = verifyConnectedJourneyEvidence(mutated, nullExpectations)
		expect(result.result).toBe("FAIL")
		expect(
			result.failures.some((failure) => failure.message.includes("required TWL kernel build digest is missing")),
		).toBe(true)
	})
})

describe("W2 — C10: an invocation namespace is exclusively created, never adopted", () => {
	it("C10.1 a run whose evidence namespace ALREADY EXISTS is refused, not adopted", async () => {
		const invocationId = "c-existing-namespace-invocation"
		const namespace = join(evidenceDir, invocationId)
		// The namespace is pre-created by someone else: adopting it would let the
		// new run write into (and overwrite) evidence it was not allocated.
		mkdirSync(namespace, { recursive: true })
		writeFileSync(join(namespace, "foreign-evidence.txt"), "not this invocation's evidence", "utf8")
		await expect(
			runConnectedJourney({
				runId: "c-existing-namespace-run",
				invocationId,
				evidenceNamespace: namespace,
				sessionId: `SESSION-AV2C01-${invocationId}`,
				taskId: `TASK-AV2C01-${invocationId}`,
				evidenceDir,
			}),
		).rejects.toThrow(/exclusively created/)
		// The pre-existing content was NOT overwritten.
		expect(readFileSync(join(namespace, "foreign-evidence.txt"), "utf8")).toBe("not this invocation's evidence")
	}, 300_000)
})

describe("W2 — C9: the terminal observation must agree with the recorded command outcome", () => {
	it("C9.1 a status call reporting a DIFFERENT terminal state is refused (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			toolCalls: evidence.toolCalls.map((call) =>
				call.toolName === "command_status" ? { ...call, terminalState: "running" } : call,
			),
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("settled as running"))).toBe(true)
	})

	it("C9.2 a status call reporting a DIFFERENT exit code is refused (SYNTHETIC mutation)", () => {
		const { evidence, expectations } = liveRecord()
		const mutated: ConnectedJourneyEvidence = {
			...evidence,
			toolCalls: evidence.toolCalls.map((call) =>
				call.toolName === "command_status" ? { ...call, exitCode: 7 } : call,
			),
		}
		const result = verifyConnectedJourneyEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((failure) => failure.message.includes("reported exit code 7"))).toBe(true)
	})
})
