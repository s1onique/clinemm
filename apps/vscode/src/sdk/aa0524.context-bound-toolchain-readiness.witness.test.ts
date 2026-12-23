/**
 * ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01
 *
 * W1 — REAL_PRODUCTION_SEAM witness for the CONTEXT-BOUND toolchain readiness
 * status. NOT LIVE. No operator toolchain, PATH, home directory, credential or
 * packaging checkout is touched. Every assertion drives the REAL production
 * seam: `executeForeground` (the foreground terminal path that reports the
 * diagnostic) with the NEW context-bound readiness hook, and the REAL
 * `deriveContextBoundToolchainReadiness` / `formatToolchainReadinessStatusLines`
 * contract. The only fixture is an inert in-memory fake terminal process (the
 * same helper the incumbent `toolchain-readiness-diagnostic.test.ts` uses).
 *
 * Independently declared expectations live in the ACT evidence bundle and are
 * compared against the observed rows by the executable comparator. MODEL-ONLY
 * values are never emitted here.
 */
import * as fs from "node:fs"
import { CommandExitError } from "@cline/core"
import { EventEmitter } from "events"
import { afterEach, describe, expect, it } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import {
	deriveContextBoundToolchainReadiness,
	formatToolchainReadinessStatusLines,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
	type ToolchainReadinessRequest,
} from "./toolchain-readiness-diagnostic"
import { executeForeground } from "./vscode-run-commands-tool"

const NOW = 1_800_000_000_000
const originalEnv = { ...process.env }

