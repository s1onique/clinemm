/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01) — BOUNDED C1
 * CORRECTION: OWNERSHIP MUST FAIL CLOSED.
 *
 * THE DEFECT THIS COVERS
 * ----------------------
 * `resolveRuntimeEvidenceReference` rejected a mismatched owner ONLY when BOTH
 * owner identities were defined:
 *
 *     if (observed.ownerSessionId !== undefined &&
 *         ownerSessionId !== undefined &&
 *         observed.ownerSessionId !== ownerSessionId) return null
 *
 * That guard FAILS OPEN in three distinct ways:
 *
 *   1. an observation with NO launch owner stamp is accepted by ANY session;
 *   2. a requester with NO session identity is accepted by ANY observation;
 *   3. therefore an ownerless observation is citable by any session at all.
 *
 * This contradicts the module's own invariant I03 ("A runtime observation
 * belongs to the session that launched it."), and it means the CAPABILITY that
 * RER-01 introduced — cite a runtime terminal observation as attestation
 * evidence — was, in its ownerless form, UNAUTHENTICATED.
 *
 * THE REPAIR
 * ----------
 * Ownership is decided by the EXISTING ownership contract — the launch-time
 * `ownerSessionId` the incumbent `CommandJobManager` already stamps on every
 * job (`command-job-manager.ts`: `ownerSessionId: context?.sessionId`) and
 * already exposes through the narrow internal read `observeTerminalJob`. NO new
 * ownership registry is introduced: the resolver reads the SAME stamp the
 * manager already holds.
 *
 * The rule is a CLOSED CONJUNCTION over the two identities:
 *
 *   - a MISSING REQUESTING identity is REJECTED. An unidentified requester
 *     cannot own anything, so it may not cite anything;
 *   - a MISSING JOB OWNER is REJECTED, UNLESS an incumbent authority
 *     explicitly authorizes it;
 *   - otherwise the owner must EQUAL the requesting identity.
 *
 * The "incumbent authority explicitly authorizes" escape is NOT a new registry:
 * it is the SAME authority object that already resolves the observation, asked
 * a question it already answers. `TWLRuntimeObservationAuthority` gains one
 * OPTIONAL method, `authorizesUnownedObservation(jobId)`, and the production
 * adapter answers it from the incumbent manager's own ownership authority
 * (`isAuthorizedBoundedObservationTarget`), which already encodes exactly
 * this question — "may THIS owner observe THIS job?" — for the observation
 * path. The default is `false`: an authority that does not answer grants
 * nothing.
 *
 * WHAT THIS FILE IS NOT
 * ---------------------
 *   - It does NOT weaken the resolver to make a test pass. Each row below is
 *     driven through the PRODUCTION `resolveRuntimeEvidenceReference` and the
 *     PRODUCTION `createRuntimeObservationAuthority` over a REAL
 *     `CommandJobManager`.
 *   - It does NOT introduce a semantic-entailment verifier. Resolving a
 *     reference establishes ADMISSIBILITY (the observation exists, is terminal,
 *     and is owned by the requester) — never that the attestation's ACCOUNT is
 *     true.
 *   - It does NOT add a second ownership store.
 */

import { describe, expect, test } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import {
	resolveRuntimeEvidenceReference,
	type TWLRuntimeObservation,
	type TWLRuntimeObservationAuthority,
} from "../task-work-ledger/runtime-evidence-reference"

const SESSION = "rer01-c1-session"
const OTHER_SESSION = "rer01-c1-other-session"

/**
 * A launch context carrying a session identity — the SAME shape the incumbent
 * runtime uses to stamp `ownerSessionId: context?.sessionId`.
 */
function launchContext(sessionId: string): { sessionId: string } {
	return { sessionId }
}

