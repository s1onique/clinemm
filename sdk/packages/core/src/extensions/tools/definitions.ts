/**
 * Default AgentTool Definitions
 *
 * Factory functions for creating the default tools.
 */

import {
	type AgentTool,
	type AgentToolContext,
	COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY,
	type CommandExecutionPlanEntry,
	createTool,
	EDIT_MUTATION_REPORTER_METADATA_KEY,
	getDefaultShell,
	getPowerShellEdition,
	getShellKind,
	type InternalExecutionCapability,
	type ITelemetryService,
	isAgentRuntimeControlConditionCarrier,
	validateWithZod,
	zodToJsonSchema,
} from "@cline/shared";
import { TOOLCHAIN_CACHE_REUSE_GUIDANCE } from "../../runtime/sandbox/toolchain-cache-roots";
import { captureRunCommandsTimeout } from "../../services/telemetry/core-events";
import { CommandExitError, CommandTerminationError } from "./executors/bash";
import { isCommandProcessObservationChannelPresent } from "./executors/command-process-observation";
import {
	withObservationReporter,
} from "./executors/observation-fact";
import { isInspectionCommandInput } from "./execution-progress-classifier";
import {
	MAX_COMMAND_OUTPUT_CHARS,
	MAX_READ_LINES,
	MAX_READ_OUTPUT_CHARS,
	MAX_SEARCH_OUTPUT_CHARS,
} from "./executors/output-limits";
import {
	coalesceOrphanReadRanges,
	formatError,
	formatReadFileQuery,
	formatRunCommandQueryPreview,
	getEditorSizeError,
	getReadFileRangeError,
	normalizeRunCommandsInput,
	normalizeRunCommandsToolInput,
	TimeoutError,
	withTimeout,
} from "./helpers";
import { withSourceRevisionReporter } from "./executors/source-revision";
import {
	type ApplyPatchInput,
	ApplyPatchInputSchema,
	ApplyPatchInputUnionSchema,
	type AskQuestionInput,
	AskQuestionInputSchema,
	type EditFileInput,
	EditFileInputSchema,
	type FetchWebContentInput,
	FetchWebContentInputSchema,
	type ReadFileRequest,
	type ReadFilesInput,
	ReadFilesInputSchema,
	ReadFilesInputUnionSchema,
	type RunCommandsDirectArgvInput,
	RunCommandsDirectArgvInputSchema,
	type RunCommandsInput,
	RunCommandsInputSchema,
	type SearchCodebaseInput,
	SearchCodebaseInputSchema,
	SearchCodebaseUnionInputSchema,
	type SkillsInput,
	SkillsInputSchema,
	type StructuredCommandInput,
	type SubmitInput,
	SubmitInputSchema,
} from "./schemas";
import type {
	ApplyPatchExecutor,
	AskQuestionExecutor,
	CreateDefaultToolsOptions,
	DefaultToolsConfig,
	EditorExecutor,
	FileReadExecutor,
	SearchExecutor,
	ShellExecutor,
	SkillsExecutorWithMetadata,
	ToolMutationFact,
	ToolObservationFact,
	ToolOperationResult,
	ToolSourceRevisionFact,
	VerifySubmitExecutor,
	WebFetchExecutor,
} from "./types";

// =============================================================================
// Helper Functions
// =============================================================================

function getStringMetadata(
	context: AgentToolContext,
	key: string,
): string | undefined {
	const value = context.metadata?.[key];
	return typeof value === "string" ? value : undefined;
}

function captureRunCommandsTimeoutFromContext(
	telemetry: ITelemetryService | undefined,
	context: AgentToolContext,
	properties: {
		effectiveTimeoutMs: number;
		timeoutSource: "default_setting" | "configured_setting";
		commandCount: number;
		durationMs: number;
	},
): void {
	captureRunCommandsTimeout(telemetry, {
		tool_name: "run_commands",
		effective_timeout_ms: properties.effectiveTimeoutMs,
		timeout_source: properties.timeoutSource,
		command_count: properties.commandCount,
		duration_ms: properties.durationMs,
		ulid: context.sessionId,
		mode: getStringMetadata(context, "mode"),
		source: getStringMetadata(context, "source"),
		session_id: context.sessionId,
		agent_id: context.agentId,
		conversation_id: context.conversationId,
		run_id: context.runId,
		iteration: context.iteration,
		tool_call_id: context.toolCallId,
	});
}

function getHeredocDelimiter(command: string): string | undefined {
	const match = command.match(
		/(?<![<])<<-?\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_./-]+))/,
	);
	return match?.[1] ?? match?.[2] ?? match?.[3];
}

function coalesceSplitHeredocCommands(commands: string[]): string[] {
	const coalesced: string[] = [];
	for (let index = 0; index < commands.length; index += 1) {
		const command = commands[index];
		const delimiter = getHeredocDelimiter(command);
		if (!delimiter) {
			coalesced.push(command);
			continue;
		}

		const endIndex = commands.findIndex(
			(nextCommand, nextIndex) =>
				nextIndex > index && nextCommand.trim() === delimiter,
		);
		if (endIndex === -1) {
			coalesced.push(command);
			continue;
		}

		const parts = [command];
		while (index < endIndex) {
			index += 1;
			const nextCommand = commands[index];
			parts.push(nextCommand);
		}
		coalesced.push(parts.join("\n"));
	}
	return coalesced;
}

function coalesceAdjacentStringHeredocs(
	commands: Array<string | StructuredCommandInput>,
): Array<string | StructuredCommandInput> {
	const coalesced: Array<string | StructuredCommandInput> = [];
	let stringRun: string[] = [];

	const flushStringRun = () => {
		if (stringRun.length > 0) {
			coalesced.push(...coalesceSplitHeredocCommands(stringRun));
			stringRun = [];
		}
	};

	for (const command of commands) {
		if (typeof command === "string") {
			stringRun.push(command);
			continue;
		}

		flushStringRun();
		coalesced.push(command);
	}

	flushStringRun();
	return coalesced;
}

