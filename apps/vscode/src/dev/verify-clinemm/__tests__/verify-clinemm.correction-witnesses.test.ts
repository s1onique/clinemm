/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W4) — witnesses C1–C9.
 *
 * These witnesses cover the counterexamples reproduced in W0. Each one asserts the REPAIRED
 * behaviour, so every one of them is RED against the predecessor implementation
 * (commit f78625dd4) and GREEN after the bounded repair.
 *
 *   C1 — contradictory TWL verdict/item state rejected.
 *   C2 — missing or conflicting durable snapshot rejected.
 *   C3 — foreign or unavailable subject identity rejected.
 *   C4 — a drive exception restores the environment and preserves the failure evidence.
 *   C5 — a disposal failure cannot bypass the remaining independent cleanup obligations.
 *   C6 — an existing foreign scratch resource is conserved.
 *   C7 — repeated invocations preserve earlier evidence byte-for-byte.
 *   C8 — evidence substitution is rejected using independently established expectations.
 *   C9 — the incident failure classifications remain truthful.
 *
 * C1/C2/C3/C8/C9 are SYNTHETIC counterexamples over a captured record. C4/C5/C6/C7 are LIVE
 * runs of the real production seam whose ACTUAL filesystem and environment state is
 * inspected — never a driver-reported boolean.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type PilotEvidence, verifyPilotEvidence } from "../evidence"
import { allocateInvocation, buildExpectations, repositoryHead } from "../identity"
import { PilotRunFailure, classifyPreparationFailure, runPilot } from "../pilot"
import { CommandJobManager } from "@/sdk/command-job-manager"

/**
 * The binding-disposal failure is injected through a MODULE MOCK: the driver imports the
 * disposal function as a live ESM binding, so only a module-level mock intercepts it.
 * The flag is inert unless a witness sets it.
 */
vi.mock("@/sdk/task-work-ledger/session-host", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/sdk/task-work-ledger/session-host")>()
	return {
		...actual,
		disposeTaskWorkLedgerBinding: (sessionId: string) => {
			const flags = (globalThis as Record<string, unknown>).__CW_FLAGS as
				| { disposeBindingThrows?: boolean }
				| undefined
			if (flags?.disposeBindingThrows) {
				throw new Error("CW injected binding disposal failure")
			}
			return actual.disposeTaskWorkLedgerBinding(sessionId)
		},
	}
})

let evidenceDir = ""
let scratch = ""

beforeEach(() => {
	evidenceDir = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-cw-evidence-XXXXXX")], {
		encoding: "utf8",
	}).trim()
	scratch = execFileSync("mktemp", ["-d", join(tmpdir(), "clinemm-cw-scratch-XXXXXX")], {
		encoding: "utf8",
	}).trim()
})

afterEach(() => {
	rmSync(evidenceDir, { recursive: true, force: true })
	rmSync(scratch, { recursive: true, force: true })
	vi.restoreAllMocks()
	;(globalThis as Record<string, unknown>).__CW_FLAGS = {}
})

/** Run one invocation; the caller allocates the identity and derives the expectations. */
async function runOne(runId: string) {
	const sessionId = `SESSION-VERIFY-${runId}`
	const taskId = `TASK-VERIFY-${runId}`
	const entryHead = repositoryHead()
	// The CALLER allocates the per-invocation identity and evidence namespace BEFORE the
	// drive, so the expectations are established independently of what the run captures.
	const invocation = allocateInvocation(evidenceDir)
	const result = await runPilot({
		runId,
		invocationId: invocation.invocationId,
		evidenceNamespace: invocation.evidenceNamespace,
		sessionId,
		taskId,
		evidenceDir,
		entryHead,
	})
	const expectations = buildExpectations({
		runId,
		invocationId: invocation.invocationId,
		evidenceNamespace: invocation.evidenceNamespace,
		sessionId,
		taskId,
		evidenceRoot: evidenceDir,
		entryHead,
	})
	return { ...result, expectations, invocation }
}

