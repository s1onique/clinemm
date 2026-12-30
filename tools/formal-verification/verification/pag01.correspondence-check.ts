// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
// ACT-CLINEMM-PAG-01-C1 (R3) - OBSERVED-FACT COMPILED-ORACLE CORRESPONDENCE.
//
// Compares the compiled Dafny oracle rows (pag01.correspondence-harness.dfy
// built with `dafny build --target:js` and executed with node) against the
// REAL shipping compiled Elm kernel invoked through the REAL TypeScript bridge
// on the frozen witness roster.
//
// WHAT CHANGED IN C1 (closes review finding R3):
//
//   * The oracle key is DERIVED FROM THE OBSERVED NORMALIZED FACTS the shipping
//     kernel emits on the same decision message (`observed` projection, bound
//     to the same occurrence). The roster NO LONGER supplies the fact key: an
//     `expectedKey` remains only as a SEPARATE, hand-independent NORMALIZATION
//     WITNESS (observed key === expected key), never as the oracle lookup key.
//   * The oracle population must be EXACTLY the complete closed-domain
//     enumeration (2048 structured + 8 malformed + 4 lifecycle + 1
//     unstructured = 2061 keys). A replacement that keeps the count equal is
//     rejected too.
//   * Controls C1-C4 are full COMPARATOR rejections: each mutation must make
//     the whole comparator return `ok === false` (not merely a local
//     detection boolean).
//   * C5 is a GENUINE NEGATIVE WIRE CONTROL: a fault-injected kernel emits a
//     valid-SHAPED decision correlated to a FOREIGN occurrence, injected
//     through the real bridge receiving seam. No verdict may transfer: the
//     pending call must end in a structured failure, and the occurrence-mismatch
//     counter must record the injected response. A correctly correlated
//     response is then shown to be accepted.
//
// Roster: N01, K01 (legacy envelope compatibility), P01, P02a, P02b, P03,
// RECON, BROAD, LEDGER, UNKNOWN_OBL, VAGUE, N03 (six malformed variants),
// N04-restore, QUEUED.
//
// Usage: bun pag01.correspondence-check.ts <oracle-rows.txt> [--receipt out.json]
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	hasStructuredActEnvelope,
	invokePromptWorkScopeAdmission,
	resetPromptWorkScopeAdmissionForTests,
	setPromptWorkScopeAdmissionKernelPath,
	getPromptWorkScopeAdmissionCounters,
	type PromptWorkScopeDecision,
} from "../../../apps/vscode/src/sdk/prompt-work-scope-admission"

const FIXTURES = join(__dirname, "..", "..", "..", "apps", "vscode", "src", "sdk", "__tests__", "fixtures", "pag01")
const N01_PATH = join(FIXTURES, "n01-incident-act.md")
const K01_PATH = join(FIXTURES, "k01-original-act.md")
const KERNEL_PATH = join(
	__dirname,
	"..",
	"..",
	"..",
	"apps",
	"vscode",
	"elm",
	"prompt-work-scope-admission",
	"vendor",
	"prompt-work-scope-admission.js",
)

const N01_TEXT = readFileSync(N01_PATH, "utf8")
const K01_TEXT = readFileSync(K01_PATH, "utf8")

const ALIGNMENT_ONLY = `# ACT-CLINEMM-ALIGN-ONLY-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Target disposition:** D1 — \`ALIGNED\`
**Production delta:** NONE. **Formal-model delta:** NONE. **New commits:** NONE. **Push:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind) and a clean tracked checkout.

## 1. Discard and align exactly

Relocate the local branch with the expected-old OID guard.

## 2. Terminal dispositions

- D1 — aligned.
`

const SOURCE_CHANGE_ACT = `# ACT-CLINEMM-IMPL-01

**Date:** 2026-12-30
**Purpose:** Implement the new admission adapter in the task-start coordinator.
**Production delta:** task-start coordinator and a new Elm kernel module. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Inspect the current ingress seam.
`

const FORMAL_QUALIFICATION_ACT = `# ACT-CLINEMM-PROVE-01

**Date:** 2026-12-30
**Purpose:** Prove the admission decision is total and verify the finite model in Dafny.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Inspect and record.
`

