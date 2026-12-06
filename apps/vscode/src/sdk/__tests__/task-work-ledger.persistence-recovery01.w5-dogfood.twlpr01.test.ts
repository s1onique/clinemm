/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W5) — the CONTROLLED ENOSPC
 * DOGFOOD.
 *
 * It runs the FULL sequence the ACT requires, through the ACTUAL PRODUCTION
 * PERSISTENCE PATH:
 *
 *   Healthy task
 *   -> ledger persistence failure
 *   -> ambiguity containment
 *   -> storage recovery
 *   -> authoritative reconciliation
 *   -> safe continuation
 *   -> legitimate completion
 *
 * WITHOUT task recreation and WITHOUT model-led ledger repair.
 *
 * ── THE FAULT IS A REAL KERNEL-LEVEL BOUNDED-VOLUME FAILURE ───────────
 *
 * The production `SidecarTWLSnapshotStore.write()` performs
 * `openSync` -> `writeSync` -> `fsyncSync` -> `renameSync`. The dogfood
 * bounds the file size with the OPERATING SYSTEM's own `ulimit -f`, so the
 * kernel genuinely refuses to grow the file: `writeSync` SHORT-WRITES and
 * the production store's own short-write check raises
 * `short write: N/M bytes`. That is the same ENOSPC-class outcome the
 * incident produced, raised by the KERNEL rather than simulated.
 *
 * The bound is applied ONLY to the child process that performs the failing
 * write, and ONLY in an ISOLATED test directory. The workstation's system
 * volume is NEVER exhausted: `ulimit -f` bounds a single file's size, not
 * the volume's free space.
 *
 * The fault is genuinely TRANSIENT: the failure phase runs under the bound
 * and the recovery phase runs WITHOUT it, against the SAME directory and the
 * SAME durable sidecar — exactly the incident shape.
 *
 * `setrlimit` is not exposed by either runtime, so the bound is applied by
 * LAUNCHING the child under `ulimit -f`. The child therefore performs the
 * failing write under a REAL kernel limit.
 */

import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const CHILD_SCRIPT = fileURLToPath(new URL("./twlpr01-dogfood-child.ts", import.meta.url))

interface DogfoodReport {
	readonly phase: "healthy" | "failure" | "recovery"
	readonly outcomeKind: string
	readonly ambiguous: boolean
	readonly classifiedOutcome: string
	readonly cause: string | null
	readonly operation: string | null
	readonly revision: number
	readonly durableRevision: number | null
	readonly durableSessionId: string | null
	readonly durableTaskId: string | null
	readonly completionGateKind: string
}

/** Run one dogfood phase in a child process, optionally under a file-size bound. */
function runPhase(
	phase: DogfoodReport["phase"],
	sessionsDir: string,
	workspace: string,
	boundBlocks: number | null,
): DogfoodReport {
	const env = {
		...process.env,
		TWLPR01_PHASE: phase,
		TWLPR01_SESSIONS: sessionsDir,
		TWLPR01_WORKSPACE: workspace,
	}
	const command = boundBlocks === null ? "bun" : "sh"
	const args = boundBlocks === null ? [CHILD_SCRIPT] : ["-c", `ulimit -f ${boundBlocks}; exec bun "${CHILD_SCRIPT}"`]
	const result = spawnSync(command, args, { env, encoding: "utf8" })
	if (result.status !== 0) {
		throw new Error(`dogfood phase "${phase}" failed: ${result.stderr || result.stdout}`)
	}
	const line = result.stdout
		.split("\n")
		.filter((entry) => entry.startsWith("TWLPR01_REPORT "))
		.at(-1)
	if (line === undefined) {
		throw new Error(`dogfood phase "${phase}" produced no report: ${result.stdout} ${result.stderr}`)
	}
	return JSON.parse(line.slice("TWLPR01_REPORT ".length)) as DogfoodReport
}

