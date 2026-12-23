// ACT-MYC-CLINEMM02-C — Session-start prime automation.
//
// The smallest safe lifecycle slice: when a Cline session starts (the
// canonical `SdkSessionLifecycle.startNewSession` seam installs a fresh
// `activeSession`), invoke `myc prime` over the session-bound MCP
// transport and record the result.
//
// Why this and only this:
//   - `myc prime` is the ONLY myc lifecycle operation that is BOTH a
//     real callable operation (CLI + MCP) AND observable from a
//     real ClineMM lifecycle seam (the canonical "new session
//     installed" site). Other candidate operations are deferred for
//     documented reasons (see .factory/evidence/ACT-MYC-CLINEMM02-C/01-recon.md).
//   - The prime result is recorded for diagnostic observability
//     (`ExtensionState.mycPrimeAutomation`). It is NOT injected into
//     the model's initial context in this ACT — that requires a
//     `StartSessionBootstrap` shape change that is
//     `REQUIRES_SEPARATE_DESIGN`.
//
// Failure behavior: `DEGRADED_WITH_DIAGNOSTIC`.
//   - On any error (MCP unavailable, spawn failure, callTool error,
//     JSON parse failure) the helper records `status: "failed"` and
//     the underlying error message, AND emits a `Logger.warn`.
//   - The session proceeds normally; no model-visible impact.

import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js"
import type { McpHub } from "@/services/mcp/McpHub"
import { Logger } from "@/shared/services/Logger"
import { resolveMycRecallProvenanceEnabled } from "./dogfood-feature-activation"
import { recordMycEvaluation } from "./myc-evaluation-recorder"
import { recordMycPrimeLiveAcquisition, startMycPrimeLiveDiag } from "./myc-prime-live-diag"
import { buildMycRecallProvenance, type MycRecallProvenance } from "./myc-recall-provenance"

/**
 * ACT-MYC-CLINEMM-AUTOMATIC-PRIME-MCP-TOOL-CALL-REPAIR01: typed-error
 * discriminator. Inspects the structured `McpError` shape (and the
 * SDK's exported `ErrorCode` enum) to classify a `client.request`
 * throw into one of the bounded `MycPrimeLiveAcquisitionFailureClass`
 * `tool_call` sub-modes. Returns `undefined` when the error does not
 * carry enough structure to classify (string-prefix detection only —
 * a back-compat path).
 *
 * ACT-MYC-CLINEMM03-AUTOMATIC-PRIME-TOOL-NAME-REPAIR01: added
 * `unknown_tool` for `McpError(code=InvalidParams)` whose message
 * carries the canonical `unknown tool 'X'` prefix. The published
 * myc MCP server returns this exact shape (`-32602: unknown tool
 * 'prime'`) when the automatic session-start prime is invoked with
 * a tool name the server does not export. The LIVE dump established
 * this as the FIRST divergence; collapsing it to `client_request_failed`
 * (as the prior discriminator did) hid the real cause and prevented
 * the RED witness from being reproducible.
 *
 * Priority order (highest specificity first):
 *   1. `ErrorCode.RequestTimeout`                          → `tool_timeout`
 *   2. `ErrorCode.MethodNotFound`                          → `method_not_found`
 *   3. `ErrorCode.InvalidParams` AND message contains the canonical
 *      `unknown tool` substring (the MCP server's unknown-tool "shape";
 *      the SDK's `McpError` constructor prefixes the message with
 *      `MCP error <code>: `, so the literal starts AFTER the prefix —
 *      e.g. `MCP error -32602: unknown tool 'prime'`)  → `unknown_tool`
 *   4. any other typed `McpError`                          → `client_request_failed`
 *      (the catch-all is preserved for back-compat with AF-RED-05; the
 *      discriminator tree can be tightened in a future ACT to split
 *      into specific codes like `send_failed`, `connection_closed`,
 *      etc.)
 *   5. non-typed `Error`                                   → `client_request_failed`
 *   6. undefined                                            → `client_request_failed`
 *      (defensive)
 */