const RECON_ACT = `# ACT-CLINEMM-RECON-01

**Date:** 2026-12-30
**Purpose:** Inspect and report the current repository status.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Record observed status.
`

const BROAD_ACT = `# ACT-CLINEMM-BROAD-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind).

## 1. Mandatory source qualification

Run the canonical build and typecheck.
`

const LEDGER_ACT = `# ACT-CLINEMM-LEDGER-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind).

## 1. Mandatory work ledger

| Child | Mandatory completion condition |
|---|---|
| \`alignment-custody\` | exact authorized root/origin, clean main, stash recorded |
`

const UNKNOWN_OBLIGATION_ACT = `# ACT-CLINEMM-UNKNOWN-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind).

## 7. Deployment

You must deploy the release.
`

const VAGUE_ACT = `# ACT-CLINEMM-VAGUE-01

**Date:** 2026-12-30
**Purpose:** Do the thing.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Observe.
`

const MALFORMED_DUPLICATE = `# ACT-DUP\n\n**Purpose:** Align main with origin.\n**Purpose:** Align main with origin.\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
const MALFORMED_NO_PURPOSE = `# ACT-NOPURPOSE\n\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
const MALFORMED_CONFLICT = `# ACT-CONFLICT\n\n**Purpose:** Implement the new adapter.\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
const MALFORMED_UNKNOWN_FIELD = `# ACT-UNKNOWN\n\n**Purpose:** Align main with origin.\n**Scope:** everything\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
const MALFORMED_BAD_DISPOSITION = `# ACT-BADDISP\n\n**Purpose:** Align main with origin.\n**Target disposition:** X9\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
const MALFORMED_OVERSIZE = `# ACT-OVERSIZE\n\n**Purpose:** Align main with origin.\n${"x".repeat(70_000)}`

interface RosterEntry {
	readonly id: string
	readonly lifecycle: "fresh_local" | "restore" | "queued_followup"
	readonly prompt: string
	/** NORMALIZATION WITNESS ONLY. The oracle lookup key is OBSERVED. */
	readonly expectedKey: string
}

const ROSTER: RosterEntry[] = [
	{ id: "N01", lifecycle: "fresh_local", prompt: N01_TEXT, expectedKey: "kind=structured;fa=10000;ob=101110" },
	{ id: "K01", lifecycle: "fresh_local", prompt: K01_TEXT, expectedKey: "kind=structured;fa=00100;ob=000001" },
	{ id: "P01", lifecycle: "fresh_local", prompt: ALIGNMENT_ONLY, expectedKey: "kind=structured;fa=10000;ob=100000" },
	{ id: "P02a", lifecycle: "fresh_local", prompt: SOURCE_CHANGE_ACT, expectedKey: "kind=structured;fa=00100;ob=100000" },
	{ id: "P02b", lifecycle: "fresh_local", prompt: FORMAL_QUALIFICATION_ACT, expectedKey: "kind=structured;fa=00010;ob=100000" },
	{ id: "P03", lifecycle: "fresh_local", prompt: "Explain the difference between Git and Dafny.", expectedKey: "kind=unstructured" },
	{ id: "RECON", lifecycle: "fresh_local", prompt: RECON_ACT, expectedKey: "kind=structured;fa=01000;ob=100000" },
	{ id: "BROAD", lifecycle: "fresh_local", prompt: BROAD_ACT, expectedKey: "kind=structured;fa=10000;ob=101000" },
	{ id: "LEDGER", lifecycle: "fresh_local", prompt: LEDGER_ACT, expectedKey: "kind=structured;fa=10000;ob=100010" },
	{ id: "UNKNOWN_OBL", lifecycle: "fresh_local", prompt: UNKNOWN_OBLIGATION_ACT, expectedKey: "kind=structured;fa=10000;ob=100001" },
	{ id: "VAGUE", lifecycle: "fresh_local", prompt: VAGUE_ACT, expectedKey: "kind=structured;fa=00001;ob=100000" },
	{ id: "N03-dup", lifecycle: "fresh_local", prompt: MALFORMED_DUPLICATE, expectedKey: "kind=malformed;r=invalid_duplicate_field" },
	{ id: "N03-nopurpose", lifecycle: "fresh_local", prompt: MALFORMED_NO_PURPOSE, expectedKey: "kind=malformed;r=invalid_missing_purpose" },
	{ id: "N03-conflict", lifecycle: "fresh_local", prompt: MALFORMED_CONFLICT, expectedKey: "kind=malformed;r=invalid_conflicting_declaration" },
	{ id: "N03-unknown", lifecycle: "fresh_local", prompt: MALFORMED_UNKNOWN_FIELD, expectedKey: "kind=malformed;r=invalid_unknown_field" },
	{ id: "N03-baddisp", lifecycle: "fresh_local", prompt: MALFORMED_BAD_DISPOSITION, expectedKey: "kind=malformed;r=invalid_invalid_disposition" },
	{ id: "N03-oversize", lifecycle: "fresh_local", prompt: MALFORMED_OVERSIZE, expectedKey: "kind=malformed;r=invalid_input_too_large" },
	{ id: "N04-restore", lifecycle: "restore", prompt: N01_TEXT, expectedKey: "kind=lifecycle;l=restore" },
	{ id: "QUEUED", lifecycle: "queued_followup", prompt: N01_TEXT, expectedKey: "kind=lifecycle;l=queued_followup" },
]

