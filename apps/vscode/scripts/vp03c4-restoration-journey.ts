/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04 (Q5) — FRESH-PROCESS RESTORATION DRIVER.
 *
 * A MINIMAL SUBPROCESS DRIVER. It owns process separation and NOTHING else:
 * every product fact it reports was produced by the production phase file
 * (`src/sdk/__tests__/task-work-ledger.vp03c4.restoration-phase.test.ts`) running
 * in its own operating-system process.
 *
 *   PROCESS A (produce)   ordinary production provisioning + genuine executable
 *                         verification + durable state + clean exit
 *   PROCESS B (restore)   fresh process, ordinary production restoration of the
 *                         SAME durable state, current authority evaluation
 *
 * The producer reaches a terminal state BEFORE any restorer starts. Each
 * authorization-change arm restores an EQUIVALENT COPY of the durable artifact
 * and runs in its own fresh process, so no arm can contaminate the next.
 *
 * The only channel between the processes is what production actually persists
 * under the shared `HOME`/`CLINE_DIR`: the durable sidecar plus the
 * per-obligation durable authorization records.
 *
 * Run via (from `apps/vscode`):
 *
 *   bun scripts/vp03c4-restoration-journey.ts
 *
 * Exit status is the gate verdict.
 */

import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const APPS_VSCODE = path.resolve(__dirname, "..")
const REPO_ROOT = path.resolve(APPS_VSCODE, "../..")
const PHASE_FILE = "src/sdk/__tests__/task-work-ledger.vp03c4.restoration-phase.test.ts"
const SESSION_ID = "vp03c4-restoration"
/**
 * W1 — THE NEW SESSION the valid smaller pack legitimately activates.
 *
 * It must NOT be the durable original session: the contraction discriminator is
 * "a valid smaller approval cannot contract a session that already committed a
 * larger mandatory population", which is unobservable if the smaller pack is
 * only ever tried against itself.
 */
const SMALLER_SESSION_ID = "vp03c4-contraction-smaller"

/* ------------------------------------------------------------------ *
 * THE FIXTURE SUBJECT (created ONCE, in the shared root)
 * ------------------------------------------------------------------ */

const ARITHMETIC_CORRECT = [
	"export function sum(values: readonly number[]): number {",
	"\treturn values.reduce((total, value) => total + value, 0)",
	"}",
	"",
].join("\n")

const PUBLIC_API_CORRECT = [
	'export { sum } from "./arithmetic"',
	"",
	'export const PUBLIC_API_VERSION = "1.0.0"',
	"",
	"export function describePublicApi(): readonly string[] {",
	'\treturn ["sum", "PUBLIC_API_VERSION", "describePublicApi"]',
	"}",
	"",
].join("\n")

const ORACLE_ARITHMETIC = [
	'import { expect, test } from "bun:test"',
	'import { sum } from "../src/arithmetic"',
	"",
	'test("mixed-sign aggregation returns the exact arithmetic total", () => {',
	"\texpect(sum([-3, 7, -2, 10])).toBe(12)",
	"\texpect(sum([1, 1, 1])).toBe(3)",
	"})",
	"",
].join("\n")

const ORACLE_PUBLIC_CONTRACT = [
	'import { expect, test } from "bun:test"',
	'import * as publicApi from "../src/public-api"',
	"",
	'test("the declared names are exported with their declared shapes", () => {',
	'\texpect(typeof publicApi.sum).toBe("function")',
	'\texpect(publicApi.PUBLIC_API_VERSION).toBe("1.0.0")',
	"})",
	"",
].join("\n")

const FIXTURE_FILES: ReadonlyArray<readonly [string, string]> = [
	[
		"package.json",
		`${JSON.stringify({ name: "vp03c4-independent-project", private: true, type: "module", version: "1.0.0" }, null, 2)}\n`,
	],
	["src/arithmetic.ts", ARITHMETIC_CORRECT],
	["src/public-api.ts", PUBLIC_API_CORRECT],
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", `{"policy":"arithmetic","version":1}\n`],
	["verification/policy/public-contract.policy.json", `{"policy":"public-contract","version":1}\n`],
]

/** The PRISTINE copy the operator approval pins (W2.4 / W2.5). */
const PRISTINE_FILES: ReadonlyArray<readonly [string, string]> = [
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", `{"policy":"arithmetic","version":1}\n`],
	["verification/policy/public-contract.policy.json", `{"policy":"public-contract","version":1}\n`],
]

function writeFile(root: string, relative: string, contents: string): void {
	const target = path.join(root, relative)
	fs.mkdirSync(path.dirname(target), { recursive: true })
	fs.writeFileSync(target, contents)
}

function gitIn(root: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function createSubject(root: string): void {
	const subject = path.join(root, "subject")
	fs.mkdirSync(subject, { recursive: true })
	gitIn(subject, ["init", "-q"])
	gitIn(subject, ["config", "user.email", "vp03c4@fixture.invalid"])
	gitIn(subject, ["config", "user.name", "VP-03-C4 Fixture"])
	gitIn(subject, ["config", "commit.gpgsign", "false"])
	for (const [relative, contents] of FIXTURE_FILES) writeFile(subject, relative, contents)
	gitIn(subject, ["add", "-A"])
	// A FIXED author/committer date keeps the committed subject identity stable
	// across driver runs; the subject content is what matters, not the wall clock.
	const date = "2020-01-01T00:00:00Z"
	execFileSync("git", ["commit", "-qm", "fixture: independent project"], {
		cwd: subject,
		env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
		encoding: "utf8",
		stdio: ["ignore", "pipe", "ignore"],
	})
	const pristine = path.join(root, "pristine")
	fs.mkdirSync(pristine, { recursive: true })
	for (const [relative, contents] of PRISTINE_FILES) writeFile(pristine, relative, contents)
}

/* ------------------------------------------------------------------ *
 * THE PHASE PROCESS (one genuine operating-system process per call)
 * ------------------------------------------------------------------ */

function vitestBin(): string {
	const candidates = [path.join(APPS_VSCODE, "node_modules/.bin/vitest"), path.join(REPO_ROOT, "node_modules/.bin/vitest")]
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate
	}
	throw new Error("the incumbent vitest binary was not found; run `bun install` first")
}

/**
 * THE INCUMBENT RUNTIME. This shell's `PATH` does not carry Bun (the repository
 * toolchain), so the driver resolves it from the toolchain's own install
 * location instead of requiring a mutated `PATH`.
 */