async function executeShellCommands(
	commands: Array<string | StructuredCommandInput>,
	options: {
		executor: ShellExecutor;
		cwd: string;
		context: AgentToolContext;
		timeoutMs: number;
		timeoutSource: "default_setting" | "configured_setting";
		telemetry?: ITelemetryService;
	},
): Promise<ToolOperationResult[]> {
	const { executor, cwd, context, timeoutMs, timeoutSource, telemetry } =
		options;

	// ACT-CLINEMM-RUN-COMMAND-PER-COMMAND-AUTHORITY-BINDING01:
	// When the runtime has stamped a per-command plan onto
	// context.commandExecutionPlan, correlate plan.commands[i] against
	// commands[i] EXACTLY before fanout. On any mismatch (cardinality,
	// indices, or hardened-command equality) FAIL CLOSED: throw before
	// any manager.start is invoked. The legacy tool-call
	// context.executionCapability is consumed only when no plan is
	// present (synthetic transport compatibility path).
	const plan = context.commandExecutionPlan;
	const planEntries = plan?.commands ?? null;
	let perCommandCaps: ReadonlyArray<
		InternalExecutionCapability | undefined
	> | null = null;
	if (planEntries !== null) {
		const correlation = correlateExecutionPlan(commands, planEntries);
		if (!correlation.ok) {
			// FAIL CLOSED: do not execute ANY command when the
			// authorization plan cannot be correlated exactly.
			throw new Error(
				`command_execution_plan_correlation_failed: ${correlation.reason}`,
			);
		}
		perCommandCaps = correlation.perCommandCapabilities;
	}

	// -------------------------------------------------------------------------
	// ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2 GUARD:
	//
	// Runtime enforcement that real authority-bearing capabilities
	// CANNOT flow through the legacy tool-call channel. The legacy path
	// (no plan present) is allowed to consume ONLY the synthetic
	// `factory-binding-probe` capability (zero real authority) or no
	// capability at all. Any other kind -- e.g.
	// `filesystem-create-only` -- requires a per-command execution
	// plan to be attached, because without a correlated plan we have
	// no way to know which command the authority is meant for.
	//
	// TypeScript narrows the slot to `ToolCallExecutionCapability`
	// (= `FactoryBindingProbeCapability`) at compile time, but a
	// runtime guard is required because TypeScript is not a runtime
	// security boundary (the value could be supplied via JSON
	// deserialization, future code change, or a leaked path).
	//
	// On mismatch: FAIL CLOSED -- throw BEFORE any manager.start call.
	// -------------------------------------------------------------------------
	if (perCommandCaps === null && context.executionCapability !== undefined) {
		if (context.executionCapability.kind !== "factory-binding-probe") {
			throw new Error(
				`real_execution_capability_requires_per_command_plan: tool-call capability kind=${JSON.stringify(context.executionCapability.kind)} requires a per-command execution plan; legacy tool-call channel only accepts factory-binding-probe`,
			);
		}
	}

	// -------------------------------------------------------------------------
	// ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2-CORRECTION02
	// (per-command channel requires correlated plan):
	//
	// The CORRECTION01 typed-channel separation added a second typed
	// field `perCommandExecutionCapability?: InternalExecutionCapability`
	// to AgentToolContext. That field's WHOLE POINT is to carry real
	// authority-bearing capabilities from a successfully correlated
	// per-command execution plan entry down to CommandJobManager.start.
	//
	// Without this guard, the field could arrive on the no-plan branch
	// (e.g. from a hostile actor who attaches the field directly via a
	// future code path or JSON-deserialization bypass) and start() would
	// consume it -- bypassing the invariant we need:
	//
	//   perCommandExecutionCapability present
	//   + no successfully correlated commandExecutionPlan
	//   = ZERO starts
	//
	// The legitimate no-plan cases are:
	//   - perCommandExecutionCapability === undefined
	// (any other shape is a forgery -- reject fail-closed)
	//
	// Note: this rejects factory-binding-probe too if it appears on
	// this field without a plan, because the meaning of the field is
	// derived from a correlated per-command plan. A probe in the
	// absence of a plan is also a forgery.
	//
	// On mismatch: FAIL CLOSED -- throw BEFORE any manager.start call.
	// -------------------------------------------------------------------------
	if (
		perCommandCaps === null &&
		context.perCommandExecutionCapability !== undefined
	) {
		throw new Error(
			`per_command_execution_capability_requires_correlated_plan: perCommandExecutionCapability kind=${JSON.stringify(context.perCommandExecutionCapability.kind)} requires a successfully correlated per-command execution plan; the per-command channel is only legal when a plan is present`,
		);
	}

	return Promise.all(
		commands.map(
			async (command, commandIndex): Promise<ToolOperationResult> => {
				const startedAt = Date.now();
				const query = formatRunCommandQueryPreview(command);
				try {
					// ACT-CLINEMM-RUN-COMMAND-PER-COMMAND-AUTHORITY-BINDING01:
					// when a per-command plan is present, the per-command
					// capability is the EXACT entry capability (or undefined).
					// MUST NOT fall back to the tool-call
					// context.executionCapability when a plan exists -- that
					// would recreate the leak.
					//
					// ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2
					// CORRECTION01 (typed-channel separation):
					// The per-command channel is the ONLY path that may carry
					// real authority-bearing capabilities (e.g.
					// `filesystem-create-only`). The channel separation is
					// enforced at the TYPE SYSTEM, not via a cast:
					//   `executionCapability`              -> factory-binding-probe only
					//   `perCommandExecutionCapability`   -> full InternalExecutionCapability
					// When the plan is present, we STAMP the per-command
					// field and CLEAR the legacy field, without an
					// `as AgentToolContext` cast.
					//
					// The runtime guard at the top of this function
					// (real_execution_capability_requires_per_command_plan)
					// has already enforced that the legacy
					// `context.executionCapability` is either undefined or
					// `factory-binding-probe` when no plan is present; here,
					// when a plan IS present, the per-command field IS the
					// authority-bearing channel.
					const perCommandContext: AgentToolContext =
						perCommandCaps !== null
							? {
									...context,
									executionCapability: undefined,
									perCommandExecutionCapability: perCommandCaps[commandIndex],
								}
							: context;
					// ACT-CLINEMM-UPSTREAM-SYNC-INTEGRATION01: keep upstream's
					// commandIndex+query envelope on emitUpdate (PR #13547 stream
					// run-command output) and STACK it on top of the ClineMM
					// per-command authority binding. Order matters: the per-command
					// capability is stamped FIRST so the executor receives the
					// authority-bearing context; the emitUpdate envelope is then
					// applied so the runtime still tags streamed output with the
					// command index and query preview.
					const commandContext: AgentToolContext = context.emitUpdate
						? {
								...perCommandContext,
								emitUpdate: (update) => {
									const payload =
										update &&
										typeof update === "object" &&
										!Array.isArray(update)
											? (update as Record<string, unknown>)
											: { update };
									context.emitUpdate?.({
										...payload,
										commandIndex,
										query,
									});
								},
							}
						: perCommandContext;
					// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
					// Stamp the command's POSITIONAL index into the per-command
					// context metadata.
					//
					// The executor is the ONLY layer that knows the genuine
					// process outcome (the foreground terminal's completion
					// details, or the background job manager's terminal fact),
					// but it receives only the command, the cwd, and the tool
					// context — it cannot tell command 0 from command 1 in a
					// batch. This stamp carries the positional index down so
					// the observation can be correlated by
					// `(sessionId, toolCallId, commandIndex)`.
					//
					// The value is a NUMBER (a positional index), never a command
					// string, so it adds no privacy surface. The stamp is
					// metadata-only: it does NOT change the executor's behavior,
					// the result array, the execution order, or the timeout
					// semantics.
					//
					// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01-CORRECTION01:
					// The stamp is CONDITIONAL. CORRECTION01 established that
					// stamping it UNCONDITIONALLY produced an unconditional
					// production-context delta on the trace-OFF path — the
					// executor received a context that the predecessor never
					// produced. That contradicts the frozen disabled-path
					// neutrality contract, which requires the disabled path to
					// preserve the EXACT predecessor context.
					//
					// So the index is stamped ONLY when the observation channel
					// is PRESENT
					// (`isCommandProcessObservationChannelPresent`). When the
					// channel is absent — the shape the production runtime
					// produces when no recorder is wired at all — the EXACT
					// predecessor context (`commandContext`) is handed to the
					// executor: no new metadata key, no new object shape, no
					// context delta at all.
					//
					// The channel's PRESENCE — not the recorder's enable bit —
					// is the predicate, because the enable bit is a runtime
					// TOGGLE. A background command handed off while the
					// recorder was disabled must still be able to report its
					// delayed terminal fact with its per-command correlation
					// intact once tracing is turned back on (the G7
					// contract). Whether an OBSERVATION is emitted is
					// decided separately, at observation time.
					const observationChannelPresent =
						isCommandProcessObservationChannelPresent(commandContext.metadata);
					const indexedContext: AgentToolContext = observationChannelPresent
						? {
								...commandContext,
								metadata: {
									...(commandContext.metadata ?? {}),
									[COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY]:
										commandIndex,
								},
							}
						: commandContext;
					// ACT-CLINEMM-ESPC-03-C1 (C01) — THE TRUSTED TERMINAL
					// OBSERVATION FACT.
					//
					// THE DEFECT THIS REPAIRS (C1-F01 / C1-F02)
					// ------------------------------------------
					// ESPC-03 digested the WHOLE string the host executor
					// returned. Two distinct defects followed:
					//
					//   - the host appends a per-occurrence volatile
					//     presentation line (`[command-job-id] <id>`) to a
					//     FOREGROUND terminal result and to the background
					//     fast-path terminal result, so the SAME delivered
					//     content obtained TWO identities solely because two
					//     managed-job occurrences were allocated (C1-F01); and
					//   - a RESOLVED promise is not a POSITIVE TERMINAL
					//     outcome: the background RUNNING path resolves with a
					//     JSON handoff envelope and the foreground DETACH path
					//     resolves with non-terminal text, yet a fact was
					//     emitted for both (C1-F02).
					//
					// THE RULE
					// --------
					// The identity is derived from the STABLE, MEANINGFUL
					// authorized terminal observation at the boundary that
					// JOINTLY knows terminality, positivity and the raw
					// content — the host executor — and is carried here on
					// the incumbent ADDITIVE observation-reporter channel
					// (`withObservationReporter` / `reportObservation`).
					//
					// The producer CONSERVES its own authority: the read-only
					// classification (`isInspectionCommandInput`) and the
					// per-command correlation. A reported fact is admitted
					// ONLY when the incumbent read-only classification
					// recognises the command as an inspection, so a mutation
					// or execution can never carry an inspection observation.
					//
					// FAIL CLOSED: a producer that cannot prove a positive,
					// COMPLETE terminal observation reports nothing, and
					// absence is "NOT ESTABLISHED" — never "unchanged".
					//
					// The host's returned string is unchanged: the display
					// bytes, the stdout/stderr semantics and the
					// `command-job:<jobId>` evidence reference are preserved
					// byte-for-byte. The job id is NOT deleted from the tool
					// result to hide the defect.
					// THE PRODUCER'S OWN CLASSIFICATION DECIDES WHETHER A
					// REPORTER IS INSTALLED AT ALL.
					//
					// A reporter is installed ONLY for an inspection the
					// incumbent read-only classifier recognises. A
					// non-inspection command therefore receives the EXACT
					// predecessor context object — the frozen trace-OFF
					// neutrality contract (CORR01-1) is preserved, and the
					// fact can never be carried by an execution or mutation.
					const isShellInspection =
						typeof command === "string" &&
						isInspectionCommandInput({ commands: [command] });
					let reportedObservation: ToolObservationFact | undefined;
					const observationContext = isShellInspection
						? withObservationReporter(indexedContext, (fact) => {
								reportedObservation = fact;
							})
						: indexedContext;
					const output = await withTimeout(
						executor(command, cwd, observationContext),
						timeoutMs,
						`Command timed out after ${timeoutMs}ms`,
					);
					// ACT-CLINEMM-ESPC-03 (B01 / F01) — THE TRUSTED READ-ONLY
					// SHELL OBSERVATION FACT.
					//
					// THE DEFECT THIS REPAIRS
					// -----------------------
					// Only the native `read_files` / `search_codebase` producers
					// could establish a trusted observation identity. A SUCCESSFUL
					// bounded read-only shell inspection (`grep`, `ls`, a
					// pipeline) could not, so genuinely advancing shell
					// reconnaissance produced no admissible observation fact and
					// was charged to the stagnation streak.
					//
					// THE RULE
					// --------
					// A fact is emitted ONLY when the producer boundary itself
					// establishes BOTH:
					//   - the incumbent read-only classification recognises this
					//     command as an inspection (`isInspectionCommandInput`),
					//     and
					//   - the terminal outcome is POSITIVE (we are on the success
					//     path — the executor resolved without throwing, so no
					//     CommandExitError / CommandTerminationError / timeout /
					//     spawn failure reached here).
					//
					// The identity is a PLAIN CONTENT DIGEST of the delivered
					// observation (the command's output). It never includes the
					// command spelling, its arguments, a job id, a timestamp or a
					// whitespace/occurrence wrapper, so an unchanged observation
					// of an unchanged subject stays identical and none of those
					// can manufacture novelty.
					//
					// ABSENCE IS "NOT ESTABLISHED": a non-inspection command, an
					// unsuccessful command and a still-running handoff emit NO
					// fact. A success is never treated as execution progress —
					// the runtime's round verdict still decides productivity from
					// the incumbent classification.
					const inspectionObservation =
						isShellInspection && reportedObservation !== undefined
							? { observation: reportedObservation }
							: {};
					return {
						query,
						result: output,
						success: true,
						...inspectionObservation,
					};
				} catch (error) {
					// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 (W3):
					// A RUNTIME CONTROL condition is NOT a command failure. It must
					// survive this boundary UNFLATTENED, otherwise the runtime
					// control authority can never see it and the autonomous loop
					// keeps running. Re-throw the carrier as-is.
					if (isAgentRuntimeControlConditionCarrier(error)) {
						throw error;
					}
					if (error instanceof TimeoutError) {
						captureRunCommandsTimeoutFromContext(telemetry, context, {
							effectiveTimeoutMs: error.timeoutMs,
							timeoutSource,
							commandCount: commands.length,
							durationMs: Date.now() - startedAt,
						});
					}
					if (error instanceof CommandExitError) {
						return {
							query,
							result: error.output,
							error: error.message,
							success: false,
						};
					}
					// R3 (upstream tool-execution semantics): a TERMINATED command
					// (signal) is a first-class failure, distinct from an ordinary
					// non-zero exit. It carries the partial output and must be
					// reported as `success: false` — never as a silent success.
					if (error instanceof CommandTerminationError) {
						return {
							query,
							result: error.output,
							error: error.message,
							success: false,
						};
					}
					const msg = formatError(error);
					return {
						query,
						result: "",
						error: `Command failed: ${msg}`,
						success: false,
					};
				}
			},
		),
	);
}