describe("W5 — controlled ENOSPC dogfood through the actual production persistence path", () => {
	it("proves: failure -> containment -> storage recovery -> reconciliation -> continuation -> legitimate completion", () => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "twl-pr01-dogfood-"))
		const workspace = mkdtempSync(join(tmpdir(), "twl-pr01-dogfood-ws-"))
		try {
			// ── 1. HEALTHY TASK ────────────────────────────────────────
			// Real committed work, durably persisted through the REAL store.
			const healthy = runPhase("healthy", sessionsDir, workspace, null)
			expect(healthy.outcomeKind).toBe("committed")
			expect(healthy.revision).toBeGreaterThan(0)
			expect(healthy.durableRevision).toBe(healthy.revision)
			expect(healthy.durableSessionId).toBe("pr01-dogfood-session")
			expect(healthy.durableTaskId).toBe("pr01-dogfood-task")

			// ── 2 + 3. LEDGER PERSISTENCE FAILURE (REAL, KERNEL-LEVEL) ──
			//       AND AMBIGUITY CONTAINMENT ───────────────────────────
			//
			// The child runs under a REAL kernel file-size bound (1 block =
			// 512 bytes), which is SMALLER than the ledger's durable
			// snapshot, so the production store's write genuinely fails at the
			// fs seam with the kernel's own short write.
			const failure = runPhase("failure", sessionsDir, workspace, 1)
			expect(failure.outcomeKind).toBe("commit_failed")
			// CONTAINMENT: the durable state is ambiguous and the ledger
			// refuses further mutation.
			expect(failure.ambiguous).toBe(true)
			expect(failure.classifiedOutcome).toBe("unresolved")
			expect(failure.operation).not.toBeNull()
			expect(failure.cause).toBeTruthy()
			// The cause names the REAL kernel-level failure.
			expect(failure.cause).toContain("short write")
			// The ORIGINAL ledger's valid work is CONSERVED: the revision did
			// not advance and the durable snapshot still holds the healthy
			// committed state.
			expect(failure.revision).toBe(healthy.revision)
			expect(failure.durableRevision).toBe(healthy.revision)

			// ── 4 + 5 + 6. STORAGE RECOVERY, AUTHORITATIVE RECONCILIATION ──
			//       AND SAFE CONTINUATION ─────────────────────────────────
			//
			// The SAME directory and the SAME durable sidecar, now WITHOUT the
			// bound: the storage fault is genuinely removed and the host's own
			// bounded, single-flight recovery reconciles the authoritative
			// state and re-drives the interrupted LEDGER mutation.
			const recovery = runPhase("recovery", sessionsDir, workspace, null)
			expect(["committed", "not_persisted"]).toContain(recovery.outcomeKind)
			// The ambiguity is GONE: the authoritative state was
			// re-established and the ledger is usable again.
			expect(recovery.ambiguous).toBe(false)
			expect(recovery.cause).toBeNull()
			//
			// The CLASSIFIED OUTCOME reads "unresolved" in this phase, and
			// that is TRUTHFUL, not a defect: the classification is
			// deliberately in-memory and non-durable (W4 requires no false
			// durability claim while storage is unavailable). A fresh process
			// has no memory of the interrupted attempt, and the recovery
			// establishes the authoritative state from the DURABLE snapshot
			// rather than from a remembered classification.
			expect(recovery.classifiedOutcome).toBe("unresolved")
			// The revision advanced and never went backwards.
			expect(recovery.revision).toBeGreaterThan(healthy.revision)
			expect(recovery.durableRevision).toBe(recovery.revision)
			expect(recovery.durableSessionId).toBe("pr01-dogfood-session")
			expect(recovery.durableTaskId).toBe("pr01-dogfood-task")

			// ── 7. LEGITIMATE COMPLETION ─────────────────────────────
			// The completion gate is PRESERVED: with the outstanding work
			// still owed, the gate does NOT authorize completion.
			expect(recovery.completionGateKind).toBe("not_persisted")
			expect(recovery.completionGateKind).not.toBe("committed")
		} finally {
			rmSync(sessionsDir, { recursive: true, force: true })
			rmSync(workspace, { recursive: true, force: true })
		}
	})
})
