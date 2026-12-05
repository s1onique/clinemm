/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01 (W3/W4) — the mandatory witnesses.
 *
 * This suite qualifies the VERIFIER, not the application:
 *
 *   V1 — a valid run through the selected production seam satisfies the assertions.
 *   V2 — evidence belonging to another subject is REFUSED.
 *   V3 — omission of a mandatory observable produces a non-PASS.
 *   V4 — a controlled contradictory fixture produces a non-PASS.  **SYNTHETIC**: a
 *        verifier counterexample, NOT a live application defect reproduction.
 *   V5 — runs preserve their evidence and remove only run-owned resources.
 *   V6 — a second invocation runs the same recipe from the documented preconditions.
 *
 * V1 is a LIVE run of the real production seam (real command job, real TWL kernel and
 * host verifier, real filesystem). V2–V4 are deterministic counterexamples over the
 * captured record. V5/V6 are observable from the driver's own cleanup accounting.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { type PilotEvidence, type PilotExpectations, verifyPilotEvidence } from "../evidence"
import { runPilot } from "../pilot"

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
})

/** A foreign session id that must never appear in this run's evidence. */
const FOREIGN_SESSION = "SESSION-VERIFY-SOMEONE-ELSE"

/** The commit the run is planned against — the real repository HEAD. */
function repoHead(): string {
	return execFileSync("git", ["rev-parse", "HEAD"], {
		cwd: new URL("../../../../../", import.meta.url).pathname,
		encoding: "utf8",
	}).trim()
}

async function runOne(runId: string) {
	return runPilot({ runId, evidenceDir, entryHead: repoHead() })
}

function expectationsFor(evidence: PilotEvidence): PilotExpectations {
	return {
		runId: evidence.runId,
		sessionId: evidence.instance.sessionId,
		taskId: evidence.instance.taskId,
		foreignSessionIds: [FOREIGN_SESSION],
	}
}

describe("ACT-CLINEMM-APPLICATION-VERIFICATION-01 — verifier witnesses", () => {
	it("V1 — a valid run through the real production seam satisfies the assertions", async () => {
		const { evidence, evidencePath } = await runOne("v1-positive")

		// The driver captured a REAL command job that really produced a file.
		expect(evidence.command).not.toBeNull()
		expect(evidence.command?.terminalState).toBe("exited")
		expect(evidence.command?.exitCode).toBe(0)
		expect(evidence.instance.jobId).toBeTruthy()
		// The REAL host verifier settled the obligation the REAL command produced.
		expect(evidence.twl?.verdict).toBe("verified")
		expect(evidence.twl?.itemState).toBe("verified")
		expect(evidence.twl?.ledgerRevision).toBeGreaterThan(0)
		// The artifact really exists on disk.
		expect(existsSync(evidence.command?.artifactPath ?? "")).toBe(true)
		// The incident path was probed for THIS task and classified truthfully.
		expect(["available", "missing", "disabled", "unobservable"]).toContain(
			evidence.incident.classification,
		)
		expect(evidence.incident.reason).toBeTruthy()
		// Cleanup removed the run-owned scratch and kept the evidence.
		expect(evidence.cleanup.runOwnedRootRemoved).toBe(true)
		expect(evidence.cleanup.evidenceRetained).toBe(true)

		// THE VERIFIER (a separate module) judges the captured record.
		const result = verifyPilotEvidence(evidence, expectationsFor(evidence))
		expect(result.failures.map((f) => `${f.code}: ${f.message}`)).toEqual([])
		expect(result.result).toBe("PASS")

		// The evidence record survives the run and is readable back.
		expect(existsSync(evidencePath)).toBe(true)
		const reread = JSON.parse(readFileSync(evidencePath, "utf8")) as PilotEvidence
		expect(reread.runId).toBe(evidence.runId)
		expect(reread.instance.jobId).toBe(evidence.instance.jobId)
	}, 180_000)

	it("V2 — evidence belonging to another subject is REFUSED", async () => {
		const { evidence } = await runOne("v2-identity")
		const foreign: PilotEvidence = {
			...evidence,
			instance: { ...evidence.instance, sessionId: FOREIGN_SESSION },
		}
		const result = verifyPilotEvidence(foreign, expectationsFor(evidence))
		expect(result.result).toBe("FAIL")
		expect(result.failures.some((f) => f.code === "IDENTITY_MISMATCH")).toBe(true)
	}, 180_000)

	it("V3 — omission of a mandatory observable produces a non-PASS", async () => {
		const { evidence } = await runOne("v3-missing")
		const incomplete: PilotEvidence = { ...evidence, command: null, twl: null }
		const result = verifyPilotEvidence(incomplete, expectationsFor(evidence))
		expect(result.result).toBe("FAIL")
		expect(result.failures.filter((f) => f.code === "MISSING_OBSERVABLE").length).toBeGreaterThan(0)
	}, 180_000)

	it("V4 (SYNTHETIC) — a contradictory fixture produces a non-PASS", async () => {
		const { evidence } = await runOne("v4-contradiction")
		// The fixture claims a successful command whose recorded artifact does not
		// exist on disk. The verifier re-reads the filesystem and refuses.
		const contradictory: PilotEvidence = {
			...evidence,
			command: evidence.command
				? { ...evidence.command, artifactPath: join(evidenceDir, "never-written.txt") }
				: null,
		}
		const result = verifyPilotEvidence(contradictory, expectationsFor(evidence))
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
		expect(reread.subject.subjectHead).toBeTruthy()
		expect(reread.subject.extensionVersion).toBeTruthy()
	}, 180_000)

	it("V6 — a second invocation runs the same recipe from the documented preconditions", async () => {
		const first = await runOne("v6-first")
		const second = await runOne("v6-second")
		expect(first.evidence.runId).not.toBe(second.evidence.runId)
		expect(first.evidence.instance.sessionId).not.toBe(second.evidence.instance.sessionId)
		expect(first.evidence.instance.jobId).not.toBe(second.evidence.instance.jobId)
		for (const evidence of [first.evidence, second.evidence]) {
			const result = verifyPilotEvidence(evidence, expectationsFor(evidence))
			expect(result.failures.map((f) => `${f.code}: ${f.message}`)).toEqual([])
			expect(result.result).toBe("PASS")
		}
	}, 240_000)

	// __APPEND_HERE__
})
