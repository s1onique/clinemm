/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — BOUND webview reducer-source config.
 *
 * The isolated production-mutation producer runs the committed webview consumer
 * suite for PM-M19 in the OWNED worktree's `apps/vscode/webview-ui` cwd. The
 * incumbent `vite.config.ts` is COMPOSED (never copied) so every existing alias,
 * setup file, environment and define is preserved; the workspace-relative
 * aliases (`@` -> <this checkout>/src, `@shared` -> <this checkout>/../src/shared)
 * are derived from THIS FILE's own location, so an isolated worktree binds that
 * worktree's source and the authoritative checkout binds its own.
 *
 * `AA01_RP13_LOAD_TRACE` (optional, absolute file path) makes this config record
 * an ACTUAL loader trace of the module graph Vite transforms: the reducer
 * (`src/components/chat/chat-view/messageReducer.ts`), the consumer suite, the
 * surrounding webview source graph, and any ESCAPE record for a reducer module
 * resolved outside this checkout's webview source. This observes the real
 * import/transform path; it does not instrument production code.
 *
 * Run (by the isolated producer only):
 *
 *   bun x vitest run --config vite.config.aa01-rp13-source.ts <suite>
 */
import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import path from "node:path"
import { mergeConfig, type Plugin } from "vitest/config"
import base from "./vite.config"

const webviewRoot = __dirname
const webviewSourceRoot = path.resolve(webviewRoot, "src")
const reducerRel = "src/components/chat/chat-view/messageReducer.ts"
const reducerPath = path.join(webviewRoot, reducerRel)
const consumerDir = path.join(webviewSourceRoot, "components/chat/chat-view")

interface Rp13LoadTraceRecord {
	readonly role: "reducer" | "suite" | "source" | "escape"
	readonly path: string
	readonly sha256?: string
}

function loadTracePlugin(tracePath: string): Plugin {
	const records: Rp13LoadTraceRecord[] = []
	const flush = (): void => {
		writeFileSync(tracePath, `${JSON.stringify({ webviewRoot, reducerRel, consumerDir, records }, null, "\t")}\n`, "utf8")
	}
	const record = (r: Rp13LoadTraceRecord): void => {
		if (records.some((e) => e.path === r.path && e.role === r.role)) return
		records.push(r)
		flush()
	}
	flush()
	return {
		name: "aa01-rp13-reducer-source-load-trace",
		enforce: "pre",
		transform(code, id) {
			const clean = id.split("?")[0] ?? id
			if (clean.includes("/node_modules/")) return null
			// A messageReducer module resolved anywhere OTHER than this checkout's
			// webview source is an ESCAPE (e.g. a stale authoritative copy).
			if (clean.endsWith("/chat-view/messageReducer.ts") && clean !== reducerPath) {
				record({ role: "escape", path: clean, sha256: createHash("sha256").update(code).digest("hex") })
				return null
			}
			if (clean === reducerPath) {
				record({ role: "reducer", path: clean, sha256: createHash("sha256").update(code).digest("hex") })
				return null
			}
			if (clean.startsWith(`${consumerDir}${path.sep}`)) {
				const digest = createHash("sha256").update(code).digest("hex")
				if (clean.includes("/__tests__/")) record({ role: "suite", path: clean, sha256: digest })
				else record({ role: "source", path: clean, sha256: digest })
				return null
			}
			if (clean.startsWith(`${webviewSourceRoot}${path.sep}`)) {
				record({ role: "source", path: clean, sha256: createHash("sha256").update(code).digest("hex") })
			}
			return null
		},
	}
}

const tracePath = (process.env.AA01_RP13_LOAD_TRACE ?? "").trim()
const plugins = tracePath.length > 0 ? [loadTracePlugin(tracePath)] : []

export default mergeConfig(base, {
	plugins,
	server: {
		fs: {
			allow: [webviewRoot, webviewSourceRoot, path.resolve(webviewRoot, "../src/shared")],
		},
	},
})
