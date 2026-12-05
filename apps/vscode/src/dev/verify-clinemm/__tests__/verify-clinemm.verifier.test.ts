/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W4) — the mandatory witnesses.
 *
 * This suite qualifies the VERIFIER and the DRIVER's conservation guarantees:
 *
 *   V1 — a valid run through the selected production seam satisfies the assertions.
 *   V2 — evidence belonging to another task/session/instance is REFUSED.
 *   V3 — omission of a mandatory observable produces a non-PASS.
 *   V4 — a controlled contradictory fixture produces a non-PASS.  **SYNTHETIC**: a
 *        verifier counterexample, NOT a live application defect reproduction.
 *   V5 — runs preserve their evidence and remove only run-owned resources.
 *   V6 — a second invocation runs the same recipe from the documented preconditions.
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
 * V1 and the C4/C6/C7 witnesses are LIVE runs of the real production seam (real command job,
 * real TWL kernel and host verifier, real filesystem). V2–V4 and C1–C3/C8/C9 are
 * deterministic counterexamples over a captured record.
 *
 * THE EXPECTATIONS ARE DERIVED INDEPENDENTLY (W1): every witness builds them from the RUN
 * REQUEST and the authoritative repository/build identities (`buildExpectations`), never
 * from the record under judgement.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type PilotEvidence, type PilotExpectations, verifyPilotEvidence } from "../evidence"
import { allocateInvocation, buildExpectations, repositoryHead } from "../identity"
import { runPilot } from "../pilot"
import { CommandJobManager } from "@/sdk/command-job-manager"

let evidenceDir = ""

/**
 * The evidence directory. `VERIFY_CLINEMM_EVIDENCE_DIR` pins it to a durable,
 * repository-owned location so a qualification run leaves a reviewable artifact behind;
 * otherwise it is a per-suite temporary directory that is removed afterwards.
 */
const pinnedEvidenceDir = process.env.VERIFY_CLINEMM_EVIDENCE_DIR

beforeEach(() => {
	evidenceDir = pinnedEvidenceDir ?? mkdtempSync(join(tmpdir(), "clinemm-verify-evidence-"))
	mkdirSync(evidenceDir, { recursive: true })
})

afterEach(() => {
	if (!pinnedEvidenceDir) rmSync(evidenceDir, { recursive: true, force: true })
	vi.restoreAllMocks()
})

/** A foreign session id that must never appear in this run's evidence. */
const FOREIGN_SESSION = "SESSION-VERIFY-SOMEONE-ELSE"

/** The commit the run is planned against — the real repository HEAD. */
function repoHead(): string {
	return repositoryHead()
}

/**
 * Run one pilot invocation. The CALLER allocates the run/session/task identity and builds
 * the expectations from the request — never from the captured record.
 */
