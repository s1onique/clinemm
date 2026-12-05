/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01 — the VERIFIER contract.
 *
 * The pilot has two halves that must not be confused:
 *
 *   - the DRIVER (`./pilot.ts`) exercises the real production seam and CAPTURES facts;
 *   - this module EVALUATES captured facts against predetermined assertions.
 *
 * The verifier NEVER reads the driver's success message. It reads the captured evidence
 * record and, for the side-effect assertions, re-reads the filesystem itself. A driver that
 * claims success while the artifact is absent, has a different identity, or contradicts
 * itself produces a NON-PASS.
 */

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

/** The captured facts of ONE pilot run. */
export interface PilotEvidence {
	readonly runId: string
	readonly subject: {
		readonly entryHead: string
		readonly subjectHead: string
		readonly extensionVersion: string
		/** SHA-256 of the compiled Elm TWL kernel, or null when it is unavailable. */
		readonly twlKernelSha256: string | null
	}
	readonly instance: {
		readonly sessionId: string
		readonly taskId: string
		readonly jobId: string | null
	}
	/** The command-job lifecycle outcome (F1). */
	readonly command: {
		readonly terminalState: string
		readonly exitCode: number | null
		readonly stdout: string
		readonly artifactPath: string
		readonly artifactSha256: string | null
	} | null
	/** The TWL verification outcome (F3). */
	readonly twl: {
		readonly verdict: string
		readonly ledgerRevision: number | null
		readonly itemState: string | null
	} | null
	/** The Flight Recorder export availability (F2). */
	readonly incident: {
		readonly classification: "available" | "missing" | "disabled" | "unobservable"
		readonly reason: string
	}
	readonly cleanup: {
		readonly runOwnedRootRemoved: boolean
		readonly evidenceRetained: boolean
	}
	/** Observed wall-clock costs of this run (milliseconds). */
	readonly timings?: {
		readonly driveMs: number
		readonly evidenceMs: number
		readonly cleanupMs: number
	}
}

/** What the verifier expects this run to be about. */
export interface PilotExpectations {
	readonly runId: string
	readonly sessionId: string
	readonly taskId: string
	/** Session ids that must NOT appear in this run's evidence. */
	readonly foreignSessionIds: readonly string[]
}

export type FailureCode =
	| "MISSING_OBSERVABLE"
	| "IDENTITY_MISMATCH"
	| "CONTRADICTION"
	| "ASSERTION_FAILED"

export interface VerificationFailure {
	readonly code: FailureCode
	readonly message: string
}

export interface VerificationResult {
	readonly result: "PASS" | "FAIL"
	readonly failures: readonly VerificationFailure[]
}

const ALLOWED_INCIDENT_CLASSIFICATIONS = ["available", "missing", "disabled", "unobservable"] as const


/**
 * Evaluate ONE captured evidence record against the predetermined assertions.
 *
 * Every failure carries a machine-distinguishable code:
 *
 *   - `MISSING_OBSERVABLE` — a mandatory observable was omitted (V3);
 *   - `IDENTITY_MISMATCH`  — the evidence belongs to another subject (V2);
 *   - `CONTRADICTION`       — the evidence disagrees with itself or with the filesystem (V4);
 *   - `ASSERTION_FAILED`    — the evidence is well-formed but does not satisfy the expectation.
 */
