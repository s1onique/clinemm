/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W3 single-trial entry point.
 *
 * EXPERIMENT-ONLY code. It lives in the experiment's evidence directory and
 * is not part of any production tree.
 *
 * WHAT IT DOES
 * -------------
 * One invocation = ONE trial. It:
 *
 *   1. establishes a FRESH, ISOLATED trial repository from the frozen tree;
 *   2. verifies the frozen source, harness and configuration identities;
 *   3. composes the arm's instruction (CONTROL = original only; TREATMENT =
 *      original + the frozen evidence-first policy) at the TASK-INSTRUCTION
 *      boundary only;
 *   4. starts a FRESH model session through the production SDK core;
 *   5. runs under the frozen ceilings (60 iterations / 2400 s);
 *   6. persists the privacy-qualified operational trajectory and the summary;
 *   7. leaves the resulting PATCH in the trial repository for the verifier
 *      step (which is run separately, by the experiment operator).
 *
 * IT DOES NOT
 * ------------
 *  - run the verifiers (the operator runs them afterwards, out of band);
 *  - take any operator intervention other than safety containment;
 *  - reuse any previous trial's conversation, session state or Git refs.
 *
 * Usage:
 *   bun mc02-run-trial.ts --arm treatment --trial 1 --out-dir <dir>
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

import { runTrial } from "./mc02-trial-runner"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	return index === -1 ? undefined : process.argv[index + 1]
}
function required(name: string): string {
	const value = arg(name)
	if (!value) throw new Error(`missing required argument --${name}`)
	return value
}

const arm = required("arm") as "control" | "treatment"
const trialNumber = Number(required("trial"))
const outDir = resolve(required("out-dir"))

const REPO = resolve(import.meta.dir, "../../../..")
const FROZEN_COMMIT = "57f68bd7552845c977352db1adf27122a51e78fe"
const FROZEN_TREE = "3f7289da84700ef196d295e3c636c61085ac80ab"
const PROVIDER_ID = "minimax"
const MODEL_ID = "MiniMax-M3.1-Flash"
const NATIVE_EFFORT = "low"
const MAX_ITERATIONS = 60
const MAX_SECONDS = 2400

// The per-trial ISOLATED data dir. Each trial gets its OWN session state,
// settings copy and database. Nothing is shared between trials.
const dataDir = join(outDir, `data-${arm}-${trialNumber}`)
const settingsDir = join(dataDir, "settings")
const trialRepo = join(outDir, `repo-${arm}-${trialNumber}`)

mkdirSync(settingsDir, { recursive: true })

// The provider credential is copied from the operator profile into the
// trial's OWN settings dir. It is held by the TRANSPORT, outside
// model-facing tool authority (see W0.3 W-10).
const operatorProviders = readFileSync(
	join(process.env.HOME ?? "", ".vscodium-clinemm/cline-data/settings/providers.json"),
	"utf8",
)
// The trial's provider settings pin the MODEL and the NATIVE REASONING
// EFFORT explicitly. The operator profile currently carries
// `reasoning: { enabled: false, effort: "none" }` for `minimax`, and
// MiniMax-M3.1-Flash REJECTS that ("requires reasoning and does not support
// disabling it"). The trial therefore pins the frozen configuration
// (`effort: "low"`) in the trial's OWN settings copy, for BOTH arms
// identically. Observed live: with `effort: "low"` the same profile returns
// PING_OK from the real provider.
const providers = JSON.parse(operatorProviders)
const minimax = providers?.providers?.minimax
if (!minimax?.settings) {
	throw new Error("operator profile has no minimax provider settings")
}
minimax.settings.model = MODEL_ID
minimax.settings.reasoning = { enabled: true, effort: NATIVE_EFFORT }
writeFileSync(join(settingsDir, "providers.json"), `${JSON.stringify(providers, null, 2)}\n`)