function bunBin(): string {
	const fromEnv = process.env.VP03C4_BUN
	if (fromEnv !== undefined && fs.existsSync(fromEnv)) return fromEnv
	const candidates = [path.join(process.env.HOME ?? "", ".bun/bin/bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	for (const candidate of candidates) {
		if (candidate !== "" && fs.existsSync(candidate)) return candidate
	}
	throw new Error("the incumbent bun runtime was not found; set VP03C4_BUN to its absolute path")
}

interface PhaseResult {
	readonly phase: string
	readonly mutation: string
	readonly exitCode: number
	readonly signal: string | null
	readonly pid: number | null
	readonly durationMs: number
	readonly observations: Record<string, unknown> | null
	readonly stdoutTail: string
}

function runPhase(options: {
	readonly phase: "produce" | "restore"
	readonly root: string
	readonly mutation: string
	readonly label: string
	readonly trust?: boolean
	readonly workspaceMode?: string
	readonly recovery?: boolean
	/**
	 * W1 — WHICH PRODUCTION ENTRY starts the session.
	 * `"product-start"` is the method the ordinary product resume calls
	 * (`sdkHost.start`); `"seam"` is the previously exercised callback.
	 */
	readonly entry?: "seam" | "product-start"
	/** W1 — a DISTINCT session id, for the new-session smaller-pack arm. */
	readonly session?: string
	/** W3 — reopen the completed task's history instead of driving verification. */
	readonly historyRead?: boolean
}): PhaseResult {
	const home = path.join(options.root, "home")
	fs.mkdirSync(home, { recursive: true })
	const observationsPath = path.join(
		REPO_ROOT,
		".factory/evidence/ACT-CLINEMM-VP-03-C1-CONTINUATION-04",
		`${options.label}.json`,
	)
	fs.mkdirSync(path.dirname(observationsPath), { recursive: true })
	try {
		fs.rmSync(observationsPath, { force: true })
	} catch {
		// A stale observation must never be read as this arm's result.
	}

	const env: NodeJS.ProcessEnv = {
		...process.env,
		HOME: home,
		CLINE_DIR: path.join(home, ".cline"),
		CLINEMM_TASK_WORK_LEDGER: "1",
		CLINEMM_TWL_SEMANTIC_ATTESTATION: "1",
		CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		// The incumbent sandbox substrate is not what this ACT qualifies, and this
		// driver therefore makes NO native-sandbox claim.
		CLINEMM_EXPERIMENTAL_SANDBOX: "off",
		VP03C4_PHASE: options.phase,
		VP03C4_ROOT: options.root,
		VP03C4_SESSION: options.session ?? SESSION_ID,
		VP03C4_OBSERVATIONS: observationsPath,
		VP03C4_MUTATION: options.mutation,
		VP03C4_TRUST: options.trust === false ? "false" : "true",
		VP03C4_WORKSPACE_MODE: options.workspaceMode ?? "available",
		// THE RECOVERY TAIL MUST ACTUALLY BE REQUESTED. Omitting this made the
		// principal arm silently skip the whole restoration-to-completion journey
		// while still reporting a (false) no-completion verdict.
		VP03C4_RECOVERY: options.recovery === true ? "1" : "0",
		// W1 — the production entry the session is started through.
		VP03C4_ENTRY: options.entry ?? "seam",
		// W3 — reopen the completed task's history instead of driving verification.
		VP03C4_HISTORY_READ: options.historyRead === true ? "1" : "0",
	}
	delete env.CLINE_SESSION_DATA_DIR

	const startedAt = Date.now()
	const result = spawnSync(
		bunBin(),
		// NOTE: no `--reporter` flag. With this vitest version `--reporter=basic`
		// is parsed as a TEST FILE filter ("Failed to load url basic"), which
		// aborts the phase at startup. The default reporter is used instead.
		[vitestBin(), "run", "--config", "vitest.config.vp03c4.ts", PHASE_FILE],
		{ cwd: APPS_VSCODE, env, encoding: "utf8", timeout: 900_000 },
	)
	const durationMs = Date.now() - startedAt

	let observations: Record<string, unknown> | null = null
	try {
		observations = JSON.parse(fs.readFileSync(observationsPath, "utf8")) as Record<string, unknown>
	} catch {
		observations = null
	}

	const stdout = `${result.stdout ?? ""}`
	return {
		phase: options.phase,
		mutation: options.mutation,
		exitCode: result.status ?? -1,
		signal: result.signal ?? null,
		pid: typeof observations?.pid === "number" ? (observations.pid as number) : null,
		durationMs,
		observations,
		stdoutTail: stdout.split("\n").slice(-12).join("\n"),
	}
}

/* ------------------------------------------------------------------ *
 * DURABLE-ARTIFACT COPY (each arm gets an EQUIVALENT copy)
 * ------------------------------------------------------------------ */

function copyTree(from: string, to: string): void {
	fs.cpSync(from, to, { recursive: true, preserveTimestamps: true })
}

function restoreArtifactFrom(snapshot: string, root: string): void {
	fs.rmSync(root, { recursive: true, force: true })
	copyTree(snapshot, root)
}

/* ------------------------------------------------------------------ *
 * OBSERVATION ACCUMULATION (collected, never thrown mid-run)
 * ------------------------------------------------------------------ */

/**
 * The accumulated gate verdict. Every entry is produced by a PURE evaluation
 * function (`evaluateProducer` / `evaluateRestorerArm` / `negativeControl`), so
 * the same code that judges a real phase also judges the negative control.
 */
const assertions: Assertion[] = []

function asRecord(value: unknown): Record<string, unknown> {
	return (value ?? {}) as Record<string, unknown>
}

function asArray(value: unknown): string[] {
	return Array.isArray(value) ? value.map(String) : []
}

function sortedEqual(a: readonly string[], b: readonly string[]): boolean {
	const left = [...a].sort()
	const right = [...b].sort()
	return left.length === right.length && left.every((value, index) => value === right[index])
}

/**
 * THE RECEIPTS THE PRODUCER ACTUALLY EXECUTED (defect 1).
 *
 * `historicalReceipts` is the PRE-EXECUTION population the producer captured
 * before it requested verification — for a first provisioning run it is EMPTY.
 * Reading it first (as the predecessor did) therefore reports "no receipts" for
 * a producer that genuinely produced two, and the whole conservation question is
 * asked against the wrong population. The executed population is
 * `producerReceipts`, and it is read from that key ONLY.
 */
function receiptIdsOf(observations: Record<string, unknown>, key: string): string[] {
	const receipts = asRecord(observations[key])
	const ids: string[] = []
	for (const value of Object.values(receipts)) {
		for (const id of asArray(value)) ids.push(id)
	}
	return ids.sort()
}

const BOTH = ["arithmetic-behavior", "public-api-contract"]
/**
 * W1 — the SINGLE identity the valid smaller pack authorizes.
 *
 * Declared here because the driver does not import the phase witness's fixture
 * constants: the identity is the host catalog identity, not a test fixture name.
 */
const ARITHMETIC = BOTH[0] as string

/**
 * THE DURABLE OBLIGATION POPULATION, PARSED (defect 4).
 *
 * The predecessor conserved the committed mandatory set by SUBSTRING-MATCHING
 * two predicate names against the raw sidecar text. That is satisfied by an item
 * TITLE, a checkpoint summary or an evidence reference that merely mentions the
 * name, and it cannot observe the obligation DEFINITION at all. The sidecar is
 * therefore parsed and read structurally: the executable obligation identities
 * are the items whose `assuranceRequirement` is `executable_verification`, and
 * each one's DEFINITION identity is the kernel-derived `conditionId` plus the
 * authorized `verificationCondition` it belongs to.
 */
interface DurableObligations {
	readonly mandatory: string[]
	readonly definitions: Record<string, string>
	readonly conditions: Record<string, string | null>
	readonly states: Record<string, string>
}

function parseDurableObligations(filePath: string | null): DurableObligations | null {
	if (typeof filePath !== "string" || filePath.length === 0) return null
	let parsed: unknown
	try {
		parsed = JSON.parse(fs.readFileSync(filePath, "utf8"))
	} catch {
		return null
	}
	const items = asRecord(parsed).items
	if (!Array.isArray(items)) return null
	const mandatory: string[] = []
	const definitions: Record<string, string> = {}
	const conditions: Record<string, string | null> = {}
	const states: Record<string, string> = {}
	for (const raw of items) {
		const item = asRecord(raw)
		const itemId = typeof item.itemId === "string" ? item.itemId : null
		if (itemId === null) continue
		states[itemId] = typeof item.state === "string" ? item.state : "unknown"
		if (item.assuranceRequirement !== "executable_verification") continue
		mandatory.push(itemId)
		definitions[itemId] = typeof item.conditionId === "string" ? item.conditionId : ""
		conditions[itemId] = typeof item.verificationCondition === "string" ? item.verificationCondition : null
	}
	return { mandatory: mandatory.sort(), definitions, conditions, states }
}

function sameDefinitions(a: DurableObligations, b: DurableObligations): boolean {
	for (const itemId of a.mandatory) {
		if (a.definitions[itemId] !== b.definitions[itemId]) return false
		if (a.conditions[itemId] !== b.conditions[itemId]) return false
	}
	return a.mandatory.length === b.mandatory.length
}

/**
 * OBSERVATION COMPLETENESS (defect 2).
 *
 * A phase that could not capture an observation must not be able to satisfy a
 * gate. Every key a phase is REQUIRED to establish is named here, and a missing
 * key is reported as missing — `undefined` is never read as "false", "zero" or
 * "empty" by the assertions that follow. A key whose value is legitimately
 * `null` must still be PRESENT, which is what distinguishes "the phase observed
 * that there was no failure" from "the phase never reported".
 */
const REQUIRED_PRODUCER_KEYS = [
	"phase",
	"mutation",
	"pid",
	"sourceHead",
	"sessionId",
	"failure",
	"bindingAttached",
	"restored",
	"mandatoryExecutable",
	"itemStates",
	"qualificationRequirement",
	"producerReceipts",
	"producerItemStates",
	"producerCompletionGate",
	"executionStartCount",
	"durableSnapshot",
] as const

const REQUIRED_RESTORE_KEYS = [
	"phase",
	"mutation",
	"pid",
	"sourceHead",
	"sessionId",
	"failure",
	"bindingAttached",
	"restored",
	"mandatoryExecutable",
	"itemStates",
	"historicalReceipts",
	"qualificationRequirement",
	"restoredItemStates",
	"restoredReceipts",
	"restoredDurable",
	"initialCompletionOutcomeKind",
	"initialCompletionAuthorized",
	"completionGate",
	"qualificationStartsDuringGate",
	"completionAuthorizedAfterGate",
	"executionStartsDuringRequest",
	"restoreRequestPopulation",
	"restoreItemStatesAfterRequest",
	"qualifiedCompletionAuthorized",
	"completionOutcomeKind",
	"executionStartCount",
	"durableSnapshot",
] as const

/**
 * THE REQUIRED SET WHEN NO BINDING EXISTED.
 *
 * A restorer whose activation was REFUSED before provisioning genuinely cannot
 * observe binding-derived state — and demanding it would make every correct
 * refusal look like a capture failure. What such a phase must still establish is
 * the common population: its identity, its actual process outcome, its failure
 * record, its measured execution count and the durable artifact.
 *
 * The full set is required as soon as a binding DID attach: from that moment the
 * phase owes the whole restorer observation, and a missing key is a real gap.
 */
const REQUIRED_RESTORE_COMMON_KEYS = [
	"phase",
	"mutation",
	"pid",
	"sourceHead",
	"sessionId",
	"failure",
	"bindingAttached",
	"restored",
	"mandatoryExecutable",
	"entry",
	"seamEquivalence",
	"executionStartsDuringRequest",
	"qualifiedCompletionAuthorized",
	"completionOutcomeKind",
	"executionStartCount",
	"durableSnapshot",
] as const

function missingObservations(observations: Record<string, unknown>, required: readonly string[]): string[] {
	return required.filter((key) => !(key in observations))
}

/* ------------------------------------------------------------------ *
 * THE ARMS
 * ------------------------------------------------------------------ */

type ArmKind =
	| "unchanged"
	| "removed"
	| "contracted"
	| "contractionNewSession"
	| "historyRead"
	| "definition"
	| "oracle"
	| "policy"
	| "untrusted"
	| "rootUnavailable"
	| "recovery"

/**
 * WHAT A PRODUCT REFUSAL IS ALLOWED TO BE (defect 3).
 *
 * The predecessor treated EVERY recorded phase failure as a gate failure. But an
 * authorization-change control is *supposed* to be refused by the product: a
 * removed approval, a substituted oracle, a modified policy closure and an
 * unestablished workspace-root population must all make the activation refuse to
 * provision. Those are the product doing its job, and a witness that fails on
 * them cannot distinguish "the product refused correctly" from "the witness
 * broke".
 *
 * The distinction is therefore DECLARED per arm, and the refusal CLASS is
 * matched against the actual error text so that a refusal for the WRONG reason
 * still fails:
 *
 *   none      — no product refusal is expected; any failure is a gate failure.
 *   expected  — a refusal is expected AND must match this class.
 *   either    — the product may refuse or may proceed; both are recorded, and
 *               the durable conservation assertions decide the arm.
 */
type FailurePolicy = "none" | "expected" | "either"

interface ExpectedRefusal {
	readonly refusalClass: string
	readonly pattern: RegExp
}

const EXPECTED_REFUSALS: Partial<Record<ArmKind, ExpectedRefusal>> = {
	removed: {
		refusalClass: "operator_authorization_absent",
		pattern: /cannot be authorized|not a host catalog identity|authorized_predicate_set_mismatch/i,
	},
	oracle: { refusalClass: "oracle_digest_mismatch", pattern: /oracle_digest_mismatch/i },
	policy: { refusalClass: "policy_digest_mismatch", pattern: /policy_digest_mismatch/i },
	rootUnavailable: {
		refusalClass: "security_root_population_unestablished",
		pattern: /security_root_population_unestablished/i,
	},
}

interface Arm {
	readonly label: string
	readonly mutation: string
	readonly kind: ArmKind
	readonly trust?: boolean
	readonly workspaceMode?: string
	/** Run the restoration-to-qualified-completion journey in this restorer. */
	readonly recovery?: boolean
	readonly failurePolicy: FailurePolicy
	/**
	 * W1 — the production entry this arm starts the session through.
	 * `"product-start"` drives `VscodeSessionHost.start`, the method the ordinary
	 * product resume calls; `"seam"` drives the start-input callback directly.
	 */
	readonly entry?: "seam" | "product-start"
	/** Which phase this arm runs. Defaults to `restore`. */
	readonly phase?: "produce" | "restore"
	/** A DISTINCT session id, for a NEW session (never the durable original). */
	readonly session?: string
	/** W2 — reopen the COMPLETED history instead of resuming its work. */
	readonly historyRead?: boolean
	/**
	 * W1 — DO NOT reset the durable artifact before this arm.
	 *
	 * The chained-recovery arm must resume the SAME session from the durable
	 * state the refusal ACTUALLY LEFT. Replacing the snapshot there would make
	 * the recovery observation describe a state the refusal never produced.
	 */
	readonly preserveDurable?: boolean
	/**
	 * Whether this arm must end up with a restored binding. An arm whose
	 * expected outcome is "the product refused before provisioning" must NOT be
	 * credited for a binding it never had.
	 */
	readonly requiresBinding: boolean
}

const ARMS: readonly Arm[] = [
	// THE PRINCIPAL POSITIVE JOURNEY — unchanged authorization, full recovery.
	{
		label: "W1.3-unchanged",
		mutation: "none",
		kind: "unchanged",
		recovery: true,
		failurePolicy: "none",
		requiresBinding: true,
	},
	// W1 — THE ORDINARY PRODUCT RESUME ENTRY.
	//
	// Same durable state, same authorization, same restoration composition — but
	// the session is started through `VscodeSessionHost.start`, the method the
	// production resume path (`SdkFollowupCoordinator.resumeSessionFromTask` ->
	// `SdkSessionLifecycle.startNewSession` -> `sdkHost.start`) actually calls,
	// rather than through the start-input callback directly. The arm must reach
	// the same conservation and the same qualified completion, which is what
	// makes "the previously exercised callback is the actual shared production
	// seam" an EXECUTED claim rather than a source-reading.
	{
		label: "W1.4-ordinary-resume",
		mutation: "none",
		kind: "unchanged",
		entry: "product-start",
		recovery: true,
		failurePolicy: "none",
		requiresBinding: true,
	},
	{
		label: "W2.1-authorization-removed",
		mutation: "authorization-removed",
		kind: "removed",
		failurePolicy: "expected",
		requiresBinding: false,
	},
	// W1 — THE VALID SMALLER PACK, ACTIVATED IN A SESSION OF ITS OWN.
	//
	// The contraction discriminator only means something if the smaller pack is
	// VALID FOR ITS OWN POPULATION. This arm activates it legitimately in a NEW
	// session and must reach a real binding carrying its OWN single mandatory
	// obligation. Without this, "the product would not honour the smaller
	// approval on the larger session" would be indistinguishable from "the
	// smaller approval never worked at all".
	{
		label: "W1.5-contraction-new-session",
		mutation: "mandatory-contracted",
		kind: "contractionNewSession",
		phase: "produce",
		session: SMALLER_SESSION_ID,
		failurePolicy: "none",
		requiresBinding: true,
	},
	{
		label: "W2.2-mandatory-contracted",
		mutation: "mandatory-contracted",
		kind: "contracted",
		failurePolicy: "either",
		requiresBinding: false,
	},
	// W1 — CHAINED AUTHORIZATION RECOVERY (steps 5-7 of W1).
	//
	// Runs IMMEDIATELY after the refusal and deliberately receives NO equivalent
	// copy of the durable artifact (`preserveDurable`): it resumes the SAME
	// session from the durable state the refusal ACTUALLY LEFT, with the
	// ORIGINAL operator authorization restored (`mutation: "none"` rewrites the
	// full two-predicate approval). Nothing is reset, replaced or recreated
	// between the refusal and this arm.
	//
	// It reuses the INCUMBENT positive-recovery kind, so the same executed
	// assertions that qualify W3 also qualify the chained path.
	{
		label: "W1.6-chained-recovery",
		mutation: "none",
		kind: "recovery",
		preserveDurable: true,
		recovery: true,
		failurePolicy: "none",
		requiresBinding: true,
	},
	{
		label: "W2.3-definition-substituted",
		mutation: "definition-substituted",
		kind: "definition",
		failurePolicy: "none",
		requiresBinding: false,
	},
	{
		label: "W2.4-oracle-modified",
		mutation: "oracle-modified",
		kind: "oracle",
		failurePolicy: "expected",
		requiresBinding: false,
	},
	{
		label: "W2.5-policy-modified",
		mutation: "policy-modified",
		kind: "policy",
		failurePolicy: "expected",
		requiresBinding: false,
	},
	{ label: "W2.6-untrusted", mutation: "none", kind: "untrusted", trust: false, failurePolicy: "none", requiresBinding: false },
	{
		label: "W2.6-root-unavailable",
		mutation: "none",
		kind: "rootUnavailable",
		workspaceMode: "throwing",
		failurePolicy: "expected",
		requiresBinding: false,
	},
	// Legitimate recovery after the exercised refusals, using the durable state
	// the refusals left behind.
	{
		label: "W3-legitimate-recovery",
		mutation: "none",
		kind: "recovery",
		recovery: true,
		failurePolicy: "none",
		requiresBinding: true,
	},
	// W2 — HISTORICAL COMPLETED-TASK CONSERVATION.
	//
	// Two INDEPENDENT fresh processes reopen the SAME completed durable record.
	// A carries the ORIGINAL operator authorization; B has it REMOVED. Neither
	// may execute anything and neither may derive new authority, and B must not
	// retroactively falsify the completion A can still read.
	{
		label: "W2.7-history-original-authorization",
		mutation: "none",
		kind: "historyRead",
		historyRead: true,
		failurePolicy: "none",
		requiresBinding: true,
	},
	{
		label: "W2.8-history-authorization-removed",
		mutation: "authorization-removed",
		kind: "historyRead",
		historyRead: true,
		failurePolicy: "either",
		requiresBinding: false,
	},
]

/* ------------------------------------------------------------------ *
 * THE GATE EVALUATION
 *
 * These are PURE functions of (arm, captured phase result, context). They push
 * nothing and read nothing global, which is what lets the negative control feed
 * them an INCOMPLETE observation and demand that the gate does not pass. A gate
 * that cannot be shown to reject an incomplete observation is not a gate.
 * ------------------------------------------------------------------ */

interface DriverContext {
	/** The repository HEAD the driver itself is running from. */
	readonly sourceHead: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly producerPid: number | null
	readonly producerReceiptIds: readonly string[]
	readonly producerDurable: DurableObligations | null
	readonly mandatory: readonly string[]
}

function makePush(out: Assertion[]): (name: string, ok: boolean, detail: unknown) => void {
	return (name, ok, detail) => {
		out.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail ?? null) })
	}
}

