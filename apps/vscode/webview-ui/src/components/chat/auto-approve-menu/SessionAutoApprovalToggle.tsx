/**
 * ACT-CLINEMM-SESSION-AUTONOMY01 + ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION01
 *
 * "Approve all for this task" — a session-scoped, ephemeral auto-approval
 * projection over the canonical AutoApprove authority. Lives inside the
 * AutoApprove panel (not in Settings → Features) because AutoApprove is
 * the product authority this feature projects over.
 *
 * UI is a pure mirror of the host-owned `sessionAutoApproval` state. The
 * host is the security authority; the toggle posts a gRPC RPC and the
 * host pushes the resulting state back via subscribeToState.
 *
 * CORRECTION01: supports pre-arm before any task exists. When no task is
 * active, the toggle is "Arm for next task"; clicking it sets a one-shot
 * intent that the host binds to the next session. Status copy is
 * corrected to reflect the actual lattice:
 *
 *   - "ClineMM command policy remains enforced"  (was: "Hard ClineMM
 *     security denials remain enforced" — production has no production
 *     hard-DENY rule corpus today; the corrected wording is honest).
 */

import type { SessionAutoApprovalOverride } from "@shared/ExtensionMessage"
import type { SessionLearnEnvelopePreview } from "@shared/proto/cline/state"
import { VSCodeCheckbox } from "@vscode/webview-ui-toolkit/react"
import { useCallback, useEffect, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { StateServiceClient } from "@/services/grpc-client"

interface SessionAutoApprovalToggleProps {
	currentTaskSessionId: string | undefined
}

export const SessionAutoApprovalToggle = ({ currentTaskSessionId }: SessionAutoApprovalToggleProps) => {
	const { sessionAutoApproval, sessionAutonomy, sessionAutoApprovalArmed } = useExtensionState()
	const [confirming, setConfirming] = useState(false)
	const [busy, setBusy] = useState(false)
	/**
	 * ACT-CLINEMM-ALM-01-C2 (W2): the host-issued NON-AUTHORIZING preview the
	 * operator is currently reading. Nothing is selected while this is set;
	 * a separate explicit confirmation with its exact `proposalId` is required.
	 */
	const [learnPreview, setLearnPreview] = useState<SessionLearnEnvelopePreview | undefined>(undefined)
	const [learnPreviewBusy, setLearnPreviewBusy] = useState(false)

	// A pending preview is INVALIDATED when the active task changes: a
	// proposal belongs to the task/owner it was displayed for.
	useEffect(() => {
		setLearnPreview(undefined)
	}, [currentTaskSessionId])

	const snapshot = sessionAutoApproval ??
		sessionAutonomy ?? { override: "none" as SessionAutoApprovalOverride, sessionId: undefined }
	const isArmed = sessionAutoApprovalArmed === "all"
	// ACT-CLINEMM-ALM-01 (W1): BOTH `"all"` (Enforce) and `"all-learn"` (Learn)
	// live on the SAME ALL authority basis and both are bound to the active
	// task. This row stays the ALL (Enforce) control; the separate
	// "Learn — this task" control below is the ONLY way to select learning
	// consent, and it is never armed for a future task (the host refuses it).
	const boundToThisTask = snapshot.sessionId === currentTaskSessionId
	const isActiveForTask = (snapshot.override === "all" || snapshot.override === "all-learn") && boundToThisTask
	const isLearningForTask = snapshot.override === "all-learn" && boundToThisTask
	// The toggle is visually on when EITHER bound-active-for-this-task OR armed
	// for the next task. Both flow through the same RPC.
	const checked = isActiveForTask || isArmed

	const setOverride = useCallback(async (override: SessionAutoApprovalOverride, learnProposalId?: string) => {
		setBusy(true)
		try {
			// ACT-CLINEMM-ALM-01-C2 (W2): a Learn selection carries the exact
			// host-issued proposal identity the operator explicitly confirmed.
			await StateServiceClient.setSessionAutoApprovalOverride(
				learnProposalId === undefined ? { override } : { override, learnProposalId },
			)
		} finally {
			setBusy(false)
		}
	}, [])

	const handleToggle = useCallback(
		async (e: React.MouseEvent) => {
			e.stopPropagation()
			// ACT §17: First activation may show a concise confirmation;
			// subsequent toggles do not (no melodrama).
			if (!checked && !confirming) {
				setConfirming(true)
				return
			}
			setConfirming(false)
			await setOverride(checked ? "none" : "all")
		},
		[checked, confirming, setOverride],
	)

	const handleConfirmEnable = useCallback(
		async (e: React.MouseEvent) => {
			e.stopPropagation()
			setConfirming(false)
			await setOverride("all")
		},
		[setOverride],
	)

	const handleCancelConfirm = useCallback((e: React.MouseEvent) => {
		e.stopPropagation()
		setConfirming(false)
	}, [])

	// ACT-CLINEMM-ALM-01 (W1) + ACT-CLINEMM-ALM-01-C2 (W2): select or revert
	// learning consent for the ACTIVE task only. Reverting posts `"all"`, so the
	// operator falls back to Enforce-on-ALL (never to a weaker profile).
	//
	// SELECTING Learn no longer posts the override directly: it requests the
	// host's NON-AUTHORIZING preview of the concrete effective envelope, shows
	// the actual scope, and only a SEPARATE explicit confirmation carrying the
	// displayed proposal identity can admit.
	const handleLearnClick = useCallback(
		async (e: React.MouseEvent) => {
			e.stopPropagation()
			if (isLearningForTask) {
				await setOverride("all")
				return
			}
			setLearnPreviewBusy(true)
			try {
				const preview = await StateServiceClient.previewSessionLearnEnvelope({})
				setLearnPreview(preview)
			} finally {
				setLearnPreviewBusy(false)
			}
		},
		[isLearningForTask, setOverride],
	)

	const handleLearnConfirm = useCallback(async () => {
		const preview = learnPreview
		if (!preview || !preview.proposalId) {
			return
		}
		// The explicit confirmation returns the EXACT displayed proposal identity.
		await setOverride("all-learn", preview.proposalId)
		setLearnPreview(undefined)
	}, [learnPreview, setOverride])

	const handleLearnCancel = useCallback(() => {
		setLearnPreview(undefined)
	}, [])

	if (learnPreview) {
		// ACT-CLINEMM-ALM-01-C2 (W2): the operator-visible DISCLOSURE of the
		// actual effective envelope. Nothing is selected yet; a separate
		// explicit confirmation is required.
		return (
			<div className="px-3.5 pb-3 pt-2 border-t border-[color:var(--vscode-sideBar-background)]">
				<div className="text-xs text-foreground mb-2">Confirm Learn for this task?</div>
				<div className="text-xs text-muted-foreground mb-2" data-testid="session-approval-learn-scope">
					{learnPreview.scopeSummary}
				</div>
				{learnPreview.broadReadNotice ? (
					<div className="text-xs text-muted-foreground mb-2" data-testid="session-approval-learn-broad-read">
						{learnPreview.broadReadNotice}
					</div>
				) : null}
				{learnPreview.containmentNotice ? (
					<div className="text-xs text-muted-foreground mb-2" data-testid="session-approval-learn-containment">
						{learnPreview.containmentNotice}
					</div>
				) : null}
				<div className="flex gap-2">
					<button
						className="text-xs px-2 py-1 bg-[color:var(--vscode-button-background)] text-[color:var(--vscode-button-foreground)] rounded-sm cursor-pointer"
						data-testid="session-approval-learn-confirm"
						disabled={busy || !learnPreview.proposalId}
						onClick={handleLearnConfirm}
						type="button">
						Confirm Learn for this task
					</button>
					<button
						className="text-xs px-2 py-1 text-muted-foreground hover:text-foreground rounded-sm cursor-pointer"
						data-testid="session-approval-learn-cancel"
						disabled={busy}
						onClick={handleLearnCancel}
						type="button">
						Cancel
					</button>
				</div>
			</div>
		)
	}

	if (confirming) {
		return (
			<div className="px-3.5 pb-3 pt-2 border-t border-[color:var(--vscode-sideBar-background)]">
				<div className="text-xs text-foreground mb-2">
					{currentTaskSessionId
						? "Approve ordinary actions automatically for this task?"
						: "Arm autonomy for the next task? The override activates on submission and clears at task end."}
				</div>
				<div className="text-xs text-muted-foreground mb-2">{CORRECTION01_TRUTHFUL_COPY}</div>
				<div className="flex gap-2">
					<button
						className="text-xs px-2 py-1 bg-[color:var(--vscode-button-background)] text-[color:var(--vscode-button-foreground)] rounded-sm cursor-pointer"
						disabled={busy}
						onClick={handleConfirmEnable}
						type="button">
						{currentTaskSessionId ? "Enable for this task" : "Arm for next task"}
					</button>
					<button
						className="text-xs px-2 py-1 text-muted-foreground hover:text-foreground rounded-sm cursor-pointer"
						disabled={busy}
						onClick={handleCancelConfirm}
						type="button">
						Cancel
					</button>
				</div>
			</div>
		)
	}

	const labelText = currentTaskSessionId ? "Approve all for this task" : "Approve all for next task"

	return (
		<div className="px-3.5 py-2 border-t border-[color:var(--vscode-sideBar-background)]">
			<label
				className="flex items-center gap-2 cursor-pointer text-sm"
				data-testid="session-autonomy-toggle"
				onClick={handleToggle}>
				<VSCodeCheckbox checked={checked} disabled={busy} />
				<span className="flex items-center gap-1">
					<span aria-hidden="true">⚡</span>
					<span>{labelText}</span>
				</span>
			</label>
			{/*
			 * ACT-CLINEMM-ALM-01 (W1): the explicit, task-scoped learning
			 * consent control. Rendered ONLY when a task is active — learning
			 * consent cannot be armed for a task the operator has not seen.
			 * While active it is visibly ON and reverts to Enforce-on-ALL in
			 * one click.
			 */}
			{currentTaskSessionId ? (
				<button
					className={`mt-1 text-xs px-2 py-1 rounded-sm cursor-pointer ${
						isLearningForTask
							? "bg-[color:var(--vscode-button-background)] text-[color:var(--vscode-button-foreground)]"
							: "text-muted-foreground hover:text-foreground"
					}`}
					data-testid="session-approval-learn-toggle"
					disabled={busy}
					onClick={handleLearnClick}
					title="Learning mode observes discretionary command approvals for this task only. Explicit denials, never-auto-approve rules, ungranted resources and containment requirements are unchanged."
					type="button">
					{isLearningForTask ? "Learning active for this task — revert to Enforce" : "Learn — this task"}
				</button>
			) : null}
		</div>
	)
}

const CORRECTION01_TRUTHFUL_COPY =
	"ClineMM command policy remains enforced (canonical lattice still applies; deny rules + hardened envelopes for safe commands)."
