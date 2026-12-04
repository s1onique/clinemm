/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The HOST-GENERATED filesystem permission section of the task completion
 * report.
 *
 * WHY THIS EXISTS
 * ---------------
 * The sandbox denies legitimate toolchain writes. The repair in
 * `@cline/core`'s `runtime/sandbox/toolchain-cache-roots.ts` removes the
 * denial for the APPROVED caches — but restrictions remain (host
 * permissions, read-only volumes, unrelated protected paths). Those
 * restrictions must be VISIBLE to the operator instead of being silently
 * worked around by the agent (which is what produced disposable
 * `/tmp/go-cache-*` trees).
 *
 * THIS SECTION IS HOST-OWNED
 * ---------------------------
 * The values rendered here are produced by the HOST from its own
 * observation store. The model cannot omit, overwrite or fabricate them:
 * the section is rendered by the webview from a host-supplied payload,
 * separately from the model-authored completion summary.
 *
 * IT COSTS NO INFERENCE
 * ----------------------
 * The section is assembled from observations the host already holds. No
 * additional model request is made, no completion eligibility changes,
 * no task settlement changes, and no automatic restart is triggered. A
 * successful task with observations remains a successful task.
 *
 * COVERAGE HONESTY
 * ----------------
 * `available` + zero observations renders "None observed." — it never
 * claims every possible filesystem operation was observed. `partial` and
 * `unavailable` are rendered distinctly, because "unknown" is NOT
 * "zero".
 */

import {
	type FilesystemPermissionAttribution,
	type FilesystemPermissionCoverage,
	type FilesystemPermissionObservation,
} from "@cline/core"
import type { ClineFilesystemPermissionReport } from "@shared/ExtensionMessage"

/**
 * One display group: the observations sharing a path / operation / error
 * / attribution combination.
 */
export interface FilesystemPermissionGroup {
	readonly path: string | undefined
	readonly operation: string | undefined
	readonly errno: string | undefined
	readonly attribution: FilesystemPermissionAttribution
	/** How many observations this group holds. */
	readonly count: number
	/** The underlying command identities (bounded). */
	readonly commandIds: readonly string[]
}

/**
 * The host-owned payload the completion surface renders.
 */
export interface FilesystemPermissionReportSection {
	/** The total number of observed failures. */
	readonly totalObservations: number
	/** The capture coverage. */
	readonly coverage: FilesystemPermissionCoverage
	/** The bounded display groups (sorted by count, descending). */
	readonly groups: readonly FilesystemPermissionGroup[]
	/** How many observations were omitted by the retention bound. */
	readonly omittedObservations: number
	/** The exact rendering of the section. */
	readonly text: string
}

/**
 * The maximum number of groups rendered. Additional groups are counted,
 * not silently dropped.
 */
export const FILESYSTEM_PERMISSION_MAX_GROUPS = 8

/**
 * How an attribution is presented to the operator.
 */
function describeAttribution(attribution: FilesystemPermissionAttribution): string {
	switch (attribution) {
		case "sandbox_confirmed":
			return "Sandbox confirmed"
		case "host_permission_confirmed":
			return "Host permission confirmed"
		case "read_only_filesystem":
			return "Read-only filesystem"
		case "external_policy_confirmed":
			return "External policy confirmed"
		default:
			return "Source undetermined"
	}
}

/**
 * A short display form of a path — the home directory is abbreviated to
 * `~` so the report does not leak the user's full path layout.
 *
 * Exported so the Flight Recorder carries the SAME abbreviated form as
 * the completion report: the two must not disagree, and the recorder must
 * never retain the user's full path layout.
 */
export function abbreviateHomePath(path: string): string {
	if (!path) return path
	const home = process.env.HOME
	if (home && path.startsWith(`${home}/`)) {
		return `~/${path.slice(home.length + 1)}`
	}
	return path
}

/**
 * A short display form of a path — the home directory is abbreviated to
 * `~` so the report does not leak the user's full path layout.
 */
function displayPath(path: string | undefined): string {
	if (!path) return "(path not reported)"
	return abbreviateHomePath(path)
}

/**
 * Group the observations by path / operation / error / attribution.
 *
 * The grouping PRESERVES the occurrence count and the underlying command
 * identities; display deduplication never destroys evidence.
 */
export function groupFilesystemPermissionObservations(
	observations: readonly FilesystemPermissionObservation[],
): readonly FilesystemPermissionGroup[] {
	const groups = new Map<
		string,
		{
			path: string | undefined
			operation: string | undefined
			errno: string | undefined
			attribution: FilesystemPermissionAttribution
			count: number
			commandIds: string[]
		}
	>()
	for (const observation of observations) {
		const key = [observation.path ?? "", observation.operation ?? "", observation.errno ?? "", observation.attribution].join(
			"|",
		)
		const existing = groups.get(key)
		if (existing) {
			existing.count += 1
			if (!existing.commandIds.includes(observation.commandId)) {
				existing.commandIds.push(observation.commandId)
			}
			continue
		}
		groups.set(key, {
			path: observation.path,
			operation: observation.operation,
			errno: observation.errno,
			attribution: observation.attribution,
			count: 1,
			commandIds: [observation.commandId],
		})
	}
	return [...groups.values()]
		.sort((a, b) => b.count - a.count)
		.map((group) => ({
			path: group.path,
			operation: group.operation,
			errno: group.errno,
			attribution: group.attribution,
			count: group.count,
			commandIds: group.commandIds,
		}))
}

