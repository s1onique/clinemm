/**
 * ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01
 *
 * The ClineMM VS Code extension is Act-only: planning is a normal
 * conversational task, not a separate execution mode.
 *
 * The shared CLI/SDK `Mode` union and the legacy serialized protocol/state
 * shapes stay compatible (a legacy persisted "plan" selection or an old
 * Plan-mode session/history must still load and remain readable), but the
 * VS Code host resolves a single EFFECTIVE mode for local execution and for
 * the webview state: Act.
 *
 * These helpers are the host-owned normalization authority. They deliberately
 * do not delete the `Mode` type or mutate shared packages.
 */
import type { Mode } from "./storage/types"

/** The single effective mode for VS Code local execution and webview state. */
export const VSCODE_ACT_ONLY_MODE: Mode = "act"

/**
 * Normalize a persisted or requested `Mode` to the VS Code effective mode.
 *
 * Any legacy "plan" selection collapses to "act". The `Mode` parameter is
 * accepted so callers can pass raw persisted values; the result is always the
 * effective Act mode.
 */
export function normalizeVscodeMode(_mode: Mode | string | undefined): Mode {
	return VSCODE_ACT_ONLY_MODE
}

/**
 * The effective mode for VS Code local execution / webview state.
 *
 * Kept as a function (not a bare constant read) so call sites read an
 * explicit authority rather than an ambient string.
 */
export function resolveVscodeEffectiveMode(): Mode {
	return VSCODE_ACT_ONLY_MODE
}

/**
 * True when a requested mode names the retired Plan mode.
 *
 * Used by the RPC/command refusal paths to reject Plan deterministically
 * without changing state, consuming a draft, rebuilding a session or
 * submitting a turn.
 */
export function isRetiredPlanMode(mode: Mode | string | undefined): boolean {
	return mode === "plan"
}