function classifyToolCallFailure(error: unknown): "tool_timeout" | "method_not_found" | "unknown_tool" | "client_request_failed" {
	if (error instanceof McpError) {
		if (error.code === ErrorCode.RequestTimeout) {
			return "tool_timeout"
		}
		if (error.code === ErrorCode.MethodNotFound) {
			return "method_not_found"
		}
		if (
			error.code === ErrorCode.InvalidParams &&
			typeof error.message === "string" &&
			// ACT-MYC-CLINEMM03-AUTOMATIC-PRIME-TOOL-NAME-REPAIR01: the MCP SDK
			// McpError constructor prefixes every error with `MCP error <code>: `,
			// so the canonical `unknown tool 'X'` substring appears AFTER the
			// prefix (e.g. the LIVE dump: `MCP error -32602: unknown tool 'prime'`).
			// Use a substring check, not a prefix check, to catch the canonical
			// MCP error shape.
			error.message.includes("unknown tool")
		) {
			return "unknown_tool"
		}
	}
	return "client_request_failed"
}

/**
 * ACT-MYC-CLINEMM-AUTOMATIC-PRIME-MCP-TOOL-CALL-REPAIR01: inspect
 * the raw MCP `tools/call` response for `isError: true`. The SDK
 * preserves this flag at the JSON-RPC layer (it indicates a
 * tool-handler error, NOT a transport failure). Returns the closed-set
 * failure class iff the response is a completed-but-error result.
 */
function classifyToolReturnedError(response: unknown): boolean {
	return Boolean(response && typeof response === "object" && (response as { isError?: unknown }).isError === true)
}

/**
 * Conventional server names for the `myc` MCP server. The user names
 * their MCP server whatever they want — but `myc mcp` is always served
 * as an MCP server whose tool profile is documented as including
 * `prime`. We look for these names (in order) when checking whether
 * prime automation is applicable to the current McpHub configuration.
 * Users who rename their myc server can opt out of prime automation
 * by renaming — the automation is a no-op when no matching server is
 * configured.
 */
export const MYC_MCP_SERVER_NAMES: readonly string[] = ["myc", "myc-mcp"] as const

export type MycPrimeStatus = "pending" | "ok" | "failed" | "skipped"

export interface MycPrimeResult {
	sessionId: string
	status: MycPrimeStatus
	text?: string
	error?: string
	ts: number
	/**
	 * ACT-CLINEMM-HAA-05-02: the bounded RECALL-PROVENANCE record of the
	 * acquired recall, minted at THIS acquisition (the content that was
	 * actually consumed) and NEVER reconstructed from later state.
	 *
	 * PRESENT only when the recall-provenance capability is enabled by the
	 * dogfood feature registry (or an explicit operator override) AND the
	 * acquisition produced a consumed text. Its ABSENCE is the honest
	 * "no provenance recorded" state — never a complete observation.
	 */
	provenance?: MycRecallProvenance
}

export interface RunMycPrimeInput {
	sessionId: string
	cwd?: string
	mcpHub: McpHub
	signal?: AbortSignal
	/** Optional override for the MCP server name. Defaults to MYC_MCP_SERVER_NAMES[0]. */
	serverName?: string
	/** Optional budget forwarded to `myc prime --budget`. Defaults to 2000. */
	budget?: number
	/** Optional repo slug forwarded to `myc prime --repo`. */
	repo?: string
}

const PRIME_FORMAT = "agent" as const

/**
 * Module-level singleton recorder. Holds the latest prime result per
 * session id. Webview state pulls `mycPrimeAutomation` from the active
 * session id at every state push.
 *
 * Cardinality invariant: at most ONE result per sessionId. A second
 * `runMycPrimeOnSessionStart` for the same sessionId OVERWRITES the
 * prior entry — and is logged as a duplicate. This is the
 * `recordMycPrimeResult` side of the "no duplicate prime beyond frozen
 * cardinality" rule (C10).
 */
const lastResultBySessionId = new Map<string, MycPrimeResult>()

/**
 * Resolve which configured MCP server should be treated as `myc`.
 * Looks up the McpHub's connection list and returns the first server
 * whose name matches the conventional myc names (case-sensitive).
 * Returns undefined when no myc server is configured — the caller is
 * then expected to record `status: "skipped"`.
 */