interface OracleRow {
	readonly key: string
	readonly verdict: string
	readonly reason: string
	readonly effects: string
}

interface ParsedOracle {
	readonly rows: Map<string, OracleRow>
	readonly duplicateKeys: string[]
	readonly declaredCount: number | null
	readonly beginCount: number
	readonly endCount: number
}

function parseOracle(text: string): ParsedOracle {
	const rows = new Map<string, OracleRow>()
	const duplicateKeys: string[] = []
	let declaredCount: number | null = null
	let beginCount = 0
	let endCount = 0
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line === "PAG01_ROWS_BEGIN") {
			beginCount++
			continue
		}
		if (line === "PAG01_ROWS_END") {
			endCount++
			continue
		}
		if (line.startsWith("PAG01_ROWS_COUNT ")) {
			const n = Number.parseInt(line.slice("PAG01_ROWS_COUNT ".length).trim(), 10)
			declaredCount = Number.isFinite(n) ? n : null
			continue
		}
		if (!line.startsWith("ROW ")) continue
		const rest = line.slice(4)
		const parts = rest.split("|")
		if (parts.length !== 4) continue
		const row: OracleRow = { key: parts[0], verdict: parts[1], reason: parts[2], effects: parts[3] }
		if (rows.has(row.key)) {
			duplicateKeys.push(row.key)
			continue
		}
		rows.set(row.key, row)
	}
	return { rows, duplicateKeys, declaredCount, beginCount, endCount }
}

// --- The COMPLETE expected closed-domain population -----------------------
// Derived from the model's closed vocabulary (NOT from the oracle output), so
// a replacement that keeps the row count equal is still rejected.
const MALFORMED_REASONS = [
	"invalid_missing_purpose",
	"invalid_missing_delta_declaration",
	"invalid_duplicate_field",
	"invalid_conflicting_declaration",
	"invalid_unknown_field",
	"invalid_invalid_disposition",
	"invalid_input_too_large",
	"invalid_malformed_obligation_row",
]
const LIFECYCLE_TAGS = ["restore", "queued_followup", "automatic_continuation", "other"]

function expectedPopulation(): Set<string> {
	const keys = new Set<string>()
	for (let fa = 0; fa < 32; fa++) {
		const faTag = fa.toString(2).padStart(5, "0")
		for (let ob = 0; ob < 64; ob++) {
			keys.add(`kind=structured;fa=${faTag};ob=${ob.toString(2).padStart(6, "0")}`)
		}
	}
	for (const r of MALFORMED_REASONS) keys.add(`kind=malformed;r=${r}`)
	for (const l of LIFECYCLE_TAGS) keys.add(`kind=lifecycle;l=${l}`)
	keys.add("kind=unstructured")
	return keys
}

// --- OBSERVED key derivation (from the shipping kernel's projection) -------
function bit(value: boolean): string {
	return value ? "1" : "0"
}

