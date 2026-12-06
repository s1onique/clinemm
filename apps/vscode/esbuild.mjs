import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as esbuild from "esbuild"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const production = process.argv.includes("--production") || process.env["IS_DEBUG_BUILD"] === "false"
const watch = process.argv.includes("--watch")
const standalone = process.argv.includes("--standalone")
const e2eBuild = process.argv.includes("--e2e-build")
const destDir = standalone ? "dist-standalone" : "dist"

/**
 * @type {import('esbuild').Plugin}
 */
const aliasResolverPlugin = {
	name: "alias-resolver",
	setup(build) {
		const aliases = {
			"@": path.resolve(__dirname, "src"),
			"@core": path.resolve(__dirname, "src/core"),
			"@integrations": path.resolve(__dirname, "src/integrations"),
			"@services": path.resolve(__dirname, "src/services"),
			"@shared": path.resolve(__dirname, "src/shared"),
			"@utils": path.resolve(__dirname, "src/utils"),
			"@packages": path.resolve(__dirname, "src/packages"),
		}

		// For each alias entry, create a resolver
		Object.entries(aliases).forEach(([alias, aliasPath]) => {
			const aliasRegex = new RegExp(`^${alias}($|/.*)`)
			build.onResolve({ filter: aliasRegex }, (args) => {
				const importPath = args.path.replace(alias, aliasPath)

				// First, check if the path exists as is
				if (fs.existsSync(importPath)) {
					const stats = fs.statSync(importPath)
					if (stats.isDirectory()) {
						// If it's a directory, try to find index files
						const extensions = [".ts", ".tsx", ".js", ".jsx"]
						for (const ext of extensions) {
							const indexFile = path.join(importPath, `index${ext}`)
							if (fs.existsSync(indexFile)) {
								return { path: indexFile }
							}
						}
					} else {
						// It's a file that exists, so return it
						return { path: importPath }
					}
				}

				// If the path doesn't exist, try appending extensions
				const extensions = [".ts", ".tsx", ".js", ".jsx"]
				for (const ext of extensions) {
					const pathWithExtension = `${importPath}${ext}`
					if (fs.existsSync(pathWithExtension)) {
						return { path: pathWithExtension }
					}
				}

				// If nothing worked, return the original path and let esbuild handle the error
				return { path: importPath }
			})
		})
	},
}

const esbuildProblemMatcherPlugin = {
	name: "esbuild-problem-matcher",

	setup(build) {
		build.onStart(() => {
			console.log("[watch] build started")
		})
		build.onEnd((result) => {
			result.errors.forEach(({ text, location }) => {
				console.error(`✘ [ERROR] ${text}`)
				console.error(`    ${location.file}:${location.line}:${location.column}:`)
			})
			console.log("[watch] build finished")
		})
	},
}

const buildEnvVars = {
	"import.meta.url": "_importMetaUrl",
	"process.env.IS_STANDALONE": JSON.stringify(standalone ? "true" : "false"),
	// Always inline these values so ordinary builds cannot be mislabeled by a
	// user's runtime environment. Only the combined rollout workflow sets them.
	"process.env.CLINE_ROLLOUT_VARIANT": JSON.stringify(process.env.CLINE_ROLLOUT_VARIANT || ""),
}

if (production) {
	// IS_DEV is always disable in production builds.
	buildEnvVars["process.env.IS_DEV"] = "false"
}
// Set the environment and telemetry env vars. The API key env vars need to be populated in the GitHub
// workflows from the secrets.
if (process.env.CLINE_ENVIRONMENT) {
	buildEnvVars["process.env.CLINE_ENVIRONMENT"] = JSON.stringify(process.env.CLINE_ENVIRONMENT)
}
if (process.env.TELEMETRY_SERVICE_API_KEY) {
	buildEnvVars["process.env.TELEMETRY_SERVICE_API_KEY"] = JSON.stringify(process.env.TELEMETRY_SERVICE_API_KEY)
}
if (process.env.ERROR_SERVICE_API_KEY) {
	buildEnvVars["process.env.ERROR_SERVICE_API_KEY"] = JSON.stringify(process.env.ERROR_SERVICE_API_KEY)
}