export function resolveMycServerName(mcpHub: McpHub, override?: string): string | undefined {
	if (override !== undefined) {
		return override
	}
	const servers = mcpHub.getServers()
	for (const candidate of MYC_MCP_SERVER_NAMES) {
		if (servers.some((s) => s.name === candidate)) {
			return candidate
		}
	}
	return undefined
}
/**
 * Run `myc prime` for the given session over the session-bound MCP
 * transport. Returns the recorded result (also recorded on the
 * module-level singleton). Never throws — all errors are captured
 * into `result.status = "failed"` and `result.error`.
 *
 * The function:
 *   1. Looks up the configured `myc` MCP server (no-op if absent).
 *   2. Calls `mcpHub.callTool(serverName, "myc_prime", args, ulid, signal, sessionId)`.
 *      The `sessionId` arg is the load-bearing sixth argument —
 *      it triggers `ensureSessionConnection(sessionId)` which lazily
 *      spawns the per-session child with `MYC_SESSION_ID` injected.
 *      The advertised tool name on the real published myc MCP server
 *      is `myc_prime` (not `prime`) — see
 *      ACT-MYC-CLINEMM03-AUTOMATIC-PRIME-TOOL-NAME-REPAIR01.
 *   3. Parses the first text content block as the prime text.
 *   4. On success, records `status: "ok"` with the parsed text.
 *   5. On any error, records `status: "failed"` with the error message
 *      and emits a `Logger.warn`.
 *
 * This function is SAFE TO CALL from any lifecycle seam that holds a
 * canonical `sessionId`. It does NOT mutate any global state, does
 * NOT block the calling task, and does NOT change any model-visible
 * behavior on failure.
 */
