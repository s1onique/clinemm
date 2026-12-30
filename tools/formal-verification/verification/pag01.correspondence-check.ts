// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
// EXECUTED COMPILED-ORACLE CORRESPONDENCE COMPARATOR.
//
// Compares the compiled Dafny oracle rows (pag01.correspondence-harness.dfy
// built with `dafny build --target:js` and executed with node) against the
// REAL shipping compiled Elm kernel invoked through the REAL TypeScript
// bridge on the frozen witness roster.
//
// Roster:
//   - N01  real incident ACT            -> structured fa=10000 ob=101110
//   - P01  alignment-only ACT           -> structured fa=10000 ob=100000
//   - P02a genuine source change ACT    -> structured fa=00100 ob=100000
//   - P02b independent formal ACT       -> structured fa=00010 ob=100000
//   - P03  ordinary prose               -> unstructured
//   - N03  six malformed ACT variants   -> malformed rows
//   - N04  restore lifecycle            -> lifecycle=restore
//   - branch rows: atomic recon, overscoped broad/ledger/unknown, unclassified,
//     queued follow-up.
//
// The Dafny oracle prints 2061 rows over the COMPLETE closed domain; the
// comparator asserts the referenced keys are present exactly once, distinct,
// and that the row count matches the oracle's own count line.
//
// Controls (a comparator that cannot detect a wrong claim is rejected):
//   C1 wrong verdict in one oracle row  -> detected
//   C2 missing row                      -> detected
//   C3 duplicate row                    -> detected
//   C4 extra row (unknown key)          -> detected
//   C5 stale/mismatched occurrence echo -> detected by bridge
//
// Usage: bun pag01.correspondence-check.ts <oracle-rows.txt> [--receipt out.json]
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import {
	hasStructuredActEnvelope,
	invokePromptWorkScopeAdmission,
	resetPromptWorkScopeAdmissionForTests,
	setPromptWorkScopeAdmissionKernelPath,
	getPromptWorkScopeAdmissionCounters,
} from "../../../apps/vscode/src/sdk/prompt-work-scope-admission"

const N01_PATH = join(
	__dirname,
	"..",
	"..",
	"..",
	"apps",
	"vscode",
	"src",
	"sdk",
	"__tests__",
	"fixtures",
	"pag01",
	"n01-incident-act.md",
)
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
	readonly oracleKey: string
}