// OpenTelemetry configuration (injected at build time from GitHub secrets)
// These provide production defaults that can be overridden at runtime via environment variables
if (process.env.OTEL_TELEMETRY_ENABLED) {
	buildEnvVars["process.env.OTEL_TELEMETRY_ENABLED"] = JSON.stringify(process.env.OTEL_TELEMETRY_ENABLED)
}
if (process.env.OTEL_LOGS_EXPORTER) {
	buildEnvVars["process.env.OTEL_LOGS_EXPORTER"] = JSON.stringify(process.env.OTEL_LOGS_EXPORTER)
}
if (process.env.OTEL_METRICS_EXPORTER) {
	buildEnvVars["process.env.OTEL_METRICS_EXPORTER"] = JSON.stringify(process.env.OTEL_METRICS_EXPORTER)
}
if (process.env.OTEL_TRACES_EXPORTER) {
	buildEnvVars["process.env.OTEL_TRACES_EXPORTER"] = JSON.stringify(process.env.OTEL_TRACES_EXPORTER)
}
if (process.env.CLINE_TRACE_SAMPLE_PERCENT) {
	buildEnvVars["process.env.CLINE_TRACE_SAMPLE_PERCENT"] = JSON.stringify(process.env.CLINE_TRACE_SAMPLE_PERCENT)
}
if (process.env.CLINE_TRACE_RECORD_CONTENT) {
	buildEnvVars["process.env.CLINE_TRACE_RECORD_CONTENT"] = JSON.stringify(process.env.CLINE_TRACE_RECORD_CONTENT)
}
if (process.env.OTEL_EXPORTER_OTLP_PROTOCOL) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_PROTOCOL"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_PROTOCOL)
}
if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_ENDPOINT"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_ENDPOINT)
}
if (process.env.OTEL_EXPORTER_OTLP_HEADERS) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_HEADERS"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_HEADERS)
}
if (process.env.OTEL_METRIC_EXPORT_INTERVAL) {
	buildEnvVars["process.env.OTEL_METRIC_EXPORT_INTERVAL"] = JSON.stringify(process.env.OTEL_METRIC_EXPORT_INTERVAL)
}

// ACT-CLINEMM-EXTENSION-HOST-OOM-REGRESSION-DISCRIMINATOR01
// (CORRECTION01 + CORRECTION02):
// When CLINEMM_OOM_DISC01_SUBJECT_HEAD is set in the build env,
// inline it into the bundle so the Extension Host attestation can
// report the git HEAD that produced the dogfood VSIX. The lookup in
// pending-prompt-service.ts reads `globalThis.<name>` — esbuild's
// `define` mechanism substitutes by EXACT expression match, so the
// key MUST be the literal `globalThis.CLINEMM_OOM_DISC01_SUBJECT_HEAD`
// expression, NOT the bare identifier. (Using the bare identifier as
// the key would leave the runtime lookup intact — the attestation
// would then emit `<runtime-unset>` even though the build was correct;
// this was caught as HALT_SUBJECT_HEAD_NOT_BAKED_INTO_BUNDLE in
// CORRECTION02 review.)
// When the env var is unset (default), no define is injected and
// the runtime falls back to the literal token `<runtime-unset>`,
// making the build provenance observable in the operator log.
if (process.env.CLINEMM_OOM_DISC01_SUBJECT_HEAD) {
	buildEnvVars["globalThis.CLINEMM_OOM_DISC01_SUBJECT_HEAD"] = JSON.stringify(process.env.CLINEMM_OOM_DISC01_SUBJECT_HEAD)
}
// Base configuration shared between extension and standalone builds
const baseConfig = {
	bundle: true,
	minify: production,
	sourcemap: !production,
	logLevel: "silent",
	define: buildEnvVars,
	tsconfig: path.resolve(__dirname, "tsconfig.json"),
	plugins: [
		aliasResolverPlugin,
		/* add to the end of plugins array */
		esbuildProblemMatcherPlugin,
	],
	format: "cjs",
	sourcesContent: false,
	platform: "node",
	target: "node22.15",
	banner: {
		js: "const _importMetaUrl=require('url').pathToFileURL(__filename)",
	},
}

