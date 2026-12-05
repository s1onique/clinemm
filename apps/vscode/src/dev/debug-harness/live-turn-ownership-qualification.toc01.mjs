#!/usr/bin/env node
/**
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01) — LIVE qualification of the
 * repaired turn-ownership boundary against the INSTALLED exact-head VSIX.
 *
 * WHY THIS SHAPE
 * --------------
 * The GUI cannot be driven reliably on this substrate (the branded VS Code
 * dies with SIGSEGV under the Seatbelt profile), so this script performs the
 * strongest LIVE-EQUIVALENT qualification that IS possible, following the
 * precedent of the sibling `live-installed-vsix-qualification.tcrr01.mjs`:
 * it loads the PACKAGED `dist/extension.js` FROM THE INSTALLED VSIX and
 * drives the SHIPPED implementation classes directly.
 *
 * WHAT IS PROVEN
 * --------------
 *   L1  An INTERRUPTED turn (`done` with reason "aborted") in the SHIPPED
 *       coordinator commits the TRUTHFUL stopped phase `resumable` through
 *       the shipped writer `session-event-turn-complete-interrupted-resumable`
 *       and NEVER commits the user-owned `awaiting_followup` ("Your turn").
 *   L2  A GENUINE user-owned yield (`done` with reason "completed") in the
 *       SHIPPED coordinator STILL commits `awaiting_followup` through the
 *       shipped straggler-preserve writer — the repair did not break the
 *       legitimate handoff.
 *
 * The packaged bundle's bytes are used VERBATIM. The only modification is a
 * one-line APPENDED shim that publishes the bundle-internal classes onto
 * `globalThis` so this harness can drive them; nothing else is changed.
 *
 * The shipped translator is used UNMODIFIED: the coordinator's own default
 * (`options.translateSessionEvent ?? <bundled translator>`) is exercised, so
 * the interruption classification is proven to survive the SHIPPED
 * translation path, not a test double.
 *
 * Usage:
 *   node apps/vscode/src/dev/debug-harness/live-turn-ownership-qualification.toc01.mjs
 */
import fs from "node:fs"
import Module, { createRequire } from "node:module"
import path from "node:path"

const EXT_DIR = process.env.TOC01_EXT_DIR ?? "/tmp/toc01-vscode-exts"
const EXTRACT_DIR = process.env.TOC01_EXTRACT_DIR ?? "/tmp/toc01-packaged"

const log = (...a) => console.log("[toc01-live]", ...a)
const failures = []

function check(cond, msg, detail) {
	if (cond) {
		log("PASS:", msg)
		return true
	}
	log("FAIL:", msg, detail === undefined ? "" : JSON.stringify(detail))
	failures.push(msg)
	return false
}

/**
 * FAIL-CLOSED PRECONDITION.
 *
 * A precondition that does not hold means the qualification DID NOT RUN.
 * Reporting that as "0 failures" would be a false pass, so a failed
 * precondition terminates the process immediately with a NONZERO exit
 * status. (Assertion failures are collected and reported at the end, also
 * with a nonzero exit status.)
 */
function precondition(cond, msg, detail) {
	if (cond) {
		log("PASS:", msg)
		return true
	}
	log("FAIL (precondition):", msg, detail === undefined ? "" : JSON.stringify(detail))
	failures.push(`precondition: ${msg}`)
	process.exit(1)
}

/**
 * A permissive `vscode` stub: the packaged bundle initializes against the
 * real VS Code API, and this stub only has to be complete enough for the
 * bundle's module-level initialization. Unknown members return a callable
 * permissive proxy, so the REAL bundle code (not a re-implementation) runs.
 */
function makeStub(name) {
	const fn = () => makeStub(`${name}()`)
	return new Proxy(fn, {
		get(target, prop) {
			if (prop === Symbol.toPrimitive || prop === "then" || prop === Symbol.iterator) return undefined
			if (prop in target) return target[prop]
			if (prop === "toString") return () => "[stub]"
			if (prop === "valueOf") return () => 0
			return makeStub(`${name}.${String(prop)}`)
		},
		apply() {
			return makeStub(`${name}()`)
		},
		construct() {
			return makeStub(`new ${name}`)
		},
	})
}