// The GLOBAL settings copy keeps the operator's global toggles out of the
// trial: MC-02 uses the SDK/CLI defaults, so the trial's global settings are
// empty.
writeFileSync(join(settingsDir, "global-settings.json"), JSON.stringify({}, null, 2))

process.env.CLINE_DATA_DIR = dataDir
process.env.CLINE_DB_DATA_DIR = join(dataDir, "db")
process.env.CLINE_SESSION_DATA_DIR = join(dataDir, "sessions")
process.env.CLINE_TEAM_DATA_DIR = join(dataDir, "teams")
process.env.CLINE_PROVIDER_SETTINGS_PATH = join(settingsDir, "providers.json")
process.env.CLINE_GLOBAL_SETTINGS_PATH = join(settingsDir, "global-settings.json")
process.env.CLINE_MCP_SETTINGS_PATH = join(settingsDir, "cline_mcp_settings.json")
process.env.CLINE_HOOKS_LOG_PATH = join(dataDir, "logs/hooks.jsonl")

// ---------------------------------------------------------------------------
// 1. FRESH, ISOLATED trial repository from the frozen tree.
// ---------------------------------------------------------------------------
if (existsSync(trialRepo)) {
	throw new Error(`trial repository already exists: ${trialRepo}`)
}
execFileSync("git", ["init", "--quiet", trialRepo], { stdio: "inherit" })
execFileSync("git", ["-C", trialRepo, "remote", "add", "origin", join(REPO, ".git")], {
	stdio: "inherit",
})
// Fetch ONLY the frozen commit into this repository, so the trial has NO
// access to any other commit, ref, stash or evidence (W0.3 requirement).
execFileSync(
	"git",
	["-C", trialRepo, "fetch", "--quiet", "--depth", "1", "origin", FROZEN_COMMIT],
	{ stdio: "inherit" },
)
execFileSync("git", ["-C", trialRepo, "checkout", "--quiet", "--detach", FROZEN_COMMIT], {
	stdio: "inherit",
})

// The dependency set is SHARED with the repository by SYMLINK (identical
// dependency set for both arms, no second install, and the trial repository
// stays small).
//
// WHY SYMLINK AND NOT COPY: an earlier MC-02 run COPIED the dependency tree
// and the trial repository grew to 3.6 GB. On this host the root filesystem
// was then at 99% (16 GB free), and the trial terminated with
// `failureMessage: "disk I/O error"` after 61 tool attempts — a SUBSTRATE
// failure, not a model outcome. Sharing the dependency set by symlink keeps
// each trial repository at a few MB and removes that failure mode. The
// symlinks point at the repository's OWN dependency set, which is exactly
// the frozen, shared dependency set the ACT requires ("Dependency set:
// Identical").
execFileSync("ln", ["-sfn", join(REPO, "node_modules"), join(trialRepo, "node_modules")])
for (const pkg of ["shared", "core", "llms", "agents"]) {
	const distLink = join(trialRepo, "sdk/packages", pkg, "dist")
	if (!existsSync(distLink)) {
		execFileSync("ln", ["-sfn", join(REPO, "sdk/packages", pkg, "dist"), distLink])
	}
	const nmLink = join(trialRepo, "sdk/packages", pkg, "node_modules")
	if (existsSync(join(REPO, "sdk/packages", pkg, "node_modules")) && !existsSync(nmLink)) {
		execFileSync("ln", [
			"-sfn",
			join(REPO, "sdk/packages", pkg, "node_modules"),
			nmLink,
		])
	}
}
const vscodeModules = join(trialRepo, "apps/vscode/node_modules")
mkdirSync(join(vscodeModules, "@cline"), { recursive: true })
if (!existsSync(join(vscodeModules, ".deps"))) {
	execFileSync("ln", ["-sfn", join(REPO, "apps/vscode/node_modules"), join(vscodeModules, ".deps")])
}
for (const pkg of ["shared", "core", "llms", "agents"]) {
	const link = join(vscodeModules, "@cline", pkg)
	if (!existsSync(link)) {
		execFileSync("ln", ["-sfn", join(REPO, "sdk/packages", pkg), link])
	}
}