// Extension-specific configuration
const extensionConfig = {
	...baseConfig,
	entryPoints: ["src/extension.ts"],
	outfile: `${destDir}/extension.js`,
	external: ["vscode"],
}

// Standalone-specific configuration
const standaloneConfig = {
	...baseConfig,
	entryPoints: ["src/standalone/cline-core.ts"],
	outfile: `${destDir}/cline-core.js`,
	// These modules need to load files from the module directory at runtime,
	// so they cannot be bundled.
	external: ["vscode", "@grpc/reflection", "grpc-health-check", "better-sqlite3"],
}

// E2E build script configuration
const e2eBuildConfig = {
	...baseConfig,
	entryPoints: ["src/test/e2e/utils/build.ts"],
	outfile: `${destDir}/e2e-build.mjs`,
	external: ["@vscode/test-electron", "execa"],
	sourcemap: false,
	plugins: [aliasResolverPlugin, esbuildProblemMatcherPlugin],
}

/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3/W6): copy the PACKAGED shadow
 * assets into the extension's runtime assets.
 *
 * The evaluator child is spawned from a FILE, so the worker script, the
 * declared schema, the packaged policy and the packaged operator-approval
 * record must all be present in the INSTALLED extension. They are copied
 * verbatim, because their exact bytes are bound into every admission
 * record's evaluator artefact digest.
 *
 * The assets are copied from the BUILT package (`dist`), never from a
 * checkout-relative source path, so the extension carries the same bytes
 * it was qualified against.
 */
function copyHepCompactionShadowAssets() {
	const source = path.resolve(__dirname, "../../sdk/packages/policy-host/dist")
	if (!fs.existsSync(path.join(source, "worker.mjs"))) {
		throw new Error(`[esbuild] ${source} not found; run bun run build:sdk first`)
	}
	const destination = path.join(destDir, "runtime-assets", "hep-compaction-shadow")
	fs.rmSync(destination, { recursive: true, force: true })
	fs.mkdirSync(path.join(destination, "registry"), { recursive: true })
	for (const asset of ["worker.mjs", "schemas.json"]) {
		fs.cpSync(path.join(source, asset), path.join(destination, asset))
	}
	fs.cpSync(path.join(source, "policies"), path.join(destination, "policies"), { recursive: true })
	// The CEL IMPLEMENTATION is a separate, resolvable dependency, and a
	// VSIX carries no node_modules. The evaluator child imports
	// `@marcbachmann/cel-js` as a bare specifier, so Node resolves it from
	// the WORKER's own directory upwards: the package therefore ships
	// BESIDE the worker, in the layout Node resolves.
	//
	// It is copied VERBATIM (the whole package, not just `lib/`), because
	// the evaluator artefact closure digest covers EVERY file of the
	// package. Shipping a subset would make the live closure differ from
	// the one the build-time approval was minted against.
	const celSource = path.resolve(__dirname, "../../sdk/packages/policy-host/node_modules/@marcbachmann/cel-js")
	if (!fs.existsSync(celSource)) {
		throw new Error(`[esbuild] ${celSource} not found; run bun install first`)
	}
	const celDestination = path.join(destination, "node_modules", "@marcbachmann", "cel-js")
	fs.rmSync(celDestination, { recursive: true, force: true })
	fs.mkdirSync(path.dirname(celDestination), { recursive: true })
	fs.cpSync(celSource, celDestination, { recursive: true, dereference: true })
	const approval = path.join(destination, "policies", "compaction-shadow-v1.admission.json")
	if (!fs.existsSync(approval)) {
		throw new Error(`[esbuild] ${approval} not found; run bun run build:sdk first`)
	}
	// The ADMISSION REGISTRY holds ONLY admission records, so no other
	// `.json` asset can be mistaken for a record.
	fs.cpSync(approval, path.join(destination, "registry", "compaction-shadow-v1.admission.json"))
}

