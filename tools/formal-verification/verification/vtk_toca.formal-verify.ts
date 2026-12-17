// ACT-CLINEMM-VTK-TOCA-01-C1 — TOCA FORMAL GATE (W2 integrity correction).
//
// This gate is the executable qualification authority for the TOCA formal
// contract. It fails closed on: model/harness identity drift, missing pinned
// toolchain, missing Node for the JS build, nonzero audit/build/execute status,
// signals/spawn errors, version drift, non-empty evidence destination (stale
// receipt), harness expectation drift (comparing ONLY counts is insufficient —
// intermediate sets/maps/authority bindings are compared), and semantic output
// insensitivity between paired inputs (scenario IDs are excluded). On any
// failure the consumption receipt is written as FAIL; any pre-existing receipt
// in the destination is removed before the run, so a failed invocation cannot
// leave a consumable earlier PASS receipt behind.
import { spawnSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const HARNESS = join(HERE, "vtk_toca.execution-harness.dfy")
const GATE = fileURLToPath(import.meta.url)

// The JS target of `dafny build` shell-outs to Node which resolves the Dafny
// runtime deps (bignumber.js) from the formal-verification workspace. Bind it
// deterministically instead of relying on the caller's shell environment.
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}

const EXPECTED_MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const EXPECTED_HARNESS_SHA256 = "0619be4c3f4249ea202f9f81164f0758e42366e8a8ca1fac9884402d710b12ad"
const EXPECTED_VERIFIED = 130
const EXPECTED_DAFNY_VERSION = "4.11.0"
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.env.BUN_BIN ?? process.execPath
const INVOCATION_NONCE = randomBytes(16).toString("hex")