function observedOracleKey(decision: PromptWorkScopeDecision): string | null {
	const obs = decision.observed
	if (!obs) return null
	if (obs.classification === "structured") {
		if (!obs.facts || !obs.obligations) return null
		const fa =
			bit(obs.facts.gitRefAlignment) +
			bit(obs.facts.readOnlyRecon) +
			bit(obs.facts.sourceChange) +
			bit(obs.facts.formalQualification) +
			bit(obs.facts.unclassified)
		const ob =
			bit(obs.obligations.gitIdentity) +
			bit(obs.obligations.targetedExecCheck) +
			bit(obs.obligations.broadBuildCohort) +
			bit(obs.obligations.formalQualification) +
			bit(obs.obligations.mandatoryLedgerDecomposition) +
			bit(obs.obligations.unknown)
		return `kind=structured;fa=${fa};ob=${ob}`
	}
	if (obs.classification === "malformed") {
		return obs.malformedReason === null ? null : `kind=malformed;r=${obs.malformedReason}`
	}
	if (obs.classification === "lifecycle") {
		return `kind=lifecycle;l=${obs.lifecycle}`
	}
	return "kind=unstructured"
}

function effectsTag(e: { providerTurn: boolean; twlInitialization: boolean; commandExecution: boolean }): string {
	return `${bit(e.providerTurn)}${bit(e.twlInitialization)}${bit(e.commandExecution)}`
}

interface Mismatch {
	readonly id: string
	readonly detail: string
}

interface ComparatorResult {
	readonly ok: boolean
	readonly compared: number
	readonly rows: string[]
	readonly observedKeys: Record<string, string>
	readonly correspondenceMismatches: Mismatch[]
	readonly normalizationMismatches: Mismatch[]
	readonly populationIssues: string[]
	readonly duplicateKeys: string[]
	readonly declaredCount: number | null
	readonly actualPopulation: number
}

async function compareRoster(oracle: ParsedOracle): Promise<{
	correspondenceMismatches: Mismatch[]
	normalizationMismatches: Mismatch[]
	compared: number
	rows: string[]
	observedKeys: Record<string, string>
}> {
	const correspondenceMismatches: Mismatch[] = []
	const normalizationMismatches: Mismatch[] = []
	const rows: string[] = []
	const observedKeys: Record<string, string> = {}
	let compared = 0
	for (const entry of ROSTER) {
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: `roster:${entry.id}`,
			lifecycle: entry.lifecycle,
			prompt: entry.prompt,
			structuredRequest: hasStructuredActEnvelope(entry.prompt),
		})
		if (outcome.kind !== "decision") {
			correspondenceMismatches.push({ id: entry.id, detail: `elm returned ${outcome.kind}:${outcome.reason}` })
			continue
		}
		if (outcome.occurrenceId !== `roster:${entry.id}`) {
			correspondenceMismatches.push({ id: entry.id, detail: `occurrence mismatch: ${outcome.occurrenceId}` })
			continue
		}
		const observedKey = observedOracleKey(outcome)
		if (observedKey === null) {
			correspondenceMismatches.push({ id: entry.id, detail: "kernel emitted no usable observed-fact projection" })
			continue
		}
		observedKeys[entry.id] = observedKey
		// Separately: the hand-independent NORMALIZATION WITNESS. This never
		// selects the oracle row; it only asserts the parser normalized the
		// fixture to the expected fact vector.
		if (observedKey !== entry.expectedKey) {
			normalizationMismatches.push({
				id: entry.id,
				detail: `observed=${observedKey} expected=${entry.expectedKey}`,
			})
		}
		// Correspondence: the OBSERVED key selects the compiled-oracle row.
		const oracleRow = oracle.rows.get(observedKey)
		if (!oracleRow) {
			correspondenceMismatches.push({ id: entry.id, detail: `oracle row missing for observed key ${observedKey}` })
			continue
		}
		const elmVerdict = outcome.verdict
		const elmReason = outcome.reasonCode
		const elmEffects = effectsTag(outcome.effects)
		if (
			elmVerdict !== oracleRow.verdict ||
			elmReason !== oracleRow.reason ||
			elmEffects !== oracleRow.effects
		) {
			correspondenceMismatches.push({
				id: entry.id,
				detail: `elm=${elmVerdict}/${elmReason}/${elmEffects} oracle=${oracleRow.verdict}/${oracleRow.reason}/${oracleRow.effects}`,
			})
		}
		compared++
		rows.push(`${entry.id}|${observedKey}|${elmVerdict}|${elmReason}|${elmEffects}`)
	}
	return { correspondenceMismatches, normalizationMismatches, compared, rows, observedKeys }
}