/** Copy core's complete plugin runtime; its own package.json provides ESM scope. */
function copyPluginRuntime() {
	const source = path.resolve(__dirname, "../../sdk/packages/core/dist/plugin-runtime")
	if (!fs.existsSync(path.join(source, "plugin-sandbox-bootstrap.js"))) {
		throw new Error(`[esbuild] ${source} not found; run bun run build:sdk first`)
	}
	const destination = path.join(destDir, "plugin-runtime")
	fs.rmSync(destination, { recursive: true, force: true })
	fs.cpSync(source, destination, { recursive: true })
}

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0/W2): copy the PACKAGED TWL
 * ALLOCATION shadow assets into the extension's runtime assets.
 *
 * They are copied from the BUILT package (`dist`), never from a
 * checkout-relative source path, so the extension carries the same bytes
 * it was qualified against. The evaluator child is spawned from a FILE, so
 * the worker script, the declared schema, the packaged policy and the
 * packaged operator-approval record must all be present in the INSTALLED
 * extension.
 */
function copyHepTwlAllocationShadowAssets() {
	const source = path.resolve(__dirname, "../../sdk/packages/policy-host/dist")
	if (!fs.existsSync(path.join(source, "worker.mjs"))) {
		throw new Error(`[esbuild] ${source} not found; run bun run build:sdk first`)
	}
	const destination = path.join(destDir, "runtime-assets", "hep-twl-allocation-shadow")
	fs.rmSync(destination, { recursive: true, force: true })
	fs.mkdirSync(path.join(destination, "registry"), { recursive: true })
	for (const asset of ["worker.mjs", "schemas.json"]) {
		fs.cpSync(path.join(source, asset), path.join(destination, asset))
	}
	// The PACKAGED policies (the reviewed CEL candidate AND the admission
	// record the build minted from the approved subject) are copied
	// verbatim from the BUILT package, so the extension carries the same
	// bytes it was qualified against.
	fs.cpSync(path.join(source, "policies"), path.join(destination, "policies"), { recursive: true })
	// The CEL IMPLEMENTATION is a separate, resolvable dependency, and a
	// VSIX carries no node_modules. It is copied VERBATIM (the whole
	// package), because the evaluator artefact closure digest covers
	// EVERY file of the package.
	const celSource = path.resolve(__dirname, "../../sdk/packages/policy-host/node_modules/@marcbachmann/cel-js")
	if (!fs.existsSync(celSource)) {
		throw new Error(`[esbuild] ${celSource} not found; run bun install first`)
	}
	const celDestination = path.join(destination, "node_modules", "@marcbachmann", "cel-js")
	fs.rmSync(celDestination, { recursive: true, force: true })
	fs.mkdirSync(path.dirname(celDestination), { recursive: true })
	fs.cpSync(celSource, celDestination, { recursive: true, dereference: true })
	const approval = path.join(destination, "policies", "twl-allocation-shadow-v1.admission.json")
	if (!fs.existsSync(approval)) {
		throw new Error(`[esbuild] ${approval} not found; run bun run build:sdk first`)
	}
	// The ADMISSION REGISTRY holds ONLY admission records, so no other
	// `.json` asset can be mistaken for a record.
	fs.cpSync(approval, path.join(destination, "registry", "twl-allocation-shadow-v1.admission.json"))
}

async function main() {
	const config = standalone ? standaloneConfig : e2eBuild ? e2eBuildConfig : extensionConfig
	if (!e2eBuild) {
		copyPluginRuntime()
		copyHepCompactionShadowAssets()
		copyHepTwlAllocationShadowAssets()
	}
	const extensionCtx = await esbuild.context(config)
	if (watch) {
		await extensionCtx.watch()
	} else {
		await extensionCtx.rebuild()
		await extensionCtx.dispose()
	}
}

main().catch((e) => {
	console.error(e)
	process.exit(1)
})
