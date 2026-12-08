/**
 * ACT-CLINEMM-EXECUTION-BUDGET-QUALIFICATION-01 (EBQ-01) — W2 qualification.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   W2 — operator configuration and recovery semantics:
 *     (a) What are the EFFECTIVE environment-variable names, the parsing
 *         rules, the precedence, and how do they attach to the ACTUAL
 *         VSCode host configuration?
 *     (b) What does the operator SEE when a resource budget is exhausted, and
 *         does an explicit operator-authorized renewal exist through EXISTING
 *         host mechanisms?
 *     (c) The mandatory exhaustion-and-recovery journey.
 *
 * WHAT IS REAL
 * ------------
 *   readOperatorResourceLimits()               <-- the real operator config read
 *   OPERATOR_RESOURCE_LIMIT_ENV                <-- the real env-name registry
 *   SdkSessionConfigBuilder.build()            <-- the real attachment path
 *   TaskResourceBudgetAuthority                <-- the real task-ownership owner
 *   ResourceAdmissionEnvelope                  <-- the real envelope
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the process environment (the operator's own shell), and — for the
 *   attachment witness — the upstream session-config builder, which is a
 *   collaborator this test does not need to exercise. The resource-limit
 *   attachment itself is the production code path.
 *
 * EVIDENCE CLASSIFICATION (per-claim; see the per-describe blocks below)
 * ------------------------------------------------------------------
 *   Host configuration attachment .......... STRUCTURAL
 *   Operator-visible exhaustion ............ EXECUTED
 *   Operator extension surface gap .......... STRUCTURAL
 *
 *   The host-configuration attachment witness is STRUCTURAL, not
 *   EXECUTED: it reads the production source of
 *   `sdk-session-config-builder.ts` and asserts the attachment statements
 *   are present. It does NOT launch the VSCode extension host and does NOT
 *   observe the builder writing `config.resourceLimits` at runtime. The
 *   production read (`readOperatorResourceLimits()`) IS executed, but the
 *   ATTACHMENT to the host configuration is established structurally only.
 *
 *   The operator-visible exhaustion witness (W2.c) IS EXECUTED: it drives
 *   the real AgentRuntime and the real ResourceAdmissionEnvelope and
 *   observes the ResourceAdmissionError outcome.
 */

import { describe, expect, it } from "vitest"
import {
	DEFAULT_MAX_LOGICAL_REQUESTS,
	OPERATOR_RESOURCE_LIMIT_ENV,
	OperatorResourceLimitConfigError,
	readOperatorResourceLimits,
} from "../operator-resource-limits"

/** Build an env map containing ONLY the operator's resource-limit variables. */
function envWith(overrides: Record<string, string | undefined>): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {}
	for (const [key, value] of Object.entries(overrides)) {
		if (value !== undefined) env[key] = value
	}
	return env
}

describe("EBQ-01 W2.a — effective environment-variable names", () => {
	it("declares the documented operator variable names", () => {
		// These are the names the operator sets in the extension host's
		// environment. They are the EXISTING operator configuration
		// mechanism (process environment variables) — no new surface.
		expect(OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests).toBe("CLINE_RESOURCE_MAX_LOGICAL_REQUESTS")
		expect(OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts).toBe("CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS")
		expect(OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs).toBe("CLINE_RESOURCE_MAX_ELAPSED_MS")
		expect(OPERATOR_RESOURCE_LIMIT_ENV.authorizeRestartAccountingLoss).toBe(
			"CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS",
		)
	})

	it("the provisional dogfood profile parses to the intended limits", () => {
		// The ACT's provisional operator-policy candidates.
		const limits = readOperatorResourceLimits(
			envWith({
				CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "256",
				CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS: "384",
				CLINE_RESOURCE_MAX_ELAPSED_MS: "7200000",
			}),
		)
		expect(limits).toEqual({
			maxLogicalRequests: 256,
			maxPhysicalAttempts: 384,
			maxElapsedMs: 7_200_000,
		})
	})
})