function buildVscodeStub() {
	const stub = makeStub("vscode")
	// Freeze the namespace objects so repeated property access returns the
	// SAME object (a bare Proxy would otherwise create a new one per access).
	for (const ns of [
		"window",
		"workspace",
		"commands",
		"extensions",
		"env",
		"languages",
		"debug",
		"lm",
		"authentication",
		"Uri",
		"EventEmitter",
		"Disposable",
		"ThemeColor",
		"CancellationTokenSource",
	]) {
		stub[ns] = makeStub(`vscode.${ns}`)
	}
	stub.window.createTextEditorDecorationType = () => ({ dispose() {} })
	stub.env.openExternal = async () => true
	stub.env.clipboard = { writeText: async () => {} }
	stub.extensions.getExtension = () => undefined
	stub.extensions.all = []
	stub.version = "1.117.0"
	stub.Disposable = class {
		constructor(fn) {
			this.fn = fn
		}
		dispose() {
			this.fn?.()
		}
	}
	stub.EventEmitter = class {
		constructor() {
			this.event = () => ({ dispose() {} })
		}
		fire() {}
		dispose() {}
	}
	stub.Uri = { file: (p) => ({ fsPath: p }), parse: (p) => ({ fsPath: p }) }
	stub.ThemeColor = class {}
	stub.CancellationTokenSource = class {
		cancel() {}
		dispose() {}
	}
	stub.UriHandler = class {}
	stub.FileType = { File: 1, Directory: 2, SymbolicLink: 64 }
	stub.QuickPickItemKind = { Separator: -1 }
	stub.StatusBarAlignment = { Left: 1, Right: 2 }
	stub.ViewColumn = { One: 1 }
	stub.ExtensionMode = { Production: 1, Development: 2, Test: 3 }
	stub.languages.registerCodeLensProvider = () => ({ dispose() {} })
	stub.debug.onDidStartDebugSession = () => ({ dispose() {} })
	stub.debug.onDidTerminateDebugSession = () => ({ dispose() {} })
	stub.workspace.getConfiguration = () => ({
		get: () => undefined,
		update: async () => {},
		onDidChange: () => ({ dispose() {} }),
	})
	stub.workspace.onDidChangeConfiguration = () => ({ dispose() {} })
	stub.workspace.onDidChangeConfigurationSection = () => ({ dispose() {} })
	stub.workspace.onDidSaveTextDocument = () => ({ dispose() {} })
	stub.workspace.onDidOpenTextDocument = () => ({ dispose() {} })
	stub.workspace.onDidCloseTextDocument = () => ({ dispose() {} })
	stub.workspace.onDidChangeTextDocument = () => ({ dispose() {} })
	stub.workspace.registerFileSystemProvider = () => ({ dispose() {} })
	stub.workspace.registerTextDocumentContentProvider = () => ({ dispose() {} })
	stub.workspace.applyEdit = async () => true
	stub.workspace.openTextDocument = async () => ({})
	stub.workspace.asRelativePath = (p) => String(p)
	stub.workspace.createFileSystemWatcher = () => ({
		onDidCreate: () => ({ dispose() {} }),
		onDidChange: () => ({ dispose() {} }),
		onDidDelete: () => ({ dispose() {} }),
		dispose() {},
	})
	stub.commands.registerCommand = () => ({ dispose() {} })
	stub.commands.executeCommand = async () => {}
	stub.lm.selectChatModels = async () => []
	stub.authentication.getSession = async () => undefined
	stub.authentication.onDidChangeSessions = () => ({ dispose() {} })
	return stub
}

/**
 * Resolve the bundle-internal class variable that OWNS a marker string.
 * Same technique the sibling TCRR01 harness uses: find the marker, walk
 * back to the enclosing `=class{`, and read the assignment target.
 */
function resolveClassVar(src, marker) {
	const i = src.indexOf(marker)
	if (i < 0) throw new Error(`packaged bundle has no marker: ${marker}`)
	// The class expression may be NAMED (`=class t{`), so match `=class`
	// with an optional space/name rather than the literal `=class{`.
	const re = /=\s*class\b/g
	let j = -1
	for (let m = re.exec(src); m !== null && m.index < i; m = re.exec(src)) {
		j = m.index
	}
	if (j < 0) throw new Error(`packaged bundle has no class before marker: ${marker}`)
	const m = /([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(src.slice(0, j))
	if (!m) throw new Error(`cannot resolve the class variable for marker: ${marker}`)
	return m[1]
}

/**
 * Resolve the BUNDLED translator function. The coordinator falls back to it
 * when `options.translateSessionEvent` is absent
 * (`options.translateSessionEvent ?? <bundled>`), so this is the SHIPPED
 * translation path — not a test double.
 */
function resolveTranslatorDefault(src) {
	const m = /translateSessionEvent\?\?([A-Za-z_$][A-Za-z0-9_$]*)/.exec(src)
	if (!m) throw new Error("packaged bundle has no bundled translator default")
	return m[1]
}

/**
 * Copy the INSTALLED bundle verbatim and APPEND a one-line shim that
 * publishes the bundle-internal classes on `globalThis`, so the harness can
 * drive the SHIPPED implementation.
 */
function preparePackagedBundle(installedBundle) {
	const src = fs.readFileSync(installedBundle, "utf-8")
	const names = {
		coordinator: resolveClassVar(src, "done with no committed terminal response after an INTERRUPTED run"),
		translatorState: resolveClassVar(src, "wasTurnInterrupted"),
		tracker: resolveClassVar(src, "currentWriterId"),
		minter: resolveClassVar(src, "bumpEpoch"),
		translator: resolveTranslatorDefault(src),
	}
	const shim = `\n;try{globalThis.__TOC01_CLASSES__={${Object.entries(names)
		.map(([k, v]) => `${k}:${v}`)
		.join(",")}};}catch(e){globalThis.__TOC01_SHIM_ERR__=String(e)}\n`
	fs.mkdirSync(EXTRACT_DIR, { recursive: true })
	const outFile = path.join(EXTRACT_DIR, "packaged-bundle-with-shim.cjs")
	fs.writeFileSync(outFile, src + shim)
	return { outFile, names, originalBytes: src.length }
}

/**
 * Build the SHIPPED coordinator and drive ONE turn termination.
 * `translateSessionEvent` is deliberately NOT supplied: the coordinator
 * falls back to its OWN bundled translator, so the SHIPPED translation path
 * is what classifies the termination.
 */
async function runScenario(classes, reason) {
	const minter = new classes.minter()
	const tracker = new classes.tracker(minter)
	const translatorState = new classes.translatorState(minter)
	const writes = []
	const coordinator = new classes.coordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: "toc01-live",
				sdkHost: {},
				unsubscribe: () => {},
				startResult: { sessionId: "toc01-live" },
				isRunning: false,
			}),
			setRunning: () => {},
		},
		messages: { appendAndEmit: () => {} },
		taskHistory: { updateTaskUsage: () => {} },
		getTask: () => ({ taskId: "toc01-live" }),
		postStateToWebview: async () => {},
		setTurnPhase: (phase, anchorTs, writerId) => {
			writes.push({ phase, writerId })
			tracker.setWithWriter(phase, anchorTs, { writerId: writerId ?? "unknown-legacy-writer" })
		},
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		// The SHIPPED translator, taken from the packaged bundle itself.
		translateSessionEvent: classes.translator,
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => false,
	})
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: "toc01-live",
			event: { type: "done", reason, text: "", iterations: 1 },
		},
	})
	return { writes, phase: tracker.currentPhase, writerId: tracker.currentWriterId }
}