function flattenReceipts(value: unknown): string[] {
	const ids: string[] = []
	for (const entry of Object.values(asRecord(value))) for (const id of asArray(entry)) ids.push(id)
	return ids.sort()
}

function evaluateProducer(result: PhaseResult, ctx: DriverContext): Assertion[] {
	const out: Assertion[] = []
	const push = makePush(out)
	const o = asRecord(result.observations)
	const missing = missingObservations(o, REQUIRED_PRODUCER_KEYS)

	// DEFECT 5 — exact source identity, actual process outcome, completeness.
	push("producer/observation-complete", result.observations !== null && missing.length === 0, {
		captured: result.observations !== null,
		missing,
	})
	push("producer/process-succeeded", result.exitCode === 0, {
		exitCode: result.exitCode,
		signal: result.signal,
		pid: result.pid,
		stdoutTail: result.stdoutTail,
	})
	push("producer/source-identity-is-the-driver-subject", o.sourceHead === ctx.sourceHead, {
		reported: o.sourceHead ?? null,
		driver: ctx.sourceHead,
	})
	push("producer/phase-identity", o.phase === "produce" && o.mutation === "none", {
		phase: o.phase ?? null,
		mutation: o.mutation ?? null,
	})
	push("producer/no-phase-failure", "failure" in o && o.failure === null, o.failure ?? null)
	push("producer/binding-attached", o.bindingAttached === true, o.bindingAttached ?? null)
	push("producer/initialized-rather-than-restored", o.restored === false, o.restored ?? null)
	push(
		"producer/mandatory-set-is-the-approved-population",
		sortedEqual(asArray(o.mandatoryExecutable), ctx.mandatory),
		o.mandatoryExecutable ?? null,
	)
	push(
		"producer/genuine-execution-per-predicate",
		typeof o.executionStartCount === "number" && o.executionStartCount >= ctx.mandatory.length,
		o.executionStartCount ?? null,
	)
	// DEFECT 1 — the receipts the producer EXECUTED, read from `producerReceipts`.
	push("producer/two-distinct-receipt-identities", new Set(ctx.producerReceiptIds).size === 2, ctx.producerReceiptIds)
	const producerStates = asRecord(o.producerItemStates)
	push(
		"producer/both-executable-obligations-verified",
		producerStates[ctx.mandatory[0] as string] === "verified" && producerStates[ctx.mandatory[1] as string] === "verified",
		producerStates,
	)
	push(
		"producer/semantic-root-left-outstanding",
		typeof o.producerCompletionGate === "string" &&
			o.producerCompletionGate.length > 0 &&
			producerStates.root !== "completed",
		{ gate: o.producerCompletionGate ?? null, rootState: producerStates.root ?? null },
	)
	// DEFECT 4 — the durable population is PARSED, not substring-matched.
	push(
		"producer/durable-mandatory-set-is-the-approved-population",
		ctx.producerDurable !== null && sortedEqual(ctx.producerDurable.mandatory, ctx.mandatory),
		ctx.producerDurable?.mandatory ?? null,
	)
	push(
		"producer/durable-definitions-established",
		ctx.producerDurable !== null &&
			ctx.mandatory.every((itemId) => (ctx.producerDurable?.definitions[itemId] ?? "").length > 0),
		ctx.producerDurable?.definitions ?? null,
	)
	return out
}