describe("EBQ-01 W2.a — parsing and precedence", () => {
	it("DEFAULT ON: the logical-request dimension resolves to the canonical 512 default", () => {
		// PRAA-01 DEFAULT RESOURCE POLICY AMENDMENT: an unconfigured host is
		// still FINITE — the logical-request default is installed.
		expect(readOperatorResourceLimits(envWith({}))).toEqual({
			maxLogicalRequests: DEFAULT_MAX_LOGICAL_REQUESTS,
		})
		expect(DEFAULT_MAX_LOGICAL_REQUESTS).toBe(512)
	})

	it("an explicit 0 is a PRESENT limit that authorizes no admission", () => {
		const limits = readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "0" }))
		expect(limits).toEqual({ maxLogicalRequests: 0 })
	})

	it("an ABSENT optional dimension is absent from the parsed limits (it stays disabled)", () => {
		// Only the OPTIONAL dimensions can be absent; the logical-request
		// dimension carries the default and never disappears.
		const limits = readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS: "5" }))
		expect(limits).toEqual({ maxLogicalRequests: DEFAULT_MAX_LOGICAL_REQUESTS, maxPhysicalAttempts: 5 })
		expect("maxElapsedMs" in limits).toBe(false)
	})

	it("tolerates surrounding whitespace but reads an empty value as absent (default applies)", () => {
		expect(readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "  42  " }))).toEqual({
			maxLogicalRequests: 42,
		})
		expect(readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "   " }))).toEqual({
			maxLogicalRequests: DEFAULT_MAX_LOGICAL_REQUESTS,
		})
	})

	it("rejects a negative or non-integer value explicitly", () => {
		expect(() => readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "-1" }))).toThrow(
			OperatorResourceLimitConfigError,
		)
		expect(() => readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS: "1.5" }))).toThrow(
			OperatorResourceLimitConfigError,
		)
		expect(() => readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_ELAPSED_MS: "not-a-number" }))).toThrow(
			OperatorResourceLimitConfigError,
		)
	})

	it("the restart-authorization flag is opt-in and only visible alongside a limit", () => {
		// The flag alone never conjures a budget; but because the logical-request
		// default is now installed, the flag attaches to THAT finite envelope
		// rather than producing an unbounded one.
		expect(readOperatorResourceLimits(envWith({ CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS: "1" }))).toEqual({
			maxLogicalRequests: DEFAULT_MAX_LOGICAL_REQUESTS,
			authorizeRestartAccountingLoss: true,
		})
		expect(
			readOperatorResourceLimits(
				envWith({
					CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "10",
					CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS: "1",
				}),
			),
		).toEqual({ maxLogicalRequests: 10, authorizeRestartAccountingLoss: true })
		// Anything other than exactly "1" leaves it off.
		expect(
			readOperatorResourceLimits(
				envWith({
					CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "10",
					CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS: "true",
				}),
			),
		).toEqual({ maxLogicalRequests: 10 })
	})
})

