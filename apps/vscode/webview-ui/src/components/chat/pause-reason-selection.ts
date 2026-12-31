/**
 * ACT-CLINEMM-OPD-01-C4-C1 — SELECTED-PUBLICATION COHERENCE for the pause
 * reason (webview presentation selection rule).
 *
 * HISTORICAL NOTE (why this module exists instead of living in
 * `@shared/pause-reason`): the C4 repair originally added this pure selection
 * rule to `apps/vscode/src/shared/pause-reason.ts`. That file is a FORMALLY
 * SOURCE-BOUND participant of the canonical OPD native gate
 * (`production:pause-reason` in
 * `tools/formal-verification/verification/opd01c5c1.correspondence.manifest.json`),
 * so changing it contradicts the active source admission. The rule is a PURE
 * RELOCATION — byte-for-byte the same semantics — to a small adjacent webview
 * presentation module used by BOTH real consumers (TaskHeader state label and
 * the resume panel). The bound file is restored byte-exact.
 *
 * The two operator surfaces (TaskHeader state label + resume panel) select the
 * turn phase from the host-published `taskHeaderPresentation` projection when
 * it is present, and from the legacy `turnState.phase` when it is absent. A
 * shared formatter alone cannot prove that the reason carried on the legacy
 * `turnState` describes the SAME selected publication.
 *
 * This pure projection is the SINGLE coherence rule for both surfaces:
 *
 *   - no presentation projection (legacy / Hub / pre-observation): the reason
 *     on `turnState` is the only candidate, exactly as before.
 *   - presentation present: the reason is used ONLY when the `turnState` AND
 *     the reason itself were stamped with the SAME publication seq as the
 *     selected projection. On any disagreement the selected phase is kept and
 *     the reason degrades EXPLICITLY to `undefined` -> the caller renders the
 *     "reason unavailable" label rather than a borrowed previous cause.
 *
 * It derives NO new pause authority: it only selects between the already
 * authoritative reason and the explicit unavailable fallback.
 *
 * Pure. No React. No DOM. No I/O.
 */
import type { PauseReasonProjection } from "@shared/pause-reason"

export interface PauseReasonPublicationRef {
	readonly seq: number
}

export interface PauseReasonCarrier {
	readonly seq: number
	readonly pauseReason?: PauseReasonProjection
}

/**
 * ACT-CLINEMM-OPD-02 — a SELECTION-level publication identity mismatch is an
 * EXPLICIT typed integrity fault, never the generic phrase and never a borrowed
 * foreign reason.
 *
 * The selected phase belongs to a different committed publication than the
 * reason carried on `turnState` (the presentation seq disagrees with the
 * `turnState` seq or with the reason's own stamped seq). The surfaces keep the
 * selected phase and render the SPECIFIC fault statement; the stale reason is
 * never displayed. `seq` is the SELECTED publication's sequence — the reason is
 * not attributed to it.
 */
function publicationIdentityMismatch(selectedSeq: number): PauseReasonProjection {
	return {
		cause: "unavailable",
		diagnosis: { kind: "integrity_fault", fault: "publication_identity_mismatch" },
		seq: selectedSeq,
	}
}

export function selectSelectedPauseReason(
	turnState: PauseReasonCarrier | undefined,
	taskHeaderPresentation: PauseReasonPublicationRef | undefined,
): PauseReasonProjection | undefined {
	if (taskHeaderPresentation === undefined) {
		return turnState?.pauseReason
	}
	if (turnState === undefined) {
		return undefined
	}
	if (turnState.seq !== taskHeaderPresentation.seq) {
		return publicationIdentityMismatch(taskHeaderPresentation.seq)
	}
	if (turnState.pauseReason === undefined) {
		return undefined
	}
	if (turnState.pauseReason.seq !== taskHeaderPresentation.seq) {
		return publicationIdentityMismatch(taskHeaderPresentation.seq)
	}
	return turnState.pauseReason
}
