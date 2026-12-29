import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import { useRef, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { getAsVar, VSC_TITLEBAR_INACTIVE_FOREGROUND } from "@/utils/vscStyles"
import AutoApproveModal from "./AutoApproveModal"
import { ACTION_METADATA } from "./constants"

interface AutoApproveBarProps {
	style?: React.CSSProperties
}

const AutoApproveBar = ({ style }: AutoApproveBarProps) => {
	const {
		autoApprovalSettings,
		sessionAutoApproval,
		sessionAutonomy,
		sessionAutoApprovalArmed,
		clinemmApprovalLearningEnabled,
		currentTaskItem,
	} = useExtensionState()

	const [isModalVisible, setIsModalVisible] = useState(false)
	const buttonRef = useRef<HTMLDivElement>(null)

	// ACT-CLINEMM-SESSION-AUTONOMY01 + CORRECTION01:
	// Surface the active session override in the bar summary so the user sees
	// "ALL — this task" or "Armed for next task" instead of the persisted
	// category list while the projection is active.
	const overrideSnapshot = sessionAutoApproval ?? sessionAutonomy
	// ACT-CLINEMM-ALM-02 (R3): the collapsed bar must truthfully surface the
	// Learn projection. `"all-learn"` lives on the same ALL authority basis
	// but is genuinely distinct from ordinary "all" — it is its own status,
	// never reported as ordinary ALL. When the persistent global Learn
	// preference is ON but the active task has no effective Learn binding,
	// the bar shows the selected-but-inactive status rather than a false
	// effective consent.
	const isSessionLearn =
		overrideSnapshot?.override === "all-learn" && overrideSnapshot.sessionId === currentTaskItem?.id
	const isSessionAll =
		overrideSnapshot?.override === "all" &&
		overrideSnapshot.sessionId === currentTaskItem?.id &&
		!isSessionLearn
	const globalLearnOn = clinemmApprovalLearningEnabled === true && !isSessionLearn
	const isArmed = sessionAutoApprovalArmed === "all" && !isSessionAll && !isSessionLearn && !globalLearnOn
	const currentTaskSessionId = currentTaskItem?.id

	const getEnabledActionsText = () => {
		const baseClasses = isModalVisible
			? "text-foreground truncate"
			: "text-muted-foreground group-hover:text-foreground truncate"

		// ACT-CLINEMM-SESSION-AUTONOMY01 + CORRECTION01: when the session
		// override is active for the current task, replace the persisted
		// summary with the concise "ALL — this task" status. When the
		// pre-arm intent is set (no task yet), show "Armed for next task".
		// We do not mutate the persisted checkboxes visually; the toggle
		// in the modal is the single source of truth for the override.
		if (isSessionLearn) {
			return (
				<span className={baseClasses}>
					<span aria-hidden="true">🎓</span> LEARN — global (active for this task)
				</span>
			)
		}
		if (isSessionAll) {
			return (
				<span className={baseClasses}>
					<span aria-hidden="true">⚡</span> ALL — this task
				</span>
			)
		}
		if (globalLearnOn) {
			return (
				<span className={baseClasses}>
					<span aria-hidden="true">🎓</span> LEARN — global (selected, inactive for this task)
				</span>
			)
		}
		if (isArmed) {
			return (
				<span className={baseClasses}>
					<span aria-hidden="true">⚡</span> Armed for next task
				</span>
			)
		}

		const enabledActionsNames = Object.keys(autoApprovalSettings.actions).filter(
			(key) => autoApprovalSettings.actions[key as keyof typeof autoApprovalSettings.actions],
		)
		const enabledActions = enabledActionsNames.map((action) => {
			return ACTION_METADATA.flatMap((a) => [a, a.subAction]).find((a) => a?.id === action)
		})

		// Filter out parent actions if their subaction is also enabled (show only subaction)
		const actionsToShow = enabledActions.filter((action) => {
			if (!action?.shortName) {
				return false
			}

			// If this is a parent action and its subaction is enabled, skip it
			if (action.subAction?.id && enabledActionsNames.includes(action.subAction.id)) {
				return false
			}

			return true
		})

		if (actionsToShow.length === 0) {
			return <span className={baseClasses}>None</span>
		}

		return (
			<span className={baseClasses}>
				{actionsToShow.map((action, index) => (
					<span key={action?.id}>
						{action?.shortName}
						{index < actionsToShow.length - 1 && ", "}
					</span>
				))}
			</span>
		)
	}

	const borderColor = `color-mix(in srgb, ${getAsVar(VSC_TITLEBAR_INACTIVE_FOREGROUND)} 20%, transparent)`
	const borderGradient = `linear-gradient(to bottom, ${borderColor} 0%, transparent 50%)`
	const bgGradient = `linear-gradient(to bottom, color-mix(in srgb, var(--vscode-sideBar-background) 96%, white) 0%, transparent 80%)`

	return (
		<div
			className="mx-3.5 select-none break-words relative"
			style={{
				borderTop: `0.5px solid ${borderColor}`,
				borderRadius: "4px 4px 0 0",
				background: bgGradient,
				...style,
			}}>
			{/* Left border gradient */}
			<div
				className="absolute left-0 pointer-events-none"
				style={{
					width: 0.5,
					top: 3,
					height: "100%",
					background: borderGradient,
				}}
			/>
			{/* Right border gradient */}
			<div
				className="absolute right-0 top-0 pointer-events-none"
				style={{
					width: 0.5,
					top: 3,
					height: "100%",
					background: borderGradient,
				}}
			/>

			<div
				aria-label={isModalVisible ? "Close auto-approve settings" : "Open auto-approve settings"}
				className="group cursor-pointer pt-3 pb-3.5 pr-2 px-3.5 flex items-center justify-between gap-0"
				onClick={() => {
					setIsModalVisible((prev) => !prev)
				}}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault()
						e.stopPropagation()
						setIsModalVisible((prev) => !prev)
					}
				}}
				ref={buttonRef}
				tabIndex={0}>
				<div className="flex flex-nowrap items-center gap-1 min-w-0 flex-1">
					<span className="whitespace-nowrap">Auto-approve:</span>
					{getEnabledActionsText()}
				</div>
				{isModalVisible ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
			</div>

			<AutoApproveModal
				ACTION_METADATA={ACTION_METADATA}
				buttonRef={buttonRef}
				isVisible={isModalVisible}
				setIsVisible={setIsModalVisible}
			/>
		</div>
	)
}

export default AutoApproveBar