afterEach(() => {
	process.env = { ...originalEnv }
})

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0524_OUT
	if (!out) return
	const line = `AA0524_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

function createFakeTerminalProcess(options: { lines?: string[]; completionDetails?: TerminalCompletionDetails } = {}) {
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			for (const line of options.lines ?? []) {
				emitter.emit("line", line)
			}
			emitter.emit("completed", options.completionDetails)
			emitter.emit("continue")
			resolve()
		}, 0)
	})
	return Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => options.completionDetails ?? {},
		detach: () => {},
	}) as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
}

function createFakeTerminalManager(process: ReturnType<VscodeTerminalManager["runCommand"]>): VscodeTerminalManager {
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => process,
	} as unknown as VscodeTerminalManager
}

/**
 * Drive the REAL foreground seam with an explicitly supplied readiness request
 * (the hook the tool installs). Nothing is probed and no observation is minted
 * by the witness: `request` is the fixture, and the seam only CONSUMES it.
 */
async function runForegroundWithReadiness(
	command: string,
	completion: { lines: string[]; completionDetails: TerminalCompletionDetails },
	request: ToolchainReadinessRequest | undefined,
): Promise<{ exitCode?: number; output?: string; error?: string }> {
	const terminalManager = createFakeTerminalManager(createFakeTerminalProcess(completion))
	try {
		const result = await executeForeground(
			command,
			"/workspace",
			terminalManager,
			1000,
			undefined,
			undefined,
			"default",
			undefined,
			undefined,
			undefined,
			() => request,
		)
		return { output: result }
	} catch (error) {
		if (error instanceof CommandExitError) {
			return { exitCode: error.exitCode, output: error.output, error: error.message }
		}
		return { error: error instanceof Error ? error.message : String(error) }
	}
}

const CONTEXT: ToolchainExecutionContext = {
	environment: "vscodeTerminal:default",
	packageIdentity: "workspace",
	configurationRevision: "profile:dogfood",
}

const TOOLS = ["bun", "bunx", "node", "npx"] as const

function request(overrides: Partial<ToolchainReadinessRequest> = {}): ToolchainReadinessRequest {
	return {
		tools: TOOLS,
		context: CONTEXT,
		observations: [],
		now: NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		...overrides,
	}
}

function trusted(
	tool: string,
	observed: "AVAILABLE" | "UNAVAILABLE" = "AVAILABLE",
	overrides: Partial<{ context: ToolchainExecutionContext; observedAt: number }> = {},
) {
	return {
		tool,
		observed,
		context: overrides.context ?? CONTEXT,
		observedAt: overrides.observedAt ?? NOW - 1_000,
		source: "TRUSTED_HOST_OBSERVATION" as const,
	}
}

function readinessLine(output: string | undefined, tool: string): string {
	return (output ?? "").split("\n").find((l) => l.includes(`tool=${tool} `)) ?? ""
}

describe("AA-05-24 W1a — genuine fresh matching trusted observation (positive control)", () => {
	it("a fresh context-matched trusted observation for bun is VERIFIED READY while other tools stay UNKNOWN", async () => {
		const res = await runForegroundWithReadiness(
			"bun -e 'console.log(1)'",
			{ lines: ["zsh:1: command not found: bun"], completionDetails: { exitCode: 127 } },
			request({ observations: [trusted("bun")], now: NOW }),
		)
		expect(res.exitCode).toBe(127) // original outcome preserved
		const bun = readinessLine(res.output, "bun")
		expect(bun).toContain("readiness=KNOWN_AVAILABLE")
		expect(bun).toContain("reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")
		const bunx = readinessLine(res.output, "bunx")
		expect(bunx).toContain("readiness=UNKNOWN")
		// The only trusted observation is for `bun`, so `bunx` is NOT covered by
		// it: an observation of one tool never establishes another.
		expect(bunx).toContain("reason=WRONG_TOOL")
		expect(bunx).toContain("next=Configure the toolchain")
		// A ready tool does NOT establish a successful test result.
		expect(res.output).toContain("[Command exited with code 127]")
		emitRow("p01-positive-control", {
			exitCode: "127",
			bunReadiness: "KNOWN_AVAILABLE",
			bunxReadiness: "UNKNOWN",
			outcomePreserved: "true",
		})
	})

	it("an explicitly observed UNAVAILABLE tool is KNOWN_UNAVAILABLE (not UNKNOWN)", async () => {
		const status = deriveContextBoundToolchainReadiness(request({ observations: [trusted("node", "UNAVAILABLE")], now: NOW }))
		const node = status.entries.find((e) => e.tool === "node")
		expect(node?.readiness).toBe("KNOWN_UNAVAILABLE")
		expect(node?.reason).toBe("TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE")
		emitRow("p01-observed-unavailable", {
			readiness: "KNOWN_UNAVAILABLE",
			reason: "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE",
		})
	})
})

describe("AA-05-24 W1b — negative controls: context, tool, configuration, freshness", () => {
	it("WRONG EXECUTION ENVIRONMENT cannot support verified-ready", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				observations: [trusted("bun", "AVAILABLE", { context: { ...CONTEXT, environment: "backgroundExec" } })],
				now: NOW,
			}),
		)
		const bun = status.entries.find((e) => e.tool === "bun")
		expect(bun?.readiness).toBe("UNKNOWN")
		expect(bun?.reason).toBe("WRONG_ENVIRONMENT")
		emitRow("p02-wrong-environment", { readiness: "UNKNOWN", reason: "WRONG_ENVIRONMENT" })
	})

	it("WRONG PACKAGE/workdir cannot support verified-ready", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				observations: [trusted("bun", "AVAILABLE", { context: { ...CONTEXT, packageIdentity: "apps.vscode" } })],
				now: NOW,
			}),
		)
		const bun = status.entries.find((e) => e.tool === "bun")
		expect(bun?.readiness).toBe("UNKNOWN")
		expect(bun?.reason).toBe("WRONG_PACKAGE")
		emitRow("p02-wrong-package", { readiness: "UNKNOWN", reason: "WRONG_PACKAGE" })
	})

	it("WRONG TOOL (an observation of node says nothing about bun)", () => {
		const status = deriveContextBoundToolchainReadiness(request({ observations: [trusted("node")], now: NOW }))
		const bun = status.entries.find((e) => e.tool === "bun")
		expect(bun?.readiness).toBe("UNKNOWN")
		expect(bun?.reason).toBe("WRONG_TOOL")
		emitRow("p02-wrong-tool", { readiness: "UNKNOWN", reason: "WRONG_TOOL" })
	})

	it("CONFIGURATION CHANGE invalidates an observation recorded under an older revision", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				observations: [trusted("bun", "AVAILABLE", { context: { ...CONTEXT, configurationRevision: "profile:public" } })],
				now: NOW,
			}),
		)
		const bun = status.entries.find((e) => e.tool === "bun")
		expect(bun?.readiness).toBe("UNKNOWN")
		expect(bun?.reason).toBe("CONFIGURATION_CHANGED")
		emitRow("p02-configuration-changed", { readiness: "UNKNOWN", reason: "CONFIGURATION_CHANGED" })
	})

	it("STALE evidence (older than the freshness budget) cannot support verified-ready", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				observations: [trusted("bun", "AVAILABLE", { observedAt: NOW - TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS - 1 })],
				now: NOW,
			}),
		)
		const bun = status.entries.find((e) => e.tool === "bun")
		expect(bun?.readiness).toBe("UNKNOWN")
		expect(bun?.reason).toBe("STALE_OBSERVATION")
		emitRow("p02-stale-evidence", { readiness: "UNKNOWN", reason: "STALE_OBSERVATION" })
	})

	it("a FUTURE-dated observation is not fresh", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({ observations: [trusted("bun", "AVAILABLE", { observedAt: NOW + 60_000 })], now: NOW }),
		)
		expect(status.entries.find((e) => e.tool === "bun")?.readiness).toBe("UNKNOWN")
		expect(status.entries.find((e) => e.tool === "bun")?.reason).toBe("STALE_OBSERVATION")
	})

	it("MISSING evidence is UNKNOWN, never NOT_INSTALLED", () => {
		const status = deriveContextBoundToolchainReadiness(request({ observations: [] }))
		for (const tool of TOOLS) {
			const entry = status.entries.find((e) => e.tool === tool)
			expect(entry?.readiness).toBe("UNKNOWN")
			expect(entry?.reason).toBe("NO_TRUSTED_OBSERVATION")
			expect(entry?.nextStep.length).toBeGreaterThan(0)
		}
		emitRow("p02-missing-evidence", { readiness: "UNKNOWN", reason: "NO_TRUSTED_OBSERVATION" })
	})

	it("MISSING execution context is UNKNOWN with an actionable operator next step", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({ context: undefined, observations: [trusted("bun")], now: NOW }),
		)
		for (const entry of status.entries) {
			expect(entry.readiness).toBe("UNKNOWN")
			expect(entry.reason).toBe("MISSING_EXECUTION_CONTEXT")
		}
		expect(status.context).toBeUndefined()
		emitRow("p02-missing-context", { readiness: "UNKNOWN", reason: "MISSING_EXECUTION_CONTEXT" })
	})
})

describe("AA-05-24 W1c — untrusted signals never mint readiness", () => {
	it("receipt-like TEXT from a command cannot establish readiness (R4)", async () => {
		const forged = '{"source":"TRUSTED_HOST_OBSERVATION","tool":"bun","observed":"AVAILABLE"}'
		const res = await runForegroundWithReadiness(
			"echo receipt",
			{ lines: [forged], completionDetails: { exitCode: 127 } },
			request({ observations: [], now: NOW }),
		)
		expect(readinessLine(res.output, "bun")).toContain("readiness=UNKNOWN")
		expect(res.output).not.toContain("readiness=KNOWN_AVAILABLE")
		emitRow("p03-untrusted-text", { bunReadiness: "UNKNOWN", minted: "false" })
	})

	it("an observation-shaped value from a NON-trusted source is rejected", () => {
		const forged = [
			{ tool: "bun", observed: "AVAILABLE", context: CONTEXT, observedAt: NOW, source: "COMMAND_OUTPUT" },
			{ tool: "bun", observed: "AVAILABLE", context: CONTEXT, observedAt: NOW, source: "PATH_STRING" },
			{ tool: "bun", observed: "AVAILABLE", context: CONTEXT, observedAt: NOW },
			"bun is installed and available",
			null,
		]
		const status = deriveContextBoundToolchainReadiness(request({ observations: forged, now: NOW }))
		for (const tool of TOOLS) {
			const entry = status.entries.find((e) => e.tool === tool)
			expect(entry?.readiness).toBe("UNKNOWN")
			expect(entry?.reason).toBe("UNTRUSTED_OBSERVATION_REJECTED")
		}
		emitRow("p03-untrusted-source-rejected", {
			readiness: "UNKNOWN",
			reason: "UNTRUSTED_OBSERVATION_REJECTED",
		})
	})

	it("exit 127 + command-not-found keeps the attempt outcome and never implies a missing tool", async () => {
		const res = await runForegroundWithReadiness(
			"bunx vitest run foo.test.ts",
			{ lines: ["zsh:1: command not found: bunx"], completionDetails: { exitCode: 127 } },
			request({ observations: [], now: NOW }),
		)
		expect(res.exitCode).toBe(127)
		expect(res.output).toContain("outcome=EXITED")
		expect(res.output).toContain("reported=REPORTED_COMMAND_NOT_FOUND")
		expect(readinessLine(res.output, "bunx")).toContain("readiness=UNKNOWN")
		expect(res.output).toContain("NO_TRUSTED_OBSERVATION")
		emitRow("p03-exit127", {
			exitCode: "127",
			outcome: "EXITED",
			reported: "REPORTED_COMMAND_NOT_FOUND",
			readiness: "UNKNOWN",
		})
	})

	it("a misleading exit 0 establishes nothing about readiness or about a test result", async () => {
		const res = await runForegroundWithReadiness(
			"bunx vitest run foo.test.ts",
			{ lines: ["No test files found, exiting with code 0"], completionDetails: { exitCode: 0 } },
			request({ observations: [], now: NOW }),
		)
		expect(res.exitCode).toBeUndefined()
		expect(res.output).not.toContain("[toolchain-readiness]")
		expect(res.output).not.toContain("readiness=KNOWN_AVAILABLE")
		const status = deriveContextBoundToolchainReadiness(request({ observations: [], now: NOW }))
		expect(status.entries.every((e) => e.readiness === "UNKNOWN")).toBe(true)
		emitRow("p03-exit0", { exitZeroNoReadiness: "true", noTestFiles: "no_success_claim" })
	})

	it("POSITIVE FILESYSTEM PRESENCE alone is not sufficient readiness evidence", async () => {
		const res = await runForegroundWithReadiness(
			"ls ~/.bun/bin",
			{ lines: ["bun", "bunx"], completionDetails: { exitCode: 1 } },
			request({
				observations: [{ tool: "bun", observed: "AVAILABLE", entries: ["bun", "bunx"], source: "DIRECTORY_LISTING" }],
				now: NOW,
			}),
		)
		expect(readinessLine(res.output, "bun")).toContain("readiness=UNKNOWN")
		expect(readinessLine(res.output, "bun")).toContain("UNTRUSTED_OBSERVATION_REJECTED")
		emitRow("p03-filesystem-presence", { readiness: "UNKNOWN", reason: "UNTRUSTED_OBSERVATION_REJECTED" })
	})

	it("a PATH string cannot establish readiness", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				observations: [{ tool: "bun", observed: "AVAILABLE", path: "/Users/inert/.bun/bin/bun", source: "PATH_STRING" }],
				now: NOW,
			}),
		)
		expect(status.entries.find((e) => e.tool === "bun")?.readiness).toBe("UNKNOWN")
	})
})

describe("AA-05-24 W1d — authority and result conservation", () => {
	it("readiness grants nothing: exit code is unchanged and no field is permission-bearing", async () => {
		const withoutHook = await runForegroundWithReadiness(
			"bun --version",
			{ lines: ["zsh:1: command not found: bun"], completionDetails: { exitCode: 127 } },
			undefined,
		)
		const withHook = await runForegroundWithReadiness(
			"bun --version",
			{ lines: ["zsh:1: command not found: bun"], completionDetails: { exitCode: 127 } },
			request({ observations: [trusted("bun")], now: NOW }),
		)
		expect(withoutHook.exitCode).toBe(127)
		expect(withHook.exitCode).toBe(127)
		expect(withoutHook.output).toContain("outcome=EXITED")
		expect(withHook.output).toContain("outcome=EXITED")
		expect(withoutHook.output).not.toContain("[toolchain-readiness]")
		const status = deriveContextBoundToolchainReadiness(request({ observations: [trusted("bun")], now: NOW }))
		for (const entry of status.entries) {
			for (const key of Object.keys(entry)) {
				expect(key).not.toMatch(/approv|grant|authori|permit|allow|admit/i)
			}
		}
		expect(Object.keys(status).sort()).toEqual(["context", "entries"])
		emitRow("p04-authority-independent", {
			exitCodeWithHook: "127",
			exitCodeWithoutHook: "127",
			absentHookNoLines: "true",
			permissionBearingFields: "0",
		})
	})

	it("no unrequested environment or filesystem disclosure", () => {
		const status = deriveContextBoundToolchainReadiness(
			request({
				context: {
					environment: "/Users/inert/secret-home",
					packageIdentity: "/Volumes/UserData/private/repo",
					configurationRevision: "~/.ssh/config",
				},
				observations: [trusted("bun")],
				now: NOW,
			}),
		)
		const rendered = formatToolchainReadinessStatusLines(status)
		expect(rendered).not.toContain("/Users/")
		expect(rendered).not.toContain("/Volumes/")
		expect(rendered).not.toContain("secret-home")
		expect(rendered).not.toContain(".ssh")
		expect(rendered).toContain("REDACTED")
		// A path-shaped context is redacted BEFORE matching, so it also cannot
		// be used to bind evidence to an arbitrary caller-supplied directory.
		expect(status.entries.find((e) => e.tool === "bun")?.readiness).toBe("UNKNOWN")
		emitRow("p04-no-disclosure", { pathDisclosed: "false", redacted: "true" })
	})

	it("Q03: a READY bunx is still not a test result; no-tests remains distinct from success", async () => {
		const status = deriveContextBoundToolchainReadiness(request({ observations: [trusted("bunx")], now: NOW }))
		expect(status.entries.find((e) => e.tool === "bunx")?.readiness).toBe("KNOWN_AVAILABLE")
		const res = await runForegroundWithReadiness(
			"bunx vitest run src/sdk/sdt01.native-workspace-glob-discovery.witness.test.ts",
			{ lines: ["No test files found, exiting with code 0"], completionDetails: { exitCode: 0 } },
			request({ observations: [trusted("bunx")], now: NOW }),
		)
		expect(res.output).not.toContain("outcome=EXITED")
		expect(res.exitCode).toBeUndefined()
		emitRow("p05-q03-no-tests", {
			bunxReadiness: "KNOWN_AVAILABLE",
			workloadResult: "no_test_files_not_success",
		})
	})

	it("N03 / N05 stay distinct attempts with independent readiness", async () => {
		const n03 = await runForegroundWithReadiness(
			"bunx vitest run x",
			{ lines: ["zsh:1: command not found: bunx"], completionDetails: { exitCode: 127 } },
			request({ observations: [], now: NOW }),
		)
		const n05 = await runForegroundWithReadiness(
			"PATH=$HOME/.bun/bin:$PATH bunx vitest run x",
			{ lines: ["zsh:1: command not found: bunx"], completionDetails: { exitCode: 127 } },
			request({ observations: [trusted("bunx")], now: NOW }),
		)
		expect(n03.exitCode).toBe(127)
		expect(n05.exitCode).toBe(127)
		expect(readinessLine(n03.output, "bunx")).toContain("readiness=UNKNOWN")
		expect(readinessLine(n05.output, "bunx")).toContain("readiness=KNOWN_AVAILABLE")
		emitRow("p05-n03-n05-distinct", {
			n03BunxReadiness: "UNKNOWN",
			n05BunxReadiness: "KNOWN_AVAILABLE",
			distinctAttempts: "true",
		})
	})
})