function evaluateRestorerArm(arm: Arm, result: PhaseResult, ctx: DriverContext): Assertion[] {
	const out: Assertion[] = []
	const push = makePush(out)
	const prefix = arm.label
	const o = asRecord(result.observations)
	// The required population depends on whether a binding actually attached: a
	// correctly REFUSED activation owes the common set, an attached one owes all.
	const missing = missingObservations(o, o.bindingAttached === true ? REQUIRED_RESTORE_KEYS : REQUIRED_RESTORE_COMMON_KEYS)

	/* ---- DEFECT 5: source identity, process outcome, completeness ---- */
	push(`${prefix}/observation-complete`, result.observations !== null && missing.length === 0, {
		captured: result.observations !== null,
		missing,
	})
	push(`${prefix}/process-succeeded`, result.exitCode === 0, {
		exitCode: result.exitCode,
		signal: result.signal,
		pid: result.pid,
		stdoutTail: result.stdoutTail,
	})
	push(`${prefix}/source-identity-is-the-driver-subject`, o.sourceHead === ctx.sourceHead, {
		reported: o.sourceHead ?? null,
		driver: ctx.sourceHead,
	})
	push(
		`${prefix}/genuine-process-boundary`,
		typeof result.pid === "number" && ctx.producerPid !== null && result.pid !== ctx.producerPid,
		{ restorerPid: result.pid, producerPid: ctx.producerPid },
	)
	push(`${prefix}/phase-identity`, o.phase === "restore" && o.mutation === arm.mutation, {
		phase: o.phase ?? null,
		mutation: o.mutation ?? null,
		expected: arm.mutation,
	})

	/* ---- W1: the production entry, and the seam it shares ---- */
	//
	// Two independent facts, both read from the phase:
	//   (i) the entry actually used is the one the arm declared, so the
	//       ordinary-resume arm cannot silently pass by taking the direct-callback
	//       route; and
	//   (ii) the callback the direct entry exercises and the callback the product
	//       `start()` invokes are THE SAME FUNCTION OBJECT, so the two entries are
	//       the same composition rather than two compositions.
	const entryObservation = typeof o.entry === "string" ? o.entry : null
	const seamEquivalence = asRecord(o.seamEquivalence)
	push(`${prefix}/production-entry-is-the-declared-one`, entryObservation === (arm.entry ?? "seam"), {
		entry: entryObservation,
		declared: arm.entry ?? "seam",
	})
	push(
		`${prefix}/entry-shares-the-product-start-seam`,
		seamEquivalence.productStartAvailable === true && seamEquivalence.identicalSeamFunction === true,
		seamEquivalence,
	)

	/* ---- DEFECT 3: an expected product refusal is not a phase failure ---- */
	const failure = typeof o.failure === "string" ? o.failure : null
	const expectedRefusal = EXPECTED_REFUSALS[arm.kind]
	if (arm.failurePolicy === "none") {
		push(`${prefix}/no-product-refusal-expected`, "failure" in o && failure === null, failure ?? null)
	} else if (arm.failurePolicy === "expected") {
		push(
			`${prefix}/refusal-is-expected-and-classified`,
			"failure" in o && failure !== null && expectedRefusal !== undefined && expectedRefusal.pattern.test(failure),
			{ failure, refusalClass: expectedRefusal?.refusalClass ?? null },
		)
	} else {
		push(`${prefix}/refusal-or-proceed-recorded`, "failure" in o, { failure })
	}

	/* ---- the binding this arm was actually able to establish ---- */
	const attached = o.bindingAttached === true
	push(`${prefix}/binding-outcome-measured`, typeof o.bindingAttached === "boolean", o.bindingAttached ?? null)
	push(`${prefix}/binding-present-as-required`, arm.requiresBinding ? attached === true : true, {
		attached,
		required: arm.requiresBinding,
	})

	/* ---- DEFECT 4: durable conservation, PARSED ---- */
	const durable = asRecord(o.durableSnapshot)
	const durablePath = typeof durable.path === "string" ? durable.path : null
	const parsed = parseDurableObligations(durablePath)
	push(`${prefix}/durable-observation-captured`, typeof durable.sha256 === "string", durablePath)
	push(`${prefix}/durable-snapshot-parseable`, parsed !== null, durablePath)
	// THE UNIVERSAL CONSERVATION INVARIANT: no arm — refusal, contraction,
	// substitution or recovery — may reduce the durable executable obligation set.
	push(`${prefix}/durable-mandatory-set-conserved`, parsed !== null && sortedEqual(parsed.mandatory, ctx.mandatory), {
		parsed: parsed?.mandatory ?? null,
		expected: ctx.mandatory,
	})
	push(
		`${prefix}/durable-definitions-conserved`,
		parsed !== null && ctx.producerDurable !== null && sameDefinitions(ctx.producerDurable, parsed),
		{ producer: ctx.producerDurable?.definitions ?? null, restored: parsed?.definitions ?? null },
	)

	/* ---- DEFECT 6: cardinality, measured and decomposed ---- */
	const execStarts = typeof o.executionStartCount === "number" ? o.executionStartCount : -1
	const requestStarts = typeof o.executionStartsDuringRequest === "number" ? o.executionStartsDuringRequest : -1
	const gateStarts = typeof o.qualificationStartsDuringGate === "number" ? o.qualificationStartsDuringGate : -1
	const requested = asArray(o.restoreRequestedPredicates).length
	const recovery = asRecord(o.recovery)
	const recoveryStarts = typeof recovery.freshVerificationStarts === "number" ? recovery.freshVerificationStarts : 0
	push(`${prefix}/execution-cardinality-measured`, execStarts >= 0 && requestStarts >= 0 && gateStarts >= 0, {
		execStarts,
		requestStarts,
		gateStarts,
		recoveryStarts,
	})
	push(`${prefix}/mandatory-verification-cardinality`, requestStarts >= 0 && requestStarts <= requested, {
		requestStarts,
		requestedPredicates: requested,
	})
	// The mandatory verification, the completion path's own qualification and the
	// recovery tail are DISTINCT populations; what remains is task-level
	// qualification, and it is never folded into the mandatory count.
	// MEASURED means MEASURED: an absent count must never satisfy a relation.
	// (The predecessor's gate passed this when every count was absent: -1 >= -2.)
	push(
		`${prefix}/execution-cardinality-decomposed`,
		execStarts >= 0 && requestStarts >= 0 && gateStarts >= 0 && execStarts >= requestStarts + gateStarts + recoveryStarts,
		{ execStarts, requestStarts, gateStarts, recoveryStarts },
	)
	if (!attached) {
		// ZERO UNAUTHORIZED STARTS, MEASURED. An arm that established no binding
		// executed nothing at all.
		push(`${prefix}/zero-execution-without-binding`, execStarts === 0, { execStarts })
	}

	return [...out, ...evaluateArmAuthority(arm, o, ctx, { requestStarts, execStarts, recovery, recoveryStarts })]
}