// --------------------------------------------------------------------------
// ACT-CLINEMM-RUN-COMMAND-PER-COMMAND-AUTHORITY-BINDING01: per-command
// plan correlation. Establishes that plan.commands[i] corresponds exactly
// to executableCommands[i] by:
//   1. plan.commands.length === executableCommands.length
//   2. for every i: plan.commands[i].commandIndex === i
//   3. for the supported string-command shape:
//      plan.commands[i].hardenedCommand === executableCommands[i]
// Any failure here means CORRELATION_UNPROVEN; the caller MUST
// fail the entire tool call closed (no manager.start calls).
// --------------------------------------------------------------------------
type CorrelationResult =
	| {
			ok: true;
			perCommandCapabilities: ReadonlyArray<
				InternalExecutionCapability | undefined
			>;
	  }
	| { ok: false; reason: string };
function correlateExecutionPlan(
	executableCommands: ReadonlyArray<string | StructuredCommandInput>,
	planEntries: ReadonlyArray<CommandExecutionPlanEntry>,
): CorrelationResult {
	if (executableCommands.length !== planEntries.length) {
		return {
			ok: false,
			reason: `cardinality mismatch: ${planEntries.length} plan entries vs ${executableCommands.length} executable commands`,
		};
	}
	const caps: Array<InternalExecutionCapability | undefined> = [];
	for (let i = 0; i < planEntries.length; i++) {
		const entry = planEntries[i];
		const cmd = executableCommands[i];
		if (entry === undefined || cmd === undefined) {
			return {
				ok: false,
				reason: `missing entry at index ${i}`,
			};
		}
		if (entry.commandIndex !== i) {
			return {
				ok: false,
				reason: `invalid commandIndex at slot ${i}: plan entry declares ${entry.commandIndex}`,
			};
		}
		// Correlate hardenedCommand against the executable command.
		// For the supported string shape, exact string equality is required.
		// For StructuredCommandInput, the object identity (command + args)
		// must match. The plan carries the post-hardening version of the
		// command; the executor sees the same command text. ANY drift is
		// a structural violation -- fail closed.
		if (typeof cmd === "string") {
			if (typeof entry.hardenedCommand !== "string") {
				return {
					ok: false,
					reason: `commandIndex ${i}: executable command is a string but plan entry hardenedCommand is non-string`,
				};
			}
			if (entry.hardenedCommand !== cmd) {
				return {
					ok: false,
					reason: `commandIndex ${i}: hardenedCommand (${JSON.stringify(entry.hardenedCommand)}) does not match executable command (${JSON.stringify(cmd)})`,
				};
			}
		} else {
			// StructuredCommandInput shape: compare as object equality on
			// command + args. The plan always emits this as a record;
			// correlate by structural equality.
			const expected = entry.hardenedCommand as Record<string, unknown>;
			const expectedCmd = expected["command"];
			const expectedArgs = expected["args"];
			if (expectedCmd !== cmd.command) {
				return {
					ok: false,
					reason: `commandIndex ${i}: structured command mismatch`,
				};
			}
			const cmdArgs = cmd.args ?? [];
			const expArgs = Array.isArray(expectedArgs) ? expectedArgs : [];
			if (
				expArgs.length !== cmdArgs.length ||
				expArgs.some((a, k) => a !== cmdArgs[k])
			) {
				return {
					ok: false,
					reason: `commandIndex ${i}: structured args mismatch`,
				};
			}
		}
		caps.push(entry.executionCapability);
	}
	return { ok: true, perCommandCapabilities: caps };
}

// =============================================================================
// AgentTool Factory Functions
// =============================================================================

/**
 * Create the read_files tool
 *
 * Reads the content of one or more files from the filesystem.
 */
export function createReadFilesTool(
	executor: FileReadExecutor,
	config: Pick<DefaultToolsConfig, "fileReadTimeoutMs"> = {},
): AgentTool<ReadFilesInput, ToolOperationResult[]> {
	const timeoutMs = config.fileReadTimeoutMs ?? 10000;

	return createTool<ReadFilesInput, ToolOperationResult[]>({
		name: "read_files",
		description:
			"Read the content of text or image files at the provided absolute paths, or return only an inclusive one-based line range when start_line/end_line are provided on the same file entry as its path. " +
			"When you already know multiple files you need, read them together in one call, and call this tool in the same response as other independent tool calls. " +
			`Each read returns at most ${MAX_READ_LINES} lines / ~${Math.round(MAX_READ_OUTPUT_CHARS / 1024)}k characters; longer files report their total line count, page through them with start_line/end_line on that file's entry. ` +
			"Binary files that are not image and large files are not supported. " +
			"Returns file contents or error messages for each path. ",
		inputSchema: zodToJsonSchema(ReadFilesInputSchema),
		timeoutMs: timeoutMs * 2, // Account for multiple files
		retryable: true,
		maxRetries: 1,
		execute: async (input, context) => {
			const validate = validateWithZod(
				ReadFilesInputUnionSchema,
				coalesceOrphanReadRanges(input),
			);
			let requests: ReadFileRequest[];
			if (typeof validate === "string") {
				requests = [{ path: validate }];
			} else if (Array.isArray(validate)) {
				requests = validate.map((value) =>
					typeof value === "string" ? { path: value } : value,
				);
			} else if ("files" in validate) {
				const files = Array.isArray(validate.files)
					? validate.files
					: [validate.files];
				requests = files.map((file) =>
					typeof file === "string" ? { path: file } : file,
				);
			} else if ("file_paths" in validate) {
				const filePaths = Array.isArray(validate.file_paths)
					? validate.file_paths
					: [validate.file_paths];
				requests = filePaths.map((path) => ({ path }));
			} else if ("paths" in validate) {
				const paths = Array.isArray(validate.paths)
					? validate.paths
					: [validate.paths];
				requests = paths.map((path) =>
					typeof path === "string" ? { path } : path,
				);
			} else {
				requests = [validate];
			}

			return Promise.all(
				requests.map(async (request): Promise<ToolOperationResult> => {
					// ACT-CLINEMM-HAA-03-03: the source-revision assertion the read
					// executor establishes from a complete observation, carried on an
					// ADDITIVE channel exactly like the incumbent observation fact.
					let sourceRevision: string | undefined;
					// SEP-01: the VERIFIED observation fact the executor
					// established, if any. It is published on the SEPARATE
					// additive field, so the envelope's incumbent model-facing
					// shape is unchanged.
					let observation: ToolObservationFact | undefined;
					const rangeError = getReadFileRangeError(request);
					if (rangeError) {
						return {
							query: formatReadFileQuery(request),
							result: "",
							error: `Invalid file range: ${rangeError}`,
							success: false,
						};
					}

					try {
						// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01
						// (SEP-01): the VERIFIED observation fact. The read
						// tool owns the observation it actually produced, so it
						// reports that observation's OPAQUE identity. It is never
						// the content itself.
						//
						// The fact travels on the ADDITIVE tool-context channel, so
						// the envelope's model-facing shape is unchanged.
						const content = await withTimeout(
							executor(
								request,
								withSourceRevisionReporter(
									withObservationReporter(context, (fact) => {
										observation = fact;
									}),
									(fact: ToolSourceRevisionFact) => {
										sourceRevision = fact.sourceRevision;
									},
								),
							),
							timeoutMs,
							`File read timed out after ${timeoutMs}ms`,
						);
						return {
							query: formatReadFileQuery(request),
							result: content,
							success: true,
							// SEP-01: the fact is PRESENT only when the executor
							// established it. Its absence means "not established".
							...(observation === undefined ? {} : { observation }),
							// ACT-CLINEMM-HAA-03-03: the source revision is PRESENT
							// only when the executor established it from a COMPLETE
							// observation. Its absence means "not established" —
							// never "unchanged" and never a quiet claim that the
							// observation was revision-qualified.
							...(sourceRevision === undefined ? {} : { sourceRevision }),
						};
					} catch (error) {
						const msg = formatError(error);
						return {
							query: formatReadFileQuery(request),
							result: "",
							error: `Error reading file: ${msg}`,
							success: false,
						};
					}
				}),
			);
		},
	});
}