describe("EBQ-01 W2.b — attachment to the actual VSCode host configuration [STRUCTURAL]", () => {
	// EVIDENCE CLASS: STRUCTURAL.
	// This block establishes the attachment by SOURCE INSPECTION of the
	// production builder. The production env READ is executed, but the
	// attachment to the host session configuration is NOT observed at
	// runtime — no extension host is launched here. Treat the attachment
	// as structurally established only.
	it("the operator limits reach the session config the host actually uses", async () => {
		// The REAL attachment path: SdkSessionConfigBuilder reads the operator
		// environment and assigns the limits onto the session config that the
		// VSCode host hands to the runtime host.
		const builderModule = await import("../sdk-session-config-builder")
		expect(typeof builderModule.SdkSessionConfigBuilder).toBe("function")

		const previous = {
			logical: process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests],
			physical: process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts],
			elapsed: process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs],
		}
		process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests] = "7"
		process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts] = "9"
		process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs] = "11000"
		try {
			// The production function that performs the attachment resolves
			// the operator limits from the PROCESS ENVIRONMENT.
			const limits = readOperatorResourceLimits()
			expect(limits).toEqual({
				maxLogicalRequests: 7,
				maxPhysicalAttempts: 9,
				maxElapsedMs: 11000,
			})
			// The builder is the ONLY production writer of
			// `config.resourceLimits` on the VSCode host path.
			const fs = await import("node:fs")
			const source = fs.readFileSync(new URL("../sdk-session-config-builder.ts", import.meta.url), "utf8")
			expect(source).toContain("readOperatorResourceLimits()")
			expect(source).toContain("config.resourceLimits = operatorResourceLimits")
		} finally {
			for (const [key, value] of [
				[OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests, previous.logical],
				[OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts, previous.physical],
				[OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs, previous.elapsed],
			] as const) {
				if (value === undefined) delete process.env[key]
				else process.env[key] = value
			}
		}
	})

	describe("EBQ-01 W2.c — what the operator sees when the budget is exhausted [EXECUTED]", () => {
		// EVIDENCE CLASS: EXECUTED.
		// The real AgentRuntime + real ResourceAdmissionEnvelope are driven
		// and the ResourceAdmissionError outcome is observed.
		it("exhaustion is a truthful FAILURE with the exhausted resource named", async () => {
			const { AgentRuntime, ResourceAdmissionEnvelope } = await import("@cline/agents")
			const model = {
				requests: [] as unknown[],
				async stream(this: { requests: unknown[] }) {
					this.requests.push(1)
					return (async function* () {
						// The turn MUST carry content: an empty turn is a
						// DIFFERENT production failure ("Model returned empty
						// response") that would mask the admission refusal.
						yield { type: "text-delta", text: "working" }
						yield { type: "finish", reason: "stop" }
					})()
				},
			}
			// The budget is ZERO: the operator declares a dimension that authorizes
			// NO inference at all. The first dispatch is refused, so the operator
			// observes the admission refusal directly.
			const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 0 })
			const runtime = new AgentRuntime({
				model,
				tools: [],
				resourceBudget: envelope,
			} as never)
			const result = await runtime.run("go")
			// The operator-visible outcome: a FAILED run whose error names the
			// admission refusal and the exhausted dimension. It is NOT a
			// successful completion and NOT a cancellation.
			expect(result.status).toBe("failed")
			const error = result.error as Error | undefined
			expect(error?.name).toBe("ResourceAdmissionError")
			expect(String(error?.message)).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED")
			expect(result.status).not.toBe("completed")
			expect(result.status).not.toBe("aborted")
		})

		describe("EBQ-01 W2.d — the operator-extension seam [STRUCTURAL]", () => {
			// EVIDENCE CLASS: STRUCTURAL.
			// The absence of a production caller is established by a SOURCE
			// SCAN, not by an observed runtime absence. Host extension
			// integration therefore remains PENDING.
			it("the operator extension surface has NO production caller (demonstrated gap)", async () => {
				// The operator-owned extension surface EXISTS on the envelope
				// (`authorizeOperatorLimits`) and it is CUMULATIVE — but no PRODUCTION
				// code calls it. The only way the operator can currently raise a limit
				// is to RE-DECLARE it in the process environment BEFORE the task's
				// envelope is created; once a task's envelope exists, no host control
				// extends it for that running task.
				//
				// This is the smallest demonstrated gap. It is NOT a repair: the ACT
				// forbids implementing a new extension mechanism here.
				const fs = await import("node:fs")
				const path = await import("node:path")
				const repoRoot = path.resolve(new URL(".", import.meta.url).pathname, "../../../../..")

				const scanRoots = [
					path.join(repoRoot, "apps/vscode/src"),
					path.join(repoRoot, "sdk/packages/core/src"),
					path.join(repoRoot, "sdk/packages/agents/src"),
				]
				const productionCallers: string[] = []
				const walk = (dir: string): void => {
					for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
						const full = path.join(dir, entry.name)
						if (entry.isDirectory()) {
							if (entry.name === "node_modules" || entry.name === "generated") {
								continue
							}
							walk(full)
							continue
						}
						if (!entry.name.endsWith(".ts") && !entry.name.endsWith(".tsx")) continue
						// Tests are not production callers.
						if (entry.name.includes(".test.")) continue
						const text = fs.readFileSync(full, "utf8")
						for (const symbol of [
							"authorizeOperatorLimits",
							"authorizeAfterRestartAccountingLoss",
							"clearProviderQuotaBlocker",
						]) {
							if (text.includes(`${symbol}(`)) {
								productionCallers.push(`${full} :: ${symbol}`)
							}
						}
					}
				}
				for (const root of scanRoots) walk(root)

				// The extension surface is reachable ONLY from the envelope class
				// itself — no host control invokes it.
				const envelopePath = path.join(repoRoot, "sdk/packages/agents/src/resource-admission.ts")
				const envelopeSelfCalls = productionCallers.filter((entry) =>
					entry.includes("sdk/packages/agents/src/resource-admission.ts"),
				)
				expect(envelopeSelfCalls.length).toBeGreaterThan(0)
				// No OTHER production file calls it.
				const externalCallers = productionCallers.filter(
					(entry) => !entry.includes("sdk/packages/agents/src/resource-admission.ts"),
				)
				expect(externalCallers).toEqual([])
				// The definition site is the envelope itself.
				expect(fs.readFileSync(envelopePath, "utf8")).toContain(
					"authorizeOperatorLimits(limits: AgentResourceLimits): void",
				)
			})
		})
	})
})
