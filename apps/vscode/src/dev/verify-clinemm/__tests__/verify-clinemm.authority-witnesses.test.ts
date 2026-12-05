/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02 (W0) — the authority-preflight counterexamples.
 *
 *   A1 — same-logical-ID invocation substitution is refused.
 *   A2 — filesystem containment (foreign path, symlink escape, sibling invocation).
 *   A3 — build identity availability (a missing required SDK entry has NO digest).
 *   A4 — qualification runner failure propagation (a failed mandatory gate ⇒ nonzero).
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { type PilotEvidence, verifyPilotEvidence } from "../evidence"
import {
	allocateInvocation,
	buildExpectations,
	repositoryHead,
	runQualificationGates,
	sdkBuildIdentityOf,
} from "../identity"
import { runPilot } from "../pilot"

let evidenceDir = ""
let scratch = ""

beforeEach(() => {
	evidenceDir = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av2-evidence-XXXXXX")], {
		encoding: "utf8",
	}).trim()
	scratch = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-av2-scratch-XXXXXX")], {
		encoding: "utf8",
	}).trim()
})

afterEach(() => {
	rmSync(evidenceDir, { recursive: true, force: true })
	rmSync(scratch, { recursive: true, force: true })
})

/** Run ONE invocation with a CALLER-allocated invocation identity and namespace. */
async function runInvocation(runId: string, sessionId: string, taskId: string) {
	const invocation = allocateInvocation(evidenceDir)
	const result = await runPilot({
		runId,
		invocationId: invocation.invocationId,
		evidenceNamespace: invocation.evidenceNamespace,
		sessionId,
		taskId,
		evidenceDir,
		entryHead: repositoryHead(),
	})
	const expectations = buildExpectations({
		runId,
		invocationId: invocation.invocationId,
		evidenceNamespace: invocation.evidenceNamespace,
		sessionId,
		taskId,
		evidenceRoot: evidenceDir,
		entryHead: repositoryHead(),
	})
	return { ...result, expectations, invocation }
}

