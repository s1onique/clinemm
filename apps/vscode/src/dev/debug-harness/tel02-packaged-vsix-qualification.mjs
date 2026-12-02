#!/usr/bin/env node
// TEL-02 W8 — live-equivalent qualification against the PACKAGED VSIX bytes.
//
// The native GUI cannot start on this substrate (Electron SIGSEGV / kill EPERM,
// the same limitation recorded by ACT-CLINEMM-TRANSIENT-CONTAINMENT-
// RECONCILIATION-REPAIR01). This script therefore loads the REAL packaged
// bundle (extracted verbatim from dist/clinemm-tel02.vsix) under a permissive
// `vscode` stub and asserts that the shipped extension registers the two
// primary diagnostic commands and their supporting capture/export surface.
//
// Nothing here re-implements production logic: the bundle under test is the
// exact bytes that the VSIX ships.
import fs from "node:fs"
import Module, { createRequire } from "node:module"
import path from "node:path"

const EXT_DIR = process.env.TEL02_EXT_DIR ?? "/tmp/tel02-vscode-exts"
const EXTRACT_DIR = process.env.TEL02_EXTRACT_DIR ?? "/tmp/tel02-packaged"

const log = (...a) => console.log("[tel02-w8-live]", ...a)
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

function makeStub(name) {
	const fn = () => makeStub(`${name}()`)
	fn.toString = () => `stub(${name})`
	return new Proxy(fn, {
		get(target, prop) {
			if (prop === "then") return undefined
			if (prop === Symbol.toPrimitive || prop === "valueOf") return () => name
			if (!(prop in target)) target[prop] = makeStub(`${name}.${String(prop)}`)
			return target[prop]
		},
		apply() {
			return makeStub(`${name}()`)
		},
	})
}

const registered = new Map()
// A permissive auto-stub: any unknown member is a callable stub, so the REAL
// packaged bundle can initialise without re-implementing the VS Code API.
const auto = (name) => {
	const fn = () => makeStub(`${name}()`)
	fn.toString = () => `stub(${name})`
	return new Proxy(fn, {
		get(target, prop) {
			if (prop === "then") return undefined
			if (prop === Symbol.toPrimitive || prop === "valueOf") return () => name
			if (!(prop in target)) target[prop] = makeStub(`${name}.${String(prop)}`)
			return target[prop]
		},
		apply() {
			return makeStub(`${name}()`)
		},
	})
}
const vscodeStub = auto("vscode")
vscodeStub.commands = {
	registerCommand: (id, handler) => {
		registered.set(id, handler)
		return { dispose() {} }
	},
	registerTextEditorCommand: (id, handler) => {
		registered.set(id, handler)
		return { dispose() {} }
	},
	executeCommand: async () => undefined,
	getCommands: async () => [...registered.keys()],
}
vscodeStub.Uri = { file: (p) => ({ fsPath: p, path: p, scheme: "file" }), parse: (p) => ({ fsPath: p, path: p }) }
vscodeStub.ExtensionMode = { Production: 1, Development: 2, Test: 3 }
vscodeStub.env = { appName: "Visual Studio Code", isNewAppInstall: false, machineId: "tel02", sessionId: "tel02" }
vscodeStub.version = "1.103.0"
vscodeStub.workspace = auto("vscode.workspace")
vscodeStub.window = auto("vscode.window")
vscodeStub.languages = auto("vscode.languages")
vscodeStub.languages.registerCodeActionsProvider = () => ({ dispose() {} })
vscodeStub.CodeActionKind = { QuickFix: { value: "quickfix" }, Empty: { value: "" } }
vscodeStub.CodeAction = class {}
vscodeStub.DiagnosticSeverity = { Error: 0, Warning: 1, Information: 2, Hint: 3 }
vscodeStub.StatusBarAlignment = { Left: 1, Right: 2 }
vscodeStub.TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 }
vscodeStub.ThemeIcon = class {
	constructor(id) {
		this.id = id
	}
}
vscodeStub.ThemeColor = class {
	constructor(id) {
		this.id = id
	}
}
vscodeStub.QuickInputButtons = { Back: {} }
vscodeStub.chat = auto("vscode.chat")
vscodeStub.authentication = auto("vscode.authentication")
vscodeStub.lm = auto("vscode.lm")
vscodeStub.debug = auto("vscode.debug")
vscodeStub.tasks = auto("vscode.tasks")
vscodeStub.extensions = auto("vscode.extensions")
vscodeStub.EventEmitter = class {
	constructor() {
		this.event = () => ({ dispose() {} })
	}
	fire() {}
	dispose() {}
}
vscodeStub.Disposable = class {
	constructor(fn) {
		this.dispose = fn ?? (() => {})
	}
	static from() {
		return new vscodeStub.Disposable()
	}
}
vscodeStub.ExtensionContext = class {}
vscodeStub.Extension = class {}
vscodeStub.Task = class {}