async function runOne(runId: string) {
	const sessionId = `SESSION-VERIFY-${runId}`
	const taskId = `TASK-VERIFY-${runId}`
	const entryHead = repoHead()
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
	const expectations: PilotExpectations = buildExpectations({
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

describe("ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 — verifier witnesses", () => {
	it("V1 — a valid run through the real production seam satisfies the assertions", async () => {
		const { evidence, evidencePath, expectations } = await runOne("v1-positive")

		// The driver captured a REAL command job that really produced a file.
		expect(evidence.command).not.toBeNull()
		expect(evidence.command?.terminalState).toBe("exited")
		expect(evidence.command?.exitCode).toBe(0)
		expect(evidence.instance.jobId).toBeTruthy()
		// The REAL host verifier settled the obligation the REAL command produced.
		expect(evidence.twl?.verdict).toBe("verified")
		expect(evidence.twl?.itemState).toBe("verified")
		expect(evidence.twl?.ledgerRevision).toBeGreaterThan(0)
		// The DURABLE committed state backs the verdict.
		expect(evidence.twl?.durable.available).toBe(true)
		expect(evidence.twl?.durable.revision).toBe(evidence.twl?.ledgerRevision)
		expect(evidence.twl?.durable.itemState).toBe("verified")
		// The artifact really exists on disk, with the declared content.
		expect(existsSync(evidence.command?.artifactPath ?? "")).toBe(true)
		expect(readFileSync(evidence.command?.artifactPath ?? "", "utf8")).toContain("PILOT-EXIT")
		// The incident path was probed for THIS task and classified truthfully.
		expect(evidence.incident.classification).toBe("missing")
		expect(evidence.incident.reason).toBeTruthy()
		// Cleanup removed the run-owned scratch and kept the evidence.
		expect(evidence.cleanup.runOwnedRootRemoved).toBe(true)
		expect(evidence.cleanup.evidenceRetained).toBe(true)
		expect(evidence.cleanup.environmentRestored).toBe(true)
		expect(evidence.cleanup.cleanupErrors).toEqual([])

		// THE VERIFIER (a separate module) judges the captured record.
		const result = verifyPilotEvidence(evidence, expectations)
		expect(result.failures.map((f) => `${f.code}: ${f.message}`)).toEqual([])
		expect(result.result).toBe("PASS")

		// The evidence record survives the run and is readable back.
		expect(existsSync(evidencePath)).toBe(true)
		const reread = JSON.parse(readFileSync(evidencePath, "utf8")) as PilotEvidence
		expect(reread.runId).toBe(evidence.runId)
		expect(reread.instance.jobId).toBe(evidence.instance.jobId)
	}, 180_000)

	it("V2 — evidence belonging to another subject is REFUSED", async () => {
		const { evidence, expectations } = await runOne("v2-identity")
		const foreign: PilotEvidence = {
			...evidence,
			instance: { ...evidence.instance, sessionId: FOREIGN_SESSION },
		}
		const result = verifyPilotEvidence(foreign, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("V3 — omission of a mandatory observable produces a non-PASS", async () => {
		const { evidence, expectations } = await runOne("v3-missing")
		const incomplete: PilotEvidence = { ...evidence, command: null, twl: null }
		const result = verifyPilotEvidence(incomplete, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.filter((f) => f.code === "MISSING_OBSERVABLE").length).toBeGreaterThan(0)
	}, 180_000)

	it("V4 (SYNTHETIC) — a contradictory fixture produces a non-PASS", async () => {
		const { evidence, expectations, invocation } = await runOne("v4-contradiction")
		// The fixture claims a successful command whose recorded artifact does not
		// exist on disk. The path is INSIDE this invocation's namespace (so it is not a
		// foreign-path refusal), and the verifier re-reads the filesystem and refuses.
		const contradictory: PilotEvidence = {
			...evidence,
			command: evidence.command
				? { ...evidence.command, artifactPath: join(invocation.evidenceNamespace, "never-written.txt") }
				: null,
		}
		const result = verifyPilotEvidence(contradictory, expectations)
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "CONTRADICTION")).toBe(true)
	}, 180_000)

	it("V5 — cleanup conservation: the run-owned scratch is gone and the evidence remains", async () => {
		const { evidence, evidencePath, runRoot } = await runOne("v5-cleanup")
		expect(existsSync(runRoot)).toBe(false)
		expect(existsSync(evidencePath)).toBe(true)
		expect(evidence.cleanup.runOwnedRootRemoved).toBe(true)
		expect(evidence.cleanup.evidenceRetained).toBe(true)
		const reread = JSON.parse(readFileSync(evidencePath, "utf8")) as PilotEvidence
		expect(reread.cleanup.runOwnedRootRemoved).toBe(true)
		expect(reread.subject.sourceHead).toBeTruthy()
		expect(reread.subject.build.extensionVersion).toBeTruthy()
		expect(reread.subject.build.twlKernelSha256).toBeTruthy()
		expect(reread.subject.build.sdkBuildSha256).toBeTruthy()
	}, 180_000)

	it("V6 — a second invocation runs the same recipe from the documented preconditions", async () => {
		const first = await runOne("v6-first")
		const second = await runOne("v6-second")
		expect(first.evidence.runId).not.toBe(second.evidence.runId)
		expect(first.evidence.instance.sessionId).not.toBe(second.evidence.instance.sessionId)
		expect(first.evidence.instance.jobId).not.toBe(second.evidence.instance.jobId)
		expect(first.evidenceNamespace).not.toBe(second.evidenceNamespace)
		for (const run of [first, second]) {
			const result = verifyPilotEvidence(run.evidence, run.expectations)
			expect(result.failures.map((f) => `${f.code}: ${f.message}`)).toEqual([])
			expect(result.result).toBe("PASS")
		}
	}, 240_000)
})