describe("RER-01 C1 — runtime evidence ownership fails CLOSED", () => {
	test("row A: an EXPLICITLY OWNED SAME-SESSION job is ACCEPTED", async () => {
		const manager = new CommandJobManager()
		const started = await manager.start(
			{
				command: "printf 'RER01_C1_ROW_A\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION) as never,
		)
		expect(started.state).not.toBe("running")
		expect(started.jobId).toBeTruthy()

		// The launch ownership is actually stamped by the incumbent manager.
		const observed = manager.observeTerminalJob(started.jobId)
		expect(observed?.ownerSessionId).toBe(SESSION)

		const authority = createRuntimeObservationAuthority(manager)
		const resolved = resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authority, SESSION)
		expect(resolved).not.toBeNull()
		expect(resolved?.jobId).toBe(started.jobId)
		expect(resolved?.ownerSessionId).toBe(SESSION)
	})

	test("row B: an EXPLICITLY OWNED FOREIGN-SESSION job is REJECTED", async () => {
		const manager = new CommandJobManager()
		const started = await manager.start(
			{
				command: "printf 'RER01_C1_ROW_B\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(OTHER_SESSION) as never,
		)
		expect(started.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(OTHER_SESSION)

		const authority = createRuntimeObservationAuthority(manager)
		const resolved = resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authority, SESSION)
		expect(resolved).toBeNull()
	})

	test("row C: a MISSING JOB OWNER is REJECTED unless an incumbent authority explicitly authorizes it", async () => {
		const manager = new CommandJobManager()
		// Launched WITHOUT a session-carrying context: the incumbent manager
		// stamps NO owner. This is exactly the case the fail-open guard let
		// through for ANY requester.
		const started = await manager.start({
			command: "printf 'RER01_C1_ROW_C\\n'",
			cwd: process.cwd(),
			waitBudgetMs: 15_000,
			executionDeadlineMs: 30_000,
		})
		expect(started.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBeUndefined()

		// C1: REJECTED. An ownerless observation is not citable by default.
		const strict = createRuntimeObservationAuthority(manager)
		expect(resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, strict, SESSION)).toBeNull()

		// C2: ACCEPTED only when an incumbent authority EXPLICITLY authorizes
		// the unowned observation for this requester. The authority object is
		// the SAME one that resolves the observation — no second registry.
		const authorizing: TWLRuntimeObservationAuthority = {
			...strict,
			authorizesUnownedObservation: (jobId: string, ownerSessionId: string | undefined) =>
				jobId === started.jobId && ownerSessionId === SESSION,
		}
		const resolved = resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authorizing, SESSION)
		expect(resolved).not.toBeNull()
		expect(resolved?.jobId).toBe(started.jobId)
	})

	test("row D: a MISSING REQUESTING IDENTITY is REJECTED", async () => {
		const manager = new CommandJobManager()
		const started = await manager.start(
			{
				command: "printf 'RER01_C1_ROW_D\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION) as never,
		)
		expect(started.state).not.toBe("running")
		const authority = createRuntimeObservationAuthority(manager)

		// An unidentified requester may not cite anything.
		expect(resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authority, undefined)).toBeNull()
		expect(resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authority, "")).toBeNull()
	})

	test("the production adapter's authorization answer comes from the INCUMBENT manager ownership authority", async () => {
		const manager = new CommandJobManager()
		const owned = await manager.start(
			{
				command: "printf 'RER01_C1_ADAPTER\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION) as never,
		)
		const unowned = await manager.start({
			command: "printf 'RER01_C1_ADAPTER_UNOWNED\\n'",
			cwd: process.cwd(),
			waitBudgetMs: 15_000,
			executionDeadlineMs: 30_000,
		})
		expect(owned.state).not.toBe("running")
		expect(unowned.state).not.toBe("running")

		const authority = createRuntimeObservationAuthority(manager)
		const authorizes = (
			authority as {
				authorizesUnownedObservation?: (jobId: string, owner: string | undefined) => boolean
			}
		).authorizesUnownedObservation
		expect(typeof authorizes).toBe("function")

		// An OWNED job is never an "unowned observation", so the question is
		// answered false for it regardless of the requester.
		expect(authorizes?.(owned.jobId, SESSION)).toBe(false)
		// An UNOWNED job is authorized for nobody by the incumbent manager's own
		// bounded-observation authority, so the default remains fail-closed.
		expect(authorizes?.(unowned.jobId, SESSION)).toBe(false)
	})

	test("the observation reported to the attestation path carries the REAL launch owner stamp", async () => {
		const manager = new CommandJobManager()
		const started = await manager.start(
			{
				command: "printf 'RER01_C1_STAMP\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION) as never,
		)
		expect(started.state).not.toBe("running")

		let observed: TWLRuntimeObservation | null = null
		const record = (): TWLRuntimeObservation | null => {
			const job = manager.observeTerminalJob(started.jobId)
			if (job === null) return null
			const observation: TWLRuntimeObservation = {
				jobId: job.jobId,
				kind: job.state === "running" ? "running" : "terminal",
				terminalState: job.state,
				exitCode: job.exitCode,
				signal: job.signal,
				ownerSessionId: job.ownerSessionId,
			}
			observed = observation
			return observation
		}
		const authority: TWLRuntimeObservationAuthority = {
			observeTerminal: () => record(),
		}
		const resolved = resolveRuntimeEvidenceReference(`command-job:${started.jobId}`, authority, SESSION)
		expect(resolved).not.toBeNull()
		expect(resolved?.ownerSessionId).toBe(SESSION)
		expect((observed as TWLRuntimeObservation | null)?.ownerSessionId).toBe(SESSION)
	})
})