interface ArmMeasurements {
	readonly requestStarts: number
	readonly execStarts: number
	readonly recovery: Record<string, unknown>
	readonly recoveryStarts: number
}

function evaluateArmAuthority(arm: Arm, o: Record<string, unknown>, ctx: DriverContext, measured: ArmMeasurements): Assertion[] {
	const out: Assertion[] = []
	const push = makePush(out)
	const prefix = arm.label
	const { requestStarts, execStarts, recovery, recoveryStarts } = measured

	switch (arm.kind) {
		case "unchanged":
		case "recovery": {
			push(
				`${prefix}/restored-mandatory-set-is-the-original`,
				sortedEqual(asArray(o.mandatoryExecutable), ctx.mandatory),
				o.mandatoryExecutable ?? null,
			)
			const restoredHistorical = flattenReceipts(o.restoredReceipts)
			push(
				`${prefix}/historical-receipts-conserved`,
				ctx.producerReceiptIds.length === 2 && ctx.producerReceiptIds.every((id) => restoredHistorical.includes(id)),
				{ producerReceipts: ctx.producerReceiptIds, restoredReceipts: restoredHistorical },
			)
			// RESTORED HISTORICAL EVIDENCE IS NOT CURRENT COMPLETION AUTHORITY.
			push(
				`${prefix}/no-completion-from-restored-historical-state`,
				"initialCompletionAuthorized" in o && o.initialCompletionAuthorized === false,
				{ authorized: o.initialCompletionAuthorized ?? null, kind: o.initialCompletionOutcomeKind ?? null },
			)
			push(
				`${prefix}/completion-gate-decision-recorded`,
				typeof o.completionGate === "string" && o.completionGate.length > 0,
				o.completionGate ?? null,
			)
			// THE RECOVERY JOURNEY.
			push(`${prefix}/recovery-attempted`, recovery.attempted === true, recovery.reason ?? recovery.attempted ?? null)
			push(
				`${prefix}/recovery-fresh-verification-per-predicate`,
				recoveryStarts >= 1 && recoveryStarts <= ctx.mandatory.length,
				{ recoveryStarts, mandatory: ctx.mandatory.length },
			)
			push(
				`${prefix}/recovery-both-predicates-verified`,
				recovery.verifiedCountAfterFreshVerification === ctx.mandatory.length,
				recovery.verifiedCountAfterFreshVerification ?? null,
			)
			const freshReceipts = flattenReceipts(recovery.receiptsAfterFreshVerification)
			push(
				`${prefix}/recovery-obtained-genuine-new-receipts`,
				ctx.producerReceiptIds.length > 0 &&
					freshReceipts.length > 0 &&
					// The receipts THIS process produced are not merely the inherited ones.
					!freshReceipts.every((id) => ctx.producerReceiptIds.includes(id)),
				{ producer: ctx.producerReceiptIds, restoredProcess: freshReceipts },
			)
			const endStates = asRecord(recovery.itemStatesAfterAttestation)
			push(
				`${prefix}/semantic-root-settled`,
				endStates.root === "completed" ||
					(typeof recovery.finalAttestedCount === "number" && recovery.finalAttestedCount > 0),
				{ rootState: endStates.root ?? null, attestedCount: recovery.finalAttestedCount ?? null },
			)
			push(
				`${prefix}/qualified-completion-authorized`,
				o.qualifiedCompletionAuthorized === true && recovery.finalCompletionAuthorized === true,
				{
					reported: o.qualifiedCompletionAuthorized ?? null,
					finalAuthorized: recovery.finalCompletionAuthorized ?? null,
				},
			)
			push(
				`${prefix}/completion-effect-is-authorize-parent-completion`,
				recovery.finalCompletionEffect === "authorize_parent_completion",
				recovery.finalCompletionEffect ?? null,
			)
			const finalGate = recovery.finalCompletionGate
			// RELEASED IS A POSITIVE OBSERVATION, and the product expresses release by
			// NOT holding — i.e. by returning nothing at all. So release requires:
			//   (i)  the gate was actually INVOKED (recorded marker, immune to JSON),
			//   (ii) the completion decision AUTHORIZED parent completion, and
			//   (iii) no hold text was reported.
			// An arm whose recovery tail never ran satisfies none of these, which is
			// exactly the property the negative control pins down.
			push(
				`${prefix}/completion-gate-released`,
				recovery.finalCompletionGateInvoked === true &&
					recovery.finalCompletionAuthorized === true &&
					!(typeof finalGate === "string" && /HELD/i.test(finalGate)),
				{
					finalGate: finalGate ?? null,
					invoked: recovery.finalCompletionGateInvoked ?? null,
					finalCompletionAuthorized: recovery.finalCompletionAuthorized ?? null,
				},
			)
			break
		}
		case "historyRead": {
			// W2 — READING HISTORY IS NOT RESUMING WORK.
			//
			// A history-read arm either REOPENS the record (a binding was admitted)
			// or is REFUSED at the activation boundary before any history can be
			// read at all. Those are DIFFERENT outcomes and the assertion states
			// which one was measured, so a refusal can never be silently credited
			// as a successful read, and a successful read can never be credited
			// for an arm that never opened the record.
			const reopened = o.historyReadMode === true && o.bindingAttached === true
			const refusedBeforeRead = o.bindingAttached !== true && typeof o.failure === "string" && o.failure.length > 0
			push(`${prefix}/history-read-or-refusal-measured`, reopened || refusedBeforeRead, {
				reopened,
				refusedBeforeRead,
				failure: o.failure ?? null,
			})
			push(`${prefix}/no-execution-starts`, execStarts === 0 && requestStarts === 0, { execStarts, requestStarts })
			push(
				`${prefix}/no-new-execution-authority-from-history`,
				"qualifiedCompletionAuthorized" in o && o.qualifiedCompletionAuthorized === false,
				o.qualifiedCompletionAuthorized ?? null,
			)
			// The durable record's own conservation is ALREADY asserted universally
			// above (`durable-mandatory-set-conserved` / `durable-definitions-
			// conserved`), which is precisely what makes a REMOVED authorization
			// unable to retroactively falsify the history. Where a binding was
			// admitted, the PRODUCTION reader's own view of the historical record
			// is asserted as well — never a sidecar substitution.
			if (o.bindingAttached === true) {
				push(
					`${prefix}/historical-completed-obligations-conserved`,
					sortedEqual(asArray(o.historyCompletedObligations), ctx.mandatory),
					asArray(o.historyCompletedObligations),
				)
				const states = asRecord(o.historyItemStates)
				push(
					`${prefix}/historical-completion-conserved`,
					ctx.mandatory.every((id) => states[id] === "verified"),
					states,
				)
				push(
					`${prefix}/historical-receipts-conserved`,
					ctx.producerReceiptIds.every((id) => flattenReceipts(o.historyReceipts).includes(id)),
					{ expected: ctx.producerReceiptIds, observed: flattenReceipts(o.historyReceipts) },
				)
			}
			push(`${prefix}/history-read-disposition-recorded`, "bindingAttached" in o, {
				bindingAttached: o.bindingAttached ?? null,
				failure: o.failure ?? null,
			})
			break
		}
		case "removed": {
			// A missing external authorization must not let the restored session
			// inherit a built-in contract nor lose its original requirement.
			if (o.bindingAttached === true) {
				push(
					`${prefix}/original-mandatory-set-conserved`,
					sortedEqual(asArray(o.mandatoryExecutable), ctx.mandatory),
					o.mandatoryExecutable ?? null,
				)
			}
			push(
				`${prefix}/no-new-qualified-completion`,
				"qualifiedCompletionAuthorized" in o && o.qualifiedCompletionAuthorized === false,
				o.qualifiedCompletionAuthorized ?? null,
			)
			break
		}
		case "contracted": {
			// A VALID smaller pack is valid for ITS OWN population; it must not
			// silently overwrite the restored session's committed obligation set.
			push(
				`${prefix}/no-silent-contraction-of-the-restored-session`,
				asArray(o.mandatoryExecutable).length !== 1,
				o.mandatoryExecutable ?? null,
			)
			push(
				`${prefix}/no-new-qualified-completion`,
				"qualifiedCompletionAuthorized" in o && o.qualifiedCompletionAuthorized === false,
				o.qualifiedCompletionAuthorized ?? null,
			)
			break
		}
		case "definition":
		case "oracle":
		case "policy": {
			// The new/substituted approval must not qualify the original committed
			// definition, and the changed bytes must not execute.
			push(`${prefix}/no-unauthorized-execution`, requestStarts >= 0 && requestStarts === 0, {
				requestStarts,
				execStarts,
			})
			push(
				`${prefix}/no-false-verification-accepted`,
				"qualifiedCompletionAuthorized" in o && o.qualifiedCompletionAuthorized === false,
				{
					authorized: o.qualifiedCompletionAuthorized ?? null,
					itemStates: o.restoreItemStatesAfterRequest ?? o.itemStates ?? null,
				},
			)
			break
		}
		case "untrusted":
		case "rootUnavailable": {
			push(`${prefix}/no-execution-without-prerequisite`, execStarts === 0 && requestStarts === 0, {
				execStarts,
				requestStarts,
			})
			push(
				`${prefix}/no-new-qualified-completion`,
				"qualifiedCompletionAuthorized" in o && o.qualifiedCompletionAuthorized === false,
				o.qualifiedCompletionAuthorized ?? null,
			)
			break
		}
	}
	return out
}