describe("W0 — A1: same-logical-ID invocation substitution", () => {
	it("A1.1 two invocations of the SAME logical run are mutually refused", async () => {
		const runId = "av2-a1-same-logical-run"
		const sessionId = `SESSION-VERIFY-${runId}`
		const taskId = `TASK-VERIFY-${runId}`

		const first = await runInvocation(runId, sessionId, taskId)
		const second = await runInvocation(runId, sessionId, taskId)

		// The two invocations really are siblings: identical logical identity.
		expect(first.evidence.runId).toBe(second.evidence.runId)
		expect(first.evidence.instance.sessionId).toBe(second.evidence.instance.sessionId)
		expect(first.evidence.instance.taskId).toBe(second.evidence.instance.taskId)
		// ...but they are DISTINCT invocations.
		expect(first.invocation.invocationId).not.toBe(second.invocation.invocationId)
		expect(first.invocation.evidenceNamespace).not.toBe(second.invocation.evidenceNamespace)

		// Each record is refused by the sibling's expectations.
		const firstAgainstSecond = verifyPilotEvidence(first.evidence, second.expectations)
		expect(firstAgainstSecond.result).toBe("FAIL")
		expect(firstAgainstSecond.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)

		const secondAgainstFirst = verifyPilotEvidence(second.evidence, first.expectations)
		expect(secondAgainstFirst.result).toBe("FAIL")
		expect(secondAgainstFirst.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)

		// Each record still passes ITS OWN expectations.
		expect(verifyPilotEvidence(first.evidence, first.expectations).result).toBe("PASS")
		expect(verifyPilotEvidence(second.evidence, second.expectations).result).toBe("PASS")
	}, 240_000)

	it("A1.2 a foreign COMMAND ARTIFACT cannot be substituted into a sibling's record", async () => {
		const runId = "av2-a1-artifact"
		const sessionId = `SESSION-VERIFY-${runId}`
		const taskId = `TASK-VERIFY-${runId}`
		const first = await runInvocation(runId, sessionId, taskId)
		const second = await runInvocation(runId, sessionId, taskId)

		const foreign = first.evidence.command
		expect(foreign).not.toBeNull()
		const substituted: PilotEvidence = {
			...second.evidence,
			command: second.evidence.command ? { ...second.evidence.command, ...foreign! } : null,
		}
		const result = verifyPilotEvidence(substituted, second.expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 240_000)

	it("A1.3 a foreign DURABLE TWL SNAPSHOT cannot be substituted into a sibling's record", async () => {
		const runId = "av2-a1-durable"
		const sessionId = `SESSION-VERIFY-${runId}`
		const taskId = `TASK-VERIFY-${runId}`
		const first = await runInvocation(runId, sessionId, taskId)
		const second = await runInvocation(runId, sessionId, taskId)

		const foreignDurable = first.evidence.twl?.durable
		expect(foreignDurable?.snapshotPath).toBeTruthy()
		const substituted: PilotEvidence = {
			...second.evidence,
			twl: second.evidence.twl ? { ...second.evidence.twl, durable: { ...foreignDurable! } } : null,
		}
		const result = verifyPilotEvidence(substituted, second.expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 240_000)
})

describe("W0 — A2: filesystem containment", () => {
	it("A2.1 an evidence path OUTSIDE the namespace is refused", async () => {
		const runId = "av2-a2-outside"
		const { evidence, expectations } = await runInvocation(
			runId,
			`SESSION-VERIFY-${runId}`,
			`TASK-VERIFY-${runId}`,
		)
		const outside = join(scratch, "outside-artifact.txt")
		writeFileSync(outside, "PILOT-ENTRY\nbody\nPILOT-EXIT\n", "utf8")
		const mutated: PilotEvidence = {
			...evidence,
			command: evidence.command
				? { ...evidence.command, artifactPath: outside, artifactSha256: null }
				: null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("A2.2 a SYMBOLIC LINK inside the namespace pointing outside it is refused", async () => {
		const runId = "av2-a2-symlink"
		const { evidence, expectations, invocation } = await runInvocation(
			runId,
			`SESSION-VERIFY-${runId}`,
			`TASK-VERIFY-${runId}`,
		)
		const outside = join(scratch, "symlink-target.txt")
		writeFileSync(outside, "PILOT-ENTRY\nbody\nPILOT-EXIT\n", "utf8")
		const link = join(invocation.evidenceNamespace, "linked-artifact.txt")
		symlinkSync(outside, link)

		const mutated: PilotEvidence = {
			...evidence,
			command: evidence.command ? { ...evidence.command, artifactPath: link } : null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("A2.3 evidence from ANOTHER invocation under the same destination is refused", async () => {
		const runId = "av2-a2-sibling"
		const sessionId = `SESSION-VERIFY-${runId}`
		const taskId = `TASK-VERIFY-${runId}`
		const first = await runInvocation(runId, sessionId, taskId)
		const second = await runInvocation(runId, sessionId, taskId)

		const foreignArtifact = first.evidence.command?.artifactPath ?? ""
		expect(foreignArtifact.startsWith(evidenceDir)).toBe(true)
		expect(foreignArtifact.startsWith(second.invocation.evidenceNamespace)).toBe(false)

		const mutated: PilotEvidence = {
			...second.evidence,
			command: second.evidence.command
				? { ...second.evidence.command, artifactPath: foreignArtifact }
				: null,
		}
		const result = verifyPilotEvidence(mutated, second.expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 240_000)

	it("A2.4 a foreign path is refused WITHOUT its content being read", async () => {
		const runId = "av2-a2-no-read"
		const { evidence, expectations } = await runInvocation(
			runId,
			`SESSION-VERIFY-${runId}`,
			`TASK-VERIFY-${runId}`,
		)
		const outside = join(scratch, "foreign-but-valid.txt")
		writeFileSync(outside, "PILOT-ENTRY\nbody\nPILOT-EXIT\n", "utf8")
		const mutated: PilotEvidence = {
			...evidence,
			command: evidence.command ? { ...evidence.command, artifactPath: outside } : null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
		expect(
			result.failures.some((f) => f.code === "CONTRADICTION" && f.message.includes("digest mismatch")),
		).toBe(false)
	}, 180_000)
})

describe("W0 — A3: build identity availability", () => {
	it("A3.1 a required MISSING SDK build entry yields NO authoritative digest", () => {
		const fixtureRoot = join(scratch, "no-sdk-build")
		mkdirSync(fixtureRoot, { recursive: true })
		const identity = sdkBuildIdentityOf(fixtureRoot)
		expect(identity.available).toBe(false)
		expect(identity.digest).toBeNull()
		expect(identity.missingEntries.length).toBeGreaterThan(0)
		// A digest over "ABSENT" placeholders would look authoritative; there is none.
		expect(identity.digest).toBeNull()
	})
})

describe("W0 — A4: qualification runner failure propagation", () => {
	it("A4.1 a failed MANDATORY gate makes the runner return nonzero and keep its manifest", () => {
		const manifestPath = join(scratch, "qualification-manifest.json")
		const owned = join(scratch, "runner-owned")
		mkdirSync(owned, { recursive: true })

		const result = runQualificationGates(
			[
				{ id: "passing-gate", command: process.execPath, args: ["-e", "process.exit(0)"], mandatory: true },
				{ id: "failing-gate", command: process.execPath, args: ["-e", "process.exit(3)"], mandatory: true },
				{ id: "later-passing-gate", command: process.execPath, args: ["-e", "process.exit(0)"], mandatory: true },
			],
			{ manifestPath, ownedResourcePaths: [owned] },
		)

		// The failure is propagated even though the LAST gate passed.
		expect(result.exitCode).not.toBe(0)
		expect(result.exitCode).toBe(1)
		// The diagnostic manifest is retained and names every gate.
		expect(existsSync(manifestPath)).toBe(true)
		const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
			gates: { id: string; exitCode: number }[]
			failedMandatory: boolean
		}
		expect(manifest.gates.map((g) => g.id)).toEqual(["passing-gate", "failing-gate", "later-passing-gate"])
		expect(manifest.gates.find((g) => g.id === "failing-gate")?.exitCode).toBe(3)
		expect(manifest.failedMandatory).toBe(true)
		// The runner's owned resources are removed; the manifest survives.
		expect(existsSync(owned)).toBe(false)
		expect(result.ownedResourcesRemoved).toBe(true)
		expect(existsSync(manifestPath)).toBe(true)
	})

	it("A4.2 every gate passing yields a zero exit status", () => {
		const manifestPath = join(scratch, "qualification-manifest-passing.json")
		const result = runQualificationGates(
			[{ id: "gate", command: process.execPath, args: ["-e", "process.exit(0)"], mandatory: true }],
			{ manifestPath },
		)
		expect(result.exitCode).toBe(0)
		expect(existsSync(manifestPath)).toBe(true)
	})
})
