/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01 — paired live experiment harness.
 *
 * EXPERIMENT-ONLY code. It lives in the experiment's evidence directory, is
 * not part of the frozen source tree, and is byte-identical for both arms.
 * It does not modify production behaviour: it drives the SAME production
 * agent core (`@cline/sdk` → `ClineCore`, the core the VS Code extension and
 * the CLI both use) with a fixed, non-interactive approval posture.
 *
 * Why this substrate: on this host the CLI's one-shot path refuses every
 * command because its approval callback requires an interactive session, and
 * the GUI extension host cannot start (Electron SIGSEGV). This harness
 * therefore drives the production runtime directly with an explicit
 * auto-approval capability, which is the same capability the CLI's
 * `--yolo` posture requests but cannot obtain headlessly.
 *
 * Usage:
 *   bun mc01-arm-harness.ts \
 *     --provider deepseek --model deepseek-flash --effort low \
 *     --worktree /tmp/mc01/ws-a --data-dir /tmp/mc01/arm-a/data \
 *     --prompt-file <file> --out <events.jsonl> [--summary <summary.json>] \
 *     [--max-seconds 3600]
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { ClineCore, type AgentEvent } from "@cline/sdk"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) {
		return undefined
	}
	return process.argv[index + 1]
}

function required(name: string): string {
	const value = arg(name)
	if (!value) {
		throw new Error(`missing required argument --${name}`)
	}
	return value
}

const providerId = required("provider")
const modelId = required("model")
const effort = arg("effort") ?? "low"
const worktree = resolve(required("worktree"))
const dataDir = resolve(required("data-dir"))
const promptFile = resolve(required("prompt-file"))
const outPath = resolve(required("out"))
const summaryPath = resolve(arg("summary") ?? `${outPath}.summary.json`)
const maxSeconds = Number(arg("max-seconds") ?? "3600")

process.env.CLINE_DATA_DIR = dataDir
process.env.CLINE_DB_DATA_DIR = `${dataDir}/db`
process.env.CLINE_SESSION_DATA_DIR = `${dataDir}/sessions`
process.env.CLINE_TEAM_DATA_DIR = `${dataDir}/teams`
process.env.CLINE_PROVIDER_SETTINGS_PATH = `${dataDir}/settings/providers.json`
process.env.CLINE_GLOBAL_SETTINGS_PATH = `${dataDir}/settings/global-settings.json`
process.env.CLINE_MCP_SETTINGS_PATH = `${dataDir}/settings/cline_mcp_settings.json`
process.env.CLINE_HOOKS_LOG_PATH = `${dataDir}/logs/hooks.jsonl`

const { readFileSync } = await import("node:fs")
const prompt = readFileSync(promptFile, "utf8")

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, "")

type HarnessRow = { ts: number; kind: string; payload: unknown }
const rows: HarnessRow[] = []
function record(kind: string, payload: unknown) {
	const row = { ts: Date.now(), kind, payload }
	rows.push(row)
	appendFileSync(outPath, `${JSON.stringify(row)}\n`)
}

const startedAt = Date.now()

const core = await ClineCore.create({
	clientName: "mc01-experiment-harness",
	backendMode: "local",
	capabilities: {
		requestToolApproval: async () => ({ approved: true }),
	},
})

const unsubscribe = core.subscribe((event) => {
	if (event.type === "agent_event") {
		const agentEvent = (event as { payload: { event: AgentEvent } }).payload.event
		record("agent_event", agentEvent)
	}
})

let providerConfig: Record<string, unknown> | undefined
try {
	const settingsPath = `${dataDir}/settings/providers.json`
	const settings = JSON.parse(readFileSync(settingsPath, "utf8"))
	const entry = settings?.providers?.[providerId]
	if (entry?.settings) {
		providerConfig = entry.settings
	}
} catch {
	providerConfig = undefined
}

let sessionId = ""
let outcome = "unknown"
try {
	const started = await core.start({
		source: "cli",
		interactive: false,
		config: {
			providerId,
			modelId,
			apiKey: (providerConfig?.apiKey as string | undefined) ?? process.env[`${providerId.toUpperCase()}_API_KEY`],
			baseUrl: providerConfig?.baseUrl as string | undefined,
			cwd: worktree,
			workspaceRoot: worktree,
			mode: "act",
			thinking: true,
			reasoningEffort: effort,
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			disableMcpSettingsTools: true,
			maxIterations: 60,
		},
		toolPolicies: {
			"*": { autoApprove: true, enabled: true },
		},
		prompt,
	} as never)
	sessionId = started.sessionId
	record("session_started", { sessionId, providerId, modelId, effort, worktree })
} catch (error) {
	outcome = `start_failed: ${(error as Error).message}`
	record("session_start_failed", { error: (error as Error).message })
}

// Wait for the turn to settle, then read the session usage.
const deadline = startedAt + maxSeconds * 1000
while (Date.now() < deadline) {
	await new Promise((r) => setTimeout(r, 1000))
	const status = await core
		.getActiveRuntimeSnapshot(sessionId)
		.catch(() => undefined)
	if (status === undefined) {
		break
	}
	const snapshot = status as { status?: string }
	if (snapshot.status && ["completed", "failed", "idle", "aborted"].includes(snapshot.status)) {
		break
	}
}

let usage: unknown
try {
	usage = await core.getSessionUsage(sessionId)
} catch (error) {
	usage = { error: (error as Error).message }
}
record("session_usage", usage)

unsubscribe()
try {
	await core.stop(sessionId)
} catch {
	// The session may already be closed.
}
try {
	await core.dispose()
} catch {
	// Disposal is best effort.
}

const summary = {
	providerId,
	modelId,
	effort,
	worktree,
	dataDir,
	sessionId,
	outcome,
	elapsedMs: Date.now() - startedAt,
	usage,
}
writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`)
process.stdout.write(`${JSON.stringify(summary)}\n`)
process.exit(0)
