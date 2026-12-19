/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1 — BOUND `@cline/agents` SOURCE config.
 *
 * Purpose: make the isolated production-mutation producer execute the OWNED
 * worktree's `AgentRuntime` source instead of the prebuilt, externalized
 * `@cline/agents` package (`exports.import -> ./dist/index.js`) that
 * `apps/vscode/node_modules/@cline/agents` resolves to through the mirrored
 * dependency link.
 *
 * The incumbent base config is composed (not copied), so every existing alias,
 * setup file, environment and test include is preserved. ONE exact package
 * alias is added:
 *
 *   /^@cline\/agents$/  ->  <this checkout>/sdk/packages/agents/src/index.ts
 *
 * The replacement is derived from THIS FILE's own location (`__dirname`), so an
 * isolated producer worktree binds that worktree's source and the authoritative
 * checkout binds its own. No environment-supplied path is accepted and no other
 * checkout's `dist/` can be selected.
 *
 * `AA01C3C4_PM_LOAD_TRACE` (optional, absolute file path) makes the config
 * record an ACTUAL loader trace of the module graph: every resolved module id
 * under `sdk/packages/agents/`, the sha256 of the source Vite transformed, and
 * the resolution of the exact `@cline/agents` specifier. This observes the real
 * import/transform path; it does not instrument production code.
 *
 * Run (by the isolated producer only):
 *
 *   bun x vitest run --config vitest.config.aa01-agents-source.ts <suite>
 */
import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import path from "node:path"
import { mergeConfig, type Plugin } from "vitest/config"
import base from "./vitest.config"

const repoRoot = path.resolve(__dirname, "../..")
const agentsSourceRoot = path.resolve(repoRoot, "sdk/packages/agents/src")
const agentsSourceEntry = path.join(agentsSourceRoot, "index.ts")
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4 (W1): the core command-policy source
 * directory. A mutation of `@cline/core` command-policy source (e.g. the
 * evidence-context binding in `command-policy.ts`) is loaded by the c5 suite
 * through the base config's vitest stub, which re-exports the REAL source via a
 * relative path resolved inside the worktree. Recording the loaded core
 * command-policy source path + sha256 lets the witness prove a phase loaded the
 * OWNED worktree's core source (never a prebuilt dist or an external stub).
 */
const coreCommandPolicyRoot = path.resolve(repoRoot, "sdk/packages/core/src/runtime/command-policy")
/** Exact package-name alias; the ONLY specifier this config redirects. */
const AGENTS_SPECIFIER = /^@cline\/agents$/

interface LoadTraceRecord {
	readonly role: "specifier" | "entry" | "runtime" | "source" | "escape"
	readonly path: string
	readonly sha256?: string
	readonly specifier?: string
}

function loadTracePlugin(tracePath: string): Plugin {
	const records: LoadTraceRecord[] = []
	const flush = (): void => {
		writeFileSync(tracePath, `${JSON.stringify({ agentsSourceRoot, agentsSourceEntry, records }, null, "\t")}\n`, "utf8")
	}
	const record = (r: LoadTraceRecord): void => {
		if (r.role !== "specifier" && records.some((e) => e.path === r.path && e.role === r.role)) return
		records.push(r)
		flush()
	}
	flush()
	return {
		name: "aa01-agents-source-load-trace",
		enforce: "pre",
		async resolveId(source, importer, options) {
			if (!AGENTS_SPECIFIER.test(source)) return null
			const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
			if (resolved === null) {
				record({ role: "escape", path: "<unresolved>", specifier: source })
				return null
			}
			const id = resolved.id.split("?")[0] ?? resolved.id
			record({
				role: id === agentsSourceEntry ? "specifier" : "escape",
				path: id,
				specifier: source,
			})
			return resolved
		},
		transform(code, id) {
			const clean = id.split("?")[0] ?? id
			if (clean.startsWith(`${coreCommandPolicyRoot}${path.sep}`)) {
				record({ role: "source", path: clean, sha256: createHash("sha256").update(code).digest("hex") })
				return null
			}
			if (!clean.includes("/sdk/packages/agents/")) return null
			const insideSource = clean.startsWith(`${agentsSourceRoot}${path.sep}`)
			const role: LoadTraceRecord["role"] = !insideSource
				? "escape"
				: clean === agentsSourceEntry
					? "entry"
					: clean.endsWith("/agent-runtime.ts")
						? "runtime"
						: "source"
			record({ role, path: clean, sha256: createHash("sha256").update(code).digest("hex") })
			return null
		},
	}
}

const tracePath = (process.env.AA01C3C4_PM_LOAD_TRACE ?? "").trim()
const plugins = tracePath.length > 0 ? [loadTracePlugin(tracePath)] : []

export default mergeConfig(base, {
	plugins,
	resolve: {
		// Appended AFTER the base aliases: the base config defines no
		// `@cline/agents` alias, so this exact match is the only binding.
		alias: [{ find: AGENTS_SPECIFIER, replacement: agentsSourceEntry }],
	},
	server: {
		fs: {
			allow: [path.resolve(__dirname), repoRoot],
		},
	},
})