export async function runMycPrimeOnSessionStart(input: RunMycPrimeInput): Promise<MycPrimeResult> {
	const { sessionId, cwd, mcpHub, signal, serverName: serverNameOverride, budget, repo } = input
	const ts = Date.now()
	const serverName = resolveMycServerName(mcpHub, serverNameOverride)
	// ACT-MYC-CLINEMM03-LIVE-DIAG01: ensure a fresh diagnostic entry for
	// every prime acquisition attempt. No-op when diag is disabled.
	startMycPrimeLiveDiag(sessionId)

	if (!serverName) {
		const result: MycPrimeResult = {
			sessionId,
			status: "skipped",
			error: `No myc MCP server configured (looked for ${MYC_MCP_SERVER_NAMES.join(", ")}).`,
			ts,
		}
		recordMycPrimeResult(result)
		// ACT-MYC-CLINEMM03-LIVE-DIAG01: observe acquisition outcome. The
		// diagnostic entry is already initialized by
		// `startMycPrimeLiveDiag` above. This call is a no-op when diag
		// is disabled.
		//
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-ACQUISITION-FAILURE01: tag the
		// observation with `phase=registration_lookup` (no
		// failureClass — skipped is not a failure, so the absence of
		// failureClass is itself a discriminator). The session-bound
		// MCP child was never reached, so
		// `sessionConnectionStatus="not_attempted"`.
		recordMycPrimeLiveAcquisition(sessionId, {
			attempted: true,
			serverDetected: false,
			status: "skipped",
			textPresent: false,
			textBytes: 0,
			error: result.error,
			phase: "registration_lookup",
			sessionConnectionStatus: "not_attempted",
			toolFound: false,
		})
		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the prime
		// ACQUISITION at its production owner (this module). The
		// recorder is dogfood-only (a strict no-op when disabled) and
		// records bounded metadata only — NEVER the prime text. The
		// acquisition is counted exactly ONCE per attempt, so the
		// automatic prime cannot double-count.
		recordMycEvaluation(sessionId, "prime_acquisition", {
			toolName: "myc_prime",
			resultClass: "empty",
			resultCount: 0,
			outputBytes: 0,
			detail: "skipped",
		})
		// Not an error — silent skip when myc is not configured.
		return result
	}

	const ulid = `prime-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
	const args: Record<string, unknown> = {
		session: sessionId,
		format: PRIME_FORMAT,
	}
	if (typeof budget === "number") {
		args.budget = budget
	}
	if (typeof repo === "string" && repo.length > 0) {
		args.repo = repo
	}

	try {
		// ACT-MYC-CLINEMM03-AUTOMATIC-PRIME-TOOL-NAME-REPAIR01: the
		// published myc MCP server advertises the tool as `myc_prime`,
		// NOT `prime`. A real-installed invocation of `"prime"` returns
		// `MCP error -32602: unknown tool 'prime'` (InvalidParams),
		// which the typed-error classifier below now discriminates as
		// `failureClass=unknown_tool`. The legacy `"prime"` literal
		// collapsed silently into `client_request_failed` and masked the
		// real cause. Fix is one token; ablation back to `"prime"`
		// re-exposes `unknown tool 'prime'` deterministically.
		const response = await mcpHub.callTool(serverName, "myc_prime", args, ulid, signal, sessionId)
		const content = (response as { content?: unknown }).content
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-MCP-TOOL-CALL-REPAIR01:
		// detect `response.isError === true` BEFORE the result-parse branch.
		// A completed-but-error response is a tool-handler error at the
		// JSON-RPC layer, NOT a transport failure. It must be classified
		// as `phase=tool_call, failureClass=tool_returned_error`, NOT as
		// `phase=result_parse, failureClass=non_text_response`. The
		// response carries the SDK's structured error; the helper does
		// not synthesize one.
		if (classifyToolReturnedError(response)) {
			const result: MycPrimeResult = {
				sessionId,
				status: "failed",
				error: `myc prime returned an isError=true result (cwd=${cwd ?? "<unset>"}).`,
				ts,
			}
			recordMycPrimeResult(result)
			recordMycPrimeLiveAcquisition(sessionId, {
				attempted: true,
				serverDetected: true,
				status: "failed",
				textPresent: false,
				textBytes: 0,
				error: result.error,
				phase: "tool_call",
				failureClass: "tool_returned_error",
				sessionConnectionStatus: "unavailable",
				toolFound: false,
			})
			Logger.warn("[MycPrimeAutomation] prime returned isError=true response:", response)
			// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: the failed
			// acquisition is recorded at its production owner. Bounded
			// metadata only — the response body is never recorded.
			recordMycEvaluation(sessionId, "prime_acquisition", {
				toolName: "myc_prime",
				resultClass: "error",
				resultCount: 0,
				outputBytes: 0,
				detail: "tool_returned_error",
			})
			return result
		}
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-ACQUISITION-FAILURE01:
		// discriminate the three result-parse failure modes (H5):
		//   - missing_content: response.content is undefined or non-array
		//   - non_text_response: content array has no {type:"text"} block
		//   - empty_text: text-block exists but text === "" or not a string
		// The previous code collapsed all three into a single
		// `status="failed"` + `error="myc prime returned an empty/non-text
		// response..."` and was indistinguishable from H4 tool_call
		// failures at the readout level.
		const parseErrorCode = !Array.isArray(content)
			? "missing_content"
			: (() => {
					const firstTextBlock = content.find((c) => c?.type === "text") as
						| { type?: string; text?: unknown }
						| undefined
					if (!firstTextBlock) {
						return "non_text_response"
					}
					const text = firstTextBlock.text
					if (typeof text !== "string" || text.length === 0) {
						return "empty_text"
					}
					return undefined
				})()
		if (parseErrorCode) {
			const result: MycPrimeResult = {
				sessionId,
				status: "failed",
				error: `myc prime returned an empty/non-text response (cwd=${cwd ?? "<unset>"}).`,
				ts,
			}
			recordMycPrimeResult(result)
			// ACT-MYC-CLINEMM03-LIVE-DIAG01: observe empty / non-text
			// response. `serverDetected=true` is required so the live
			// diagnostic distinguishes "no myc server configured" from
			// "myc server responded empty" — these collapse to the same
			// `status="failed"` for the recorder but are different
			// broken boundaries (Case A above).
			//
			// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-ACQUISITION-FAILURE01: tag
			// the observation with `phase=result_parse` and the
			// discriminating `failureClass` so H5 has its own
			// discriminator distinct from H4 (tool_call failures). The
			// session-bound child was reached (so
			// `sessionConnectionStatus="spawned"`); the tool was found
			// (so `toolFound=true`); only the result parser failed.
			recordMycPrimeLiveAcquisition(sessionId, {
				attempted: true,
				serverDetected: true,
				status: "failed",
				textPresent: false,
				textBytes: 0,
				error: result.error,
				phase: "result_parse",
				failureClass: parseErrorCode,
				sessionConnectionStatus: "spawned",
				toolFound: true,
			})
			Logger.warn("[MycPrimeAutomation] prime returned empty response:", response)
			// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: the failed
			// acquisition is recorded at its production owner. Bounded
			// metadata only — the response body is never recorded.
			recordMycEvaluation(sessionId, "prime_acquisition", {
				toolName: "myc_prime",
				resultClass: "error",
				resultCount: 0,
				outputBytes: 0,
				detail: parseErrorCode,
			})
			return result
		}
		// The closure above classified `parseErrorCode` as undefined for
		// the success branch. Re-derive the text so the existing
		// downstream code path can stay bit-identical.
		const firstTextBlock = (content as Array<{ type?: string; text?: string }>).find((c) => c?.type === "text")
		const text = firstTextBlock?.text
		if (typeof text !== "string" || text.length === 0) {
			// Defensive: should be unreachable because parseErrorCode was
			// undefined; covered separately to preserve the existing
			// type-narrowing invariant for `text`.
			const result: MycPrimeResult = {
				sessionId,
				status: "failed",
				error: `myc prime returned an empty/non-text response (cwd=${cwd ?? "<unset>"}).`,
				ts,
			}
			recordMycPrimeResult(result)
			recordMycPrimeLiveAcquisition(sessionId, {
				attempted: true,
				serverDetected: true,
				status: "failed",
				textPresent: false,
				textBytes: 0,
				error: result.error,
				phase: "result_parse",
				failureClass: "empty_text",
				sessionConnectionStatus: "spawned",
				toolFound: true,
			})
			Logger.warn("[MycPrimeAutomation] prime returned empty response (defensive):", response)
			return result
		}
		const result: MycPrimeResult = {
			sessionId,
			status: "ok",
			text,
			ts,
		}
		// ACT-CLINEMM-HAA-05-02: bind the RECALL PROVENANCE at the acquisition
		// that actually consumed the content. The record is minted from
		// HOST-KNOWN inputs only (the host-owned session occurrence, the
		// host-requested scope, the source identity and the digest of the
		// consumed text). Nothing is inferred about the backend. Enabled by
		// the dogfood feature registry; when the capability is OFF the result
		// is byte-identical to the incumbent shape (no provenance field).
		if (resolveMycRecallProvenanceEnabled()) {
			result.provenance = buildMycRecallProvenance({
				sessionId,
				occurrenceTs: ts,
				serverName,
				toolName: "myc_prime",
				consumedText: text,
				cwd,
				repo,
			})
		}
		recordMycPrimeResult(result)
		// ACT-MYC-CLINEMM03-LIVE-DIAG01: observe successful non-empty
		// prime. `textBytes` records size only — the prime text itself
		// is NEVER stored in the diagnostic.
		//
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-ACQUISITION-FAILURE01: tag
		// the success observation with `toolFound=true` and
		// `sessionConnectionStatus="spawned"` so a downstream post-mortem
		// can confirm the tool was reached. `phase="tool_call"` is
		// the boundary the observation reached (the result parser then
		// succeeds — no `failureClass` is set because the call
		// succeeded).
		recordMycPrimeLiveAcquisition(sessionId, {
			attempted: true,
			serverDetected: true,
			status: "ok",
			textPresent: true,
			textBytes: Buffer.byteLength(text, "utf8"),
			phase: "tool_call",
			sessionConnectionStatus: "spawned",
			toolFound: true,
		})
		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: the successful
		// acquisition is recorded at its production owner. ONLY the
		// measurable byte size is recorded — NEVER the prime text
		// itself, never the memory bodies.
		recordMycEvaluation(sessionId, "prime_acquisition", {
			toolName: "myc_prime",
			resultClass: "success",
			resultCount: 1,
			outputBytes: Buffer.byteLength(text, "utf8"),
			detail: "ok",
		})
		return result
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		const result: MycPrimeResult = {
			sessionId,
			status: "failed",
			error: `myc prime failed: ${message}`,
			ts,
		}
		recordMycPrimeResult(result)
		// ACT-MYC-CLINEMM03-LIVE-DIAG01: observe caught failure. The
		// helper itself never throws, so a `recordMycPrimeLiveAcquisition`
		// after the catch is safe even on the unhappy path.
		//
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-ACQUISITION-FAILURE01: tag
		// the failure observation. Without splitting the `phase` and
		// `failureClass` here, this catch was the SINGLE collapse point
		// for H2 (session_connection failure: ensureSessionConnection
		// throws) and H4 (tool_call failure: client.request throws).
		//
		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-MCP-TOOL-CALL-REPAIR01: the
		// H4 collapse was further refined. Previously every
		// `client.request` throw was tagged `failureClass=client_request_failed`
		// regardless of the typed error shape. The repair uses the
		// structured `McpError.code` discriminator (priority order:
		// RequestTimeout → tool_timeout, MethodNotFound → method_not_found,
		// other → client_request_failed). The H2 error path is preserved
		// unchanged: ensureSessionConnection throws/re-throws with a
		// "No per-session connection available" prefix; the catch
		// discriminates that prefix BEFORE the typed-error inspector,
		// because a session-connection error should NOT be classified
		// as any tool_call sub-mode.
		const isSessionConnectionUnavailable =
			typeof message === "string" && message.startsWith("No per-session connection available")
		const phase = isSessionConnectionUnavailable ? "session_connection" : "tool_call"
		const failureClass = isSessionConnectionUnavailable ? "no_static_connection" : classifyToolCallFailure(error)
		recordMycPrimeLiveAcquisition(sessionId, {
			attempted: true,
			serverDetected: true,
			status: "failed",
			textPresent: false,
			textBytes: 0,
			error: result.error,
			phase,
			failureClass,
			sessionConnectionStatus: "unavailable",
			toolFound: false,
		})
		Logger.warn(`[MycPrimeAutomation] prime failed for session=${sessionId}:`, error)
		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: the failed
		// acquisition is recorded at its production owner. Bounded
		// metadata only — the error message body is NOT recorded (only
		// the bounded phase / failureClass discriminators).
		recordMycEvaluation(sessionId, "prime_acquisition", {
			toolName: "myc_prime",
			resultClass: "error",
			resultCount: 0,
			outputBytes: 0,
			detail: failureClass,
		})
		return result
	}
}

/**
 * Record the latest prime result for a sessionId. Subsequent calls
 * for the same sessionId overwrite (and log a duplicate warning).
 *
 * Pure side-effect: mutates the module-level singleton map. Intended
 * for use by both the helper (above) AND by any test that wants to
 * seed a synthetic result.
 */
export function recordMycPrimeResult(result: MycPrimeResult): void {
	const prior = lastResultBySessionId.get(result.sessionId)
	if (prior) {
		Logger.warn(
			`[MycPrimeAutomation] overwriting prior prime result for session=${result.sessionId} ` +
				`(prior.status=${prior.status}, new.status=${result.status}). ` +
				`This violates the cardinality-1 invariant.`,
		)
	}
	lastResultBySessionId.set(result.sessionId, result)
}

/**
 * Lookup the latest prime result for a sessionId. Returns undefined
 * when no prime has been recorded for that session.
 */
export function getMycPrimeResult(sessionId: string): MycPrimeResult | undefined {
	return lastResultBySessionId.get(sessionId)
}

/**
 * Drop all recorded prime results. Test-only helper.
 */
export function __resetMycPrimeResultsForTests(): void {
	lastResultBySessionId.clear()
}
