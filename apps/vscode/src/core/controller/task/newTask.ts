import { String } from "@shared/proto/cline/common"
import { PlanActMode } from "@shared/proto/cline/state"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { Settings } from "@shared/storage/state-keys"
import { convertProtoToApiProvider } from "@/shared/proto-conversions/models/api-configuration-conversion"
import { readOperatorTaskScopeToken } from "../../../sdk/task-work-ledger/task-applicability"
import type { TWLTaskApplicabilityRequest } from "../../../sdk/task-work-ledger/task-applicability-intent"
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
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE REAL OPERATOR-FACING TASK-APPLICABILITY
	// PRODUCER. `NewTaskRequest.taskApplicabilityScope` is the operator's own
	// per-task scope choice for THIS start request. It is read through the SAME
	// closed token vocabulary as the explicit operator environment override, so
	// the two ingress routes agree by construction.
	//
	// Only an actual per-task choice becomes a positive request: an absent/blank
	// token leaves the request EMPTY, which the shared resolver decides as
	// UNESTABLISHED (never an engineering grant). An uninterpretable token is
	// projected as an explicit `UNESTABLISHED` scope, which likewise grants
	// nothing. Neither grants any execution permission.
	const operatorTaskScope = readOperatorTaskScopeToken(request.taskApplicabilityScope)
	const taskApplicability: TWLTaskApplicabilityRequest | undefined =
		operatorTaskScope === undefined ? undefined : { operatorTaskScope }
	// ABLATION-ONLY (disposable): the genuine source-to-start producer is
	// disconnected here — the handler no longer supplies the per-request scope
	// it derived. Ordinary controls must stay green; the positive engineering
	// witness must fail.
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
