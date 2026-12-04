/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W7) — the INSTALLED-BUNDLE
 * witnesses.
 *
 * The GUI editor cannot start in this substrate (the control run in the
 * same environment, with NO extension installed, dies with SIGSEGV), so
 * the live observation is taken against the SHIPPED BYTES of the INSTALLED
 * extension instead of the repository tree.
 *
 * The harness loads the installed `dist/extension.js` VERBATIM and drives
 * the code that SHIPS in it:
 *
 *   - the SHIPPED production seam (`createContextCompactionPrepareTurn`),
 *   - the SHIPPED compaction-shadow runtime and its opt-in,
 *   - the SHIPPED operator-approved packaged policy and evaluator, and
 *   - the SHIPPED consolidated Flight Recorder.
 *
 * Nothing is re-implemented here: the only modification is a one-line
 * APPENDED shim that publishes the bundle-internal entry points on
 * `globalThis`, exactly as the repository's existing
 * `live-installed-vsix-qualification.tcrr01.mjs` does.
 *
 * Usage:
 *   node apps/vscode/scripts/run-hep-installed-bundle-witnesses.mjs \
 *     --extension <installed extension root> [--out <path>]
 */
import fs from "node:fs"
import Module, { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"

const flag = (name, fallback) => {
	const i = process.argv.indexOf(name)
	return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const EXTENSION = path.resolve(flag("--extension", ""))
const OUT = path.resolve(flag("--out", path.join(process.cwd(), "INSTALLED-BUNDLE-WITNESSES.json")))

const witnesses = []
const record = (id, property, status, boundary, evidence, detail = {}) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
	console.log(`  ${status} ${id} ${property}`)
}

/**
 * A permissive `vscode` stub. The packaged bundle initializes against the
 * real VS Code API, and this stub only has to be complete enough for the
 * bundle's module-level initialization. Unknown members return a callable
 * permissive proxy, so the REAL bundle code (not a re-implementation)
 * runs.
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
	for (const ns of ["window", "workspace", "commands", "extensions", "env", "languages", "debug", "lm", "authentication"]) {
		stub[ns] = makeStub(`vscode.${ns}`)
	}
	stub.window.createTextEditorDecorationType = () => ({ dispose() {} })
	stub.env.openExternal = async () => true
	stub.env.clipboard = { writeText: async () => {} }
	stub.extensions.getExtension = () => undefined
	stub.extensions.all = []
	stub.version = "1.103.0"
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
	stub.workspace.registerFileSystemProvider = () => ({ dispose() {} })
	stub.workspace.registerTextDocumentContentProvider = () => ({ dispose() {} })
	stub.workspace.createFileSystemWatcher = () => ({
		onDidCreate: () => ({ dispose() {} }),
		onDidChange: () => ({ dispose() {} }),
		onDidDelete: () => ({ dispose() {} }),
		dispose() {},
	})
	stub.workspace.applyEdit = async () => true
	stub.workspace.openTextDocument = async () => ({})
	stub.workspace.asRelativePath = (p) => String(p)
	stub.commands.registerCommand = () => ({ dispose() {} })
	stub.commands.executeCommand = async () => {}
	stub.lm.selectChatModels = async () => []
	stub.authentication.getSession = async () => undefined
	stub.authentication.onDidChangeSessions = () => ({ dispose() {} })
	return stub
}

/** The bundle-internal entry points the harness drives. */
const SHIPPED = [
	"xGl", // installHepCompactionShadow
	"CGl", // getHepCompactionShadowAssets
	"EGl", // resolveInstalledHepCompactionShadowAssets
	"MKi", // HepCompactionShadowRuntime
	"SGl", // publishHepCompactionShadowReceiptToFlightRecorder
	"_Gl", // publishHepCompactionShadowReceipt
	"Edr", // createContextCompactionPrepareTurn
	"OHr", // setCompletionIncidentFlightRecorderEnabled(enabled)
	"P3t", // getCompletionIncidentRecords
	"B3t", // recordCompletionIncident
]

const work = fs.mkdtempSync(path.join(os.tmpdir(), "hep-installed-bundle-"))
const shimmed = path.join(work, "installed-bundle.cjs")

function loadInstalledBundle() {
	const bundle = path.join(EXTENSION, "dist", "extension.js")
	if (!fs.existsSync(bundle)) throw new Error(`the installed extension has no dist/extension.js: ${bundle}`)
	const src = fs.readFileSync(bundle, "utf8")
	const appended =
		`\n;try{globalThis.__HEP_SHIPPED__={${SHIPPED.map((n) => `${n}:typeof ${n}!=="undefined"?${n}:undefined`).join(",")}}` +
		`}catch(e){globalThis.__HEP_SHIPPED_ERR__=String(e)}\n`
	fs.writeFileSync(shimmed, src + appended)

	const originalLoad = Module._load
	Module._load = function (request, ...rest) {
		if (request === "vscode") return buildVscodeStub()
		return originalLoad.call(this, request, ...rest)
	}
	try {
		createRequire(import.meta.url)(shimmed)
	} finally {
		Module._load = originalLoad
	}
	const shipped = globalThis.__HEP_SHIPPED__
	if (!shipped) throw new Error(`the installed bundle published nothing: ${globalThis.__HEP_SHIPPED_ERR__}`)
	return shipped
}

/** The REAL production outcome of one seam run, as OBSERVED. */
async function runShippedSeam(shipped, options) {
	let compactCalls = 0
	let pckCalls = 0
	const knowledgeCheckpoint = {
		generate: () => {
			pckCalls += 1
			return { messages: [{ role: "user", content: "checkpoint" }] }
		},
		decisionId: () => "pck-decision",
	}
	const prepareTurn = shipped.Edr(
		{
			providerId: "openai-compatible",
			modelId: "custom-model",
			sessionId: options.sessionId ?? "session-installed",
			compaction: {
				enabled: true,
				compact: () => {
					compactCalls += 1
					return { messages: [{ role: "user", content: "Compacted" }] }
				},
			},
			...(options.sink ? { compactionShadowSink: options.sink } : {}),
		},
		options.mode === "manual" ? { mode: "manual" } : { mode: "auto" },
	)
	const result = await prepareTurn?.({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: options.iteration ?? 1,
		abortSignal: new AbortController().signal,
		overflowRecovery: options.overflowRecovery ?? false,
		systemPrompt: "You are helpful.",
		tools: [],
		messages: [{ role: "user", content: "hi" }],
		apiMessages: [{ role: "user", content: "hi" }],
		model: { id: "custom-model", provider: "openai-compatible", info: { id: "custom-model", maxInputTokens: 1000 } },
		knowledgeCheckpoint,
		emitStatusNotice: () => {},
	})
	return { compactCalls, pckCalls, returnedCompaction: result !== undefined }
}

const settle = async (ms = 4000) => {
	await new Promise((r) => setTimeout(r, ms))
}

async function main() {
	if (!EXTENSION) {
		console.error("--extension <installed extension root> is required")
		process.exit(2)
	}
	const shipped = loadInstalledBundle()

	// ------------------------------------------------------------------
	// W7-I1 — the installed bundle ships every entry point the harness
	//         drives, and the shipped resolver finds the packaged assets.
	// ------------------------------------------------------------------
	const assets = shipped.EGl(EXTENSION)
	record(
		"W7-I1",
		"the installed bundle ships the production seam, the shadow runtime and the consolidated Flight Recorder, and its own resolver finds the packaged assets",
		assets && typeof shipped.Edr === "function" && typeof shipped.xGl === "function" && typeof shipped.P3t === "function"
			? "PASS"
			: "FAIL",
		"the installed dist/extension.js",
		"the installed bundle's own resolver located the packaged policy, approval record, worker, schema and registry",
		{
			extensionRoot: EXTENSION,
			assetsResolved: Boolean(assets),
			worker: assets?.workerPath,
			policy: assets?.policyPath,
			approval: assets?.approvalPath,
			seamPresent: typeof shipped.Edr === "function",
			shadowInstallPresent: typeof shipped.xGl === "function",
			recorderPresent: typeof shipped.P3t === "function",
		},
	)

	if (!assets) {
		fs.writeFileSync(OUT, JSON.stringify({ witnesses }, null, 2))
		return
	}

	const receipts = []
	const publisher = (receipt) => {
		receipts.push(receipt)
		shipped._Gl(receipt)
		shipped.SGl(receipt, 11)
	}
	shipped.OHr(true)

	// ------------------------------------------------------------------
	// W7-I2 — the SHIPPED seam, with the SHIPPED shadow armed.
	// ------------------------------------------------------------------
	const installation = shipped.xGl({
		assets,
		publisher,
		taskIdProvider: () => "task-installed",
		env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
	})
	const enabled = await runShippedSeam(shipped, { mode: "manual", sink: installation?.sink })
	await settle()
	const receipt = receipts[0]
	record(
		"W7-I2",
		"the installed artifact produces a real incumbent compaction decision and a correlated shadow receipt through its OWN shipped code",
		receipt && enabled.returnedCompaction ? "PASS" : "FAIL",
		"the installed bundle's shipped seam, shadow runtime and packaged evaluator",
		"the installed bundle's own seam ran a manual compaction and its own shadow runtime published a receipt for it",
		{
			installed: Boolean(installation),
			production: enabled,
			disposition: receipt?.disposition ?? null,
			incumbent: receipt?.incumbent ?? null,
			candidate: receipt?.candidate ?? null,
			effectiveDecision: receipt?.effectiveDecision ?? null,
			taskId: receipt?.taskId ?? null,
			sessionId: receipt?.sessionId ?? null,
			policySourceSha256: receipt?.policySourceSha256 ?? null,
			evaluatorClosureDigest: receipt?.evaluatorClosureDigest ?? null,
			evaluatorMs: receipt?.evaluatorMs ?? null,
			hostVisibleShadowMs: receipt?.hostVisibleMs ?? null,
		},
	)

	// ------------------------------------------------------------------
	// W7-I3 — the effective decision is the incumbent, never the candidate.
	// ------------------------------------------------------------------
	record(
		"W7-I3",
		"the effective decision is IDENTICAL to the incumbent; an accepted shadow candidate is never applied",
		receipt && receipt.effectiveDecision === receipt.incumbent ? "PASS" : "FAIL",
		"the installed bundle's shadow receipt",
		"the receipt's effective decision equals the incumbent, and the candidate is reported separately",
		{
			incumbent: receipt?.incumbent ?? null,
			candidate: receipt?.candidate ?? null,
			effectiveDecision: receipt?.effectiveDecision ?? null,
			equal: receipt?.effectiveDecision === receipt?.incumbent,
		},
	)

	// ------------------------------------------------------------------
	// W7-I4 — the receipt reached the SHIPPED consolidated Flight Recorder.
	// ------------------------------------------------------------------
	const records = shipped.P3t()
	const shadowRecords = records.filter((r) => r.stage === "compaction_shadow")
	record(
		"W7-I4",
		"the installed artifact's consolidated Flight Recorder captured the correlated shadow receipt",
		shadowRecords.length >= 1 ? "PASS" : "FAIL",
		"the installed bundle's own consolidated Flight Recorder",
		"the shipped recorder holds a compaction_shadow record for the observed decision",
		{
			totalRecords: records.length,
			shadowRecords: shadowRecords.length,
			outcome: shadowRecords[0]?.outcome ?? null,
			sessionId: shadowRecords[0]?.sessionId ?? null,
			taskId: shadowRecords[0]?.taskId ?? null,
			epoch: shadowRecords[0]?.epoch ?? null,
			effectiveDecisionEqualsIncumbent: shadowRecords[0]?.predicates?.effectiveDecisionEqualsIncumbent ?? null,
		},
	)

	// ------------------------------------------------------------------
	// W7-I5 — DEFAULT OFF: with the opt-in absent, the SHIPPED shadow
	//         constructs nothing and the production behaviour is unchanged.
	// ------------------------------------------------------------------
	const before = receipts.length
	const disabled = shipped.xGl({ assets, publisher, env: {} })
	const disabledOutcome = await runShippedSeam(shipped, { mode: "manual" })
	await settle(1500)
	record(
		"W7-I5",
		"with HEP disabled the installed artifact constructs no shadow, publishes no receipt, and the production behaviour is unchanged",
		disabled === undefined && receipts.length === before && disabledOutcome.compactCalls === enabled.compactCalls
			? "PASS"
			: "FAIL",
		"the installed bundle's shipped shadow installation and seam",
		"the opt-in was absent, so the shipped shadow was not installed and no receipt was published",
		{
			installed: disabled !== undefined,
			receiptsBefore: before,
			receiptsAfter: receipts.length,
			enabledProduction: enabled,
			disabledProduction: disabledOutcome,
		},
	)

	// ------------------------------------------------------------------
	// W7-I6 — DISABLING the shadow stops further shadow EVALUATION.
	//
	// The shipped runtime REFUSES work after a disposal and publishes a
	// CLASSIFIED receipt for the refusal (SHADOW_DROPPED). It performs no
	// evaluation, so no candidate is produced. The production behaviour is
	// unchanged.
	// ------------------------------------------------------------------
	const beforeDisable = receipts.length
	const productionBeforeDisable = await runShippedSeam(shipped, { mode: "manual" })
	installation?.dispose?.()
	const productionAfterDisable = await runShippedSeam(shipped, { mode: "manual", sink: installation?.sink })
	await settle(1500)
	const afterDisposeReceipts = receipts.slice(beforeDisable)
	const refused = afterDisposeReceipts.every((r) => r.disposition === "SHADOW_DROPPED" && r.candidate === null)
	record(
		"W7-I6",
		"disposing the installed shadow stops further shadow EVALUATION: the refusal is classified and the production behaviour is unchanged",
		refused &&
			afterDisposeReceipts.length >= 1 &&
			productionAfterDisable.compactCalls === productionBeforeDisable.compactCalls
			? "PASS"
			: "FAIL",
		"the installed bundle's shipped shadow runtime and seam",
		"after the disposal the shipped seam's observation was refused with a classified SHADOW_DROPPED receipt and no candidate was evaluated, and the compaction work path was unchanged",
		{
			receiptsBefore: beforeDisable,
			receiptsAfter: receipts.length,
			refusalDispositions: afterDisposeReceipts.map((r) => r.disposition),
			refusalCandidates: afterDisposeReceipts.map((r) => r.candidate),
			productionBeforeDisable,
			productionAfterDisable,
		},
	)

	fs.writeFileSync(
		OUT,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W7 live shadow qualification against the installed exact-head artifact",
				extensionRoot: EXTENSION,
				summary: {
					total: witnesses.length,
					pass: witnesses.filter((w) => w.status === "PASS").length,
					fail: witnesses.filter((w) => w.status === "FAIL").length,
				},
				witnesses,
			},
			null,
			2,
		),
	)
	console.log(
		`\ninstalled bundle: ${witnesses.filter((w) => w.status === "PASS").length} PASS / ${witnesses.filter((w) => w.status === "FAIL").length} FAIL`,
	)
}

main().catch((e) => {
	console.error("[hep-installed-bundle] FAILED:", e)
	process.exit(1)
})