// Exact deterministic harness roster (35 rows). Each row's semantic payload is
// everything after the first "|" (scenario ID excluded from input sensitivity).
const EXPECTED_ROWS: readonly string[] = ["C01-init|safe=true|gen=0|owner=0|phase=Idle|writer=0|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C02-stale-phase-after-successor|safe=true|gen=2|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C03-stale-runend-after-successor|safe=true|gen=2|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C04-valid-phase-write|safe=true|gen=1|owner=1|phase=Stalled|writer=7|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C05-valid-run-end|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C06-intervention-idempotent|safe=true|gen=1|owner=1|phase=Stalled|writer=1|held=0|observed=0|settlements=0|publishes=1|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={InterventionKey.InterventionKey(1, 0, 1)}","C07-handoff-settles|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=1|settlements=1|publishes=0|epoch=1|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={10}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C08-handoff-no-snapshot-refused|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={10}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C09-handoff-foreign-owner-refused|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=1|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={10}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={Deferral.Deferral(3, 10, 1)}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C10-containment-blocks-observe|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=1|reservations=0|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={20}|observedSet={}|containmentSet={20}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[20 := 1]|obPgidMap=map[20 := 5]|publishedKeys={}","C11-containment-blocks-completion|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=1|reservations=0|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={20}|observedSet={}|containmentSet={20}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[20 := 1]|obPgidMap=map[20 := 5]|publishedKeys={}","C12-reconcile-then-discharge|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=1|settlements=1|publishes=0|epoch=1|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={20}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[20 := 1]|obPgidMap=map[20 := 5]|publishedKeys={}","C13-reconcile-forged-owner-refused|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=1|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={20}|observedSet={}|containmentSet={20}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[20 := 1]|obPgidMap=map[20 := 5]|publishedKeys={}","C14-reconcile-stale-pgid-refused|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=1|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={20}|observedSet={}|containmentSet={20}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[20 := 1]|obPgidMap=map[20 := 5]|publishedKeys={}","C15-distinct-scope-no-transfer|safe=true|gen=2|owner=2|phase=Streaming|writer=2|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={10}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C16-same-owner-successor-settles|safe=true|gen=2|owner=1|phase=Streaming|writer=1|held=0|observed=1|settlements=1|publishes=0|epoch=1|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={10}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C17-old-auth-cannot-commit-new-gen|safe=true|gen=2|owner=2|phase=Streaming|writer=2|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C18-new-scope-completes|safe=true|gen=2|owner=2|phase=Streaming|writer=2|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=2|commits=2|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={Scope.Scope(1, 1), Scope.Scope(2, 2)}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C19-hold-activeRun|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C20-hold-pendingPrompt|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=true|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C21-hold-scheduledContinuation|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=false|schedCont=true|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C22-hold-backgroundJob|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=true|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C23-hold-terminalObservation|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={10}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1]|obPgidMap=map[10 := 5]|publishedKeys={}","C24-recovery-no-eligibility|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C25-recovery-eligible|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=1|total=1|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C26-new-run-budget|safe=true|gen=2|owner=2|phase=Streaming|writer=2|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=1|total=1|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C27-both-at-cap|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=128|secondary=128|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C28-refused-disposition|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=1|receipts=128|secondary=128|deferrals=0|holds=1|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[501 := DispKind.CapacityRefused]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C29-single-kind-disposition|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=1|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={502}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[502 := 1]|obPgidMap=map[502 := 9]|publishedKeys={}","C30-protected-pressure|safe=true|gen=0|owner=0|phase=Idle|writer=0|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=1|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C30-flags|prot1=true|has1=true|has2=false","C31-release-wrong-owner|safe=true|gen=0|owner=0|phase=Idle|writer=0|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=1|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C32-release-owner|safe=true|gen=0|owner=0|phase=Idle|writer=0|held=0|observed=0|settlements=0|publishes=0|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=0|secondary=0|deferrals=0|holds=0|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={}|observedSet={}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[]|obPgidMap=map[]|publishedKeys={}","C33-multi-obligation-partial|safe=true|gen=1|owner=1|phase=Streaming|writer=1|held=2|observed=1|settlements=1|publishes=0|epoch=1|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=0|reservations=0|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=2|activeRun=true|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={11, 12}|observedSet={10}|containmentSet={}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[10 := 1, 11 := 1, 12 := 1]|obPgidMap=map[10 := 5, 11 := 6, 12 := 7]|publishedKeys={}","C34-composed-trace|safe=true|gen=2|owner=2|phase=Streaming|writer=2|held=2|observed=0|settlements=0|publishes=1|epoch=0|episode=0|total=0|authorized=false|completedScopes=0|commits=0|containment=1|reservations=1|dispositions=0|receipts=1|secondary=0|deferrals=0|holds=1|activeRun=false|pendingPrompt=false|schedCont=false|runningBg=false|heldSet={40, 41}|observedSet={}|containmentSet={41}|dispositionsMap=map[]|deferralsSet={}|completedSet={}|obOwnerMap=map[40 := 1, 41 := 1]|obPgidMap=map[40 := 5, 41 := 6]|publishedKeys={InterventionKey.InterventionKey(1, 0, 1)}"]

// Paired scenario rows whose semantic outputs must differ (input sensitivity
// with IDs excluded). Pairs are chosen so each pair proves a distinct decision
// actually changes observable model/authority state rather than only a label.
const SEMANTIC_PAIRS: readonly (readonly [string, string])[] = [
	["C02-stale-phase-after-successor", "C04-valid-phase-write"],
	["C07-handoff-settles", "C08-handoff-no-snapshot-refused"],
	["C10-containment-blocks-observe", "C12-reconcile-then-discharge"],
	["C12-reconcile-then-discharge", "C13-reconcile-forged-owner-refused"],
	["C15-distinct-scope-no-transfer", "C16-same-owner-successor-settles"],
	["C17-old-auth-cannot-commit-new-gen", "C18-new-scope-completes"],
	["C24-recovery-no-eligibility", "C25-recovery-eligible"],
	["C27-both-at-cap", "C28-refused-disposition"],
	["C31-release-wrong-owner", "C32-release-owner"],
]

interface RunResult {
	readonly status: number | null
	readonly signal: NodeJS.Signals | null
	readonly error: string | null
	readonly out: string
}