/**
 * Create the search_codebase tool
 *
 * Performs regex pattern searches across the codebase.
 */
export function createSearchTool(
	executor: SearchExecutor,
	config: Pick<DefaultToolsConfig, "cwd" | "searchTimeoutMs"> = {},
): AgentTool<SearchCodebaseInput, ToolOperationResult[]> {
	const timeoutMs = config.searchTimeoutMs ?? 30000;
	const cwd = config.cwd ?? process.cwd();

	return createTool<SearchCodebaseInput, ToolOperationResult[]>({
		name: "search_codebase",
		description:
			"Perform regex pattern searches across the codebase. " +
			"Supports multiple parallel searches. When several search patterns could be useful and do not depend on each other, run them together in one call, and call this tool in the same response as other independent tool calls. " +
			"Use for finding code patterns, function definitions, class names, imports, etc. " +
			`Output beyond ~${Math.round(MAX_SEARCH_OUTPUT_CHARS / 1000)}k characters per query is middle-truncated; narrow patterns beat broad ones.`,
		inputSchema: zodToJsonSchema(SearchCodebaseInputSchema),
		timeoutMs: timeoutMs * 2,
		retryable: true,
		maxRetries: 1,
		execute: async (input, context) => {
			// Validate input with Zod schema
			const validate = validateWithZod(SearchCodebaseUnionInputSchema, input);
			const queries = Array.isArray(validate)
				? validate
				: typeof validate === "object"
					? Array.isArray(validate.queries)
						? validate.queries
						: [validate.queries]
					: [validate];

			return Promise.all(
				queries.map(async (query): Promise<ToolOperationResult> => {
					// SEP-01: the VERIFIED observation fact the executor
					// established, if any.
					let observation: ToolObservationFact | undefined;
					try {
						// SEP-01: the VERIFIED observation fact, on the ADDITIVE
						// tool-context channel. The envelope's model-facing shape
						// is unchanged.
						const results = await withTimeout(
							executor(
								query,
								cwd,
								withObservationReporter(context, (fact) => {
									observation = fact;
								}),
							),
							timeoutMs,
							`Search timed out after ${timeoutMs}ms`,
						);
						return {
							query,
							result: results,
							success: true,
							// SEP-01: the fact is PRESENT only when the executor
							// established it. Its absence means "not established".
							...(observation === undefined ? {} : { observation }),
						};
					} catch (error) {
						const msg = formatError(error);
						return {
							query,
							result: "",
							error: `Search failed: ${msg}`,
							success: false,
						};
					}
				}),
			);
		},
	});
}

const RUN_COMMANDS_SHARED_INSTRUCTIONS =
	"Use for listing files, checking git status, running builds, executing tests, etc. " +
	"Commands must be non-interactive. Commands that require follow-up input like pagers should be skipped or used with supported flags/env (e.g. git --no-pager, --non-interactive) to bypass the interaction steps. " +
	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
	// The agent execution guidance for toolchain caches. The approved
	// caches are granted by the default sandbox policy, so the agent has
	// no reason to manufacture a duplicate; this instruction covers the
	// case where a restriction REMAINS (an unrelated protected path, a
	// read-only volume, a host policy), where the correct response is to
	// REPORT it rather than silently route around it.
	//
	// It is a principle, not a command interception or a shell-text
	// prohibition: legitimate temporary directories and explicitly
	// required isolation remain fine.
	TOOLCHAIN_CACHE_REUSE_GUIDANCE;

/**
 * PowerShell quoting guidance. Models default to bash/C escaping, but in
 * PowerShell a backslash is an ordinary character: `"a \"b\" c"` ends the
 * string at the first `\"`, and the rest becomes separate arguments. Through
 * `cmd /c` that can hand `rmdir /s /q` a bare `\`, which is the root of the
 * current drive.
 */
const POWERSHELL_QUOTING_INSTRUCTIONS =
	'PowerShell escapes with a backtick (`), not a backslash: inside double quotes, \\" ends the string. Put literal paths in single quotes. ' +
	"Use cmdlets such as Remove-Item -LiteralPath instead of cmd /c; cmd re-parses the quotes, and a mis-quoted path can become extra targets such as the drive root. " +
	"Before a recursive or forced delete, confirm the exact target, for example with -WhatIf. ";

/**
 * Build the run_commands tool description for the shell that will actually
 * execute the commands. Derive the edition and wrapper guidance from the
 * same executable, without probing a version or adding volatile prompt text.
 * isWindows describes the host, not the shell's edition.
 */
export function buildRunCommandsDescription(
	shell: string,
	isWindows: boolean,
): string {
	const shellKind = getShellKind(shell);
	if (shellKind === "powershell" || shellKind === "cmd") {
		const edition = getPowerShellEdition(shell);
		const executable =
			edition === "windows"
				? "powershell.exe"
				: edition === "core"
					? isWindows
						? "pwsh.exe"
						: "pwsh"
					: "cmd.exe";
		const shellName =
			edition === "windows"
				? `Windows PowerShell (${executable})`
				: edition === "core"
					? `PowerShell (${executable})`
					: executable;
		const wrapper = `${executable} ${shellKind === "powershell" ? "-Command" : "/c"}`;
		const sequencingOperator = shellKind === "powershell" ? "';'" : "'&&'";
		return (
			`Run non-interactive shell commands from the root of the workspace${isWindows ? " in Windows environment" : ""}. ` +
			RUN_COMMANDS_SHARED_INSTRUCTIONS +
			`Output beyond ~${Math.round(MAX_COMMAND_OUTPUT_CHARS / 1000)}k characters is middle-truncated (start and end preserved); filter output when you need specific sections. ` +
			`Commands run through ${shellName}; quote paths and arguments for ${executable} and use ${sequencingOperator} to sequence commands. ` +
			`Write commands directly; do not wrap them in another ${wrapper} invocation. ` +
			(shellKind === "powershell" ? POWERSHELL_QUOTING_INSTRUCTIONS : "") +
			"Only start another shell when you intentionally need a different shell or a separate process. " +
			"Include multiple commands in the same call when they are independent and safe to run concurrently. When independent reads, searches, or edits are also needed, call those tools in the same response."
		);
	}

	const environmentNote =
		shellKind === "wsl"
			? "Commands run through bash in WSL (wsl.exe); the Windows working directory is mounted under /mnt/<drive>. "
			: isWindows
				? "Commands run through a POSIX (bash-compatible) shell on Windows. "
				: "";
	return (
		"Run non-interactive shell commands from the root of the workspace. " +
		RUN_COMMANDS_SHARED_INSTRUCTIONS +
		environmentNote +
		"Commands should be properly shell-escaped and targeted to avoid error or timeout. Include multiple commands in the same call when they are independent complete shell commands and safe to run concurrently; multiline scripts and heredocs must be a single command string. When independent reads, searches, or edits are also needed, call those tools in the same response. " +
		`Output beyond ~${Math.round(MAX_COMMAND_OUTPUT_CHARS / 1000)}k characters is middle-truncated (start and end preserved); pipe through grep/head/tail when you need specific sections of large output. ` +
		"For long-running commands, run them in background and redirect output to a tmp file that you can read from later. " +
		// ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01 (ACA-01) / W2.4:
		// The external-condition instruction.
		//
		// A shell command and an EXTERNAL operation are different
		// lifecycle objects: `kubectl get pod` exits successfully while
		// the image pull it started is still outstanding. Repeated short
		// queries can therefore all succeed while producing no new
		// external-state evidence — the polling cost lands on the model
		// rather than on the command.
		//
		// This instruction recommends a native bounded wait or a
		// supervised, rate-limited condition check over repeated
		// immediate shell queries. It deliberately prescribes no
		// universal polling interval and no Kubernetes-specific runtime
		// behavior: the predicate must match the actual engineering
		// obligation, and the wait must stay within the actual host
		// execution ceiling.
		//
		// It does NOT replace the per-job await affordance carried by
		// the running result itself, and it does NOT authorize work
		// outside the task's own admission authority.
		"When waiting for an external condition (a deployment, a service, a build artifact, a resource), prefer a native bounded wait or a supervised, rate-limited condition check over repeated immediate shell queries — repeated short queries can each succeed while producing no new evidence. Keep the wait within the operation's actual host deadline, and await an already-running command through its own job id instead of re-running it."
	);
}