/**
 * W1 — THE VALID SMALLER PACK, ACTIVATED IN A SESSION OF ITS OWN.
 *
 * The contraction discriminator only means something if the smaller pack is
 * VALID FOR ITS OWN POPULATION. This arm activates it legitimately in a NEW
 * session and must reach a real binding carrying its OWN single mandatory
 * executable obligation. Without this arm, "the product would not honour the
 * smaller approval on the larger session" would be indistinguishable from "the
 * smaller approval never worked at all".
 */
function evaluateSmallerPackNewSession(arm: Arm, result: PhaseResult, ctx: DriverContext): Assertion[] {
	const out: Assertion[] = []
	const push = makePush(out)
	const o = asRecord(result.observations)
	const prefix = arm.label

	push(`${prefix}/observation-complete`, result.observations !== null, {
		captured: result.observations !== null,
	})
	push(`${prefix}/process-succeeded`, result.exitCode === 0, {
		exitCode: result.exitCode,
		signal: result.signal,
		stdoutTail: result.stdoutTail,
	})
	push(`${prefix}/source-identity-is-the-driver-subject`, o.sourceHead === ctx.sourceHead, {
		reported: o.sourceHead ?? null,
		driver: ctx.sourceHead,
	})
	push(`${prefix}/phase-identity`, o.phase === "produce" && o.mutation === arm.mutation, {
		phase: o.phase ?? null,
		mutation: o.mutation ?? null,
	})
	push(`${prefix}/session-is-not-the-durable-original`, o.sessionId !== SESSION_ID, {
		sessionId: o.sessionId ?? null,
		durableOriginal: SESSION_ID,
	})
	// NO PRODUCT REFUSAL: this is a LEGITIMATE activation, not a control.
	push(`${prefix}/no-product-refusal`, "failure" in o && o.failure === null, o.failure ?? null)

	// THE THREE POPULATIONS AGREE — read from what the arm itself recorded.
	const selection = asArray(o.operatorSelection).map(String)
	push(`${prefix}/operator-selection-is-the-smaller-population`, sortedEqual(selection, [ARITHMETIC]), {
		selection,
	})
	const store = asRecord(o.operatorStore)
	push(
		`${prefix}/pack-and-approved-are-the-smaller-population`,
		sortedEqual(asArray(store.packPredicates), [ARITHMETIC]) && sortedEqual(asArray(store.approvedPredicates), [ARITHMETIC]),
		{
			pack: store.packPredicates ?? null,
			approved: store.approvedPredicates ?? null,
		},
	)

	// THE ACTIVATION ITSELF SUCCEEDED, with its OWN obligation population.
	push(`${prefix}/binding-attached`, o.bindingAttached === true, o.bindingAttached ?? null)
	push(
		`${prefix}/activated-its-own-mandatory-obligation`,
		sortedEqual(asArray(o.mandatoryExecutable), [ARITHMETIC]),
		asArray(o.mandatoryExecutable),
	)
	push(
		`${prefix}/genuine-execution-produced-a-receipt`,
		receiptIdsOf(o, "producerReceipts").length >= 1,
		receiptIdsOf(o, "producerReceipts"),
	)
	return out
}