function run(argv: readonly string[], cwd: string): RunResult {
	const r = spawnSync(argv[0], argv.slice(1), {
		cwd,
		encoding: "utf8",
		env: RUN_ENV,
		maxBuffer: 64 * 1024 * 1024,
	})
	return {
		status: r.status,
		signal: r.signal,
		error: r.error ? r.error.message : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

function statusFailures(name: string, r: RunResult): string[] {
	const f: string[] = []
	if (r.error !== null) f.push(`${name}: spawn error: ${r.error}`)
	if (r.signal !== null) f.push(`${name}: terminated by signal ${r.signal}`)
	if (r.status !== 0) f.push(`${name}: non-zero exit status ${String(r.status)}`)
	return f
}

function sha256(value: Buffer | string): string {
	return createHash("sha256").update(value).digest("hex")
}

function versionMatches(actual: string): boolean {
	return actual === EXPECTED_DAFNY_VERSION
}

function semanticPayload(row: string): string {
	const i = row.indexOf("|")
	return i >= 0 ? row.slice(i) : row
}

function compareRows(actual: readonly string[], expected: readonly string[]): string[] {
	const failures: string[] = []
	const unique = new Set(actual).size
	if (unique !== actual.length) failures.push(`COMPARE: duplicate harness rows (${actual.length} rows, ${unique} unique)`)
	if (actual.length !== expected.length) {
		failures.push(`COMPARE: row count ${actual.length} != expected ${expected.length}`)
	}
	const expById = new Map<string, string>()
	for (const r of expected) expById.set(r.slice(0, r.indexOf("|")), r)
	const seen = new Set<string>()
	for (const row of actual) {
		const id = row.slice(0, row.indexOf("|"))
		seen.add(id)
		const exp = expById.get(id)
		if (exp === undefined) {
			failures.push(`COMPARE: unexpected harness row ${id}`)
			continue
		}
		if (row !== exp) failures.push(`COMPARE: row mismatch ${id}: got [${row}] expected [${exp}]`)
	}
	for (const id of expById.keys()) {
		if (!seen.has(id)) failures.push(`COMPARE: missing expected harness row ${id}`)
	}
	return failures
}

function pairFailures(rows: readonly string[], pairs: readonly (readonly [string, string])[]): string[] {
	const byId = new Map<string, string>()
	for (const r of rows) {
		const i = r.indexOf("|")
		if (i > 0) byId.set(r.slice(0, i), semanticPayload(r))
	}
	const failures: string[] = []
	for (const [a, b] of pairs) {
		const pa = byId.get(a)
		const pb = byId.get(b)
		if (pa === undefined || pb === undefined) {
			failures.push(`INPUT_SENSITIVITY: pair member missing (${a} / ${b})`)
			continue
		}
		if (pa === pb) failures.push(`INPUT_SENSITIVITY: unchanged semantic output for ${a} vs ${b}`)
	}
	return failures
}

// ---- invocation-owned evidence destination (fresh, non-stale) -------------
let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(`VTK_TOCA_FORMAL_VERIFY=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "formal-verify-receipt.txt")
const LOGFILE = join(evidenceDir, "formal-verify.log")
try {
	if (existsSync(RECEIPT)) rmSync(RECEIPT)
} catch {
	/* destination was validated fresh; removal is defensive */
}

const log: string[] = []
const failures: string[] = []
function note(line: string): void {
	log.push(line)
}

note(`GATE=tools/formal-verification/verification/vtk_toca.formal-verify.ts`)
note(`INVOCATION_NONCE=${INVOCATION_NONCE}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

// ---- 1. exact model / harness / gate identity -----------------------------
const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL=${MODEL}`)
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != expected ${EXPECTED_MODEL_SHA256}`)
}
const harnessText = readFileSync(HARNESS, "utf8")
const harnessSha = sha256(harnessText)
note(`HARNESS=${HARNESS}`)
note(`HARNESS_SHA256=${harnessSha}`)
if (harnessSha !== EXPECTED_HARNESS_SHA256) {
	failures.push(`HARNESS_IDENTITY: sha256 ${harnessSha} != expected ${EXPECTED_HARNESS_SHA256}`)
}
const gateSha = sha256(readFileSync(GATE))
note(`GATE_SHA256=${gateSha}`)

// ---- 2. pinned toolchain version equality (not merely printed) ------------
const versionRes = run([DAFNY, "--version"], REPO)
note(`[VERSION exit=${String(versionRes.status)} signal=${String(versionRes.signal)} error=${String(versionRes.error)}]`)
note(versionRes.out.trim())
failures.push(...statusFailures("VERSION", versionRes))
const dafnyVersion = (versionRes.out.trim().split(/\r?\n/)[0] ?? "").trim()
note(`DAFNY_VERSION=${dafnyVersion}`)
if (!versionMatches(dafnyVersion)) {
	failures.push(`VERSION: dafny version "${dafnyVersion}" != pinned "${EXPECTED_DAFNY_VERSION}"`)
}
const nodeProbe = run(["node", "--version"], REPO)
note(`NODE_PROBE exit=${String(nodeProbe.status)} signal=${String(nodeProbe.signal)} error=${String(nodeProbe.error)} version=${nodeProbe.out.trim()}`)
if (statusFailures("NODE", nodeProbe).length > 0) {
	failures.push("TOOLCHAIN: pinned Nix Node is not available on PATH for the JS build")
}
note(`EXECUTION_RUNTIME=${BUN}`)
note(`NODE_PATH=${String(RUN_ENV.NODE_PATH)}`)

// ---- 3. audit: exit/signal/spawn checked AND zero findings required --------
const auditRes = run([DAFNY, "audit", MODEL], REPO)
note(`[AUDIT exit=${String(auditRes.status)} signal=${String(auditRes.signal)} error=${String(auditRes.error)}]`)
note(auditRes.out.trim())
failures.push(...statusFailures("AUDIT", auditRes))
const auditMatch = /Dafny auditor completed with (\d+) findings/.exec(auditRes.out)
const auditFindings = auditMatch ? Number(auditMatch[1]) : null
if (auditFindings === null) failures.push("AUDIT: auditor summary line is missing")
else if (auditFindings !== 0) failures.push(`AUDIT: ${auditFindings} finding(s) reported`)
note(`AUDIT_FINDINGS=${String(auditFindings)}`)

// ---- 4. no-bypass static scan on the model --------------------------------
const banned = [
	{ name: "assume", re: /^\s*assume\b/m },
	{ name: "axiom", re: /^\s*axiom\b/m },
	{ name: "verify-false", re: /\bverify\s+false\b/ },
	{ name: "decreases-star", re: /decreases\s+\*/ },
]
const bypass: string[] = []
for (const b of banned) if (b.re.test(modelText)) bypass.push(b.name)
if (bypass.length > 0) failures.push(`NO_BYPASS_STATIC_SCAN: banned construct(s): ${bypass.join(",")}`)
note(`NO_BYPASS_STATIC_SCAN=${bypass.length === 0 ? "CLEAN" : `DIRTY:${bypass.join(",")}`}`)

// ---- 5. proof verification: exit/signal/spawn and exact roster ------------
const verifyRes = run([DAFNY, "verify", MODEL], REPO)
note(`[VERIFY exit=${String(verifyRes.status)} signal=${String(verifyRes.signal)} error=${String(verifyRes.error)}]`)
note(verifyRes.out.trim())
failures.push(...statusFailures("VERIFY", verifyRes))
const verifiedMatch = /(\d+)\s+verified\b/.exec(verifyRes.out)
const errorMatch = /(\d+)\s+error(?:s)?\b/.exec(verifyRes.out)
const verifiedCount = verifiedMatch ? Number(verifiedMatch[1]) : null
const errorCount = errorMatch ? Number(errorMatch[1]) : null
if (verifiedCount === null) failures.push("VERIFY: verified count is missing from verifier output")
else if (verifiedCount !== EXPECTED_VERIFIED) {
	failures.push(`VERIFY: verified ${verifiedCount} != expected ${EXPECTED_VERIFIED}`)
}
if (errorCount !== 0) failures.push(`VERIFY: reported errors ${String(errorCount)}`)
if (/Dafny program verifier did not attempt verification|Timed out|Error:|Bounded assertion/i.test(verifyRes.out)) {
	failures.push("VERIFY: verifier reported a non-clean diagnostic (did-not-attempt/timeout/error/bounded-assertion)")
}
note(`VERIFIED=${String(verifiedCount)}`)
note(`ERRORS=${String(errorCount)}`)
note(`TIMEOUTS=${/Timed out/i.test(verifyRes.out) ? "1" : "0"}`)

// ---- 6. fresh build + execution in an isolated invocation temp directory --
let artifactSha = ""
let executedRows: string[] = []
let distinctSemantic = 0
let comparatorControlDetected = false
let intermediateControlDetected = false
const work = mkdtempSync(join(tmpdir(), `toca-gate-${INVOCATION_NONCE}-`))
try {
	copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
	copyFileSync(HARNESS, join(work, "vtk_toca.execution-harness.dfy"))
	const copiedModelSha = sha256(readFileSync(join(work, "vtk_toca.terminal-authority.dfy")))
	const copiedHarnessSha = sha256(readFileSync(join(work, "vtk_toca.execution-harness.dfy")))
	if (copiedModelSha !== EXPECTED_MODEL_SHA256) failures.push("BUILD_INPUT: copied model identity drift")
	if (copiedHarnessSha !== EXPECTED_HARNESS_SHA256) failures.push("BUILD_INPUT: copied harness identity drift")

	const buildRes = run(
		[DAFNY, "build", "--target:js", "vtk_toca.execution-harness.dfy", "-o", "vtktoca"],
		work,
	)
	note(`[BUILD exit=${String(buildRes.status)} signal=${String(buildRes.signal)} error=${String(buildRes.error)}]`)
	note(buildRes.out.trim())
	const buildFailures = statusFailures("BUILD", buildRes)
	failures.push(...buildFailures)

	// Existence is NOT build success: only status===0 AND an artifact permits execution.
	const artifact = join(work, "vtktoca.js")
	if (!existsSync(artifact)) {
		failures.push("BUILD: no compiled JS artifact produced (file existence is never treated as success)")
	} else if (buildFailures.length === 0) {
		artifactSha = sha256(readFileSync(artifact))
		note(`COMPILED_ARTIFACT=${artifact}`)
		note(`COMPILED_ARTIFACT_SHA256=${artifactSha}`)
		const execRes = run([BUN, "vtktoca.js"], work)
		note(`[EXECUTE exit=${String(execRes.status)} signal=${String(execRes.signal)} error=${String(execRes.error)}]`)
		note(execRes.out.trim())
		failures.push(...statusFailures("EXECUTE", execRes))
		executedRows = execRes.out
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter((l) => l.startsWith("C"))
		if (executedRows.length === 0) failures.push("EXECUTE: harness produced no scenario rows")
		const cmp = compareRows(executedRows, EXPECTED_ROWS)
		failures.push(...cmp)
		if (cmp.length === 0) note("HARNESS_EXPECTED_EQUALITY=EXACT")
		const pairs = pairFailures(executedRows, SEMANTIC_PAIRS)
		failures.push(...pairs)
		if (pairs.length === 0) note("SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER")
		distinctSemantic = new Set(executedRows.map((r) => semanticPayload(r))).size
		note(`INPUT_SENSITIVITY_DISTINCT_SEMANTIC=${distinctSemantic}`)
		if (distinctSemantic < 20) {
			failures.push(`INPUT_SENSITIVITY: only ${distinctSemantic} distinct semantic outputs`)
		}
		const tampered = EXPECTED_ROWS.map((r) =>
			r.startsWith("C04-valid-phase-write|") ? r.replace("|phase=Stalled|", "|phase=Streaming|") : r,
		)
		const tamperChanged = tampered.some((r, i) => r !== EXPECTED_ROWS[i])
		comparatorControlDetected = tamperChanged && compareRows(tampered, EXPECTED_ROWS).length > 0
		const semanticTampered = executedRows.map((r) =>
			r.startsWith("C04-valid-phase-write|") ? r.replace("|phase=Stalled|", "|phase=Streaming|") : r,
		)
		const semChanged = semanticTampered.some((r, i) => r !== executedRows[i])
		intermediateControlDetected = semChanged && compareRows(semanticTampered, EXPECTED_ROWS).length > 0
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}

function staleReceiptControl(): boolean {
	const dir = mkdtempSync(join(tmpdir(), "toca-stale-receipt-"))
	writeFileSync(join(dir, "formal-verify-receipt.txt"), "VTK_TOCA_FORMAL_VERIFY=PASS\n")
	const prev = process.env.TOCA_EVIDENCE_OUT
	process.env.TOCA_EVIDENCE_OUT = dir
	let rejected = false
	try {
		resolveTocaEvidenceOut(REPO)
	} catch {
		rejected = true
	} finally {
		if (prev === undefined) delete process.env.TOCA_EVIDENCE_OUT
		else process.env.TOCA_EVIDENCE_OUT = prev
		rmSync(dir, { recursive: true, force: true })
	}
	return rejected
}

// ---- 7. gate-level negative controls (each must be detected) --------------
const controls: readonly { name: string; ok: boolean; receipt: string }[] = [
	{
		name: "nonzero_audit_status_detected",
		ok: statusFailures("AUDIT", { status: 1, signal: null, error: null, out: "" }).length > 0,
		receipt: "CONTROL_NONZERO_AUDIT=DETECTED",
	},
	{
		name: "nonzero_build_status_detected",
		ok: statusFailures("BUILD", { status: 2, signal: null, error: null, out: "" }).length > 0,
		receipt: "CONTROL_NONZERO_BUILD=DETECTED",
	},
	{
		name: "spawn_error_detected",
		ok: statusFailures("BUILD", { status: null, signal: null, error: "ENOENT", out: "" }).length > 0,
		receipt: "CONTROL_SPAWN_ERROR=DETECTED",
	},
	{
		name: "wrong_version_rejected",
		ok: !versionMatches("4.10.0"),
		receipt: "CONTROL_WRONG_VERSION=REJECTED",
	},
	{
		name: "stale_receipt_directory_rejected",
		ok: staleReceiptControl(),
		receipt: "CONTROL_STALE_RECEIPT=REJECTED",
	},
	{
		name: "unchanged_semantic_outputs_detected",
		ok: pairFailures(["A|same", "B|same"], [["A", "B"]]).length > 0,
		receipt: "CONTROL_UNCHANGED_SEMANTIC_OUTPUT=DETECTED",
	},
	{
		name: "comparator_wrong_intermediate_transition_detected",
		ok: comparatorControlDetected && intermediateControlDetected,
		receipt: "CONTROL_WRONG_INTERMEDIATE_TRANSITION=DETECTED",
	},
]

const controlReceipts: string[] = []
for (const c of controls) {
	note(`CONTROL ${c.name}=${c.ok ? "OK" : "FAILED"}`)
	controlReceipts.push(c.ok ? c.receipt : `CONTROL_${c.name.toUpperCase()}=FAILED`)
	if (!c.ok) failures.push(`CONTROL: ${c.name} did not produce the expected detection/rejection`)
}

// ---- 8. consume-or-fail receipt (FAIL overwrites any earlier receipt) -----
const pass = failures.length === 0
const receiptLines = pass
	? [
			"VTK_TOCA_FORMAL_VERIFY=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`HARNESS_SHA256=${harnessSha}`,
			`GATE_SHA256=${gateSha}`,
			`DAFNY_VERSION=${dafnyVersion}`,
			`VERIFIED=${String(verifiedCount)}`,
			`ERRORS=${String(errorCount)}`,
			"TIMEOUTS=0",
			`AUDIT_FINDINGS=${String(auditFindings)}`,
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			`COMPILED_ARTIFACT_SHA256=${artifactSha}`,
			`EXECUTED_ROWS=${executedRows.length}`,
			"HARNESS_EXPECTED_EQUALITY=EXACT",
			`SEMANTIC_PAIRS=${SEMANTIC_PAIRS.length}`,
			"SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER",
			`INPUT_SENSITIVITY_DISTINCT_SEMANTIC=${distinctSemantic}`,
			...controlReceipts,
			`EXECUTION_RUNTIME=${BUN}`,
			"GATE=tools/formal-verification/verification/vtk_toca.formal-verify.ts",
		]
	: [
			"VTK_TOCA_FORMAL_VERIFY=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`HARNESS_SHA256=${harnessSha}`,
			`GATE_SHA256=${gateSha}`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(LOGFILE, `${log.join("\n")}\n`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
if (!pass) {
	console.error(`VTK_TOCA_FORMAL_VERIFY=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
console.log(`VTK_TOCA_FORMAL_VERIFY=PASS verified=${String(verifiedCount)} rows=${executedRows.length}`)