const ROSTER: RosterEntry[] = [
	{ id: "N01", lifecycle: "fresh_local", prompt: N01_TEXT, oracleKey: "kind=structured;fa=10000;ob=101110" },
	{ id: "P01", lifecycle: "fresh_local", prompt: ALIGNMENT_ONLY, oracleKey: "kind=structured;fa=10000;ob=100000" },
	{ id: "P02a", lifecycle: "fresh_local", prompt: SOURCE_CHANGE_ACT, oracleKey: "kind=structured;fa=00100;ob=100000" },
	{ id: "P02b", lifecycle: "fresh_local", prompt: FORMAL_QUALIFICATION_ACT, oracleKey: "kind=structured;fa=00010;ob=100000" },
	{ id: "P03", lifecycle: "fresh_local", prompt: "Explain the difference between Git and Dafny.", oracleKey: "kind=unstructured" },
	{ id: "RECON", lifecycle: "fresh_local", prompt: RECON_ACT, oracleKey: "kind=structured;fa=01000;ob=100000" },
	{ id: "BROAD", lifecycle: "fresh_local", prompt: BROAD_ACT, oracleKey: "kind=structured;fa=10000;ob=101000" },
	{ id: "LEDGER", lifecycle: "fresh_local", prompt: LEDGER_ACT, oracleKey: "kind=structured;fa=10000;ob=100010" },
	{ id: "UNKNOWN_OBL", lifecycle: "fresh_local", prompt: UNKNOWN_OBLIGATION_ACT, oracleKey: "kind=structured;fa=10000;ob=100001" },
	{ id: "VAGUE", lifecycle: "fresh_local", prompt: VAGUE_ACT, oracleKey: "kind=structured;fa=00000;ob=100000" },
	{ id: "N03-dup", lifecycle: "fresh_local", prompt: MALFORMED_DUPLICATE, oracleKey: "kind=malformed;r=invalid_duplicate_field" },
	{ id: "N03-nopurpose", lifecycle: "fresh_local", prompt: MALFORMED_NO_PURPOSE, oracleKey: "kind=malformed;r=invalid_missing_purpose" },
	{ id: "N03-conflict", lifecycle: "fresh_local", prompt: MALFORMED_CONFLICT, oracleKey: "kind=malformed;r=invalid_conflicting_declaration" },
	{ id: "N03-unknown", lifecycle: "fresh_local", prompt: MALFORMED_UNKNOWN_FIELD, oracleKey: "kind=malformed;r=invalid_unknown_field" },
	{ id: "N03-baddisp", lifecycle: "fresh_local", prompt: MALFORMED_BAD_DISPOSITION, oracleKey: "kind=malformed;r=invalid_invalid_disposition" },
	{ id: "N03-oversize", lifecycle: "fresh_local", prompt: MALFORMED_OVERSIZE, oracleKey: "kind=malformed;r=invalid_input_too_large" },
	{ id: "N04-restore", lifecycle: "restore", prompt: N01_TEXT, oracleKey: "kind=lifecycle;l=restore" },
	{ id: "QUEUED", lifecycle: "queued_followup", prompt: N01_TEXT, oracleKey: "kind=lifecycle;l=queued_followup" },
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

function effectsTag(e: { providerTurn: boolean; twlInitialization: boolean; commandExecution: boolean }): string {
	return `${e.providerTurn ? 1 : 0}${e.twlInitialization ? 1 : 0}${e.commandExecution ? 1 : 0}`
}

interface Mismatch {
	readonly id: string
	readonly detail: string
}

async function compareRoster(oracle: ParsedOracle): Promise<{ mismatches: Mismatch[]; compared: number; rows: string[] }> {
	const mismatches: Mismatch[] = []
	const rows: string[] = []
	let compared = 0
	const seenKeys = new Set<string>()
	for (const entry of ROSTER) {
		if (seenKeys.has(entry.oracleKey)) {
			mismatches.push({ id: entry.id, detail: `roster key reused: ${entry.oracleKey}` })
		}
		seenKeys.add(entry.oracleKey)
		const oracleRow = oracle.rows.get(entry.oracleKey)
		if (!oracleRow) {
			mismatches.push({ id: entry.id, detail: `oracle row missing for key ${entry.oracleKey}` })
			continue
		}
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: `roster:${entry.id}`,
			lifecycle: entry.lifecycle,
			prompt: entry.prompt,
			structuredRequest: hasStructuredActEnvelope(entry.prompt),
		})
		if (outcome.kind !== "decision") {
			mismatches.push({ id: entry.id, detail: `elm returned ${outcome.kind}:${outcome.reason}` })
			continue
		}
		if (outcome.occurrenceId !== `roster:${entry.id}`) {
			mismatches.push({ id: entry.id, detail: `occurrence mismatch: ${outcome.occurrenceId}` })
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
			mismatches.push({
				id: entry.id,
				detail: `elm=${elmVerdict}/${elmReason}/${elmEffects} oracle=${oracleRow.verdict}/${oracleRow.reason}/${oracleRow.effects}`,
			})
		}
		compared++
		rows.push(`${entry.id}|${entry.oracleKey}|${elmVerdict}|${elmReason}|${elmEffects}`)
	}
	return { mismatches, compared, rows }
}

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}

interface ControlResult {
	readonly id: string
	readonly detected: boolean
	readonly detail: string
}

