/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — subprocess isolation for CLI candidates.
 *
 * The CUE and Dhall candidates run as CHILD PROCESSES of the host. A child
 * process inherits the parent's environment by default, which would expose
 * host secrets to a policy (Dhall's `env:VAR` builtin reads them).
 *
 * This module builds a MINIMAL environment for such child processes so that
 * the capability boundary is enforced by PROCESS ISOLATION rather than by
 * hope. The environment deliberately omits every inherited variable.
 */

import { existsSync, mkdtempSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { tmpdir } from "node:os"
import { join } from "node:path"

const SAFE_ENV_KEYS = ["PATH", "TMPDIR", "HOME", "XDG_CACHE_HOME", "LANG", "LC_ALL"]

/**
 * Build an isolated environment. Only explicitly safe keys survive; no
 * inherited secret is passed through.
 */
export const isolatedEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
	const scratch = mkdtempSync(join(tmpdir(), "hep-isolation-"))
	const env: NodeJS.ProcessEnv = {
		PATH: "/usr/bin:/bin",
		HOME: scratch,
		TMPDIR: scratch,
		XDG_CACHE_HOME: join(scratch, "cache"),
	}
	for (const key of SAFE_ENV_KEYS) {
		if (key === "PATH" || key === "HOME" || key === "TMPDIR" || key === "XDG_CACHE_HOME") continue
		const value = process.env[key]
		if (value !== undefined) env[key] = value
	}
	return { ...env, ...extra }
}

/** Canary variable name used by the environment-secret witness. */
export const ENV_CANARY = "HEP_CANARY_SECRET"
export const ENV_CANARY_VALUE = "canary-value-42"

/**
 * OS-level process isolation (macOS `sandbox-exec`).
 *
 * The Dhall CLI resolves imports itself, so a sanitised environment alone does
 * NOT bound its reach: a policy can read an absolute path or fetch a remote
 * URL. Measured: `dhall text --file p.dhall` with an absolute-path import
 * returned the contents of a file outside the working directory, and an
 * `http://` import returned a live loopback payload.
 *
 * The capability boundary is therefore enforced by a sandbox PROFILE, not by
 * the host's input contract: the child may read ONLY the policy working
 * directory (and the evaluator binary itself) and may not use the network.
 */
export interface SandboxSpec {
	/** Directories the child may READ. */
	readonly readPaths: readonly string[]
	/** The command the child executes. */
	readonly command: string
	/** Arguments for the command. */
	readonly args: readonly string[]
}

/**
 * Build the sandbox invocation for a command.
 *
 * Returns the argv to spawn. If `sandbox-exec` is unavailable the caller
 * must NOT silently fall back to an unsandboxed spawn: the capability
 * boundary would then be unenforced, so the caller must treat that as a
 * failure of the isolation guarantee.
 */
export const sandboxCommand = (
	spec: SandboxSpec,
): { argv: string[]; sandboxed: boolean } | { argv: string[]; sandboxed: false; reason: string } => {
	const profile = [
		"(version 1)",
		"(allow default)",
		// No network at all: no outbound sockets, no DNS.
		"(deny network*)",
		// No reading outside the explicitly allowed paths.
		"(deny file-read*)",
		...spec.readPaths.map((path) => `(allow file-read* (subpath "${path}"))`),
		// Path metadata is always needed to resolve a path at all.
		"(allow file-read-metadata)",
	].join("\n")
	const binary = "/usr/bin/sandbox-exec"
	if (!existsSync(binary)) {
		return { argv: [spec.command, ...spec.args], sandboxed: false, reason: "sandbox-exec is unavailable" }
	}
	return {
		argv: [binary, "-p", profile, spec.command, ...spec.args],
		sandboxed: true,
	}
}