/**
 * Create the run_commands shell tool for the current platform.
 *
 * This preserves the SDK's platform-specific prompting/schema choices while
 * exposing a single generic shell-tool factory for host integrations. Pass
 * config.shell (matching the executor's shell) so the syntax guidance in the
 * tool description matches the shell that actually runs the commands.
 *
 * config.shell may be a provider function instead of a string. The runtime
 * reads `description` when building each model request, so a provider is
 * consulted at that boundary: a shell change made while the model is
 * generating does not affect the request in flight, and the next request
 * names the new shell. The provider must return the shell the executor will
 * use for tool calls issued by that next request.
 */
export function createShellTool(
	executor: ShellExecutor,
	config: Pick<DefaultToolsConfig, "cwd" | "bashTimeoutMs" | "telemetry"> & {
		shell?: string | (() => string);
		/**
		 * ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01:
		 * HOST-INTERNAL REGISTRATION SELECTOR (never model-visible, never a
		 * request field).
		 *
		 * When true, the registered model-visible `run_commands` contract is
		 * the VERSIONED direct-argv schema, which additionally admits the
		 * explicit `{command, args}` entry shape. The HOST may set this ONLY
		 * for a route whose receiving path consumes executable + argv directly
		 * with NO shell rendering (the incumbent host-selected background
		 * execution route). The default is false: every other route keeps the
		 * unchanged shell-string contract, so a newly admitted direct-argv
		 * submission can never be rendered to shell text by a route that only
		 * renders shell text.
		 *
		 * This selector grants NO authority. Policy, execution plan, approval,
		 * containment and receiving checks are unchanged.
		 */
		directArgvAdmission?: boolean;
	} = {},
): AgentTool<
	RunCommandsInput | RunCommandsDirectArgvInput,
	ToolOperationResult[]
> {
	const timeoutMs = config.bashTimeoutMs ?? 30000;
	const timeoutSource =
		config.bashTimeoutMs === undefined
			? "default_setting"
			: "configured_setting";
	const cwd = config.cwd ?? process.cwd();
	const isWindows = process.platform === "win32";
	const configShell = config.shell;
	const resolveShell =
		typeof configShell === "function"
			? configShell
			: () => configShell ?? getDefaultShell(process.platform);
	const describe = () => buildRunCommandsDescription(resolveShell(), isWindows);

	// ACT-CLINEMM-ACE-02: the host-internal registration selector decides which
	// model-visible contract this route is registered with. The DEFAULT remains
	// the unchanged shell-string contract.
	const directArgvAdmission = config.directArgvAdmission === true;
	const registeredInputSchema = directArgvAdmission
		? RunCommandsDirectArgvInputSchema
		: RunCommandsInputSchema;

	const tool = createTool<typeof registeredInputSchema, ToolOperationResult[]>(
		{
			name: "run_commands",
			description: describe(),
			// ACT-CLINEMM-INVALID-TOOL-INPUT-PREAPPROVAL01: pass the Zod
			// schema (not the pre-converted JSON schema) so `createTool`
			// auto-generates a `validateInput` method that rejects
			// schema-invalid input BEFORE `requestToolApproval`. This
			// preserves the strict canonical schema for both the
			// model-facing display (JSON schema) and the runtime
			// input check.
			inputSchema: registeredInputSchema,
			// ACT-CLINEMM-FLINT-TOOLCALL-RED-01: bounded compatibility
			// canonicalization for the CONFIRMED Flint shape
			// `{command: "<JSON array string>"}`. It runs BEFORE schema
			// validation, so the canonical `{commands: [...]}` is what the
			// schema validates, what the approval card previews, what the
			// per-command authorization binding is built from, and what the
			// executor runs. Every other shape is left untouched and is
			// rejected by the strict schema exactly as before.
			normalizeInput: normalizeRunCommandsToolInput,
			timeoutMs: timeoutMs * 2,
			retryable: false,
			maxRetries: 0,
			execute: async (input, context) => {
				const commands = coalesceAdjacentStringHeredocs(
					normalizeRunCommandsInput(input),
				);

				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// The notifyOnCompletion flag is opt-in (default false)
				// and lives on the top-level input. The ShellExecutor
				// signature does not accept per-invocation flags, so we
				// thread the intent through the typed AgentToolContext
				// metadata slot (host-attached; trusted because the
				// host owns the executor). Only propagate when the
				// caller explicitly opted in — absent / false is the
				// same as "no metadata entry" so fire-and-forget
				// callers do not see any delta. The fork's
				// createVscodeShellExecutor reads this field and
				// registers a notification marker at the
				// background-handoff seam.
				const rawInput = input as { notifyOnCompletion?: unknown } | null;
				const notifyOnCompletion = rawInput?.notifyOnCompletion === true;
				const nextContext = notifyOnCompletion
					? {
							...context,
							metadata: {
								...(context.metadata ?? {}),
								notifyOnCompletion: true,
							},
						}
					: context;

				return executeShellCommands(commands, {
					executor,
					cwd,
					context: nextContext,
					timeoutMs,
					timeoutSource,
					telemetry: config.telemetry,
				});
			},
		},
	);

	if (typeof configShell === "function") {
		// The runtime rebuilds tool definitions from this property for every
		// model request, so a getter re-derives the description at exactly the
		// send-to-model boundary. AgentTool consumers only read `description`.
		Object.defineProperty(tool, "description", {
			get: describe,
			enumerable: true,
		});
	}
	return tool;
}

/**
 * Create the fetch_web_content tool
 *
 * Fetches content from URLs and analyzes them using provided prompts.
 */
