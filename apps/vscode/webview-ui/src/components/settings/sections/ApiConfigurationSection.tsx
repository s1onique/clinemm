import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import { CloudIcon, MonitorIcon, Sparkles } from "lucide-react"
import { useEffect, useState } from "react"
import { useClineAuth } from "@/context/ClineAuthContext"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useClinePassPromo } from "@/hooks/useClinePassPromo"
import { CloudServiceClient } from "@/services/grpc-client"
import { TargetButton } from "../../cloud/TaskTargetPanel"
import ApiOptions from "../ApiOptions"
import ClineModelPicker from "../ClineModelPicker"
import Section from "../Section"

interface ApiConfigurationSectionProps {
	renderSectionHeader?: (tabId: string) => JSX.Element | null
	initialModelTab?: "recommended" | "free"
}

const ApiConfigurationSection = ({ renderSectionHeader, initialModelTab }: ApiConfigurationSectionProps) => {
	const { cloudSessionsEnabled, cloudTaskTarget, currentCloudTask, clineMessages } = useExtensionState()
	const showCloud = !!cloudSessionsEnabled || !!currentCloudTask
	// Open on the settings for where the chat view is about to run (or is running) a task.
	const [target, setTarget] = useState<"local" | "cloud">(() =>
		currentCloudTask || (cloudSessionsEnabled && clineMessages.length === 0 && cloudTaskTarget?.target === "cloud")
			? "cloud"
			: "local",
	)
	const isCloud = showCloud && target === "cloud"

	return (
		<div>
			{renderSectionHeader?.("api-config")}
			<Section>
				{showCloud && (
					<div
						aria-label="Model settings for"
						className="inline-flex self-start rounded-lg border border-input-foreground/20 p-1 mb-1"
						role="radiogroup">
						<TargetButton
							active={!isCloud}
							icon={<MonitorIcon className="size-3" />}
							label="Local"
							onClick={() => setTarget("local")}
						/>
						<TargetButton
							active={isCloud}
							icon={<CloudIcon className="size-3" />}
							label="Cloud"
							onClick={() => setTarget("cloud")}
						/>
					</div>
				)}
				{isCloud ? <CloudModelSettings /> : <LocalModelSettings initialModelTab={initialModelTab} />}
			</Section>
		</div>
	)
}

const LocalModelSettings = ({ initialModelTab }: Pick<ApiConfigurationSectionProps, "initialModelTab">) => {
	return (
		<>
			{/*
			 * ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: the VS Code
			 * extension is Act-only. Present ONLY the active Act-side model
			 * configuration; the legacy Plan selector and the "use different
			 * models for Plan and Act" toggle are hidden. The inactive legacy
			 * Plan configuration stays in storage untouched (never copied over
			 * Act settings) for backward compatibility.
			 */}
			<ApiOptions currentMode="act" initialModelTab={initialModelTab} showModelOptions={true} />
		</>
	)
}

const CloudModelSettings = () => {
	const { nextCloudModelId, cloudModelId, currentCloudTask, clinePassSubscribed } = useExtensionState()
	const { activeOrganization } = useClineAuth()
	const { isClinePassEnabled, openSubscribePage } = useClinePassPromo()
	const includeClinePass = isClinePassEnabled && !activeOrganization
	const runningModelId = currentCloudTask ? cloudModelId : undefined

	// The user may have followed the Subscribe link and come back; re-ask for the plan.
	useEffect(() => {
		if (includeClinePass) {
			CloudServiceClient.refreshClinePassSubscription(EmptyRequest.create({})).catch((error) =>
				console.error("Failed to refresh ClinePass subscription:", error),
			)
		}
	}, [includeClinePass])

	return (
		<>
			<p className="text-xs m-0 text-(--vscode-descriptionForeground)">
				Cloud tasks run in an isolated sandbox on a Cline model. Usage-Billing models use Cline credits
				{includeClinePass ? ", ClinePass models use your subscription," : ""} and ClineFree models are free with limited
				usage. This model is separate from your local Plan and Act models.
			</p>
			{runningModelId && (
				<p className="text-xs m-0 text-(--vscode-descriptionForeground)">
					The current cloud task runs on <code>{runningModelId}</code>. A model change applies to the next cloud task.
				</p>
			)}
			<ClineModelPicker
				cloudSelection={{
					includeClinePass,
					clinePassNotice: clinePassSubscribed === false && (
						<div className="flex items-start gap-2 rounded-sm bg-[var(--vscode-textBlockQuote-background)] px-2.5 py-2 mb-1.5">
							<Sparkles className="size-3.5 shrink-0 mt-0.5 text-[var(--vscode-charts-yellow)]" />
							<div className="grow text-xs text-description">
								These models need a <span className="font-semibold text-foreground">ClinePass</span> subscription,
								a low-cost monthly plan for the latest open-weights models.{" "}
								<button
									className="cursor-pointer border-0 bg-transparent p-0 text-xs text-[var(--vscode-textLink-foreground)] underline hover:text-[var(--vscode-textLink-activeForeground,var(--vscode-textLink-foreground))]"
									onClick={openSubscribePage}
									type="button">
									Subscribe
								</button>
							</div>
						</div>
					),
					modelId: nextCloudModelId ?? "",
					onChange: (modelId) =>
						CloudServiceClient.setCloudModel(StringRequest.create({ value: modelId })).catch((error) =>
							console.error("Failed to save cloud model:", error),
						),
				}}
				currentMode="act"
			/>
		</>
	)
}

export default ApiConfigurationSection
