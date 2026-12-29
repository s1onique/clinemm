import { String } from "@shared/proto/cline/common"
import { PlanActMode } from "@shared/proto/cline/state"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { Settings } from "@shared/storage/state-keys"
// ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE OPERATOR'S OWN PER-TASK SCOPE
// CHOICE for THIS start request, projected onto the per-request scope the
// task-start coordinator consumes at the authoritative session-id allocation
// point. Absent/blank projects to `undefined`, so the incumbent behaviour is
// preserved exactly (UNESTABLISHED — never an engineering grant).
import { operatorTaskScopeRequest } from "@/sdk/task-work-ledger/task-applicability-intent"
import { convertProtoToApiProvider } from "@/shared/proto-conversions/models/api-configuration-conversion"
import { DEFAULT_BROWSER_SETTINGS } from "../../../shared/BrowserSettings"
import { Controller } from ".."
import { normalizeOpenaiReasoningEffort } from "../state/reasoningEffort"

/**
 * Creates a new task with the given text and optional images
 * @param controller The controller instance
 * @param request The new task request containing text and optional images, and optional task settings
 * @returns Empty response
 */
export async function newTask(controller: Controller, request: NewTaskRequest): Promise<String> {
	const convertPlanActMode = (mode: PlanActMode): string => {
		return mode === PlanActMode.PLAN ? "plan" : "act"
	}

	const filteredTaskSettings: Partial<Settings> = Object.fromEntries(
		Object.entries({
			...request.taskSettings,
			...(request.taskSettings?.autoApprovalSettings && {
				autoApprovalSettings: (() => {
					// Merge with global settings to ensure complete settings for new task
					const globalSettings = controller.stateManager.getGlobalSettingsKey("autoApprovalSettings")
					const incomingSettings = request.taskSettings.autoApprovalSettings
					return {
						...globalSettings,
						...(incomingSettings.version !== undefined && { version: incomingSettings.version }),
						...(incomingSettings.enableNotifications !== undefined && {
							enableNotifications: incomingSettings.enableNotifications,
						}),
						actions: {
							...globalSettings.actions,
							...(incomingSettings.actions
								? Object.fromEntries(Object.entries(incomingSettings.actions).filter(([_, v]) => v !== undefined))
								: {}),
						},
					}
				})(),
			}),
			...(request.taskSettings?.browserSettings && {
				browserSettings: {
					viewport: request.taskSettings.browserSettings.viewport || DEFAULT_BROWSER_SETTINGS.viewport,
					remoteBrowserHost: request.taskSettings.browserSettings.remoteBrowserHost,
					remoteBrowserEnabled: request.taskSettings.browserSettings.remoteBrowserEnabled,
					chromeExecutablePath: request.taskSettings.browserSettings.chromeExecutablePath,
					disableToolUse: request.taskSettings.browserSettings.disableToolUse,
					customArgs: request.taskSettings.browserSettings.customArgs,
				},
			}),
			...(request.taskSettings?.planModeReasoningEffort !== undefined && {
				planModeReasoningEffort: normalizeOpenaiReasoningEffort(request.taskSettings.planModeReasoningEffort),
			}),
			...(request.taskSettings?.actModeReasoningEffort !== undefined && {
				actModeReasoningEffort: normalizeOpenaiReasoningEffort(request.taskSettings.actModeReasoningEffort),
			}),
			...(request.taskSettings?.mode !== undefined && {
				mode: convertPlanActMode(request.taskSettings.mode),
			}),
			...(request.taskSettings?.planModeApiProvider !== undefined && {
				planModeApiProvider: convertProtoToApiProvider(request.taskSettings.planModeApiProvider),
			}),
			...(request.taskSettings?.actModeApiProvider !== undefined && {
				actModeApiProvider: convertProtoToApiProvider(request.taskSettings.actModeApiProvider),
			}),
		}).filter(([_, value]) => value !== undefined),
	)

	let cloudTarget: { repoUrl: string; branch?: string } | undefined
	if (request.executionTarget === "cloud") {
		const repoUrl = request.cloudRepoUrl?.trim()
		// A cloud request without a repository is incomplete; running it locally
		// instead would contradict the Cloud choice the user made.
		if (!repoUrl) {
			throw new Error("Choose a GitHub repository before starting a cloud task.")
		}
		cloudTarget = { repoUrl, branch: request.cloudBranch?.trim() || undefined }
	}
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01a): the operator's own per-task scope choice
	// travels WITH this start request into the task-start coordinator, where the
	// shared resolver consumes it at the authoritative session-id allocation
	// point, for THIS occurrence only. It is not latched between requests and it
	// grants no execution permission.
	const taskApplicability = operatorTaskScopeRequest(request.taskApplicabilityScope)
	const taskId = await controller.initTask(
		request.text,
		request.images,
		request.files,
		undefined,
		filteredTaskSettings,
		cloudTarget,
		undefined,
		taskApplicability,
	)
	return String.create({ value: taskId || "" })
}