/**
 * Build the host-generated completion-report section.
 *
 * The rendering is:
 *
 *   Filesystem permission errors: 3 observations
 *
 *   • ~/go/pkg/mod — EACCES ×2
 *     Sandbox confirmed
 *
 *   • ~/.bun/install/cache — EPERM ×1
 *     Source undetermined
 *
 *   Task completed despite these restrictions.
 *
 * With zero observations and `available` coverage:
 *
 *   Filesystem permission errors: None observed.
 *
 * With partial coverage:
 *
 *   Filesystem permission errors: 2 observed.
 *   Capture coverage: partial.
 *
 * With unavailable coverage:
 *
 *   Filesystem permission errors: Observation unavailable.
 *
 * The function is PURE: it reads the observations it is given and
 * produces the text. It performs no I/O, consumes no inference and
 * mutates no state.
 */
/**
 * Build the host-generated completion-report section AND the message-shaped
 * payload the completion row renders.
 *
 * The two are produced from ONE computation, so the displayed section and
 * the exported payload can never disagree.
 */
/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D5):
 * the EXPLICIT unavailable payload.
 *
 * When the completion-report capture FAILS (no capture authority at the
 * completion seam, a throwing observation store, a missing task identity),
 * the row must render an explicit "unavailable" state. It must NEVER fall
 * back to the "None observed." rendering: that would present a capture
 * failure as a clean bill of health.
 */
export function buildUnavailableFilesystemPermissionReport(): ClineFilesystemPermissionReport {
	return {
		markdown: "Filesystem permission errors: Observation unavailable.",
		availability: "unavailable",
		totalObservations: 0,
		omittedObservations: 0,
	}
}

export function buildFilesystemPermissionReport(input: {
	readonly observations: readonly FilesystemPermissionObservation[]
	readonly coverage: FilesystemPermissionCoverage
	readonly omittedObservations?: number
}): {
	readonly section: FilesystemPermissionReportSection
	readonly report: ClineFilesystemPermissionReport
} {
	const section = buildFilesystemPermissionReportSection(input)
	return {
		section,
		report: {
			markdown: section.text,
			availability: section.coverage,
			totalObservations: section.totalObservations,
			omittedObservations: section.omittedObservations,
		},
	}
}

export function buildFilesystemPermissionReportSection(input: {
	readonly observations: readonly FilesystemPermissionObservation[]
	readonly coverage: FilesystemPermissionCoverage
	readonly omittedObservations?: number
}): FilesystemPermissionReportSection {
	const omitted = input.omittedObservations ?? 0
	const total = input.observations.length

	if (input.coverage === "unavailable") {
		return {
			totalObservations: total,
			coverage: input.coverage,
			groups: [],
			omittedObservations: omitted,
			text: "Filesystem permission errors: Observation unavailable.",
		}
	}

	if (total === 0) {
		return {
			totalObservations: 0,
			coverage: input.coverage,
			groups: [],
			omittedObservations: omitted,
			text:
				input.coverage === "partial"
					? "Filesystem permission errors: None observed.\nCapture coverage: partial."
					: "Filesystem permission errors: None observed.",
		}
	}

	const groups = groupFilesystemPermissionObservations(input.observations)
	const rendered = groups.slice(0, FILESYSTEM_PERMISSION_MAX_GROUPS)
	const hidden = groups.length - rendered.length

	const lines: string[] = [`Filesystem permission errors: ${total} observation${total === 1 ? "" : "s"}`, ""]
	for (const group of rendered) {
		const label = group.errno ?? "permission error"
		const countSuffix = group.count === 1 ? "" : ` ×${group.count}`
		lines.push(`• ${displayPath(group.path)} — ${label}${countSuffix}`)
		lines.push(`  ${describeAttribution(group.attribution)}`)
		lines.push("")
	}
	if (hidden > 0) {
		lines.push(`… and ${hidden} more distinct group${hidden === 1 ? "" : "s"}.`)
		lines.push("")
	}
	if (omitted > 0) {
		lines.push(`${omitted} additional observation${omitted === 1 ? "" : "s"} omitted by the retention bound.`)
		lines.push("")
	}
	if (input.coverage === "partial") {
		lines.push("Capture coverage: partial.")
		lines.push("")
	}
	lines.push("Task completed despite these restrictions.")

	return {
		totalObservations: total,
		coverage: input.coverage,
		groups: rendered,
		omittedObservations: omitted,
		text: lines.join("\n"),
	}
}