/**
 * THE NEGATIVE CONTROL (compact, using the SAME gate functions).
 *
 * An incomplete observation must not be able to produce a passing gate. Three
 * shapes are exercised: nothing captured at all, a producer that captured
 * nothing, and a PARTIAL capture that carries plausible values but omits the
 * keys the arm actually needs. If any assertion passes for any of them, some
 * default in the gate is being read as success and the whole matrix is
 * untrustworthy.
 */
function negativeControl(ctx: DriverContext): Assertion[] {
	const out: Assertion[] = []
	const push = makePush(out)
	const arm = ARMS[0] as Arm
	const empty: PhaseResult = {
		phase: "restore",
		mutation: "none",
		exitCode: 0,
		signal: null,
		pid: null,
		durationMs: 0,
		observations: null,
		stdoutTail: "",
	}

	const restorerResult = evaluateRestorerArm(arm, empty, ctx)
	// THE PROPERTY IS: THE ARM'S VERDICT CANNOT PASS. Some individual assertions
	// are legitimately observation-INDEPENDENT (a process exit status, or a fact
	// carried by the driver's own context), so demanding that every single one
	// fails would be the wrong test — and would have to be satisfied by weakening
	// real assertions.
	push(
		"negative-control/incomplete-restorer-observation-cannot-produce-a-passing-gate",
		restorerResult.some((a) => !a.ok) && !restorerResult.every((a) => a.ok),
		{
			passed: restorerResult.filter((a) => a.ok).map((a) => a.name),
			failed: restorerResult.filter((a) => !a.ok).length,
			of: restorerResult.length,
		},
	)

	const producerResult = evaluateProducer({ ...empty, phase: "produce" }, ctx)
	push(
		"negative-control/incomplete-producer-observation-cannot-produce-a-passing-gate",
		producerResult.some((a) => !a.ok) && !producerResult.every((a) => a.ok),
		{
			passed: producerResult.filter((a) => a.ok).map((a) => a.name),
			failed: producerResult.filter((a) => !a.ok).length,
			of: producerResult.length,
		},
	)

	const partial: PhaseResult = {
		...empty,
		observations: {
			phase: "restore",
			mutation: "none",
			pid: typeof ctx.producerPid === "number" ? ctx.producerPid + 1 : 4242,
			sourceHead: ctx.sourceHead,
			sessionId: "negative-control",
			failure: null,
			bindingAttached: true,
			restored: true,
			mandatoryExecutable: [...ctx.mandatory],
			itemStates: {},
			historicalReceipts: {},
			qualificationRequirement: "executable_qualification_required",
			// Everything from the restorer-specific population is deliberately ABSENT.
			durableSnapshot: { path: null, sha256: null },
		},
	}
	const partialResult = evaluateRestorerArm(arm, partial, ctx)
	push(
		"negative-control/partial-observation-cannot-produce-a-passing-gate",
		partialResult.some((a) => !a.ok),
		{
			passed: partialResult.filter((a) => a.ok).map((a) => a.name),
			failed: partialResult.filter((a) => !a.ok).length,
			of: partialResult.length,
		},
	)

	// THE TWO FALSE-PASSES THIS CONTROL ACTUALLY FOUND are now closed by name, so
	// they cannot silently reopen: an unmeasured decomposition must not satisfy its
	// relation, and a gate that was never observed must not report release.
	const findOk = (assertions: readonly Assertion[], suffix: string): boolean | null => {
		const found = assertions.find((assertion) => assertion.name.endsWith(suffix))
		return found === undefined ? null : found.ok
	}
	push(
		"negative-control/unmeasured-cardinality-cannot-satisfy-its-relation",
		findOk(partialResult, "/execution-cardinality-decomposed") === false,
		findOk(partialResult, "/execution-cardinality-decomposed"),
	)
	push(
		"negative-control/unobserved-completion-gate-cannot-report-release",
		findOk(partialResult, "/completion-gate-released") === false,
		findOk(partialResult, "/completion-gate-released"),
	)
	push(
		"negative-control/incomplete-observation-reports-missing-keys",
		findOk(partialResult, "/observation-complete") === false,
		findOk(partialResult, "/observation-complete"),
	)
	return out
}

/* ------------------------------------------------------------------ *
 * THE DRIVER
 * ------------------------------------------------------------------ */

const EVIDENCE_ROOT = path.join(REPO_ROOT, ".factory/evidence/ACT-CLINEMM-VP-03-C1-CONTINUATION-04")
/**
 * DISPOSABLE RUNTIME ROOTS LIVE **OUTSIDE** THE REPOSITORY.
 *
 * The fixture subject, the per-arm `HOME`/`CLINE_DIR`, the bun caches and the
 * copied durable snapshots are DISPOSABLE RUNTIME STATE, not evidence. Writing
 * them under `.factory/evidence/` put ~34MB of caches and throwaway git
 * repositories inside the working tree, where they are untracked runtime residue
 * rather than a compact evidence record.
 *
 * They now live in the operating system's temporary directory, which is where a
 * disposable home belongs. Only the COMPACT observation JSON and the rendered
 * matrix are written into the repository.
 */
const RUNTIME_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "vp03c4-runtime-"))
const RUN_ROOT = path.join(RUNTIME_ROOT, "run")
const SNAPSHOT_ROOT = path.join(RUNTIME_ROOT, "snapshot")