const origResolve = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
	if (request === "vscode") return "vscode"
	return origResolve.call(this, request, ...rest)
}
const origLoad = Module._load
Module._load = function (request, ...rest) {
	if (request === "vscode") return vscodeStub
	return origLoad.call(this, request, ...rest)
}

const bundle = path.join(EXTRACT_DIR, "extension", "dist", "extension.js")
check(fs.existsSync(bundle), "packaged bundle present at " + bundle)

const bundleBytes = fs.readFileSync(bundle)
log("packaged bundle bytes:", bundleBytes.length)

const require_ = createRequire(import.meta.url)
let exported
try {
	exported = require_(bundle)
	log("packaged bundle loaded under the vscode stub")
} catch (err) {
	log("bundle load ended with:", String(err && err.message ? err.message : err))
}

// The extension registers its commands in activate(context), so the real
// activate() is invoked with a permissive stub context and the REGISTRATION
// is observed. Only the registration surface is qualified here - the capture
// and export behaviour itself is qualified by the Vitest suites against the
// same production seams.
if (exported && typeof exported.activate === "function") {
	const ctx = auto("extensionContext")
	ctx.subscriptions = []
	ctx.globalState = { get: () => undefined, update: async () => undefined, keys: () => [] }
	ctx.workspaceState = { get: () => undefined, update: async () => undefined, keys: () => [] }
	ctx.secrets = { get: async () => undefined, store: async () => undefined, delete: async () => undefined }
	ctx.extensionPath = path.join(EXTRACT_DIR, "extension")
	ctx.extensionUri = { fsPath: path.join(EXTRACT_DIR, "extension"), scheme: "file", path: path.join(EXTRACT_DIR, "extension") }
	ctx.extensionMode = 3
	ctx.globalStorageUri = { fsPath: "/tmp/tel02-global", scheme: "file", path: "/tmp/tel02-global" }
	ctx.storageUri = { fsPath: "/tmp/tel02-ws", scheme: "file", path: "/tmp/tel02-ws" }
	ctx.logUri = { fsPath: "/tmp/tel02-logs", scheme: "file", path: "/tmp/tel02-logs" }
	ctx.extension = { id: "saoudrizwan.claude-dev", packageJSON: { version: "4.1.26" }, extensionPath: ctx.extensionPath }
	ctx.asAbsolutePath = (p) => path.join(ctx.extensionPath, p)
	ctx.extensionMode = 3
	try {
		await exported.activate(ctx)
		log("activate() invoked")
	} catch (err) {
		log("activate() ended with:", String(err && err.message ? err.message : err))
	}
}

const ids = [...registered.keys()]
log("registered command count:", ids.length)
check(
	ids.includes("cline.captureTaskIncident"),
	"packaged bundle registers cline.captureTaskIncident",
	ids.filter((i) => /incident/i.test(i)),
)
check(
	ids.includes("cline.openDiagnostics"),
	"packaged bundle registers cline.openDiagnostics",
	ids.filter((i) => /diagnostic/i.test(i)),
)

const src = bundleBytes.toString("utf8")
for (const marker of ["partial_capture", "persistence_failed", "EXACT_SUBJECT", "IDENTITY_UNBOUND", "evidence-index.json"]) {
	check(src.includes(marker), `packaged bundle contains the ${marker} implementation marker`)
}

if (failures.length) {
	log(`FAILURES: ${failures.length}`)
	process.exit(1)
}
log("all live-equivalent checks PASSED")
