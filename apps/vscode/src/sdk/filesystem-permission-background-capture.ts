/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2)
 *
 * The DELAYED SUPERVISED BACKGROUND COMPLETION capture.
 *
 * WHY THIS EXISTS
 * ---------------
 * A supervised background command that outlives the tool call's wait
 * budget produces its output LATER — after the tool call already
 * returned. The fast-path capture therefore sees only the output that
 * existed at ADMISSION, so a filesystem permission failure in the late
 * output was never observed at all.
 *
 * The terminal snapshot of the completed job is the AUTHORITATIVE output
 * of that job, so it is the correct input for the late capture.
 *
 * The snapshot is BOUNDED by the job manager's retained-output cap, so
 * the capture reports `outputDropped` when the snapshot says it was
 * truncated. The coverage is then `partial` — never `available`.
 *
 * This module is a PURE FUNCTION over the snapshot: it cannot change the
 * terminal classification, the notification, or the completion outcome.
 */

/**
 * The subset of the job-manager snapshot this capture needs.
 */
export interface DelayedBackgroundOutputSnapshot {
	readonly stdout?: string
	readonly stderr?: string
	readonly outputTruncated?: boolean
}

/**
 * Compose the delayed output of a completed supervised background job.
 *
 * Returns the RAW combined output and whether part of it was dropped.
 * An empty output yields an empty string — there is nothing to observe.
 */
export function composeDelayedBackgroundOutput(snapshot: DelayedBackgroundOutputSnapshot): {
	readonly output: string
	readonly outputDropped: boolean
} {
	const stdout = snapshot.stdout ?? ""
	const stderr = snapshot.stderr ?? ""
	const output =
		stdout.length > 0 ? (stderr.length > 0 ? `${stdout}\n[stderr]\n${stderr}` : stdout) : stderr.length > 0 ? stderr : ""
	return {
		output,
		outputDropped: snapshot.outputTruncated === true,
	}
}