async function evaluateOracle(oracleText: string): Promise<ComparatorResult> {
	const parsed = parseOracle(oracleText)
	const { correspondenceMismatches, normalizationMismatches, compared, rows, observedKeys } = await compareRoster(parsed)
	const expected = expectedPopulation()
	const populationIssues: string[] = []
	const missing: string[] = []
	const extra: string[] = []
	for (const key of expected) if (!parsed.rows.has(key)) missing.push(key)
	for (const key of parsed.rows.keys()) if (!expected.has(key)) extra.push(key)
	if (missing.length > 0) populationIssues.push(`missing expected keys: ${missing.length} (e.g. ${missing.slice(0, 3).join(", ")})`)
	if (extra.length > 0) populationIssues.push(`unexpected keys: ${extra.length} (e.g. ${extra.slice(0, 3).join(", ")})`)
	if (parsed.declaredCount !== parsed.rows.size) {
		populationIssues.push(`declared count ${parsed.declaredCount} != parsed rows ${parsed.rows.size}`)
	}
	if (parsed.rows.size !== expected.size) {
		populationIssues.push(`population size ${parsed.rows.size} != expected ${expected.size}`)
	}
	if (parsed.beginCount !== 1 || parsed.endCount !== 1) {
		populationIssues.push(`framing: begin=${parsed.beginCount} end=${parsed.endCount}`)
	}
	const ok =
		correspondenceMismatches.length === 0 &&
		normalizationMismatches.length === 0 &&
		populationIssues.length === 0 &&
		parsed.duplicateKeys.length === 0 &&
		compared === ROSTER.length
	return {
		ok,
		compared,
		rows,
		observedKeys,
		correspondenceMismatches,
		normalizationMismatches,
		populationIssues,
		duplicateKeys: parsed.duplicateKeys,
		declaredCount: parsed.declaredCount,
		actualPopulation: parsed.rows.size,
	}
}

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}

interface ControlResult {
	readonly id: string
	/** True ONLY when the whole comparator REJECTED the mutated oracle. */
	readonly rejected: boolean
	readonly detail: string
}

