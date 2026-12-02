/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W5.2.
 *
 * The COMPACT, TRUTHFUL diagnostic status of the recording surface.
 *
 * WHAT IT REPORTS
 * ---------------
 *
 *   recordingActive    — the local incident capture is armed and
 *                        recording. It is armed in EVERY build (the
 *                        minimal depth), so this is not a dogfood-only
 *                        signal.
 *   partialAvailability — only SOME of the applicable diagnostic
 *                        sources are armed. In a public build the base
 *                        capture is armed and the optional lifecycle
 *                        collectors are not, so the state is
 *                        PARTIAL; in the dogfood profile the optional
 *                        collectors are armed too, so it is FULL.
 *   lastCapture        — the outcome of the most recent MANUAL capture:
 *                        `persisted`, `partial_capture` or
 *                        `persistence_failed`. It is NEVER omitted while
 *                        a capture is in flight: `capture_in_progress`
 *                        is reported truthfully.
 *
 * The status is a plain DATA projection: it carries no content, no
 * command output and no user text.
 */

import type { DiagnosticStatus } from "@shared/ExtensionMessage"
import { isAutomaticIncidentCaptureEnabled } from "./automatic-incident-capture"

/**
 * The outcome of the most recent manual capture.
 */
export type ManualCaptureOutcome = "capture_in_progress" | "persisted" | "partial_capture" | "persistence_failed"

/**
 * The most recent manual capture outcome.
 *
 * It is HOST state: the webview reads it through the existing state
 * surface, so a webview reload does not lose the acknowledgement.
 */
let lastCapture:
	| { readonly outcome: ManualCaptureOutcome; readonly incidentId: string; readonly message: string; readonly at: number }
	| undefined

/**
 * Record the outcome of a manual capture.
 */
export function recordManualCaptureOutcome(input: {
	readonly outcome: ManualCaptureOutcome
	readonly incidentId: string
	readonly message: string
}): void {
	lastCapture = { ...input, at: Date.now() }
}

/**
 * Clear the recorded manual capture outcome (tests only).
 */
export function resetManualCaptureOutcome(): void {
	lastCapture = undefined
}

/**
 * One optional collector's arming probe.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02): the probes
 * are REGISTERED by the extension host instead of being imported here.
 *
 * Importing the collector modules directly would pull their
 * dependencies (including `@cline/core`) into the STATE path, which
 * changes the module graph every state post observes. The registry keeps
 * this module dependency-free: the host already owns those imports.
 */
export interface DiagnosticArmingProbe {
	/** The stable source id. */
	readonly sourceId: string
	/** Whether the collector is armed right now. */
	readonly isArmed: () => boolean
}

/**
 * The registered optional collectors.
 */
let registeredProbes: readonly DiagnosticArmingProbe[] = []

/**
 * Register the optional collectors whose arming state is reported.
 *
 * The extension host calls this once at activation. It REPLACES the
 * registered set, so a host that changes its collectors re-publishes
 * the truth rather than accumulating stale probes.
 */
export function registerDiagnosticArmingProbes(probes: readonly DiagnosticArmingProbe[]): void {
	registeredProbes = [...probes]
}

/**
 * Clear the registered probes (tests only).
 */
export function resetDiagnosticArmingProbes(): void {
	registeredProbes = []
}

/**
 * The arming state of every applicable diagnostic source.
 *
 * The base incident capture is ALWAYS applicable, so the count is
 * never zero.
 */
function sourceArmingStates(): readonly boolean[] {
	return [isAutomaticIncidentCaptureEnabled(), ...registeredProbes.map((probe) => probe.isArmed())]
}

/**
 * The compact diagnostic status of the recording surface.
 */
export function getDiagnosticStatus(): DiagnosticStatus {
	const arming = sourceArmingStates()
	const applicable = arming.length
	const armed = arming.filter(Boolean).length
	return {
		recordingActive: isAutomaticIncidentCaptureEnabled(),
		// PARTIAL means the base capture is recording but some of the
		// optional lifecycle collectors are not armed. It is only FULL
		// when EVERY applicable source is armed.
		partialAvailability: armed < applicable,
		armedSourceCount: armed,
		applicableSourceCount: applicable,
		...(lastCapture ? { lastCapture } : {}),
	}
}