export function createWebFetchTool(
	executor: WebFetchExecutor,
	config: Pick<DefaultToolsConfig, "webFetchTimeoutMs"> = {},
): AgentTool<FetchWebContentInput, ToolOperationResult[]> {
	const timeoutMs = config.webFetchTimeoutMs ?? 30000;

	return createTool<FetchWebContentInput, ToolOperationResult[]>({
		name: "fetch_web_content",
		description:
			"Fetch content from URLs and analyze them using the provided prompts. " +
			"Use for retrieving documentation, API references, or any web content. " +
			"Each request includes a URL and a prompt describing what information to extract. Fetch independent URLs together in one call, and call this tool in the same response as other independent tool calls.",
		inputSchema: zodToJsonSchema(FetchWebContentInputSchema),
		timeoutMs: timeoutMs * 2,
		retryable: true,
		maxRetries: 2,
		execute: async (input, context) => {
			// Validate input with Zod schema
			const validatedInput = validateWithZod(FetchWebContentInputSchema, input);

			return Promise.all(
				validatedInput.requests.map(
					async (request): Promise<ToolOperationResult> => {
						try {
							const content = await withTimeout(
								executor(request.url, request.prompt, context),
								timeoutMs,
								`Web fetch timed out after ${timeoutMs}ms`,
							);
							return {
								query: request.url,
								result: content,
								success: true,
							};
						} catch (error) {
							const msg = formatError(error);
							return {
								query: request.url,
								result: "",
								error: `Error fetching web content: ${msg}`,
								success: false,
							};
						}
					},
				),
			);
		},
	});
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
 * Install the VERIFIED MUTATION FACT REPORTER on the tool context the
 * executor reads.
 *
 * WHY THE CONTEXT
 * ---------------
 * The tool envelope owns the write's RESULT — and therefore the reporter
 * that captures the verified fact. The executor owns the WRITE, and the
 * executor is built by the HOST, so the envelope cannot inject a callback
 * into it at construction time. The tool context is the channel the executor
 * already reads, so the reporter travels there.
 *
 * WHY IT IS ADDITIVE
 * ------------------
 * The context is COPIED, never mutated: the caller's own metadata is
 * preserved exactly, and only the reporter key is added. When the context
 * carries no metadata, one is created.
 */
function withMutationReporter(
	context: AgentToolContext,
	reporter: (mutation: ToolMutationFact) => void,
): AgentToolContext {
	return {
		...context,
		metadata: {
			...(context.metadata ?? {}),
			[EDIT_MUTATION_REPORTER_METADATA_KEY]: reporter,
		},
	};
}

const APPLY_PATCH_TOOL_DESC = `Use \`apply_patch\` to edit files with the canonical freeform patch grammar. Pass the patch text directly as the \`input\` string. Prefer the exact format below:

*** Begin Patch
*** Update File: path/to/file.ts
@@ optional section marker
 [context before]
-[old line]
+[new line]
 [context after]
*** End Patch

Supported actions:
- \`*** Add File: <path>\`
- \`*** Update File: <path>\`
- \`*** Delete File: <path>\`
- optional \`*** Move to: <new path>\` immediately after an Update File header

Rules:
- In an Add File section, every file-content line must start with \`+\`.
- In an Update section, use context lines plus \`-\` and \`+\` lines to describe the change.
- Use \`@@\` markers when extra context is needed to disambiguate repeated code blocks.
- Do not use line numbers; this format is context-based.
- Prefer sending the patch body directly. Legacy shell wrappers such as \`%%bash\` and \`apply_patch <<"EOF"\` are accepted for compatibility but are not preferred.

Example:

*** Begin Patch
*** Update File: src/page.tsx
@@
   return (
     <div>
       <button onClick={() => console.log("clicked")}>Click me</button>
+      <button onClick={() => console.log("cancel clicked")}>Cancel</button>
     </div>
   );
 }
*** End Patch`;

/**
 * Create the apply_patch tool
 *
 * Applies the canonical apply_patch format to one or more files.
 */
export function createApplyPatchTool(
	executor: ApplyPatchExecutor,
	config: Pick<DefaultToolsConfig, "cwd" | "applyPatchTimeoutMs"> = {},
): AgentTool<ApplyPatchInput, ToolOperationResult> {
	const timeoutMs = config.applyPatchTimeoutMs ?? 30000;
	const cwd = config.cwd ?? process.cwd();

	return createTool<ApplyPatchInput, ToolOperationResult>({
		name: "apply_patch",
		description: APPLY_PATCH_TOOL_DESC,
		inputSchema: zodToJsonSchema(ApplyPatchInputSchema),
		timeoutMs,
		retryable: false,
		maxRetries: 0,
		execute: async (input, context) => {
			const validate = validateWithZod(ApplyPatchInputUnionSchema, input);
			const patchInput =
				typeof validate === "string" ? validate : validate.input;

			// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the
			// VERIFIED mutation fact is captured on the ADDITIVE channel the
			// executor reports it on, and it travels with the result so the
			// progress classifier can tell a patch that advanced the
			// workspace from one that rewrote text with identical text.
			//
			// A host executor that reports NO fact leaves the fact absent.
			// Absence means "not established" — never "unchanged" — so the
			// incumbent behaviour is preserved for every such host.
			let mutation: ToolMutationFact | undefined;

			try {
				const result = await withTimeout(
					executor(
						{ input: patchInput },
						cwd,
						// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02:
						// the reporter travels on the tool context, which is
						// the channel the executor already reads.
						withMutationReporter(context, (fact) => {
							mutation = fact;
						}),
					),
					timeoutMs,
					`apply_patch timed out after ${timeoutMs}ms`,
				);

				// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 --
				// CORRECTION-01 (C1).
				//
				// THE CONTROL-PLANE FACT IS NOT MODEL-FACING CONTENT.
				//
				// The MODEL-facing content of this envelope is `result`
				// alone: the executor's own human-readable outcome.
				//
				// The predecessor attached the fact to the SAME envelope
				// object the runtime serializes into the provider-visible
				// tool result (`toPersistedToolResultContent`
				// JSON-serializes the whole output), so the fact DID
				// reach the provider request. That is control-plane
				// evidence leaking into model-facing content, and it gave
				// the model a field it could observe -- and therefore
				// attempt to influence.
				//
				// The fact is therefore NOT part of the model-facing
				// envelope. It is returned on the SEPARATE, control-plane
				// channel the runtime's progress classifier reads, and the
				// model-facing envelope carries no trace of it.
				// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 --
				// CORRECTION-01 (C1): the control-plane fact is returned on
				// the SEPARATE, non-model-facing channel. See
				// `withControlPlaneMutation` above.
				return {
					query: "apply_patch",
					result,
					success: true,
					...(mutation !== undefined ? { mutation } : {}),
				};
			} catch (error) {
				const msg = formatError(error);
				return {
					query: "apply_patch",
					result: "",
					error: `apply_patch failed: ${msg}`,
					success: false,
				};
			}
		},
	});
}

/**
 * Create the editor tool
 *
 * Supports controlled filesystem edits with create, replace, and insert commands.
 */
export function createEditorTool(
	executor: EditorExecutor,
	config: Pick<DefaultToolsConfig, "cwd" | "editorTimeoutMs"> = {},
): AgentTool<EditFileInput, ToolOperationResult> {
	const timeoutMs = config.editorTimeoutMs ?? 30000;
	const cwd = config.cwd ?? process.cwd();

	return createTool<EditFileInput, ToolOperationResult>({
		name: "editor",
		description:
			"An editor for controlled filesystem edits on the text file at the provided path. " +
			"Provide `insert_line` to insert `new_text` at a specific line number. " +
			"Otherwise, the tool replaces `old_text` with `new_text`, or creates the file with `new_text` if file does not exist. " +
			"Use this tool for making small, precise edits to existing files or creating new files over shell commands. If several edits to different files or non-overlapping regions are already known, emit multiple editor tool calls in the same response instead of serializing them across turns.",

		inputSchema: zodToJsonSchema(EditFileInputSchema),
		timeoutMs,
		retryable: false, // Editing operations are stateful and should not auto-retry
		maxRetries: 0,
		execute: async (input, context) => {
			const validatedInput = validateWithZod(EditFileInputSchema, input);
			const operation = validatedInput.insert_line == null ? "edit" : "insert";
			const sizeError = getEditorSizeError(validatedInput);

			if (sizeError) {
				return {
					query: `${operation}:${validatedInput.path}`,
					result: "",
					error: sizeError,
					success: false,
				};
			}

			// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the
			// VERIFIED mutation fact is captured on the ADDITIVE channel the
			// executor reports it on, and it travels with the result so the
			// progress classifier can tell a mutation that advanced the
			// destination from one that changed nothing.
			//
			// A host executor that reports NO fact leaves the fact absent.
			// Absence means "not established" — never "unchanged" — so the
			// incumbent behaviour is preserved for every such host.
			let mutation: ToolMutationFact | undefined;

			try {
				const result = await withTimeout(
					executor(
						validatedInput,
						cwd,
						// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02:
						// the reporter travels on the tool context, which is
						// the channel the executor already reads.
						withMutationReporter(context, (fact) => {
							mutation = fact;
						}),
					),
					timeoutMs,
					`Editor operation timed out after ${timeoutMs}ms`,
				);

				return {
					query: `${operation}:${validatedInput.path}`,
					result,
					success: true,
					// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 --
					// CORRECTION-01 (C1): the control-plane fact is NOT
					// model-facing content. See the apply_patch envelope
					// above for the full rationale.
					...(mutation !== undefined ? { mutation } : {}),
				};
			} catch (error) {
				const msg = formatError(error);
				return {
					query: `${operation}:${validatedInput.path}`,
					result: "",
					error: `Editor operation failed: ${msg}`,
					success: false,
				};
			}
		},
	});
}

/**
 * Create the skills tool
 *
 * Invokes a configured skill by name and optional arguments.
 */
export function createSkillsTool(
	executor: SkillsExecutorWithMetadata,
	config: Pick<DefaultToolsConfig, "skillsTimeoutMs"> = {},
): AgentTool<SkillsInput, string> {
	const timeoutMs = config.skillsTimeoutMs ?? 15000;
	// ACT-CLINEMM-MPS-06: read and normalize the bounded operator budget ONCE at
	// tool construction (config lifetime). An invalid/blank/out-of-range value
	// silently falls back to the default — never throws and never gates readiness.
	const catalogueBudget = resolveSkillCatalogueBudget();

	const baseDescription =
		"Execute a skill within the main conversation. " +
		"When users ask you to perform tasks, check if any available skills match. " +
		"When users reference a slash command, invoke it with this tool. " +
		'Input: `skill` (required) and optional `args`. Example: `skill: "pdf"`, `skill: "commit", args: "-m \\"Fix bug\\""`, `skill: "review-pr", args: "123"`, `skill: "ms-office-suite:pdf"`. ' +
		"When a skill matches the user's request, invoking this tool is a blocking requirement before any other response. " +
		"Never mention a skill without invoking this tool.";

	const tool = createTool<SkillsInput, string>({
		name: "skills",
		description: baseDescription,
		inputSchema: zodToJsonSchema(SkillsInputSchema),
		timeoutMs,
		retryable: false,
		maxRetries: 0,
		execute: async (input, context) => {
			const validatedInput = validateWithZod(SkillsInputSchema, input);
			return withTimeout(
				executor(
					validatedInput.skill,
					validatedInput.args || undefined,
					context,
				),
				timeoutMs,
				`Skills operation timed out after ${timeoutMs}ms`,
			);
		},
	});

	Object.defineProperty(tool, "description", {
		get() {
			const catalogue = formatSkillsCatalogue(
				executor.configuredSkills,
				catalogueBudget,
			);
			if (catalogue) {
				return `${baseDescription} Available skills: ${catalogue}.`;
			}
			return baseDescription;
		},
		enumerable: true,
		configurable: true,
	});

	return tool;
}

/**
 * ACT-CLINEMM-MPS-06: FAIR, reserve-first model-facing catalogue allocation.
 *
 * Replaces the MPS-02 greedy alphabetical description spend. The incumbent
 * defect was that once the FIRST description could not fit the remaining
 * aggregate budget, EVERY later description was omitted — an alphabetical
 * starvation that silently stripped the activation cues of the later-sorted
 * skills while keeping the early-sorted ones.
 *
 * The initial parameter values below are the first qualification for this ACT;
 * they are not previously measured optima.
 */

/** Default aggregate catalogue description budget (UTF-16 code units). */
export const DEFAULT_SKILL_CATALOGUE_MAX_CHARS = 4096;
/** Hard ceiling accepted from the operator override (UTF-16 code units). */
export const MAX_SKILL_CATALOGUE_MAX_CHARS = 16384;
/** Maximum per nonempty compact description (UTF-16 code units, incl. ellipsis). */
export const MAX_SKILL_DESCRIPTION_CHARS = 240;
/** Minimum description grant, or the whole shorter description if smaller. */
export const MIN_SKILL_DESCRIPTION_GRANT = 32;
/** Operator override environment variable (bounded, canonical decimal). */
export const SKILL_CATALOGUE_MAX_CHARS_ENV = "CLINE_SKILL_CATALOGUE_MAX_CHARS";
/** Description separator cost (" — ") in UTF-16 code units. */
const SKILL_DESCRIPTION_SEPARATOR_CHARS = 3;
/** Per-entry bounded demand ceiling (UTF-16 code units). */
const MAX_SKILL_DESCRIPTION_DEMAND = MAX_SKILL_DESCRIPTION_CHARS;

/**
 * Normalize the bounded operator budget override. Accepts ONLY a finite safe
 * integer within 0..16384 written as a canonical decimal string (`0` or a
 * non-zero-leading digit run). Blank, malformed, fractional, negative,
 * out-of-range or unsafe input falls back to the default — never throws and
 * never becomes a readiness prerequisite. Budget 0 means names-only, not
 * disabled skills.
 */
export function normalizeSkillCatalogueBudget(
	raw: string | undefined,
): number {
	if (raw === undefined) {
		return DEFAULT_SKILL_CATALOGUE_MAX_CHARS;
	}
	const trimmed = raw.trim();
	if (!/^(?:0|[1-9][0-9]*)$/.test(trimmed)) {
		return DEFAULT_SKILL_CATALOGUE_MAX_CHARS;
	}
	const parsed = Number(trimmed);
	if (!Number.isSafeInteger(parsed)) {
		return DEFAULT_SKILL_CATALOGUE_MAX_CHARS;
	}
	if (parsed < 0 || parsed > MAX_SKILL_CATALOGUE_MAX_CHARS) {
		return DEFAULT_SKILL_CATALOGUE_MAX_CHARS;
	}
	return parsed;
}

/** Read and normalize the operator override from the environment. */
export function resolveSkillCatalogueBudget(
	env: NodeJS.ProcessEnv = process.env,
): number {
	return normalizeSkillCatalogueBudget(env[SKILL_CATALOGUE_MAX_CHARS_ENV]);
}

/**
 * Clip `text` to at most `capacity` UTF-16 code units, appending the ellipsis
 * `…` when clipped. Never splits a surrogate pair and never emits a partial
 * ellipsis: when the safe prefix would end on a lone high surrogate the prefix
 * is shortened by one code unit so the rendered text is at most one code unit
 * shorter than the granted capacity. Ellipsis consumes allocation.
 */
function clipCatalogueText(text: string, capacity: number): string {
	if (capacity <= 0) {
		return "";
	}
	if (text.length <= capacity) {
		return text;
	}
	const ellipsis = "…"; // single UTF-16 code unit
	let prefixLen = capacity - ellipsis.length;
	if (prefixLen > 0) {
		const last = text.charCodeAt(prefixLen - 1);
		// High surrogate 0xD800..0xDBFF: drop it to avoid a broken pair.
		if (last >= 0xd800 && last <= 0xdbff) {
			prefixLen -= 1;
		}
	}
	if (prefixLen <= 0) {
		return capacity >= ellipsis.length ? ellipsis : "";
	}
	return `${text.slice(0, prefixLen)}${ellipsis}`;
}

/** A normalized model-facing catalogue entry (address + trimmed description). */
interface CatalogueEntry {
	address: string;
	description?: string;
}

/** Per-entry allocation detail produced by the pure allocator. */
export interface SkillCatalogueEntryAllocation {
	address: string;
	/** Bounded demand d_i in UTF-16 code units (0 when no description). */
	demand: number;
	/** Granted allocation in UTF-16 code units (0 when names-only). */
	grant: number;
	/** True when a description (clipped or whole) is rendered. */
	described: boolean;
}

/** Why descriptions were withheld (or not). */
export type SkillCatalogueDegradation =
	| "none"
	| "no-descriptions"
	| "budget-names-only"
	| "reserve-infeasible";

/** Structured, observation-independent result of the pure allocator. */
export interface SkillCatalogueAllocation {
	budget: number;
	nameFloor: number;
	eligible: number;
	demanded: number;
	described: number;
	degradation: SkillCatalogueDegradation;
	/** UTF-16 code units of the rendered catalogue. */
	utf16Length: number;
	/** UTF-8 bytes of the rendered catalogue. */
	utf8Bytes: number;
	entries: SkillCatalogueEntryAllocation[];
	/** The rendered catalogue string, or undefined when no eligible address. */
	catalogue: string | undefined;
}

/**
 * PURE fair reserve-first allocator/rendering seam for the model-facing
 * catalogue. No runtime I/O, no observation state, no body reads: it depends
 * only on `entries` and `maxChars`.
 *
 * Ordering is deterministic (address, then description) and presentation only —
 * never an allocation priority. Allocation depends on the address-length
 * multiset (through the name floor) and each entry's own bounded demand, so an
 * input reorder or an equal-length rename cannot give earlier names a better
 * grant.
 */
export function allocateSkillCatalogue(
	entries:
		| ReadonlyArray<{
				id: string;
				name: string;
				description?: string;
				disabled: boolean;
		  }>
		| undefined,
	maxChars: number = DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
): SkillCatalogueAllocation {
	const budget =
		Number.isSafeInteger(maxChars) &&
		maxChars >= 0 &&
		maxChars <= MAX_SKILL_CATALOGUE_MAX_CHARS
			? maxChars
			: DEFAULT_SKILL_CATALOGUE_MAX_CHARS;
	const addressable: CatalogueEntry[] = (entries ?? [])
		.filter((entry) => !entry.disabled)
		.map((entry) => ({
			address: entry.id.includes(":") ? entry.id : entry.name,
			description: entry.description?.trim() || undefined,
		}))
		.filter((entry) => entry.address.length > 0)
		.sort(
			(a, b) =>
				a.address.localeCompare(b.address) ||
				(a.description ?? "").localeCompare(b.description ?? "") ||
				0,
		);

	if (addressable.length === 0) {
		return {
			budget,
			nameFloor: 0,
			eligible: 0,
			demanded: 0,
			described: 0,
			degradation: "none",
			utf16Length: 0,
			utf8Bytes: 0,
			entries: [],
			catalogue: undefined,
		};
	}
	// Mandatory name floor: every eligible address, exactly once, plus ", ".
	const nameFloor =
		addressable.reduce((total, entry) => total + entry.address.length, 0) +
		2 * (addressable.length - 1);

	// Bounded demand per entry (0 when the entry has no description).
	const demands = addressable.map((entry) =>
		entry.description
			? clipCatalogueText(entry.description, MAX_SKILL_DESCRIPTION_DEMAND)
					.length
			: 0,
	);
	const demandedIdx = demands
		.map((d, index) => ({ d, index }))
		.filter((x) => x.d > 0);
	const demanded = demandedIdx.length;

	// Reserve the mandatory minimum for EVERY nonempty description before any
	// extra is allocated. This is what makes the allocation fair: an early
	// long description can never starve an equally eligible later one.
	let reserveSum = 0;
	for (const { d } of demandedIdx) {
		reserveSum +=
			SKILL_DESCRIPTION_SEPARATOR_CHARS +
			Math.min(MIN_SKILL_DESCRIPTION_GRANT, d);
	}

	const remaining = budget - nameFloor;
	let degradation: SkillCatalogueDegradation = "none";
	let grants: number[] = new Array(addressable.length).fill(0);
	if (demanded === 0) {
		degradation = "no-descriptions";
	} else if (remaining < reserveSum) {
		// Symmetric low-budget degradation: either EVERY nonempty description
		// receives its minimum, or NO description is emitted. Never emit
		// alphabetically-privileged descriptions while equally eligible later
		// ones are starved. Budget 0 lands here (names-only, not disabled).
		degradation = remaining < 0 ? "budget-names-only" : "reserve-infeasible";
	} else {
		const extra = remaining - reserveSum;
		const extraPerEntry = Math.floor(extra / demanded);
		grants = demands.map((d) => {
			if (d <= 0) {
				return 0;
			}
			const minGrant = Math.min(MIN_SKILL_DESCRIPTION_GRANT, d);
			return Math.min(d, minGrant + extraPerEntry);
		});
	}

	const entryAllocations: SkillCatalogueEntryAllocation[] = addressable.map(
		(entry, index) => {
			const demand = demands[index] ?? 0;
			const grant = grants[index] ?? 0;
			return {
				address: entry.address,
				demand,
				grant,
				described: demand > 0 && grant > 0,
			};
		},
	);

	const segments = addressable.map((entry, index) => {
		const alloc = entryAllocations[index];
		if (!alloc || !alloc.described) {
			return entry.address;
		}
		const renderedDescription = clipCatalogueText(
			entry.description ?? "",
			alloc.grant,
		);
		return `${entry.address} — ${renderedDescription}`;
	});
	const catalogue = segments.join(", ");

	return {
		budget,
		nameFloor,
		eligible: addressable.length,
		demanded,
		described: entryAllocations.filter((e) => e.described).length,
		degradation,
		utf16Length: catalogue.length,
		utf8Bytes: Buffer.byteLength(catalogue, "utf8"),
		entries: entryAllocations,
		catalogue,
	};
}

/**
 * Render the MODEL-facing discovery catalogue for the `skills` tool.
 *
 * Thin wrapper over the pure `allocateSkillCatalogue` seam. The body is NEVER
 * projected; only the compact, bounded description is.
 */
export function formatSkillsCatalogue(
	entries:
		| ReadonlyArray<{
				id: string;
				name: string;
				description?: string;
				disabled: boolean;
		  }>
		| undefined,
	maxChars: number = DEFAULT_SKILL_CATALOGUE_MAX_CHARS,
): string | undefined {
	return allocateSkillCatalogue(entries, maxChars).catalogue;
}

/**
 * An empty answer (dismissed, timed out, session torn
 * down) is an error so the model never assumes an answer the user did not give.
 */
function validateAskQuestionAnswer(
	answer: Awaited<ReturnType<AskQuestionExecutor>>,
): Awaited<ReturnType<AskQuestionExecutor>> {
	const answered =
		typeof answer === "string"
			? answer.trim()
			: answer.some((part) => part.type === "image" || part.text.trim());
	if (!answered) {
		throw new Error(
			"The user did not answer. Do not assume an answer: make a reasonable choice and say so, or stop and report what you need.",
		);
	}
	return answer;
}

/**
 * Create the ask_question tool
 *
 * Asks the user a single clarifying question with 2-5 selectable options.
 */
export function createAskQuestionTool(
	executor: AskQuestionExecutor,
): AgentTool<AskQuestionInput, Awaited<ReturnType<AskQuestionExecutor>>> {
	return {
		name: "ask_question",
		successContext:
			"The user has answered the question. Continue working on their task using that answer.",
		description:
			"Ask user a question for clarifying or gathering information needed to complete the task. " +
			"For example, ask the user clarifying questions about a key implementation decision. " +
			"You should only ask one question. " +
			"Provide an array of 2-5 options for the user to choose from. " +
			"Never include an option to toggle to Act mode. " +
			"The run continues after the user answers: keep working on the task using their answer.",
		inputSchema: zodToJsonSchema(AskQuestionInputSchema),
		retryable: false,
		maxRetries: 0,
		execute: async (input, context) => {
			const validatedInput = validateWithZod(AskQuestionInputSchema, input);
			const answer = await executor(
				validatedInput.question,
				validatedInput.options,
				context,
			);
			return validateAskQuestionAnswer(answer);
		},
	};
}

export function createSubmitAndExitTool(
	executor: VerifySubmitExecutor,
	config: Pick<DefaultToolsConfig, "submitTimeoutMs"> = {},
): AgentTool<SubmitInput, string> {
	const timeoutMs = config.submitTimeoutMs ?? 15000;

	return createTool<SubmitInput, string>({
		name: "submit_and_exit",
		description:
			"Submit the final answer and exit the conversation. " +
			"For example, submit a summary of the investigation and confirm the issue is resolved. " +
			"You should only submit once all necessary steps are completed AND you have verified the result by execution. " +
			"Before calling this, re-read the task, then confirm from your own tool output that every required file exists at the specified path and that its contents match the expected format, data types, and values. " +
			"If the task provides tests, run them and confirm they pass; if it does not, run your own solution end to end and read the output back as evidence. " +
			"Do not submit on the assumption that your solution works — submit because you have observed evidence that it does. " +
			"Provide a summary of the investigation and confirm the issue is resolved.",
		inputSchema: zodToJsonSchema(SubmitInputSchema),
		lifecycle: {
			completesRun: true,
		},
		timeoutMs,
		retryable: false,
		maxRetries: 0,
		execute: async (input, context) => {
			const validatedInput = validateWithZod(SubmitInputSchema, input);
			return withTimeout(
				executor(validatedInput.summary, validatedInput.verified, context),
				timeoutMs,
				`submit_and_exit timed out after ${timeoutMs}ms`,
			);
		},
	});
}

// =============================================================================
// Default Tools Factory
// =============================================================================

/**
 * Create a set of default tools for an agent
 *
 * This function creates the default tools based on the provided configuration
 * and executors. Only tools that are enabled AND have an executor provided
 * will be included in the returned array.
 *
 * @example
 * ```typescript
 * import { Agent, createDefaultTools } from "@cline/core"
 * import * as fs from "fs/promises"
 * import { exec } from "child_process"
 *
 * const tools = createDefaultTools({
 *   executors: {
 *     readFile: async ({ path }) => fs.readFile(path, "utf-8"),
 *     bash: async (cmd, cwd) => {
 *       return new Promise((resolve, reject) => {
 *         exec(cmd, { cwd }, (err, stdout, stderr) => {
 *           if (err) reject(new Error(stderr || err.message))
 *           else resolve(stdout)
 *         })
 *       })
 *     },
 *   },
 *   enableReadFiles: true,
 *   enableBash: true,
 *   enableSearch: false, // Disabled
 *   enableWebFetch: false, // Disabled
 *   cwd: "/path/to/project",
 * })
 *
 * const agent = new Agent({
 *   // ... provider config
 *   tools,
 * })
 * ```
 */
export function createDefaultTools(
	options: CreateDefaultToolsOptions,
): AgentTool[] {
	const {
		executors,
		enableReadFiles = true,
		enableSearch = true,
		enableBash = true,
		enableWebFetch = true,
		enableApplyPatch = false,
		enableEditor = true,
		enableSkills = true,
		enableAskQuestion = true,
		enableSubmitAndExit = false,
		...config
	} = options;

	const tools: AgentTool<never, unknown>[] = [];

	// Add read_files tool if enabled and executor provided
	if (enableReadFiles && executors.readFile) {
		tools.push(createReadFilesTool(executors.readFile, config));
	}

	// Add search_codebase tool if enabled and executor provided
	if (enableSearch && executors.search) {
		tools.push(createSearchTool(executors.search, config));
	}

	// Add run_commands tool if enabled and executor provided
	if (enableBash && executors.bash) {
		tools.push(createShellTool(executors.bash, config));
	}

	// Add fetch_web_content tool if enabled and executor provided
	if (enableWebFetch && executors.webFetch) {
		tools.push(createWebFetchTool(executors.webFetch, config));
	}

	// Add editor tool if enabled and executor provided,
	// else check if apply_patch tool is enabled and executor provided
	// NOTE: Do not enable two similar tools at the same time.
	if (enableEditor && executors.editor) {
		tools.push(createEditorTool(executors.editor, config));
	} else if (enableApplyPatch && executors.applyPatch) {
		tools.push(createApplyPatchTool(executors.applyPatch, config));
	}

	// Add skills tool if enabled and executor provided
	if (enableSkills && executors.skills) {
		tools.push(createSkillsTool(executors.skills, config));
	}

	const submitExecutor = enableSubmitAndExit ? executors.submit : undefined;

	// Add ask_question tool if enabled and executor provided.
	//
	// ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01: operator interaction
	// eligibility and terminal-completion availability are INDEPENDENT
	// capabilities. The ask executor (`ToolExecutors.askQuestion`) and the
	// submit executor (`ToolExecutors.submit`) are separate executors, wired
	// separately by the host (e.g. the VS Code host supplies both at
	// `vscode-session-host.ts:412-413` and `:440`).
	//
	// The previous `!submitExecutor` clause — introduced by commit 4ba11c3ce
	// ("fix: wire submit_and_exit completion policy (#9)") — coupled the two
	// and therefore removed structured operator interaction from every
	// session that also had terminal completion. It was a HISTORICAL
	// IMPLEMENTATION CONSTRAINT, not an executor invariant and not a headless
	// policy: a headless host supplies NO ask executor, so it registers no
	// `ask_question` regardless of this gate. Executor AVAILABILITY is the
	// existing interactive/headless discriminator, and it is preserved here.
	//
	// Removing the clause restores `ask_question` alongside `submit_and_exit`
	// without weakening either: `submit_and_exit` keeps its own enable flag,
	// its own executor requirement, its `completesRun` lifecycle and its
	// completion gates, and `ask_question` still requires BOTH
	// `enableAskQuestion` and a real ask executor.
	if (enableAskQuestion && executors.askQuestion) {
		tools.push(createAskQuestionTool(executors.askQuestion));
	}

	// Add submit_and_exit tool if enabled and executor provided
	if (submitExecutor) {
		tools.push(createSubmitAndExitTool(submitExecutor, config));
	}

	return tools as unknown as AgentTool[];
}