async function runOracleControls(oracleText: string): Promise<ControlResult[]> {
	const controls: ControlResult[] = []

	// C1 - wrong verdict in one oracle row.
	{
		const mutatedText = oracleText
			.split("\n")
			.map((line) =>
				line.startsWith("ROW kind=structured;fa=10000;ob=101110|REJECT_OVERSCOPED|")
					? line.replace("REJECT_OVERSCOPED", "ADMIT_ATOMIC")
					: line,
			)
			.join("\n")
		const result = await evaluateOracle(mutatedText)
		controls.push({
			id: "C1_wrong_verdict",
			rejected: result.ok === false,
			detail: result.ok === false ? `comparator rejected; ${result.correspondenceMismatches.map((m) => m.id).join(",")}` : "comparator accepted",
		})
	}

	// C2 - missing row.
	{
		const mutatedText = oracleText
			.split("\n")
			.filter((line) => !line.startsWith("ROW kind=structured;fa=10000;ob=100000|"))
			.join("\n")
		const result = await evaluateOracle(mutatedText)
		controls.push({
			id: "C2_missing_row",
			rejected: result.ok === false,
			detail: result.ok === false ? `comparator rejected; population=${result.populationIssues.join(" ")}` : "comparator accepted",
		})
	}

	// C3 - duplicate row.
	{
		const lines: string[] = []
		for (const line of oracleText.split("\n")) {
			lines.push(line)
			if (line.startsWith("ROW kind=structured;fa=10000;ob=100000|")) lines.push(line)
		}
		const result = await evaluateOracle(lines.join("\n"))
		controls.push({
			id: "C3_duplicate_row",
			rejected: result.ok === false && result.duplicateKeys.length > 0,
			detail: result.ok === false ? `comparator rejected; duplicateKeys=${result.duplicateKeys.length}` : "comparator accepted",
		})
	}

	// C4 - extra / unknown row (count changes).
	{
		const lines = [
			"ROW kind=unexpected;fa=99999;ob=999999|ADMIT_ATOMIC|atomic_git_ref_alignment|111",
			...oracleText.split("\n"),
		].join("\n")
		const result = await evaluateOracle(lines)
		controls.push({
			id: "C4_extra_row",
			rejected: result.ok === false,
			detail: result.ok === false ? `comparator rejected; population=${result.populationIssues.join(" ")}` : "comparator accepted",
		})
	}

	// C4b - REPLACEMENT with an EQUAL row count: drop one expected row and add
	// one different key, so the population size is unchanged.
	{
		// One expected row REMOVED and one OUT-OF-DOMAIN row ADDED, so the row
		// count is UNCHANGED (2061) while the population differs.
		const equalCount = oracleText
			.split("\n")
			.filter((line) => !line.startsWith("ROW kind=structured;fa=10000;ob=100000|"))
		equalCount.push("ROW kind=structured;fa=11111;ob=1111111|ADMIT_ATOMIC|atomic_git_ref_alignment|111")
		const result = await evaluateOracle(equalCount.join("\n"))
		controls.push({
			id: "C4b_replacement_equal_count",
			rejected: result.ok === false && result.actualPopulation === 2061,
			detail:
				result.ok === false
					? `comparator rejected; populationSize=${result.actualPopulation}; ${result.populationIssues.join(" ")}`
					: "comparator accepted",
		})
	}

	return controls
}

// --- C5: GENUINE NEGATIVE WIRE / CORRELATION CONTROL ----------------------
// A fault-injected kernel emits a VALID-SHAPED decision correlated to a FOREIGN
// occurrence. It is injected through the REAL bridge receiving seam (the
// kernel's outbound port), so the SHIPPING decoder sees it. No verdict may
// transfer: the pending call must end in a structured failure and the bridge's
// occurrence-mismatch counter must record the foreign response. A correctly
// correlated response is then shown to be ACCEPTED.
const FAULT_INJECTED_KERNEL = `
this.Elm = { Main: { init: function (flags) {
  var subscribers = [];
  return { ports: {
    inbound: { send: function (wire) {
      var parsed = JSON.parse(wire);
      var foreign = String(parsed.occurrenceId) + ":foreign-other-occurrence";
      subscribers.forEach(function (s) {
        s({
          kind: "decision",
          occurrenceId: foreign,
          verdict: "ADMIT_ATOMIC",
          reasonCode: "atomic_git_ref_alignment",
          suggestionCode: "none",
          structured: true,
          effects: { providerTurn: true, twlInitialization: true, commandExecution: true }
        });
      });
    } },
    outbound: { subscribe: function (cb) { subscribers.push(cb); } }
  } };
} } };
`

interface WireControlResult {
	readonly id: string
	readonly passed: boolean
	readonly injectedOccurrence: string
	readonly pendingOccurrence: string
	readonly outcomeKind: string
	readonly outcomeReason: string | null
	readonly outcomeVerdict: string | null
	readonly occurrenceMismatchCounter: number
	readonly pendingCountAfter: number
	readonly positiveAccepted: boolean
	readonly positiveOccurrence: string | null
	readonly positiveVerdict: string | null
	readonly detail: string
}