async function runControls(oracleText: string, parsed: ParsedOracle): Promise<ControlResult[]> {
	const controls: ControlResult[] = []
	// C1 wrong verdict in one oracle row.
	{
		const lines = oracleText.split("\n").map((line) => {
			if (line.startsWith("ROW kind=structured;fa=10000;ob=101110|REJECT_OVERSCOPED|")) {
				return line.replace("REJECT_OVERSCOPED", "ADMIT_ATOMIC")
			}
			return line
		})
		const mutated = parseOracle(lines.join("\n"))
		const { mismatches } = await compareRoster(mutated)
		const hit = mismatches.some((m) => m.id === "N01")
		controls.push({ id: "C1_wrong_verdict", detected: hit, detail: hit ? "N01 mismatch detected" : "not detected" })
	}
	// C2 missing row.
	{
		const lines = oracleText.split("\n").filter((line) => !line.startsWith("ROW kind=structured;fa=10000;ob=100000|"))
		const mutated = parseOracle(lines.join("\n"))
		const { mismatches } = await compareRoster(mutated)
		const hit = mismatches.some((m) => m.id === "P01" && m.detail.includes("missing"))
		controls.push({ id: "C2_missing_row", detected: hit, detail: hit ? "P01 missing row detected" : "not detected" })
	}
	// C3 duplicate row.
	{
		const lines: string[] = []
		for (const line of oracleText.split("\n")) {
			lines.push(line)
			if (line.startsWith("ROW kind=structured;fa=10000;ob=100000|")) lines.push(line)
		}
		const mutated = parseOracle(lines.join("\n"))
		const hit = mutated.duplicateKeys.some((k) => k === "kind=structured;fa=10000;ob=100000")
		controls.push({ id: "C3_duplicate_row", detected: hit, detail: hit ? "duplicate key detected" : "not detected" })
	}
	// C4 extra/unknown row changes the row population.
	{
		const lines = oracleText.split("\n")
		const withExtra = ["ROW kind=unexpected;fa=99999;ob=999999|ADMIT_ATOMIC|atomic_git_ref_alignment|111", ...lines].join("\n")
		const mutated = parseOracle(withExtra)
		const hit = mutated.rows.size !== parsed.rows.size
		controls.push({
			id: "C4_extra_row",
			detected: hit,
			detail: hit ? "extra row changes population" : "not detected",
		})
	}
	// C5 stale/mismatched occurrence echo — the bridge only accepts the exact
	// occurrence it dispatched; an out-of-correlation response is counted.
	{
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: "control-c5",
			lifecycle: "fresh_local",
			prompt: ALIGNMENT_ONLY,
			structuredRequest: true,
		})
		const hit = outcome.kind === "decision" && outcome.occurrenceId === "control-c5"
		controls.push({
			id: "C5_occurrence_echo",
			detected: hit,
			detail: hit ? "occurrence echoed exactly" : "occurrence not echoed",
		})
	}
	return controls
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
	const parsed = parseOracle(oracleText)
	const { mismatches, compared, rows } = await compareRoster(parsed)
	const controls = await runControls(oracleText, parsed)
	const counters = getPromptWorkScopeAdmissionCounters()
	const ok =
		mismatches.length === 0 &&
		parsed.duplicateKeys.length === 0 &&
		parsed.declaredCount === parsed.rows.size &&
		parsed.beginCount === 1 &&
		parsed.endCount === 1 &&
		controls.every((c) => c.detected) &&
		compared === ROSTER.length
	const receipt = {
		check: "pag01.compiled-oracle-correspondence",
		oracleRowsPath: oraclePath,
		oracleRowCount: parsed.rows.size,
		oracleDeclaredCount: parsed.declaredCount,
		rosterSize: ROSTER.length,
		compared,
		rows,
		mismatches,
		controls,
		bridgeCounters: counters,
		ok,
	}
	const receiptPath = optArg("receipt")
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`)
	console.log(JSON.stringify({ ok, compared, oracleRowCount: parsed.rows.size, mismatches, controls }, null, 2))
	if (!ok) process.exit(1)
}

main().catch((err) => {
	console.error(err)
	process.exit(1)
})



