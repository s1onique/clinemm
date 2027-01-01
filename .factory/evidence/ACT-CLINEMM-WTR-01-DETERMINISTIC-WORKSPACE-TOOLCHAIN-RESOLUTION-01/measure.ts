import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { performance } from "node:perf_hooks"
import {
	composeWorkspaceToolchainPath,
	resolveWorkspaceToolchain,
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	workspaceToolchainDiagnostics,
} from "../../../apps/vscode/src/sdk/workspace-toolchain-resolution.ts"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01-measure-"))
const bin = path.join(root, "toolchain", "bin")
fs.mkdirSync(bin, { recursive: true })
const shim = path.join(bin, "node")
fs.writeFileSync(shim, "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then printf '%s\\n' 'v26.0.0'; exit 0; fi\nexit 0\n")
fs.chmodSync(shim, 0o755)
const ws = path.join(root, "workspace")
fs.mkdirSync(ws, { recursive: true })
fs.writeFileSync(
	path.join(ws, ".cline-toolchain.local.json"),
	JSON.stringify({ configurationRevision: "local:measure-1", tools: [{ tool: "node", executable: shim, expectedVersion: "v26.0.0" }] }),
)

const cold: number[] = []
for (let i = 0; i < 5; i += 1) {
	resetWorkspaceToolchainSnapshots()
	resetWorkspaceToolchainDiagnostics()
	const t0 = performance.now()
	const r = resolveWorkspaceToolchain(ws)
	cold.push(performance.now() - t0)
	if (r.kind !== "ready") throw new Error(`cold ${i} not ready: ${JSON.stringify(r)}`)
}

resetWorkspaceToolchainSnapshots()
resetWorkspaceToolchainDiagnostics()
resolveWorkspaceToolchain(ws)
const warm: number[] = []
for (let i = 0; i < 20; i += 1) {
	const t0 = performance.now()
	const r = resolveWorkspaceToolchain(ws)
	warm.push(performance.now() - t0)
	if (r.kind !== "ready") throw new Error(`warm ${i} not ready`)
}
const diag = workspaceToolchainDiagnostics()

const compose: number[] = []
for (let i = 0; i < 20; i += 1) {
	const t0 = performance.now()
	composeWorkspaceToolchainPath([bin], "/usr/bin:/bin:/usr/sbin:/sbin")
	compose.push(performance.now() - t0)
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] }
const summary = (xs: number[]) => ({ n: xs.length, medianMs: +median(xs).toFixed(4), p95Ms: +p95(xs).toFixed(4), minMs: +Math.min(...xs).toFixed(4), maxMs: +Math.max(...xs).toFixed(4) })

const out = {
	subject: { platform: process.platform, arch: process.arch, node: process.version, bun: (process as any).versions?.bun ?? null },
	counts: { coldTrials: cold.length, warmTrials: warm.length, composeTrials: compose.length },
	coldResolveMs: summary(cold),
	warmResolveMs: summary(warm),
	composePathMs: summary(compose),
	cardinality: diag,
	raw: { cold, warm, compose },
}
const target = path.join(process.argv[2] ?? ".", "w4-measurements.json")
fs.writeFileSync(target, `${JSON.stringify(out, null, 2)}\n`)
console.log(JSON.stringify({ cold: out.coldResolveMs, warm: out.warmResolveMs, compose: out.composePathMs, cardinality: diag }))
fs.rmSync(root, { recursive: true, force: true })