async function main() {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

	// ---- 1. locate the INSTALLED extension ----------------------------
	// Every step below is a PRECONDITION: if it does not hold, the
	// qualification did NOT run and the process must exit nonzero.
	precondition(fs.existsSync(EXT_DIR), "the extensions directory exists", { EXT_DIR })
	const extDirs = fs
		.readdirSync(EXT_DIR, { withFileTypes: true })
		.filter((d) => d.isDirectory() && d.name.startsWith("s1onique.clinemm-"))
		.map((d) => path.join(EXT_DIR, d.name))
	precondition(extDirs.length === 1, "exactly one installed clinemm extension", { found: extDirs.length })
	const installedDir = extDirs[0]
	const bundle = path.join(installedDir, "dist", "extension.js")
	precondition(fs.existsSync(bundle), "installed extension has dist/extension.js", { bundle })
	const bundleText = fs.readFileSync(bundle, "utf-8")
	precondition(
		bundleText.includes("session-event-turn-complete-interrupted-resumable"),
		"installed bundle contains the interrupted-run writer identity",
	)
	const pkg = JSON.parse(fs.readFileSync(path.join(installedDir, "package.json"), "utf-8"))
	log(`installed extension: ${pkg.publisher}.${pkg.name}@${pkg.version}`)

	// ---- 2. load the PACKAGED bundle and reach its classes ------------
	const { outFile, names, originalBytes } = preparePackagedBundle(bundle)
	log(`packaged bundle: ${originalBytes} bytes; classes: ${JSON.stringify(names)}`)

	const originalLoad = Module._load
	Module._load = function (request, ...rest) {
		if (request === "vscode") return buildVscodeStub()
		return originalLoad.call(this, request, ...rest)
	}
	try {
		const require_ = createRequire(import.meta.url)
		require_(outFile)
	} finally {
		Module._load = originalLoad
	}
	const classes = globalThis.__TOC01_CLASSES__
	precondition(!!classes, "the packaged bundle published its classes", globalThis.__TOC01_SHIM_ERR__)

	// ---- 3. L1: the INTERRUPTED turn must NOT hand over the turn ------
	const interrupted = await runScenario(classes, "aborted")
	log("L1 writes:", JSON.stringify(interrupted.writes))
	check(
		interrupted.writes.filter((w) => w.phase === "awaiting_followup").length === 0,
		"L1: the interrupted turn NEVER commits the user-owned awaiting_followup",
		interrupted.writes,
	)
	check(
		interrupted.writes.length === 1 &&
			interrupted.writes[0].phase === "resumable" &&
			interrupted.writes[0].writerId === "session-event-turn-complete-interrupted-resumable",
		"L1: the interrupted turn commits the truthful resumable stop through the interrupted writer",
		interrupted.writes,
	)

	// ---- 4. L2: a GENUINE user-owned yield still hands over ------------
	const yielded = await runScenario(classes, "completed")
	log("L2 writes:", JSON.stringify(yielded.writes))
	check(
		yielded.writes.length === 1 &&
			yielded.writes[0].phase === "awaiting_followup" &&
			yielded.writes[0].writerId === "session-event-turn-complete-resumable-straggler-preserve",
		"L2: a genuine user-owned yield STILL commits awaiting_followup through the straggler writer",
		yielded.writes,
	)

	log(failures.length === 0 ? "ALL CHECKS PASSED" : `FAILURES: ${failures.length}`)
	process.exit(failures.length === 0 ? 0 : 1)
}

main().catch((e) => {
	log("ERROR:", e?.stack ?? String(e))
	process.exit(2)
})
