#!/usr/bin/env bun
/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W5) — THE BOUNDED LIVE
 * QUALIFICATION PROBE.
 *
 * PURPOSE
 * -------
 * Qualify the output-limit recovery against a REAL provider, with a
 * DELIBERATELY REDUCED output-token allowance so the provider really
 * terminates the turn at the limit.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - The REAL provider gateway (`@cline/llms`).
 *   - The REAL MiniMax API.
 *   - The REAL `AgentRuntime` that owns the recovery.
 *   - The REAL telemetry service seam.
 *
 * WHAT IS NOT RECORDED
 * ---------------------
 * No prompt text, no model output, no tool arguments, no credentials.
 * Only counts, reasons and states.
 *
 * CONFIGURATION SAFETY
 * ---------------------
 * The reduced output allowance is REQUEST-LOCAL (`maxTokens` on the model
 * handle). No persisted model configuration is read, written or changed, so
 * there is nothing to restore: the probe leaves the machine's model
 * configuration exactly as it found it.
 *
 * USAGE
 * -----
 *   cd apps/vscode
 *   bun src/dev/preflight/live-output-limit-recovery-probe.ts \
 *     --out /tmp/clinemm-output-limit-live
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { createGateway } from "@cline/llms"
import type { ITelemetryService } from "@cline/shared"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) {
		return undefined
	}
	const value = process.argv[index + 1]
	return value && !value.startsWith("--") ? value : undefined
}

const OUT_DIR = arg("out") ?? "/tmp/clinemm-output-limit-live"
const SECRETS_PATH = arg("secrets") ?? `${process.env.HOME}/.cline/data/secrets.json`
/**
 * The DELIBERATELY REDUCED output allowance. It is small enough that the
 * provider really terminates the turn at the limit.
 */
const REDUCED_MAX_TOKENS = 40
const PROVIDER_ID = "minimax"
const MODEL_ID = "minimax-m3.1-flash"
const BASE_URL = "https://api.minimax.io/anthropic/v1"

interface LiveObservation {
	providerId: string
	modelId: string
	reducedMaxTokens: number
	/** How many times the provider was actually asked. */
	providerAttempts: number
	/** The runtime's recovery notices, in order (messages only). */
	recoveryNotices: string[]
	/** The recovery telemetry reports, in order. */
	recoveryReports: Array<Record<string, unknown>>
	/** The runtime's terminal state. */
	terminalStatus: string
	/** The terminal error, when the run failed. */
	terminalError?: string
	/** The usage the runtime accumulated. */
	usage: {
		inputTokens: number
		outputTokens: number
		totalCost?: number
	}
}

function createTelemetryMock(capture: (input: unknown) => void): ITelemetryService {
	return {
		capture: capture as ITelemetryService["capture"],
		captureRequired: () => {},
		setDistinctId: () => {},
		setMetadata: () => {},
		updateMetadata: () => {},
		setCommonProperties: () => {},
		updateCommonProperties: () => {},
		isEnabled: () => true,
		recordCounter: () => {},
		recordHistogram: () => {},
		recordGauge: () => {},
		flush: async () => undefined,
		dispose: async () => undefined,
	} as unknown as ITelemetryService
}

async function main(): Promise<void> {
	const secrets = JSON.parse(await readFile(SECRETS_PATH, "utf8")) as Record<string, string>
	const apiKey = secrets.minimaxApiKey
	if (!apiKey) {
		throw new Error("Missing minimaxApiKey in the secrets file.")
	}

	let providerAttempts = 0
	const recoveryReports: Array<Record<string, unknown>> = []
	const capture = (input: unknown): void => {
		const record = input as {
			event?: string
			properties?: Record<string, unknown>
		}
		if (record.event === "task.max_tokens_recovery_nudge") {
			recoveryReports.push({ ...(record.properties ?? {}) })
		}
	}
	const telemetry = createTelemetryMock(capture)

	const countingFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		providerAttempts += 1
		return fetch(input, init)
	}) as typeof fetch

	const gateway = createGateway({
		providerConfigs: [
			{
				providerId: PROVIDER_ID,
				apiKey,
				fetch: countingFetch,
				baseUrl: BASE_URL,
			},
		],
	})

	// The REAL runtime, driven by the REAL gateway model, with the
	// DELIBERATELY REDUCED output allowance.
	const model = gateway.createAgentModel({ providerId: PROVIDER_ID, modelId: MODEL_ID }, { maxTokens: REDUCED_MAX_TOKENS })
	const runtime = new AgentRuntime({ model, telemetry })

	const recoveryNotices: string[] = []
	runtime.subscribe((event) => {
		if (event.type === "status-notice" && event.metadata?.kind === "max_tokens_recovery") {
			recoveryNotices.push(String(event.message))
		}
	})

	const result = await runtime.run("Count from 1 to 200 in order, one number per line, with no other text.")

	const observation: LiveObservation = {
		providerId: PROVIDER_ID,
		modelId: MODEL_ID,
		reducedMaxTokens: REDUCED_MAX_TOKENS,
		providerAttempts,
		recoveryNotices,
		recoveryReports,
		terminalStatus: result.status,
		...(result.error ? { terminalError: result.error.message } : {}),
		usage: {
			inputTokens: result.usage.inputTokens,
			outputTokens: result.usage.outputTokens,
			...(result.usage.totalCost !== undefined ? { totalCost: result.usage.totalCost } : {}),
		},
	}

	await mkdir(OUT_DIR, { recursive: true })
	await writeFile(join(OUT_DIR, "observation.json"), `${JSON.stringify(observation, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(observation, null, 2)}\n`)
}

await main()