async function runWireControl(): Promise<WireControlResult> {
	const dir = mkdtempSync(join(tmpdir(), "pag01-c5-"))
	const fakeKernelPath = join(dir, "fault-injected-kernel.js")
	writeFileSync(fakeKernelPath, FAULT_INJECTED_KERNEL)
	const pendingOccurrence = "c5-pending-occurrence"
	const injectedOccurrence = `${pendingOccurrence}:foreign-other-occurrence`
	try {
		setPromptWorkScopeAdmissionKernelPath(fakeKernelPath)
		resetPromptWorkScopeAdmissionForTests()
		const negative = await invokePromptWorkScopeAdmission(
			{
				occurrenceId: pendingOccurrence,
				lifecycle: "fresh_local",
				prompt: ALIGNMENT_ONLY,
				structuredRequest: true,
			},
			{ timeoutMs: 75 },
		)
		const counters = getPromptWorkScopeAdmissionCounters()
		// POSITIVE: the same prompt through the REAL kernel correlates and is accepted.
		setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
		resetPromptWorkScopeAdmissionForTests()
		const positiveOccurrence = "c5-positive-occurrence"
		const positive = await invokePromptWorkScopeAdmission({
			occurrenceId: positiveOccurrence,
			lifecycle: "fresh_local",
			prompt: ALIGNMENT_ONLY,
			structuredRequest: true,
		})
		const outcomeReason = negative.kind === "structured_failure" ? negative.reason : null
		const outcomeVerdict = negative.kind === "decision" ? negative.verdict : null
		const positiveAccepted = positive.kind === "decision" && positive.occurrenceId === positiveOccurrence
		const passed =
			negative.kind === "structured_failure" &&
			outcomeReason === "response_timeout" &&
			counters.occurrenceMismatch >= 1 &&
			counters.pendingCount === 0 &&
			positiveAccepted &&
			positive.kind === "decision" &&
			positive.verdict === "ADMIT_ATOMIC"
		return {
			id: "C5_wire_foreign_occurrence",
			passed,
			injectedOccurrence,
			pendingOccurrence,
			outcomeKind: negative.kind,
			outcomeReason,
			outcomeVerdict,
			occurrenceMismatchCounter: counters.occurrenceMismatch,
			pendingCountAfter: counters.pendingCount,
			positiveAccepted,
			positiveOccurrence: positive.kind === "decision" ? positive.occurrenceId : null,
			positiveVerdict: positive.kind === "decision" ? positive.verdict : null,
			detail: passed
				? `foreign-occurrence response rejected (${outcomeReason}); mismatch counter=${counters.occurrenceMismatch}; correctly correlated response accepted (${positiveAccepted})`
				: "foreign-occurrence response was NOT rejected as required",
		}
	} finally {
		rmSync(dir, { recursive: true, force: true })
		setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
		resetPromptWorkScopeAdmissionForTests()
	}
}

async function main(): Promise<void> {
	const oraclePath = process.argv[2]
	if (!oraclePath || !existsSync(oraclePath)) {
		console.error(`oracle rows file not found: ${oraclePath ?? "(missing)"}`)
		process.exit(2)
	}
	setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
	resetPromptWorkScopeAdmissionForTests()
	const oracleText = readFileSync(oraclePath, "utf8")
	const result = await evaluateOracle(oracleText)
	const controls = await runOracleControls(oracleText)
	const wireControl = await runWireControl()
	const counters = getPromptWorkScopeAdmissionCounters()
	const ok = result.ok && controls.every((c) => c.rejected) && wireControl.passed
	const receipt = {
		check: "pag01.compiled-oracle-correspondence",
		c1: "observed-fact correspondence (oracle key derives from the shipping kernel's normalized-fact projection)",
		oracleRowsPath: oraclePath,
		oracleRowCount: result.actualPopulation,
		oracleDeclaredCount: result.declaredCount,
		rosterSize: ROSTER.length,
		compared: result.compared,
		observedKeys: result.observedKeys,
		rows: result.rows,
		correspondenceMismatches: result.correspondenceMismatches,
		normalizationMismatches: result.normalizationMismatches,
		populationIssues: result.populationIssues,
		duplicateKeys: result.duplicateKeys,
		controls,
		wireControl,
		bridgeCounters: counters,
		ok,
	}
	const receiptPath = optArg("receipt")
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`)
	console.log(
		JSON.stringify(
			{
				ok,
				compared: result.compared,
				oracleRowCount: result.actualPopulation,
				correspondenceMismatches: result.correspondenceMismatches,
				normalizationMismatches: result.normalizationMismatches,
				populationIssues: result.populationIssues,
				controls,
				wireControl,
			},
			null,
			2,
		),
	)
	if (!ok) process.exit(1)
}

main().catch((err) => {
	console.error(err)
	process.exit(1)
})