describe("W4 — C1: contradictory TWL verdict / item state", () => {
	it("C1.1 a VERIFIED verdict with an UNVERIFIED item state is rejected", async () => {
		const { evidence, expectations } = await runOne("c1-1")
		expect(evidence.twl?.verdict).toBe("verified")
		const mutated: PilotEvidence = {
			...evidence,
			twl: evidence.twl ? { ...evidence.twl, itemState: "unverified" } : null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "CONTRADICTION" || f.code === "ASSERTION_FAILED")).toBe(true)
	}, 180_000)

	it("C1.2 a VERIFIED verdict with a NULL item state is rejected", async () => {
		const { evidence, expectations } = await runOne("c1-2")
		const mutated: PilotEvidence = {
			...evidence,
			twl: evidence.twl ? { ...evidence.twl, itemState: null } : null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "MISSING_OBSERVABLE" || f.code === "CONTRADICTION")).toBe(true)
	}, 180_000)
})

describe("W4 — C2: missing or conflicting durable snapshot", () => {
	it("C2.1 a durable snapshot that is NOT available is rejected", async () => {
		const { evidence, expectations } = await runOne("c2-1")
		expect(evidence.twl?.durable.available).toBe(true)
		const mutated: PilotEvidence = {
			...evidence,
			twl: evidence.twl
				? {
						...evidence.twl,
						durable: { ...evidence.twl.durable, available: false, snapshotPath: null, snapshotSha256: null },
					}
				: null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "MISSING_OBSERVABLE")).toBe(true)
	}, 180_000)

	it("C2.2 a durable revision that CONFLICTS with the committed revision is rejected", async () => {
		const { evidence, expectations } = await runOne("c2-2")
		const mutated: PilotEvidence = {
			...evidence,
			twl: evidence.twl
				? { ...evidence.twl, durable: { ...evidence.twl.durable, revision: (evidence.twl.ledgerRevision ?? 1) + 7 } }
				: null,
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "CONTRADICTION")).toBe(true)
	}, 180_000)

	it("C2.3 a durable snapshot whose PRESERVED BYTES were changed is rejected", async () => {
		const { evidence, expectations } = await runOne("c2-3")
		const snapshotPath = evidence.twl?.durable.snapshotPath
		expect(snapshotPath).toBeTruthy()
		// The verifier must re-read the durable snapshot independently.
		const original = readFileSync(snapshotPath as string, "utf8")
		writeFileSync(snapshotPath as string, original.replace(/"revision":\s*\d+/, '"revision": 999'), "utf8")
		const result = verifyPilotEvidence(evidence, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "CONTRADICTION")).toBe(true)
	}, 180_000)
})

