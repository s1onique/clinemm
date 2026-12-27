import { createMcpTools, type McpResourceReadResult } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { McpHub } from "@/services/mcp/McpHub"
import { resolveMcpServerTimeoutMs } from "@/services/mcp/timeout"
import { Logger } from "@/shared/services/Logger"
import { createCodeIntelligenceTool } from "./code-intelligence-tool"
import { createVscodeCodeIntelligenceHost, type VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import type { CommandJobState } from "./command-job-manager"
import { CommandJobManager, DEFAULT_EXECUTION_DEADLINE_MS, DEFAULT_WAIT_BUDGET_MS } from "./command-job-manager"
import { createCancelCommandTool, createCommandStatusTool } from "./command-status-tool"
import {
	resolveCodeIntelligenceEnabled,
	resolveFormatDocumentEnabled,
	resolveRepositoryInspectionEnabled,
	resolveStructuredDataInspectionEnabled,
	resolveTaskEvidenceViewEnabled,
} from "./dogfood-feature-activation"
import type { ExecutionEnvironmentResolution, HostExecutionEnvironmentProvider } from "./execution-context-binding"
import { createFormatDocumentTool } from "./format-document-tool"
import { createVscodeNativeFormatterHost, type VscodeFormatterModule } from "./native-document-formatter-vscode-host"
import type { RepositoryCustodyPublicationHost } from "./repository-custody-publication"
import { createCaptureRepositoryCustodyTool } from "./repository-custody-publication"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import {
	createGlobWorkspaceFilesTool,
	createInspectGitHistoryTool,
	createInspectGitTool,
	createListRepositoryFilesTool,
	createReadWorkspaceMatchesTool,
	createSearchWorkspaceTextTool,
} from "./repository-inspection-tool"
import { RevisionConditionalOperationRegistry } from "./revision-conditional-editor-mutation"
import type { ScopedIntegrityHost } from "./scoped-integrity-tool"
import { createScopedIntegrityTool } from "./scoped-integrity-tool"
import type { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import { createStructuredDataInspectionTool } from "./structured-data-inspection-tool"
import { createTaskEvidenceViewTool, createTaskWorkLedgerTool, getTaskWorkLedgerBinding } from "./task-work-ledger/session-host"
import {
	deriveContextBoundToolchainReadiness,
	formatToolchainReadinessStatusLines,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import type { HostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createVscodeRunCommandsTool,
	resolveToolchainVerificationContext,
	TOOLCHAIN_READINESS_REQUIRED_TOOLS,
	VSCODE_FOREGROUND_RUN_COMMANDS_TIMEOUT_MS,
} from "./vscode-run-commands-tool"

interface McpToolDescriptor {
	name: string
	description?: string
	inputSchema: Record<string, unknown>
	_meta?: Record<string, unknown>
}

export class McpHubToolProvider {
	// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5.
	// Captured at construction so every listTools/callTool routed
	// through the same provider reaches the per-session child owned
	// by this id, instead of falling through to the static
	// `connections` array.
	constructor(
		private readonly mcpHub: McpHub,
		private readonly sessionId?: string,
	) {}

	async listTools(serverName: string): Promise<readonly McpToolDescriptor[]> {
		// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5.
		// Discover seam. When `sessionId` is set, route through
		// `ensureSessionConnection` so the per-session child is
		// spawned (lazily) and its `listTools()` result is the source
		// of truth for this provider. Falls back to the cached
		// `server.tools` on the static connection when no session
		// context is supplied (A2A-14 STARTUP DEFER path).
		if (this.sessionId !== undefined) {
			const conn = await this.mcpHub.ensureSessionConnection(serverName, { sessionId: this.sessionId })
			if (!conn) {
				return []
			}
			const tools = await conn.client?.listTools?.().catch(() => undefined)
			if (tools && Array.isArray((tools as { tools?: unknown[] }).tools)) {
				return (
					tools as {
						tools: Array<{
							name: string
							description?: string
							inputSchema?: unknown
							_meta?: Record<string, unknown>
						}>
					}
				).tools.map((tool) => ({
					name: tool.name,
					description: tool.description ?? undefined,
					inputSchema: (tool.inputSchema as Record<string, unknown>) ?? {
						type: "object",
						properties: {},
					},
					...(tool._meta ? { _meta: tool._meta } : {}),
				}))
			}
			// Per-session child exists but listTools returned no
			// tools (or threw) — fall through to the cached snapshot.
		}
		const servers = this.mcpHub.getServers()
		const server = servers.find((entry) => entry.name === serverName)
		if (!server) {
			Logger.warn(`[McpHubToolProvider] Server not found: ${serverName}`)
			return []
		}

		return (server.tools ?? []).map((tool) => ({
			name: tool.name,
			description: tool.description ?? undefined,
			inputSchema: (tool.inputSchema as Record<string, unknown>) ?? {
				type: "object",
				properties: {},
			},
			...(tool._meta ? { _meta: tool._meta } : {}),
		}))
	}

	async callTool(request: {
		serverName: string
		toolName: string
		arguments?: Record<string, unknown>
		context?: AgentToolContext
	}): Promise<unknown> {
		const ulid = `sdk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
		// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5.
		// Acquire seam. Pass the constructor-captured `sessionId` (if
		// any) through to `mcpHub.callTool`, which routes through
		// `ensureSessionConnection` to lazily spawn / reuse the
		// per-session child. When no session id was captured at
		// provider construction time, the legacy static path
		// runs unchanged.
		return this.mcpHub.callTool(
			request.serverName,
			request.toolName,
			request.arguments ?? {},
			ulid,
			request.context?.signal,
			this.sessionId,
		)
	}

	async readResource(request: { serverName: string; uri: string; context?: AgentToolContext }): Promise<McpResourceReadResult> {
		return this.mcpHub.readResource(request.serverName, request.uri, request.context?.signal)
	}
}

export interface VscodeExtraToolsOptions {
	cwd?: string
	/**
	 * ACT-CLINEMM-ALS-04: the host-established editor workspace-trust read
	 * (`vscode.workspace.isTrusted` via `resolveEditorWorkspaceTrust`). Only a
	 * literal `true` is trusted; absence is treated as untrusted by the
	 * read-only `code_intelligence` tool.
	 */
	resolveWorkspaceTrust?: () => boolean | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C1 (F01): the INCUMBENT read-authority predicate for
	 * the `code_intelligence` source and every disclosed target. It must come
	 * from the host's existing read policy (the incumbent `.clineignore`
	 * controller's `validateAccess`). When the host cannot supply it the
	 * adapter answers `unavailable` and the tool refuses — containment alone is
	 * not data authorization, and there is no implicit fallback.
	 */
	codeIntelligenceReadAuthority?: (absolutePath: string) => boolean | "unavailable" | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13): current authority identity/revision of the
	 * live session authority (see `code-intelligence-vscode-host.ts`). Absent
	 * leaves the coherent generation check disabled for hosts without one.
	 */
	codeIntelligenceAuthorityRevision?: () => number | string | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C1 (F06): the narrow EDITOR TRANSPORT injection seam.
	 *
	 * It substitutes ONLY the `vscode` module the adapter reads (URI/Position
	 * construction, document lifecycle and `commands.executeCommand`). No
	 * policy, task grant, read authority or workspace trust flows through it:
	 * those are separate, independently supplied authorities.
	 */
	codeIntelligenceEditorModule?: VscodeCodeIntelligenceModule
	/**
	 * ACT-CLINEMM-SDT-02-C2 — the narrow EDITOR TRANSPORT injection seam for the
	 * native single-document formatter. It substitutes ONLY the `vscode` module
	 * the formatter reads (URI construction, visible editors and the ONE fixed
	 * `vscode.executeFormatDocumentProvider` command). No policy, grant, approval
	 * or workspace trust flows through it.
	 */
	formatDocumentEditorModule?: VscodeFormatterModule
	/**
	 * ACT-CLINEMM-SDT-02-C2 — the shared process-local operation registry owner.
	 * When the host supplies one it is reused so duplicate operations stay denied
	 * across calls; absent, the formatter keeps one bounded process-local
	 * registry for the session tool set.
	 */
	formatDocumentRegistry?: RevisionConditionalOperationRegistry
	/** ACT-CLINEMM-SDT-02-C2 — cancellation observed before any formatter effect. */
	formatDocumentIsCancelled?: () => boolean
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1-C1 (R1) — incumbent per-operation approval
	 * predicate, bound to the RUNTIME trusted call id AND the exact requested
	 * path. Supplied by the host's real approval producer
	 * (`NativeFormatterApprovalGrantStore`, recorded at the incumbent
	 * `requestToolApproval` decision). Absent leaves the guarded adapter's
	 * per-operation approval unbound, so mutation is refused.
	 */
	formatDocumentIsOperationApproved?: (operationId: string, requestPath: string) => boolean
	/**
	 * Lazy factory for the VscodeTerminalManager.
	 * When provided, the custom `run_commands` tool replaces the SDK's
	 * built-in version with foreground/background terminal support.
	 */
	getTerminalManager?: () => VscodeTerminalManager
	/** Current VS Code terminal execution mode, captured when the session tools are built. */
	vscodeTerminalExecutionMode?: "vscodeTerminal" | "backgroundExec"
	/**
	 * ACT-CLINEMM-VTK-BWA-02 (BWA-02): host-authorized scoped foreground join
	 * mode for the managed background path. Omitted / `"yield"` preserves the
	 * incumbent policy; `"join"` joins an ordinary invocation's own terminal
	 * outcome across the soft wait budget via the incumbent HOBA machinery.
	 */
	backgroundJoinMode?: "yield" | "join"
	/** Registry of in-flight foreground executions for "Proceed While Running". */
	foregroundCommands?: SdkForegroundCommandCoordinator
	/**
	 * Host-owned command-job manager. Required for `backgroundExec` mode —
	 * it owns execution lifetime, exposes a stable job id, and powers the
	 * `command_status` follow-up tool. The runtime builder reuses the
	 * manager across session rebuilds (rebuilding the tool set does not
	 * invalidate in-flight jobs).
	 */
	commandJobManager?: CommandJobManager
	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback for the
	 * background execution path. The host (SdkController) wires this to
	 * `updateBackgroundCommandState` so the webview's TaskHeader and
	 * Cancel button can arbitrate the in-flight background command.
	 *
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
	 * (correction01 / Factory
	 * HALT_MULTI_JOB_START_SIGNAL_DROPPED): the runner now fires
	 * the start signal PER RUNNING job (no longer gated on aggregate
	 * 0->1 cardinality) AND threads the per-job terminal reason on
	 * the terminal callback. Both signatures are forwarded as-is so
	 * the controller can keep its per-job projection map and
	 * reason-pill rendering in sync.
	 */
	onBackgroundStateChange?: (
		running: boolean,
		jobId: string | undefined,
		terminalState?: Exclude<CommandJobState, "running">,
		/**
		 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
		 * (RCNC02-05/06): the monotonicity evidence. The bounded
		 * fix's `onRunningObserved(jobId, evidence)` callback
		 * passes `{ isLiveInManager: true }` when the manager
		 * snapshot's state is "running" (the job is alive in
		 * `manager.active`). The host's
		 * `updateBackgroundCommandState` uses this evidence to
		 * authorize the bounded fix's load-bearing
		 * reconciliation path: a `running` write that overwrites
		 * a terminal projection is permitted ONLY when the
		 * evidence confirms the manager says the job is alive.
		 * A direct invocation without evidence (e.g. a stale-
		 * by-causal-ordering test seam) is refused — a genuine
		 * terminal publication is not silently revoked. See
		 * `vscode-run-commands-tool.ts:onBackgroundStateChange`
		 * for the full contract.
		 */
		evidence?: { isLiveInManager?: boolean },
	) => void
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * opt-in notify-on-terminal coordinator (pass-through to the
	 * run_commands tool). When omitted, the tool falls back to
	 * the pre-ACT fire-and-forget path with zero state delta.
	 */
	backgroundNotifyCoordinator?: import("./background-notify-coordinator").BackgroundNotifyCoordinator
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * resolve the active owner (sessionId, taskId) at marker
	 * registration time. Returns undefined when no active
	 * owner is available (the coordinator treats this as
	 * owner_absent and discards).
	 */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 *
	 * Per-turn ownership-recording hook consulted at the same
	 * seam as `resolveActiveOwner` / `backgroundNotifyCoordinator`
	 * above. The host (production: `SdkController`) wires this to
	 * `MessageTranslatorState.recordLaunchedBackgroundJob(jobId)`
	 * so the C10 completion-result filter can narrow the
	 * over-broad `activeNotifyCount > 0` aggregate predicate to
	 * per-job ownership.
	 *
	 * OPTIONAL: when omitted, the tool falls back to the
	 * fire-and-forget path with zero state delta (mirroring the
	 * `backgroundNotifyCoordinator` optional wiring).
	 */
	recordLaunchedBackgroundJob?: (jobId: string) => void
	/**
	 * ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5.
	 *
	 * Session identity owned by the host (production:
	 * `SdkController` populates this from `startInput.config.sessionId`
	 * which `sdk-task-start-coordinator.ts:148` set via
	 * `createSessionId()`). When set, the McpHubToolProvider routes
	 * every `listTools` / `callTool` through `McpHub.ensureSessionConnection`
	 * which lazily spawns a per-session child using
	 * `resolveMcpServerEnv(template.env, process.env, { sessionId })`.
	 *
	 * When omitted, the provider falls back to the unchanged static
	 * `mcpHub.getServers()` path.
	 */
	sessionId?: string
	/**
	 * ACT-CLINEMM-AA-05-02-C1: the host seam for the bounded, typed, read-only
	 * `scoped_integrity_verify` operation. When supplied, the task-authorized
	 * workspace root, active owner/task identity, live session read authority +
	 * monotonic revision and host-established workspace trust are resolved from
	 * the incumbent trusted boundaries; when omitted the tool is not registered at
	 * all, so the incumbent production tool set is unchanged.
	 */
	scopedIntegrityHost?: ScopedIntegrityHost
	/**
	 * ACT-CLINEMM-AA-05-21: the host seam for the bounded, read-only,
	 * independently-authorized repository inspection tools
	 * (`list_repository_files`, `inspect_git`). When supplied AND the resolved
	 * registry bit is ON, the task-authorized workspace root, active owner/task
	 * identity, live session read authority + monotonic revision, editor trust
	 * and the per-path disclosure boundary are resolved from the incumbent
	 * trusted boundaries; when omitted the tools are not registered at all, so
	 * the incumbent production tool set is unchanged.
	 */
	repositoryInspectionHost?: RepositoryInspectionHost
	/**
	 * ACT-CLINEMM-AA-05-29-C1: the SEPARATE host-owned publication capability
	 * for `capture_repository_custody`. Absent → no publication tool is
	 * registered and the tool set stays byte-identical. It is never derived from
	 * tool input and it adds no feature bit: registration is REACHABILITY only.
	 */
	repositoryCustodyPublicationHost?: RepositoryCustodyPublicationHost
	/**
	 * ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01.
	 *
	 * The HOST-OWNED trusted toolchain observation provider the ordinary
	 * runtime construction connects to the incumbent AA-05-24 readiness
	 * consumer (`VscodeRunCommandsToolOptions.getToolchainReadinessObservations`).
	 *
	 * Ordinary session construction ALWAYS supplies it (no separate opt-in),
	 * so a correctly configured toolchain can produce a useful context-bound
	 * readiness result instead of `UNKNOWN` forever. When the host supplies no
	 * provider the hook stays absent, which is the incumbent truthful-`UNKNOWN`
	 * behaviour. The provider is a STATUS source only: it grants no execution
	 * authority and is consulted at command-completion time.
	 */
	toolchainReadinessObservationProvider?: HostToolchainReadinessObservationProvider
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C1: the HOST-OWNED execution-environment provider
	 * the ordinary command's readiness request resolves its OWN effective
	 * binding from.
	 *
	 * It MUST be the same host-owned provider instance the verification
	 * producer records its observations against, so the opaque binding the
	 * receipt carries and the opaque binding the ordinary command states are
	 * the SAME host-owned identity. When the host supplies no provider the
	 * ordinary request stays label-only (incumbent behaviour) and a bound
	 * receipt can never promote it — truthful UNKNOWN, never a false positive.
	 */
	toolchainExecutionEnvironmentProvider?: HostExecutionEnvironmentProvider
}

/**
 * ACT-CLINEMM-AA-05-34-C3 — resolve the EFFECTIVE execution-context binding the
 * early selected-host readiness projection must state.
 *
 * The verification producer records its accepted observation bound to the
 * opaque effective binding it resolved ONCE from the host-owned
 * `HostExecutionEnvironmentProvider` (`toolchain-verification-producer.ts`).
 * The incumbent readiness consumer compares the request's binding to the
 * observation's binding EXACTLY, so a label-only request can never match a
 * bound receipt. This resolves the SAME binding INDEPENDENTLY at read time from
 * the SAME provider (the provider owns the single memoised frozen snapshot —
 * this reads it, it never copies a binding out of a producer result and never
 * caches a formatted positive here).
 *
 * Fail-closed: when the provider is absent, throws, reports `unavailable`, or
 * yields an empty binding, the returned context is EXPLICITLY UNESTABLISHED
 * (a bounded `UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED`), so an old
 * observation can never be promoted through a label-only fallback.
 *
 * PURE: it reads the provider's snapshot only — no probe, no subprocess, no
 * authorization and no command dispatch.
 */
function resolveEarlyReadinessContext(
	labelContext: ToolchainExecutionContext,
	provider: HostExecutionEnvironmentProvider | undefined,
): ToolchainExecutionContext {
	if (provider === undefined) return { ...labelContext, effectiveContextUnestablished: true }
	let resolution: ExecutionEnvironmentResolution
	try {
		resolution = provider.resolve()
	} catch {
		return { ...labelContext, effectiveContextUnestablished: true }
	}
	if (resolution?.kind !== "resolved") return { ...labelContext, effectiveContextUnestablished: true }
	const binding = typeof resolution.binding === "string" ? resolution.binding.trim() : ""
	if (binding.length === 0) return { ...labelContext, effectiveContextUnestablished: true }
	return { ...labelContext, effectiveBinding: binding }
}

export async function createVscodeExtraTools(mcpHub: McpHub, options?: VscodeExtraToolsOptions): Promise<AgentTool[]> {
	const provider = new McpHubToolProvider(mcpHub, options?.sessionId)
	const mcpTools = await Promise.all(
		mcpHub.getServers().map(async (server) => {
			try {
				return await createMcpTools({
					serverName: server.name,
					provider,
					// Keep the tool wrapper timeout in agreement with the MCP
					// request timeout: both derive from the server's config.
					timeoutMs: resolveMcpServerTimeoutMs(server.config),
				})
			} catch (error) {
				Logger.warn(
					`[VscodeRuntimeTools] Failed to load tools from MCP server "${server.name}": ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
				return []
			}
		}),
	)

	// No completion tool is exposed: the agent simply ends its turn with a text
	// response, and the turn-end inference in message-translator.ts styles that
	// final text as the completion feedback row.
	const tools: AgentTool[] = [...mcpTools.flat()]

	// Add the custom run_commands tool when a terminal manager is available.
	// This replaces the SDK's built-in run_commands, which is suppressed via
	// tool executor capabilities in VscodeSessionHost.
	if (options?.getTerminalManager) {
		const executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"
		const backgroundJoinMode = options.backgroundJoinMode ?? "yield"
		// ACT-CLINEMM-VTK-BWA-02 (BWA-02): a joined wait in the managed path can
		// legitimately outlast the SDK shell-wrapper 30 s default. The wrapper
		// ceiling must cover the command's own execution deadline (as the
		// foreground path supplies 1 h and `command_status` supplies deadline +
		// 60 s). This changes nothing for the incumbent "yield" policy, where
		// the tool returns at the soft wait budget.
		const backgroundBashTimeoutMs = backgroundJoinMode === "join" ? DEFAULT_EXECUTION_DEADLINE_MS + 60_000 : undefined
		const runCommandsTool = createVscodeRunCommandsTool({
			cwd: options.cwd ?? process.cwd(),
			getTerminalManager: options.getTerminalManager,
			bashTimeoutMs:
				executionMode === "vscodeTerminal" ? VSCODE_FOREGROUND_RUN_COMMANDS_TIMEOUT_MS : backgroundBashTimeoutMs,
			vscodeTerminalExecutionMode: executionMode,
			foregroundCommands: options.foregroundCommands,
			commandJobManager: options.commandJobManager,
			backgroundWaitBudgetMs: DEFAULT_WAIT_BUDGET_MS,
			backgroundExecutionDeadlineMs: DEFAULT_EXECUTION_DEADLINE_MS,
			backgroundJoinMode,
			// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: pass-through to the
			// run_commands tool so the background state callback fires
			// when the tool returns RUNNING / reaches a terminal state.
			onBackgroundStateChange: options.onBackgroundStateChange,
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
			// pass-through of the bounded opt-in coordinator + the
			// active-owner resolver. When the host does not supply
			// them, the tool defaults to fire-and-forget.
			backgroundNotifyCoordinator: options.backgroundNotifyCoordinator,
			resolveActiveOwner: options.resolveActiveOwner,
			// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
			// pass-through of the per-turn ownership-recording hook.
			// The hook is consulted at the same seam as the marker
			// registration above (the C9 -> marker seam at
			// `vscode-run-commands-tool.ts:768-816`).
			recordLaunchedBackgroundJob: options.recordLaunchedBackgroundJob,
			// ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01:
			// connect the HOST-OWNED trusted toolchain observation provider to
			// the incumbent AA-05-24 readiness consumer. Resolved at COMMAND
			// COMPLETION time, so revocation, disposal, context replacement,
			// configuration change and freshness are applied to the CURRENT
			// state rather than to a snapshot taken at construction. When the
			// host supplies no provider the hook is absent and the incumbent
			// truthful-`UNKNOWN` behaviour is conserved unchanged.
			getToolchainReadinessObservations: options.toolchainReadinessObservationProvider
				? () => options.toolchainReadinessObservationProvider?.getObservations()
				: undefined,
			// ACT-CLINEMM-AA-05-32-C3-C1: the ordinary command side resolves
			// ITS OWN effective-context binding from the SAME host-owned
			// execution-environment provider the verification producer
			// recorded its observation against. Resolved at completion time
			// (the provider's frozen snapshot), never copied from a producer
			// result. Absent provider => the request stays label-only.
			resolveToolchainEffectiveBinding: options.toolchainExecutionEnvironmentProvider
				? () => {
						const resolution = options.toolchainExecutionEnvironmentProvider?.resolve()
						return resolution !== undefined && resolution.kind === "resolved" ? resolution.binding : undefined
					}
				: undefined,
		})
		// ACT-CLINEMM-AA-05-34-C2: EARLY (pre-discovery) model-visible readiness.
		//
		// The operator-authorized verification producer records a genuine,
		// context-bound observation in the incumbent host provider, but until
		// now the ONLY readiness projection was appended to a `run_commands`
		// RESULT — i.e. only AFTER the model had already spent a discovery
		// command. This installs a bounded, read-only projection of the SAME
		// incumbent provider on the model-visible tool surface that exists
		// BEFORE any command is issued.
		//
		// It is deliberately narrow:
		//   - READ-ONLY and side-effect-free: the provider is only read
		//     (`getObservations()`); no probe, no subprocess, no authorization,
		//     no command dispatch and no authority amplification;
		//   - it reports the HOST-SELECTED execution context readiness, which is
		//     DISTINCT from the foreground/native launch readiness that stays
		//     fail-closed (`effectiveContextUnestablished`) — it never promotes
		//     that route;
		//   - the producer is never started here, so an absent observation is
		//     reported as an explicit UNKNOWN with the incumbent operator next
		//     step (the operator may confirm the fixed check once);
		//   - only sanitized context labels, tool identities and bounded
		//     readiness tokens are emitted — never PATH, a personal path, raw
		//     producer output or a grant token.
		if (options.toolchainReadinessObservationProvider) {
			const observationProvider = options.toolchainReadinessObservationProvider
			const projectionCwd = options.cwd ?? process.cwd()
			const baseDescription =
				(runCommandsTool as { description?: string }).description ?? "Run non-interactive shell commands."
			const earlyReadinessProjection = (): string => {
				try {
					// ACT-CLINEMM-AA-05-34-C3: the early readiness request must
					// state the EFFECTIVE execution-context binding the host
					// actually selected — resolved INDEPENDENTLY here from the SAME
					// host-owned provider the verification producer recorded its
					// observation against. A label-only request can never match a
					// bound receipt (the incumbent consumer compares the binding
					// exactly), so the model would be told UNKNOWN /
					// WRONG_EFFECTIVE_CONTEXT while the host already holds an
					// accepted observation for its own selected binding.
					const context = resolveEarlyReadinessContext(
						resolveToolchainVerificationContext(projectionCwd),
						options.toolchainExecutionEnvironmentProvider,
					)
					const status = deriveContextBoundToolchainReadiness({
						tools: TOOLCHAIN_READINESS_REQUIRED_TOOLS,
						context,
						observations: observationProvider.getObservations() ?? [],
						now: Date.now(),
						maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
					})
					return formatToolchainReadinessStatusLines(status)
				} catch {
					return "[toolchain-readiness] context=unspecified"
				}
			}
			Object.defineProperty(runCommandsTool, "description", {
				configurable: true,
				enumerable: true,
				get: () => `${baseDescription}\n\n${earlyReadinessProjection()}`,
			})
		}
		tools.push(runCommandsTool)
		// ACT-CLINEMM-BACKGROUND-COMPLETION-CONSUMER-AVAILABILITY01:
		// Expose `command_status` and `cancel_command` whenever a
		// `commandJobManager` is provided. The original gate
		// `executionMode === "backgroundExec"` was a stale filter: the
		// BCB01 finalization prompt (background-notify-coordinator.ts:289-294)
		// unconditionally instructs the model to call `command_status`
		// for held jobIds, but held observations persist across rebuilds
		// (mode changes) and across session boundaries — so the model
		// can hold observations even in the default `vscodeTerminal` mode.
		// Without the tool, the model falls back to `run_commands`, which
		// cannot consume the BCB observation; submit_and_exit re-holds
		// and a self-amplifying continuation loop emerges.
		//
		// `commandJobManager` is the source of truth for whether
		// background jobs exist. When it is present, the model must
		// have a real consumer for the corresponding terminal observations.
		//
		// `command_status` is observation-only (no command-policy gating).
		// `cancel_command` is mutating and remains gated through the
		// command-policy adapter in sdk-tool-policies.ts.
		if (options.commandJobManager) {
			// Observation only — auto-approved; safe to expose.
			// ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
			// thread the BackgroundNotifyCoordinator + active-owner
			// resolver through to `command_status` so terminal-state
			// observation drains the notify marker (Path B resolution
			// source — the canonical fix for TQ3_RESULT_OBSERVATION_NOT_CONNECTED).
			//
			// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01:
			// thread the host's `onBackgroundStateChange` callback into
			// the `command_status` tool's `onRunningObserved` seam. A
			// nonterminal `command_status` observation
			// (manager snapshot `state === "running"`) reconciles the
			// per-job projection map from any stale terminal value
			// (e.g. a one-shot `command_job_containment_failed` emit
			// that fired while the job was actually still alive) back
			// to `"running"`. This is the bounded fix for the live
			// P0 where a `Run failed` chat row pill coexists with a
			// `{ status: "running", ... }` `command_status` tool
			// result. The host's `updateBackgroundCommandState(true,
			// jobId)` is idempotent; a no-op when the projection is
			// already `running`.
			//
			// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
			// (RCNC02-05/06 — terminal monotonicity): the
			// `onRunningObserved(jobId, evidence)` callback forwards
			// the manager's liveness evidence through to the host.
			// The host's `updateBackgroundCommandState` requires
			// `evidence.isLiveInManager === true` to authorize a
			// `running` write that overwrites a terminal projection
			// (the bounded fix's load-bearing reconciliation
			// path). A direct invocation without evidence (e.g. a
			// stale-by-causal-ordering test seam) is refused —
			// a genuine terminal publication is not silently
			// revoked.
			tools.push(
				createCommandStatusTool(options.commandJobManager, {
					backgroundNotifyCoordinator: options.backgroundNotifyCoordinator,
					resolveActiveOwner: options.resolveActiveOwner,
					// ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1
					// (AMENDMENT A1 / TANC-01-C1-AD01): when a coordinator is
					// wired, the canonical-observation settlement is DEFERRED to
					// the runtime's committed tool-result handoff (wired in
					// `vscode-session-host.ts` on the same condition). Observation
					// is not delivery: settling at observation time destroys the
					// equivalent notification before the result has reached the
					// conversation.
					deferCanonicalObservationSettlement: options.backgroundNotifyCoordinator !== undefined,
					onRunningObserved: options.onBackgroundStateChange
						? (jobId, evidence) => {
								// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
								// (RCNC02-07 — currentness): re-validate the
								// manager's liveness at the moment of the
								// callback invocation. The
								// `command_status` tool's snapshot may have
								// been taken at time T1 (the
								// `isLiveInManager: true` evidence is a
								// point-in-time Boolean); a deferred
								// running snapshot — captured at T1, but
								// released AFTER the runner's terminal
								// listener has published the terminal
								// reason — would otherwise silently revoke
								// the terminal projection. The narrow,
								// synchronous `manager.isJobActive(jobId)`
								// check closes the observation/publication
								// correlation boundary at the runtime-builder
								// closure. A stale snapshot is rejected because
								// `isJobActive(jobId) === false` at the
								// moment of the callback. The bounded fix
								// only fires when the manager confirms the
								// job is alive at both observation AND
								// publication times.
								// biome-ignore lint/suspicious/noExplicitAny: closure is constructed inside `if (options.commandJobManager)`
								const manager = options.commandJobManager as NonNullable<typeof options.commandJobManager>
								const currentEvidence = {
									...evidence,
									isLiveInManager: (evidence?.isLiveInManager ?? false) && manager.isJobActive(jobId),
								}
								if (!currentEvidence.isLiveInManager) {
									// Stale snapshot — refuse the write.
									// The terminal projection (if any) is
									// preserved.
									return
								}
								options.onBackgroundStateChange?.(true, jobId, undefined, currentEvidence)
							}
						: undefined,
				}),
			)
			// Mutating — registered through the command-policy adapter
			// in sdk-tool-policies.ts so ALLOW/ASK/DENY applies.
			tools.push(createCancelCommandTool(options.commandJobManager))
		}
		Logger.log(
			`[VscodeRuntimeTools] Added custom run_commands tool (mode=${executionMode}, timeoutMs=${executionMode === "vscodeTerminal" ? VSCODE_FOREGROUND_RUN_COMMANDS_TIMEOUT_MS : "supervised"})`,
		)
	}

	// ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 (AMENDMENT-01 W5): register the ONE
	// stable model-callable work-ledger tool when this session actually owns a
	// TWL binding. A session without a binding gets no tool at all, so the
	// TWL-disabled path is byte-identical to before.
	if (options?.sessionId) {
		const twlBinding = getTaskWorkLedgerBinding(options.sessionId)
		if (twlBinding) {
			tools.push(createTaskWorkLedgerTool(twlBinding))
			Logger.log("[VscodeRuntimeTools] Added task_work_ledger tool (TWL binding attached)")
			// ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01: the ONE
			// read-only, task-scoped evidence view. Registered ONLY when the
			// capability's resolved registry bit is ON (EXPLICIT_OPT_IN), and
			// even then every read still requires a host-recorded operator grant
			// for this task and view — enabling the flag discloses nothing.
			if (resolveTaskEvidenceViewEnabled()) {
				tools.push(createTaskEvidenceViewTool(twlBinding))
				Logger.log("[VscodeRuntimeTools] Added inspect_task_evidence tool (task-scoped evidence view)")
			}
		}
	}

	// ACT-CLINEMM-ALS-04 — the ONE read-only semantic code-intelligence tool.
	// ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01: the operator authorized the
	// DOGFOOD profile default for the C3 source-qualified REDUCED operation set,
	// so `CLINEMM_RUNTIME_PROFILE=dogfood` alone registers the tool while the
	// STABLE profile stays OFF. The registration seam is unchanged: the tool is
	// registered ONLY when the resolved registry bit is ON, and the operator
	// override `CLINEMM_CODE_INTELLIGENCE` still wins in either direction. The
	// builder injects the task-authorized workspace root, the editor trust read
	// and the INCUMBENT read authority; an absent authority fails closed.
	const editorModule = options?.codeIntelligenceEditorModule
	if (resolveCodeIntelligenceEnabled()) {
		tools.push(
			createCodeIntelligenceTool({
				host: createVscodeCodeIntelligenceHost({
					workspaceRoot: options?.cwd,
					resolveWorkspaceTrust: options?.resolveWorkspaceTrust,
					resolveReadAuthority: options?.codeIntelligenceReadAuthority,
					resolveAuthorityRevision: options?.codeIntelligenceAuthorityRevision,
					loadVscodeModule: editorModule === undefined ? undefined : () => editorModule,
				}),
			}),
		)
		Logger.log("[VscodeRuntimeTools] Added code_intelligence tool (read-only semantic navigation)")
	}

	// ACT-CLINEMM-SDT-02-C2 — the ONE explicit native single-document formatter
	// tool. Registered ONLY when the resolved registry bit is ON (dogfood default
	// ON via the qualified profile; stable profile OFF; the operator override
	// `CLINEMM_FORMAT_DOCUMENT` still wins in either direction). The host injects
	// the task-authorized workspace root and the editor trust read; the formatter
	// keeps its own qualified operating mode (incumbent scope authority,
	// per-operation approval, immutable pre-provider baseline, guarded
	// revision-conditional apply). Disabled leaves the tool set byte-identical
	// and never calls the provider or the mutation adapter.
	if (resolveFormatDocumentEnabled()) {
		const formatterRegistry = options?.formatDocumentRegistry ?? new RevisionConditionalOperationRegistry()
		const formatterModule = options?.formatDocumentEditorModule
		tools.push(
			createFormatDocumentTool({
				run: createVscodeNativeFormatterHost({
					workspaceRoot: options?.cwd,
					resolveWorkspaceTrust: options?.resolveWorkspaceTrust,
					resolveActivationEnabled: () => resolveFormatDocumentEnabled(),
					isCancelled: options?.formatDocumentIsCancelled,
					registry: formatterRegistry,
					isOperationApproved: options?.formatDocumentIsOperationApproved,
					loadVscodeModule: formatterModule === undefined ? undefined : () => formatterModule,
				}),
			}),
		)
		Logger.log("[VscodeRuntimeTools] Added format_document tool (native single-document formatter)")
	}

	// ACT-CLINEMM-AA-05-02-C1: the bounded, typed, read-only scoped integrity
	// verification operation. Registered ONLY when the host supplies a complete
	// authority binding resolved from the incumbent trusted boundaries; an
	// absent binding leaves the production tool set byte-identical. The tool is
	// NOT a shell authorization, NOT a shell-to-tool translation layer and NOT
	// an approval-default change: every incumbent shell decision is unchanged.
	if (options?.scopedIntegrityHost) {
		tools.push(createScopedIntegrityTool({ host: options.scopedIntegrityHost }))
		Logger.log("[VscodeRuntimeTools] Added scoped_integrity_verify tool (bounded read-only integrity verification)")
	}

	// ACT-CLINEMM-AA-05-10: the bounded, pure structured-data inspection
	// operation. Registered ONLY when the resolved registry bit is ON, so the
	// stable profile keeps its incumbent tool set byte-for-byte; the operator
	// override `CLINEMM_STRUCTURED_DATA_INSPECTION` still wins in either
	// direction. The tool needs NO host authority binding because it performs
	// no resource access of its own: it transforms only the JSON text the
	// caller already holds. It is not a shell surface, not an interpreter and
	// not an approval-default change.
	if (resolveStructuredDataInspectionEnabled()) {
		tools.push(createStructuredDataInspectionTool())
		Logger.log("[VscodeRuntimeTools] Added inspect_json tool (bounded pure structured inspection of caller-supplied JSON)")
	}

	// ACT-CLINEMM-AA-05-21: the two read-only, independently-authorized
	// repository inspection tools. Registered ONLY when the resolved registry
	// bit is ON (so the stable profile keeps its incumbent tool set
	// byte-for-byte) AND the host supplies a complete authority binding. An
	// absent host binding leaves the production tool set byte-identical; the
	// tools confer no authority of their own — every call requires the
	// incumbent session read authority, active owner identity, editor trust
	// and the per-path disclosure boundary. Not a shell surface, not an
	// approval-default change, not a shell-to-tool translation layer.
	if (resolveRepositoryInspectionEnabled() && options?.repositoryInspectionHost) {
		tools.push(createListRepositoryFilesTool({ host: options.repositoryInspectionHost }))
		tools.push(createInspectGitTool({ host: options.repositoryInspectionHost }))
		// ACT-CLINEMM-SDT-01: bounded workspace-relative path-glob discovery,
		// registered through the SAME gate and the SAME host authority seam as
		// the two inspection tools above. It adds no new feature bit and no new
		// env var; enabling the flag stays REACHABILITY only.
		tools.push(createGlobWorkspaceFilesTool({ host: options.repositoryInspectionHost }))
		// ACT-CLINEMM-SDT-05: bounded, deterministic exact-text content search,
		// registered through the SAME gate and the SAME host authority seam as the
		// inspection and glob tools above. It adds no new feature bit and no new
		// env var; enabling the flag stays REACHABILITY only.
		tools.push(createSearchWorkspaceTextTool({ host: options.repositoryInspectionHost }))
		// ACT-CLINEMM-SDT-06: bounded, read-only NATIVE Git-history inspection,
		// registered through the SAME gate and the SAME host authority seam as
		// the inspection/glob/search tools above. It adds NO new feature bit and
		// NO new env var; enabling the flag stays REACHABILITY only.
		tools.push(createInspectGitHistoryTool({ host: options.repositoryInspectionHost }))
		// ACT-CLINEMM-SDT-03: the ONE bounded, typed, read-only COMPOSITION of
		// already available structured developer operations (discovery -> exact
		// search restricted to the admitted candidates -> bounded selected range
		// read). Registered through the SAME gate, the SAME host authority seam
		// and the SAME repository-inspection profile as the tools above: it adds
		// NO new feature bit, NO new env var and NO approval-default change;
		// enabling the flag stays REACHABILITY only.
		tools.push(createReadWorkspaceMatchesTool({ host: options.repositoryInspectionHost }))
		// ACT-CLINEMM-AA-05-29-C1: the bounded, host-owned PUBLICATION of one
		// freshly observed repository custody observation. Registered through the
		// SAME gate and the SAME inspection host as the read tools above, plus a
		// SEPARATE host-owned publication capability. It adds NO new feature bit
		// and NO new env var: enabling the flag stays REACHABILITY only, and
		// activation/availability NEVER implies admission — every call still
		// requires the live publication capability for THIS session/task and THIS
		// destination incarnation. An absent publication host leaves the tool set
		// byte-identical. It writes nothing into the audited workspace, changes
		// no approval default and grants no shell, editor or completion authority.
		if (options.repositoryCustodyPublicationHost) {
			tools.push(
				createCaptureRepositoryCustodyTool({
					inspectionHost: options.repositoryInspectionHost,
					publicationHost: options.repositoryCustodyPublicationHost,
				}),
			)
			Logger.log(
				"[VscodeRuntimeTools] Added capture_repository_custody tool (bounded host-owned custody observation publication)",
			)
		}
		Logger.log(
			"[VscodeRuntimeTools] Added list_repository_files, inspect_git, glob_workspace_files, search_workspace_text, inspect_git_history and read_workspace_matches tools (bounded read-only repository inspection)",
		)
	}

	Logger.log(`[VscodeRuntimeTools] Prepared ${tools.length} VSCode extra tools`)
	return tools
}