export function verifyPilotEvidence(
	evidence: PilotEvidence | null | undefined,
	expectations: PilotExpectations,
): VerificationResult {
	const failures: VerificationFailure[] = []
	const fail = (code: FailureCode, message: string): void => {
		failures.push({ code, message })
	}

	if (!evidence) {
		fail("MISSING_OBSERVABLE", "no evidence record was captured")
		return { result: "FAIL", failures }
	}

	// --- IDENTITY ------------------------------------------------------------
	if (!evidence.instance?.sessionId || !evidence.instance?.taskId || !evidence.instance?.jobId) {
		fail("MISSING_OBSERVABLE", "the instance identity (sessionId/taskId/jobId) was not captured")
	}
	if (evidence.runId !== expectations.runId) {
		fail("IDENTITY_MISMATCH", `run id mismatch: captured ${evidence.runId}, expected ${expectations.runId}`)
	}
	if (evidence.instance?.sessionId !== expectations.sessionId) {
		fail(
			"IDENTITY_MISMATCH",
			`session id mismatch: captured ${evidence.instance?.sessionId}, expected ${expectations.sessionId}`,
		)
	}
	if (evidence.instance?.taskId !== expectations.taskId) {
		fail(
			"IDENTITY_MISMATCH",
			`task id mismatch: captured ${evidence.instance?.taskId}, expected ${expectations.taskId}`,
		)
	}
	for (const foreign of expectations.foreignSessionIds) {
		if (evidence.instance?.sessionId === foreign) {
			fail("IDENTITY_MISMATCH", `evidence belongs to foreign session ${foreign}`)
		}
	}

	// --- SOURCE / BUILD IDENTITY --------------------------------------------
	if (!evidence.subject?.subjectHead) {
		fail("MISSING_OBSERVABLE", "the subject source identity was not captured")
	}
	if (!evidence.subject?.extensionVersion) {
		fail("MISSING_OBSERVABLE", "the extension version was not captured")
	}

	// --- F1: COMMAND JOB LIFECYCLE ------------------------------------------
	if (!evidence.command) {
		fail("MISSING_OBSERVABLE", "the command-job outcome was not captured")
	} else {
		const { terminalState, exitCode, artifactPath, artifactSha256 } = evidence.command
		if (!terminalState) {
			fail("MISSING_OBSERVABLE", "the command terminal state was not captured")
		} else if (terminalState !== "exited") {
			fail("ASSERTION_FAILED", `the command did not settle as exited (state=${terminalState})`)
		}
		if (exitCode === null || exitCode === undefined) {
			fail("MISSING_OBSERVABLE", "the command exit code was not captured")
		} else if (exitCode !== 0) {
			fail("ASSERTION_FAILED", `the command exited with ${exitCode}`)
		}
		// The side effect is verified by re-reading the filesystem, NOT by trusting
		// the driver's digest.
		if (!artifactPath) {
			fail("MISSING_OBSERVABLE", "the produced artifact path was not captured")
		} else {
			const actual = sha256OfFile(artifactPath)
			if (actual === null) {
				fail("CONTRADICTION", `the recorded artifact does not exist at ${artifactPath}`)
			} else if (artifactSha256 === null) {
				fail("MISSING_OBSERVABLE", "the artifact digest was not captured")
			} else if (actual !== artifactSha256) {
				fail("CONTRADICTION", `artifact digest mismatch: on disk ${actual}, captured ${artifactSha256}`)
			}
		}
	}

	// --- F3: TWL VERIFICATION ------------------------------------------------
	if (!evidence.twl) {
		fail("MISSING_OBSERVABLE", "the TWL verification outcome was not captured")
	} else {
		if (!evidence.twl.verdict) {
			fail("MISSING_OBSERVABLE", "the TWL verdict was not captured")
		} else if (evidence.twl.verdict !== "verified") {
			fail("ASSERTION_FAILED", `the TWL item was not verified (verdict=${evidence.twl.verdict})`)
		}
		if (evidence.twl.ledgerRevision === null || evidence.twl.ledgerRevision === undefined) {
			fail("MISSING_OBSERVABLE", "the TWL ledger revision was not captured")
		} else if (evidence.twl.ledgerRevision <= 0) {
			fail(
				"ASSERTION_FAILED",
				`the TWL ledger revision is not a committed revision (${evidence.twl.ledgerRevision})`,
			)
		}
	}

	// --- F2: INCIDENT EVIDENCE AVAILABILITY ---------------------------------
	if (!evidence.incident) {
		fail("MISSING_OBSERVABLE", "the incident evidence availability was not captured")
	} else {
		if (!ALLOWED_INCIDENT_CLASSIFICATIONS.includes(evidence.incident.classification)) {
			fail("ASSERTION_FAILED", `unknown incident classification ${evidence.incident.classification}`)
		}
		if (!evidence.incident.reason) {
			fail("MISSING_OBSERVABLE", "the incident availability reason was not captured")
		}
	}

	// --- CLEANUP -------------------------------------------------------------
	if (!evidence.cleanup) {
		fail("MISSING_OBSERVABLE", "the cleanup outcome was not captured")
	} else {
		if (!evidence.cleanup.runOwnedRootRemoved) {
			fail("ASSERTION_FAILED", "the run-owned resources were not removed")
		}
		if (!evidence.cleanup.evidenceRetained) {
			fail("ASSERTION_FAILED", "the evidence did not survive cleanup")
		}
	}

	return failures.length === 0 ? { result: "PASS", failures } : { result: "FAIL", failures }
}

/** SHA-256 of a file's bytes, or null when the file does not exist. */
export function sha256OfFile(path: string): string | null {
	if (!existsSync(path)) return null
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}