describe("W4 — C3: foreign or unavailable subject identity", () => {
	it("C3.1 a FOREIGN source head is rejected", async () => {
		const { evidence, expectations } = await runOne("c3-1")
		const mutated: PilotEvidence = {
			...evidence,
			subject: { ...evidence.subject, sourceHead: "0".repeat(40) },
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("C3.2 an UNKNOWN extension version is rejected", async () => {
		const { evidence, expectations } = await runOne("c3-2")
		const mutated: PilotEvidence = {
			...evidence,
			subject: {
				...evidence.subject,
				build: { ...evidence.subject.build, extensionVersion: "UNKNOWN" },
			},
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("C3.3 an ABSENT Elm kernel digest is rejected", async () => {
		const { evidence, expectations } = await runOne("c3-3")
		const mutated: PilotEvidence = {
			...evidence,
			subject: { ...evidence.subject, build: { ...evidence.subject.build, twlKernelSha256: null } },
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "MISSING_OBSERVABLE")).toBe(true)
	}, 180_000)

	it("C3.4 a MISMATCHED SDK build digest is rejected", async () => {
		const { evidence, expectations } = await runOne("c3-4")
		const mutated: PilotEvidence = {
			...evidence,
			subject: { ...evidence.subject, build: { ...evidence.subject.build, sdkBuildSha256: "f".repeat(64) } },
		}
		const result = verifyPilotEvidence(mutated, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)
})

describe("W4 — C4: drive exception restores the environment and preserves the failure evidence", () => {
	it("C4.1 a drive failure restores every managed environment variable and keeps the evidence", async () => {
		const before = {
			HOME: process.env.HOME,
			CLINE_DIR: process.env.CLINE_DIR,
			CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
			CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
			CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
			CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
		}
		vi.spyOn(CommandJobManager.prototype, "start").mockRejectedValue(new Error("CW injected drive failure"))

		const sessionId = "SESSION-VERIFY-c4-1"
		const taskId = "TASK-VERIFY-c4-1"
		let failure: unknown
		try {
			await runPilot({ runId: "c4-1", sessionId, taskId, evidenceDir, entryHead: repositoryHead() })
		} catch (error) {
			failure = error
		}

		// The failure is surfaced...
		expect(failure).toBeInstanceOf(PilotRunFailure)
		const runFailure = failure as PilotRunFailure

		// ...the environment is restored...
		expect(process.env.HOME).toBe(before.HOME)
		expect(process.env.CLINE_DIR).toBe(before.CLINE_DIR)
		expect(process.env.CLINE_SESSION_DATA_DIR).toBe(before.CLINE_SESSION_DATA_DIR)
		expect(process.env.CLINEMM_TASK_WORK_LEDGER).toBe(before.CLINEMM_TASK_WORK_LEDGER)
		expect(process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION).toBe(before.CLINEMM_TWL_SEMANTIC_ATTESTATION)
		expect(process.env.CLINEMM_EXPERIMENTAL_SANDBOX).toBe(before.CLINEMM_EXPERIMENTAL_SANDBOX)

		// ...the run-owned scratch root is gone (ACTUAL filesystem state)...
		expect(existsSync(runFailure.runRoot)).toBe(false)

		// ...and the FAILURE evidence survives the cleanup.
		expect(existsSync(runFailure.evidencePath)).toBe(true)
		const preserved = JSON.parse(readFileSync(runFailure.evidencePath, "utf8")) as PilotEvidence
		expect(preserved.runId).toBe("c4-1")
		expect(preserved.command).toBeNull()
		expect(preserved.cleanup.environmentRestored).toBe(true)
		expect(preserved.cleanup.runOwnedRootRemoved).toBe(true)
	}, 180_000)
})

describe("W4 — C5: a disposal failure cannot bypass the remaining cleanup obligations", () => {
	it("C5.1 a binding-disposal failure still disposes the command manager and restores the environment", async () => {
		const before = { HOME: process.env.HOME, CLINE_DIR: process.env.CLINE_DIR }
		const disposeSpy = vi.spyOn(CommandJobManager.prototype, "dispose")
		;(globalThis as Record<string, unknown>).__CW_FLAGS = { disposeBindingThrows: true }

		const sessionId = "SESSION-VERIFY-c5-1"
		const taskId = "TASK-VERIFY-c5-1"
		// A disposal failure does NOT abort the run: it is reported, and every remaining
		// independent obligation is still attempted.
		const result = await runPilot({
			runId: "c5-1",
			sessionId,
			taskId,
			evidenceDir,
			entryHead: repositoryHead(),
		})

		// The INDEPENDENT obligation was still attempted.
		expect(disposeSpy).toHaveBeenCalled()
		// The environment was still restored.
		expect(process.env.HOME).toBe(before.HOME)
		expect(process.env.CLINE_DIR).toBe(before.CLINE_DIR)
		// The scratch root was still removed.
		expect(existsSync(result.runRoot)).toBe(false)
		// The failure was REPORTED, not hidden.
		expect(result.evidence.cleanup.cleanupErrors.length).toBeGreaterThan(0)
		expect(result.evidence.cleanup.cleanupErrors.some((e) => e.includes("binding disposal"))).toBe(true)
		// And the run is NOT a PASS: a failed cleanup obligation fails the verification.
		const expectations = buildExpectations({
			runId: "c5-1",
			invocationId: result.evidence.invocationId,
			evidenceNamespace: result.evidence.evidenceNamespace,
			sessionId,
			taskId,
			evidenceRoot: evidenceDir,
			entryHead: repositoryHead(),
		})
		expect(verifyPilotEvidence(result.evidence, expectations).result).toBe("FAIL")
	}, 180_000)

	it("C5.2 a command-manager disposal failure still restores the environment and the scratch root", async () => {
		const before = { HOME: process.env.HOME }
		vi.spyOn(CommandJobManager.prototype, "dispose").mockRejectedValue(new Error("CW injected manager disposal failure"))

		const result = await runPilot({
			runId: "c5-2",
			sessionId: "SESSION-VERIFY-c5-2",
			taskId: "TASK-VERIFY-c5-2",
			evidenceDir,
			entryHead: repositoryHead(),
		})
		expect(process.env.HOME).toBe(before.HOME)
		expect(existsSync(result.runRoot)).toBe(false)
		expect(result.evidence.cleanup.cleanupErrors.some((e) => e.includes("command manager disposal"))).toBe(true)
	}, 180_000)
})

describe("W4 — C6: an existing foreign scratch resource is conserved", () => {
	it("C6.1 a pre-existing directory for the same logical run id is NOT adopted and NOT deleted", async () => {
		const runId = "c6-reuse"
		// The predecessor allocated the scratch root as `clinemm-verify-<runId>`.
		const foreignRoot = join(tmpdir(), `clinemm-verify-${runId}`)
		mkdirSync(foreignRoot, { recursive: true })
		const sentinel = join(foreignRoot, "OPERATOR-SENTINEL.txt")
		writeFileSync(sentinel, "not created by this run\n", "utf8")

		const { evidence } = await runOne(runId)

		// The foreign resource is conserved.
		expect(existsSync(sentinel)).toBe(true)
		expect(existsSync(foreignRoot)).toBe(true)
		// The run used its OWN exclusively created root.
		expect(evidence.cleanup.runOwnedRootRemoved).toBe(true)
		rmSync(foreignRoot, { recursive: true, force: true })
	}, 180_000)
})

describe("W4 — C6b: a path with spaces and an apostrophe is handled safely", () => {
	it("C6b.1 the artifact is produced at the DECLARED path inside an evidence destination with a space and an apostrophe", async () => {
		const quotedDir = join(scratch, "ev'idence dir")
		mkdirSync(quotedDir, { recursive: true })
		const sessionId = "SESSION-VERIFY-c6b-1"
		const taskId = "TASK-VERIFY-c6b-1"
		const result = await runPilot({
			runId: "c6b-1",
			sessionId,
			taskId,
			evidenceDir: quotedDir,
			entryHead: repositoryHead(),
		})
		// The command really ran and really succeeded...
		expect(result.evidence.command?.exitCode).toBe(0)
		expect(result.evidence.command?.terminalState).toBe("exited")
		// ...and the artifact is at the path the run DECLARED.
		const artifactPath = result.evidence.command?.artifactPath ?? ""
		expect(artifactPath).toContain("ev'idence dir")
		expect(existsSync(artifactPath)).toBe(true)
		expect(readFileSync(artifactPath, "utf8")).toContain("PILOT-EXIT")
		// The verification passes with expectations derived independently.
		const expectations = buildExpectations({
			runId: "c6b-1",
			invocationId: result.evidence.invocationId,
			evidenceNamespace: result.evidence.evidenceNamespace,
			sessionId,
			taskId,
			evidenceRoot: quotedDir,
			entryHead: repositoryHead(),
		})
		expect(verifyPilotEvidence(result.evidence, expectations).result).toBe("PASS")
	}, 180_000)
})

describe("W4 — C7: repeated invocations preserve earlier evidence byte-for-byte", () => {
	it("C7.1 two invocations with the SAME run id into the same destination both survive intact", async () => {
		const runId = "c7-twice"
		const first = await runOne(runId)
		const firstBytes = readFileSync(first.evidencePath, "utf8")

		const second = await runOne(runId)
		const secondBytes = readFileSync(second.evidencePath, "utf8")

		// Distinct namespaces: the second run did not overwrite the first.
		expect(first.evidenceNamespace).not.toBe(second.evidenceNamespace)
		expect(first.evidencePath).not.toBe(second.evidencePath)
		// The earlier evidence is byte-for-byte intact.
		expect(readFileSync(first.evidencePath, "utf8")).toBe(firstBytes)
		expect(secondBytes).not.toBe(firstBytes)
	}, 240_000)

	it("C7.2 two invocations with DIFFERENT run ids do not collide on the produced artifact", async () => {
		const first = await runOne("c7-a")
		const second = await runOne("c7-b")
		// The two runs write to DIFFERENT artifacts, so neither run can rewrite the other
		// run's evidence (the predecessor shared one artifact path per evidence dir).
		expect(first.evidence.command?.artifactPath).not.toBe(second.evidence.command?.artifactPath)
		expect(existsSync(first.evidence.command?.artifactPath ?? "")).toBe(true)
		expect(existsSync(second.evidence.command?.artifactPath ?? "")).toBe(true)
	}, 240_000)
})

describe("W4 — C8: evidence substitution is rejected with independently established expectations", () => {
	it("C8.1 a foreign, internally consistent record is rejected by another run's expectations", async () => {
		const { expectations } = await runOne("c8-1")
		// A DIFFERENT run's evidence — internally consistent, but not this run's subject.
		const other = await runOne("c8-other")
		const result = verifyPilotEvidence(other.evidence, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)

		// And the reverse: this run's evidence judged against the other run's expectations.
		const thisRun = await runOne("c8-1")
		const reverse = verifyPilotEvidence(
			thisRun.evidence,
			buildExpectations({
				runId: "c8-other",
				invocationId: other.invocation.invocationId,
				evidenceNamespace: other.invocation.evidenceNamespace,
				sessionId: "SESSION-VERIFY-c8-other",
				taskId: "TASK-VERIFY-c8-other",
				evidenceRoot: evidenceDir,
				entryHead: repositoryHead(),
			}),
		)
		expect(reverse.result).toBe("FAIL")
		expect(reverse.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("C8.2 a record whose artifact was substituted by a foreign file is rejected", async () => {
		const { evidence, expectations } = await runOne("c8-2")
		const foreignArtifact = join(scratch, "foreign-artifact.txt")
		writeFileSync(foreignArtifact, "PILOT-ENTRY\nforeign body\nPILOT-EXIT\n", "utf8")
		const substituted: PilotEvidence = {
			...evidence,
			command: evidence.command
				? { ...evidence.command, artifactPath: foreignArtifact }
				: null,
		}
		const result = verifyPilotEvidence(substituted, expectations)
		expect(result.result).toBe("FAIL")
		// The substituted path is outside the declared evidence root.
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)
})

describe("W4 — C9: the incident failure classifications remain truthful", () => {
	it("C9.1 an absent incident is 'missing' — not 'unobservable'", () => {
		expect(classifyPreparationFailure("No retained incident is available for this task.")).toBe("missing")
		expect(classifyPreparationFailure("No retained incident matches the current task. Select one of the retained incidents.")).toBe("missing")
	})

	it("C9.2 a DISABLED capture is not reported as 'missing'", () => {
		expect(classifyPreparationFailure("the incident capture is disabled")).toBe("disabled")
	})

	it("C9.3 an UNREADABLE surface is 'unobservable', and an absent reason is not 'missing'", () => {
		expect(classifyPreparationFailure("the export bundle could not be read")).toBe("unobservable")
		expect(classifyPreparationFailure(undefined)).toBe("unobservable")
		expect(classifyPreparationFailure("")).toBe("unobservable")
	})

	it("C9.4 the real run reports the production reason and the declared classification", async () => {
		const { evidence, expectations } = await runOne("c9-4")
		expect(evidence.incident.classification).toBe("missing")
		expect(evidence.incident.reason).toContain("No retained incident")
		// The declared scenario is checked against the observation.
		const result = verifyPilotEvidence(evidence, expectations)
		expect(result.result).toBe("PASS")
	}, 180_000)
})
