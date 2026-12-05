/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.1/W2.4)
 *
 * The COMPACT presentation of the host's capture acknowledgement.
 *
 * THE RULES
 * ---------
 *
 * 1. The webview NEVER decides whether a capture is durable, whether the
 *    evidence is complete, how many gaps the archive contains or whether
 *    record loss occurred. It renders what the HOST reported.
 * 2. The compact label is derived ONLY from the host's STRUCTURED
 *    response fields (`status`, `gapCount`). A gap count is never parsed
 *    out of the human-readable message.
 * 3. When the host exposes no trustworthy structured gap count, the label
 *    degrades to the generic `Capture details` instead of inventing one.
 */

/**
 * The compact label shown in the task-header toolbar.
 *
 * It is a plain string because one legitimate label is derived from the
 * host's structured gap count (`"2 gaps"`). The vocabulary itself is
 * fixed by `compactLabelFor`.
 */
export type IncidentCaptureCompactLabel = string

export interface IncidentCaptureResponseLike {
	readonly status?: string
	readonly incidentId?: string
	readonly message?: string
	/**
	 * ACT-CLINEMM-TEL-05 (W2.4): the host-supplied number of capture
	 * gaps, taken from the CANONICAL evidence inventory. Absent on
	 * older hosts, in which case no count is shown.
	 */
	readonly gapCount?: number
}

/** The two-part acknowledgement the panel renders. */
export interface IncidentCaptureAcknowledgementText {
	/** The one-line statement shown inline. */
	readonly headline: string
	/** The full report shown in the details panel. */
	readonly details: string
}

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the EXPLICIT response-status
 * mapping.
 *
 * The pre-correction code treated every status other than
 * `persistence_failed` and `partial_capture` as a SUCCESS, so
 * `snapshot_acquired` (sealed but NOT durable), `capture_initiated` and
 * any UNRECOGNIZED status were rendered as "Capture retained (id)".
 * Only `persisted` may claim a retained, durable capture.
 */
export function acknowledgementFor(response: IncidentCaptureResponseLike): IncidentCaptureAcknowledgementText {
	const message = response.message ?? ""
	const details = message.length > 0 ? message : `Capture returned ${String(response.status)}`
	const hostHeadline = message.split("\n")[0] || details
	switch (response.status) {
		case "persisted":
			return { headline: `Capture retained (${response.incidentId})`, details }
		case "partial_capture":
			return { headline: hostHeadline, details }
		case "persistence_failed":
			return { headline: `Capture failed: ${response.message}`, details }
		case "snapshot_acquired":
			// Sealed in memory ONLY: this is NOT a durable capture.
			return { headline: `Capture NOT durable: ${hostHeadline}`, details }
		case "capture_initiated":
			return { headline: `Capture started but not retained: ${hostHeadline}`, details }
		case "request_failed":
			// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): a REJECTED RPC is an
			// EXPLICIT failure. It is not an "unrecognized outcome": the
			// webview KNOWS the request was rejected, so it says so.
			return {
				headline: "Capture failed: the request could not be delivered",
				details: "Capture failed: the request could not be delivered",
			}
		default:
			// An UNRECOGNIZED status is never a success.
			return {
				headline: `Capture outcome unrecognized (${String(response.status)}): ${hostHeadline}`,
				details,
			}
	}
}

/**
 * The compact toolbar label for a settled capture.
 *
 * The label states only what the HOST established. A gap count is shown
 * only when the host supplied it as a STRUCTURED field.
 */
export function compactLabelFor(response: IncidentCaptureResponseLike): IncidentCaptureCompactLabel {
	switch (response.status) {
		case "persisted":
			return "Captured"
		case "partial_capture": {
			const gapCount = response.gapCount
			if (typeof gapCount === "number" && Number.isFinite(gapCount) && gapCount > 0) {
				return `${gapCount} gap${gapCount === 1 ? "" : "s"}` as IncidentCaptureCompactLabel
			}
			// The capture was durable but INCOMPLETE. The host did not
			// state a gap count, so none is invented: the operator is
			// pointed at the details instead.
			return "Capture details"
		}
		case "persistence_failed":
			return "Capture failed"
		case "request_failed":
			// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): a REJECTED RPC maps to
			// an EXPLICIT compact failure label. It is never reported as
			// a generic "Capture details": the webview knows the request
			// was rejected, so the operator is told the capture FAILED.
			return "Capture failed"
		case "snapshot_acquired":
		case "capture_initiated":
			return "Not retained"
		default:
			return "Capture details"
	}
}