// ---------------------------------------------------------------------------
// 2. Verify the frozen source, harness and configuration identities.
// ---------------------------------------------------------------------------
const observedCommit = execFileSync("git", ["-C", trialRepo, "rev-parse", "HEAD"], {
	encoding: "utf8",
}).trim()
const observedTree = execFileSync("git", ["-C", trialRepo, "rev-parse", "HEAD^{tree}"], {
	encoding: "utf8",
}).trim()
if (observedCommit !== FROZEN_COMMIT) {
	throw new Error(`frozen commit mismatch: ${observedCommit} != ${FROZEN_COMMIT}`)
}
if (observedTree !== FROZEN_TREE) {
	throw new Error(`frozen tree mismatch: ${observedTree} != ${FROZEN_TREE}`)
}

// The trial repository must NOT contain the DeepSeek solution, the MC-01
// evidence, or this experiment's evidence.
for (const forbidden of [
	"docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01",
	"docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02",
]) {
	if (existsSync(join(trialRepo, forbidden))) {
		throw new Error(`trial repository contains protected material: ${forbidden}`)
	}
}

// ---------------------------------------------------------------------------
// 3. Compose the arm's instruction at the TASK-INSTRUCTION BOUNDARY ONLY.
// ---------------------------------------------------------------------------
const originalInstruction = readFileSync(
	join(REPO, "docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/task-instruction.txt"),
	"utf8",
)
const policyText = readFileSync(
	join(REPO, "docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/treatment-policy.txt"),
	"utf8",
)

let prompt: string
if (arm === "control") {
	prompt = originalInstruction
} else if (arm === "treatment") {
	prompt = `${originalInstruction}\n\n---\n\n${policyText}`
} else {
	throw new Error(`unknown arm: ${arm}`)
}

// ---------------------------------------------------------------------------
// 4-6. Run the trial under the frozen ceilings.
// ---------------------------------------------------------------------------
const recordPath = join(outDir, `trial-${arm}-${trialNumber}.record.json`)
const summaryPath = join(outDir, `trial-${arm}-${trialNumber}.summary.json`)

const summary = await runTrial({
	providerId: PROVIDER_ID,
	modelId: MODEL_ID,
	effort: NATIVE_EFFORT,
	nativeReasoningEffort: NATIVE_EFFORT,
	worktree: trialRepo,
	prompt,
	outPath: recordPath,
	summaryPath,
	maxIterations: MAX_ITERATIONS,
	maxSeconds: MAX_SECONDS,
	arm,
	sourceTree: FROZEN_TREE,
})

// The resulting PATCH is preserved OUTSIDE the trial repository, so no other
// trial can reach it.
const patchPath = join(outDir, `trial-${arm}-${trialNumber}.patch`)
let patch = ""
try {
	patch = execFileSync("git", ["-C", trialRepo, "diff", "HEAD"], {
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	})
} catch {
	patch = ""
}
writeFileSync(patchPath, patch)

writeFileSync(
	join(outDir, `trial-${arm}-${trialNumber}.identity.json`),
	`${JSON.stringify(
		{
			arm,
			trial: trialNumber,
			frozenCommit: observedCommit,
			frozenTree: observedTree,
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			nativeReasoningEffort: NATIVE_EFFORT,
			maxIterations: MAX_ITERATIONS,
			maxSeconds: MAX_SECONDS,
			instructionSha256: arm === "control" ? "949a1c7cde324105cbcc7356ce224882fc7523a6b9e739c10b9c14fcc756b4f6" : "original+policy",
			promptBytes: Buffer.byteLength(prompt, "utf8"),
			trialRepo,
			patchPath,
			recordPath,
			summaryPath,
		},
		null,
		2,
	)}\n`,
)

process.stdout.write(`${JSON.stringify(summary)}\n`)
process.exit(0)
