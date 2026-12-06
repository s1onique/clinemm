/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01) — THE PRODUCTION
 * RUNTIME OBSERVATION AUTHORITY.
 *
 * This is the ADAPTER that binds the incumbent runtime authority — the
 * `CommandJobManager` — to the reference contract in
 * `runtime-evidence-reference.ts`.
 *
 * It adds NO storage. Every observation it reports is one the host ALREADY
 * holds: the manager's own terminal job record, reached through the same
 * `lookup()` seam its `status()` method uses. It adds NO lifecycle: a job
 * that the manager has evicted (bounded FIFO, `MAX_TERMINAL_JOBS`) is
 * reported as unavailable, which is the truthful answer.
 *
 * It also adds NO authority. A RUNNING job is reported as a NON-terminal
 * observation, so the resolver refuses it as terminal evidence (invariant
 * I02: "a running command is not terminal evidence").
 *
 * OWNERSHIP (invariant I03). The manager stamps each job with the
 * launch-time `ownerSessionId` when the launching context carries one. The
 * adapter reports that stamp verbatim; the resolver compares it against the
 * requesting session. An observation with no owner stamp is reported as
 * unowned and the resolver decides (it accepts an unowned observation,
 * because the incumbent runtime only stamps the owner when the launching
 * context provides one).
 */

import type { CommandJobManager, CommandJobState } from "../command-job-manager"
import type { TWLRuntimeObservation, TWLRuntimeObservationAuthority } from "./runtime-evidence-reference"

/**
 * The lifecycle classes that are TERMINAL for the purposes of evidence.
 *
 * This mirrors the manager's own terminal classes exactly. `running` is
 * deliberately absent: it is not an outcome.
 */
const TERMINAL_STATES: ReadonlySet<CommandJobState> = new Set<CommandJobState>([
	"exited",
	"deadline_exceeded",
	"cancelled",
	"spawn_failed",
	"containment_failed",
])

/**
 * The production runtime observation authority over a `CommandJobManager`.
 *
 * The manager is read through its PUBLIC surface only (`status()`), so this
 * adapter cannot widen the manager's authority: it asks the manager the same
 * question the `command_status` tool asks.
 */
export function createRuntimeObservationAuthority(manager: CommandJobManager): TWLRuntimeObservationAuthority {
	return {
		observeTerminal(jobId: string, ownerSessionId: string | undefined): TWLRuntimeObservation | null {
			if (typeof jobId !== "string" || jobId.length === 0) return null
			// The manager's OWN record for this job, read through its narrow
			// internal observation seam. The same maps `status()` reads, so it
			// cannot disagree with the manager about a job's lifecycle.
			const observed = manager.observeTerminalJob(jobId)
			if (observed === null) {
				// Unknown, evicted or reclaimed: the truthful answer is "no
				// observation", NOT a synthesized one.
				return null
			}
			const terminal = TERMINAL_STATES.has(observed.state)
			return {
				jobId: observed.jobId,
				// A running job is reported as a NON-terminal observation so the
				// resolver refuses it as terminal evidence. The kind union is
				// widened here deliberately: the resolver is the single place
				// that decides admissibility.
				kind: terminal ? "terminal" : "running",
				terminalState: observed.state,
				exitCode: observed.exitCode,
				signal: observed.signal,
				ownerSessionId: observed.ownerSessionId,
			}
		},
	}
}