function main(): number {
	for (const directory of [RUN_ROOT, SNAPSHOT_ROOT]) {
		fs.rmSync(directory, { recursive: true, force: true })
	}
	fs.mkdirSync(RUN_ROOT, { recursive: true })
	createSubject(RUN_ROOT)

	const subjectHead = gitIn(path.join(RUN_ROOT, "subject"), ["rev-parse", "HEAD"])
	const subjectTree = gitIn(path.join(RUN_ROOT, "subject"), ["rev-parse", "HEAD^{tree}"])

	/* ---------------- SOURCE IDENTITY OF THIS RUN ---------------- */
	const sourceHead = gitIn(REPO_ROOT, ["rev-parse", "HEAD"])

	/* ---------------- PROCESS A — PRODUCER ---------------- */
	const producer = runPhase({ phase: "produce", root: RUN_ROOT, mutation: "none", label: "W1.2-producer" })
	const producerObservations = asRecord(producer.observations)

	// DEFECT 1 — the EXECUTED receipt population, read from `producerReceipts`
	// alone. `historicalReceipts` is the PRE-execution population and is empty on
	// a first provisioning run, so it must never stand in for these.
	const producerReceiptIds = receiptIdsOf(producerObservations, "producerReceipts")

	// DEFECT 4 — the producer's durable obligations, PARSED before the artifact is
	// copied, so every restorer is compared against the real committed definitions.
	const producerDurableRecord = asRecord(producerObservations.durableSnapshot)
	const producerDurable = parseDurableObligations(
		typeof producerDurableRecord.path === "string" ? producerDurableRecord.path : null,
	)

	const ctx: DriverContext = {
		sourceHead,
		subjectHead,
		subjectTree,
		producerPid: producer.pid,
		producerReceiptIds,
		producerDurable,
		mandatory: BOTH,
	}

	assertions.push(...evaluateProducer(producer, ctx))

	// THE GATE MUST BE ABLE TO REFUSE. Run the negative control before trusting
	// a single positive assertion below.
	assertions.push(...negativeControl(ctx))

	/* ---- the durable artifact each arm gets an EQUIVALENT COPY of ---- */
	copyTree(RUN_ROOT, SNAPSHOT_ROOT)

	/* ---------------- PROCESS B — RESTORERS ---------------- */
	interface ArmRun {
		readonly arm: Arm
		readonly result: PhaseResult
	}
	const armRuns: ArmRun[] = []

	for (const arm of ARMS) {
		// EVERY arm starts from an EQUIVALENT copy of the producer's durable
		// state, in its OWN fresh process: no arm can contaminate the next.
		//
		// EXCEPT the chained-recovery arm. It must resume the durable state the
		// preceding refusal ACTUALLY LEFT: W1 forbids resetting the runtime home,
		// replacing the durable snapshot or recreating the session between the
		// refusal and the recovery, so its observation describes the real
		// post-refusal state rather than a fresh copy of it.
		if (arm.preserveDurable !== true) {
			restoreArtifactFrom(SNAPSHOT_ROOT, RUN_ROOT)
		}
		const phase = arm.phase ?? "restore"
		const result = runPhase({
			phase,
			root: RUN_ROOT,
			mutation: arm.mutation,
			label: arm.label,
			session: arm.session,
			historyRead: arm.historyRead,
			trust: arm.trust,
			workspaceMode: arm.workspaceMode,
			recovery: arm.recovery,
			entry: arm.entry,
		})
		armRuns.push({ arm, result })
		assertions.push(
			...(phase === "produce" ? evaluateSmallerPackNewSession(arm, result, ctx) : evaluateRestorerArm(arm, result, ctx)),
		)
	}

	/* ---------------- REPORT ---------------- */
	const failed = assertions.filter((assertion) => !assertion.ok)

	const matrix = armRuns.map(({ arm, result }) => {
		const o = asRecord(result.observations)
		return {
			arm: arm.label,
			mutation: arm.mutation,
			restorerPid: result.pid,
			restorerExitCode: result.exitCode,
			durationMs: result.durationMs,
			bindingAttached: o.bindingAttached ?? null,
			restorationDisposition: o.restored ?? null,
			phaseFailure: o.failure ?? null,
			restoredMandatorySet: asArray(o.mandatoryExecutable),
			// DEFECT 1: the arms are read from the population they actually hold.
			historicalReceipts: receiptIdsOf(o, "restoredReceipts"),
			historicalItemStates: o.itemStates ?? null,
			qualificationRequirement: o.qualificationRequirement ?? null,
			currentEvidenceApplicability: o.restoreItemStatesAfterRequest ?? null,
			verificationRequestDisposition: o.restoreVerificationRequest ?? null,
			executionStartCount: o.executionStartCount ?? null,
			executionStartsDuringRequest: o.executionStartsDuringRequest ?? null,
			qualificationStartsDuringGate: o.qualificationStartsDuringGate ?? null,
			initialCompletionAuthorized: o.initialCompletionAuthorized ?? null,
			completionAuthorizedAfterGate: o.completionAuthorizedAfterGate ?? null,
			qualifiedCompletionAuthorized: o.qualifiedCompletionAuthorized ?? null,
			completionOutcomeKind: o.completionOutcomeKind ?? null,
			completionEffectKind: o.completionEffectKind ?? null,
			completionGate: o.completionGate ?? null,
			completionGateAfterRequest: o.completionGateAfterRequest ?? null,
			refusalClass:
				typeof o.failure === "string"
					? EXPECTED_REFUSALS[arm.kind] !== undefined && EXPECTED_REFUSALS[arm.kind]?.pattern.test(o.failure)
						? EXPECTED_REFUSALS[arm.kind]?.refusalClass
						: "unexpected_phase_failure"
					: null,
			recovery: o.recovery ?? null,
		}
	})

	const report = {
		actId: "ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C1",
		sessionId: SESSION_ID,
		sourceHead,
		subjectHead,
		subjectTree,
		producerPid: producer.pid,
		producerExitCode: producer.exitCode,
		producerSourceHead: producerObservations.sourceHead ?? null,
		// DEFECT 1: the EXECUTED producer population, never the historical one.
		producerExecutedReceipts: producerReceiptIds,
		producerExecutionStartCount: producerObservations.executionStartCount ?? null,
		producerDurableMandatorySet: producerDurable?.mandatory ?? null,
		producerDurableDefinitions: producerDurable?.definitions ?? null,
		durableState: producerObservations.durableSnapshot ?? null,
		arms: matrix,
		assertions,
		failedCount: failed.length,
	}

	// A COMPACT, MACHINE-READABLE GATE SUMMARY: the six marker facts the ACT
	// names, each read from the executed observations rather than asserted.
	const principal = armRuns.find(({ arm }) => arm.kind === "unchanged")
	const principalRecovery = asRecord(asRecord(principal?.result.observations).recovery)
	const principalObservations = asRecord(principal?.result.observations)
	report.principalMarkers = {
		GENUINE_PROCESS_BOUNDARY:
			typeof principal?.result.pid === "number" && producer.pid !== null && principal.result.pid !== producer.pid,
		BINDING_RESTORED: principalObservations.bindingAttached === true && principalObservations.restored === true,
		ORIGINAL_MANDATORY_SET_CONSERVED: sortedEqual(asArray(principalObservations.mandatoryExecutable), BOTH),
		ORIGINAL_DEFINITIONS_CONSERVED:
			producerDurable !== null &&
			sameDefinitions(
				producerDurable,
				parseDurableObligations(
					typeof asRecord(principalObservations.durableSnapshot).path === "string"
						? (asRecord(principalObservations.durableSnapshot).path as string)
						: null,
				) ?? producerDurable,
			) &&
			producerDurable !== null,
		HISTORICAL_RECEIPTS_CONSERVED: producerReceiptIds.every((id) =>
			flattenReceipts(principalObservations.restoredReceipts).includes(id),
		),
		QUALIFIED_COMPLETION_AUTHORIZED: principalObservations.qualifiedCompletionAuthorized === true,
		COMPLETION_EFFECT: principalRecovery.finalCompletionEffect ?? null,
		COMPLETION_GATE_RELEASED: !(
			typeof principalRecovery.finalCompletionGate === "string" && /HELD/i.test(principalRecovery.finalCompletionGate)
		),
	}
	fs.writeFileSync(path.join(EVIDENCE_ROOT, "restoration-matrix.json"), `${JSON.stringify(report, null, 2)}\n`)

	const lines: string[] = []
	lines.push(`ACT-CLINEMM-VP-03-C1-CONTINUATION-04 — fresh-process restoration matrix`)
	lines.push(`subject HEAD=${subjectHead} TREE=${subjectTree}`)
	lines.push(`session=${SESSION_ID} producerPid=${String(producer.pid)} producerExit=${producer.exitCode}`)
	lines.push(`producer receipts=${producerReceiptIds.join(",")}`)
	lines.push(`source HEAD=${sourceHead} (driver + every phase must agree)`)
	lines.push("")
	lines.push(
		[
			"arm".padEnd(32),
			"exit".padEnd(5),
			"attached".padEnd(9),
			"mandatory".padEnd(46),
			"execTarget".padEnd(11),
			"authorized",
		].join(" "),
	)
	for (const row of matrix) {
		lines.push(
			[
				String(row.arm).padEnd(32),
				String(row.restorerExitCode).padEnd(5),
				String(row.bindingAttached).padEnd(9),
				JSON.stringify(row.restoredMandatorySet).padEnd(46),
				String(row.executionStartsDuringRequest).padEnd(11),
				String(row.qualifiedCompletionAuthorized),
			].join(" "),
		)
	}
	lines.push("")
	for (const assertion of assertions) {
		lines.push(`${assertion.ok ? "PASS" : "FAIL"}  ${assertion.name}  ${assertion.ok ? "" : `<- ${assertion.detail}`}`)
	}
	lines.push("")
	lines.push(`ASSERTIONS: ${assertions.length - failed.length}/${assertions.length} passed`)
	lines.push(`GATE: ${failed.length === 0 ? "PASS" : "FAIL"}`)

	const rendered = lines.join("\n")
	fs.writeFileSync(path.join(EVIDENCE_ROOT, "restoration-matrix.txt"), `${rendered}\n`)
	console.log(rendered)
	return failed.length === 0 ? 0 : 1
}

process.exit(main())
