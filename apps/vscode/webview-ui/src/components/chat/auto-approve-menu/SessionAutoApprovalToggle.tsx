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
import { UpdateSettingsRequest } from "@shared/proto/index.cline"
import { VSCodeCheckbox } from "@vscode/webview-ui-toolkit/react"
import { useCallback, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { StateServiceClient } from "@/services/grpc-client"

interface SessionAutoApprovalToggleProps {
	currentTaskSessionId: string | undefined
}

/**
 * ACT-CLINEMM-ALM-02: the operator's ONE persistent GLOBAL Learn control.
 *
 * It is available before any task exists (home view) and with an active task.
 * The toggle writes ONLY through the operator settings boundary
 * (`updateSettings` RPC → durable StateManager global setting) and reflects
 * the ACKNOWLEDGED host state — there is no local shadow truth, so a failed
 * persistence never shows success. No per-task preview/confirm ritual exists.
 */
function globalLearnStatusText(input: { selected: boolean; hasActiveTask: boolean; effectiveForTask: boolean }): string {
	if (!input.selected) {
		return "Learn — global: OFF"
	}
	if (input.effectiveForTask) {
		return "Learning — global (active for this task)"
	}
	if (!input.hasActiveTask) {
		return "Learn — global: ON (binds automatically when a supported task starts)"
	}
	return "Learn — global: ON (selected, currently INACTIVE for this task — route unsupported/unavailable or ordinary override in force)"
}

export const SessionAutoApprovalToggle = ({ currentTaskSessionId }: SessionAutoApprovalToggleProps) => {
	const { sessionAutoApproval, sessionAutonomy, sessionAutoApprovalArmed, clinemmApprovalLearningEnabled } = useExtensionState()
	const [confirming, setConfirming] = useState(false)
	const [busy, setBusy] = useState(false)
	const [learnBusy, setLearnBusy] = useState(false)

	const snapshot = sessionAutoApproval ??
		sessionAutonomy ?? { override: "none" as SessionAutoApprovalOverride, sessionId: undefined }
	const isArmed = sessionAutoApprovalArmed === "all"
	// ACT-CLINEMM-ALM-02: the Learn control is now ONE persistent GLOBAL
	// operator preference. `"all"` (ordinary Enforce-on-ALL) and `"all-learn"`
	// (Learn on the same ALL authority basis) stay distinguishable; the
	// ordinary row below remains the ordinary control.
	const boundToThisTask = snapshot.sessionId === currentTaskSessionId
	const isActiveForTask = (snapshot.override === "all" || snapshot.override === "all-learn") && boundToThisTask
	const isLearningForTask = snapshot.override === "all-learn" && boundToThisTask
	const globalLearnSelected = clinemmApprovalLearningEnabled === true
	// The ordinary toggle is visually on when EITHER bound-active-for-this-task
	// OR armed for the next task. Both flow through the same RPC.
	const checked = isActiveForTask || isArmed

	const setOverride = useCallback(async (override: SessionAutoApprovalOverride) => {
		setBusy(true)
		try {
			await StateServiceClient.setSessionAutoApprovalOverride({ override })
		} finally {
			setBusy(false)
		}
	}, [])

	// ACT-CLINEMM-ALM-02: the ONE global Learn toggle. It writes through the
	// operator settings boundary only and renders the ACKNOWLEDGED host state
	// (`clinemmApprovalLearningEnabled`), never a local shadow. No per-task
	// preview, confirmation, popup or second click exists.
	const handleGlobalLearnToggle = useCallback(
		async (e: React.MouseEvent) => {
			e.stopPropagation()
			setLearnBusy(true)
			try {
				await StateServiceClient.updateSettings(
					UpdateSettingsRequest.create({ clinemmApprovalLearningEnabled: !globalLearnSelected }),
				)
			} finally {
				setLearnBusy(false)
			}
		},
		[globalLearnSelected],
	)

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

	// ACT-CLINEMM-ALM-02: the per-task Learn preview/confirmation flow was
	// REMOVED. Learn is a persistent global operator preference; selecting it
	// never requires a preview, a confirmation dialog or a second click.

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
			 * ACT-CLINEMM-ALM-02: ONE persistent GLOBAL Learn control. Always
			 * available — including the home view with no task. It uses the
			 * existing ALL authority basis and records eligible discretionary
			 * interruptions inside the existing enforced capability envelope;
			 * the operator's setting is the authorization for this mode, not
			 * for new resources. Ordinary ALL stays distinguishable above.
			 */}
			<div className="mt-2">
				<label
					className="flex items-center gap-2 cursor-pointer text-sm"
					data-testid="session-approval-learn-toggle"
					onClick={handleGlobalLearnToggle}>
					<VSCodeCheckbox checked={globalLearnSelected} disabled={learnBusy} />
					<span className="flex items-center gap-1">
						<span aria-hidden="true">🎓</span>
						<span>Learn — global</span>
					</span>
				</label>
				<div className="text-xs text-muted-foreground mt-1" data-testid="session-approval-learn-status">
					{globalLearnStatusText({
						selected: globalLearnSelected,
						hasActiveTask: currentTaskSessionId !== undefined,
						effectiveForTask: globalLearnSelected && isLearningForTask,
					})}
				</div>
				<div className="text-xs text-muted-foreground mt-1" data-testid="session-approval-learn-disclosure">
					Global Learn uses the existing ALL authority basis and records eligible discretionary interruptions inside the
					existing enforced capability envelope. It grants no filesystem, network or SSH-agent access and explicit
					denials, never-auto-approve rules and independent consents are unchanged. Persisted across tasks and restarts
					until you turn it off.
				</div>
			</div>
		</div>
	)
}

const CORRECTION01_TRUTHFUL_COPY =
	"ClineMM command policy remains enforced (canonical lattice still applies; deny rules + hardened envelopes for safe commands)."
