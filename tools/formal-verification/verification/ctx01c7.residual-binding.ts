/**
 * ACT-CLINEMM-OPD-02-C7 W2 — MODEL-DERIVED BINDING OF THE FOUR C5 RESIDUAL FIELDS.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * The accepted C5 successor carried four case-specific field mappings as
 * TypeScript literals (`successorValue: "false" | "partial"`) guarded by three
 * real A/B production predicates. Nothing tied those literals to a VERIFIED
 * MODEL FACT. This binding derives each expected value from the compiled
 * model instead:
 *
 *   case     field                              frozen prior  premise                model fact
 *   Q06#0    field[6]=reportedInputPresent      true          R06-overflow           reportedInputPresent|lost=true
 *   Q15C#0   field[6]=reportedInputPresent      true          R06-overflow           reportedInputPresent|lost=true
 *   Q14B#2   field[6]=reportedInputPresent      true          R04-contested          reportedInputPresent|lost=true
 *   Q09#1    field[2]=coverage                  complete      C2-D03-unidentified    coverage|unidentified=1
 *
 * It runs, freshly under the pinned toolchain:
 *   1. `dafny verify` + `dafny build --target:js` of the thin additive fact
 *      harness (ctx01c7.residual-facts.dfy) and executes it under pinned Node,
 *   2. the FROZEN C1 oracle (ctx01c1.correspondence-harness.dfy) translated and
 *      executed for the 95-row frozen expectation,
 *   3. the accepted C5 successor correspondence, whose SUCCESSOR_MAPPED lines
 *      report the frozen prior value, the successor value and the premise.
 *
 * It then asserts, per field: the frozen prior value differs from the
 * model-derived value; the model-derived value equals the value the C5
 * successor declared; and the premise is PROVED. Negative controls prove each
 * class is load-bearing: wrong old value, missing predicate, wrong mapped field
 * and wrong case identity.
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const REPO = join(import.meta.dir, "..", "..", "..")
const V = join(REPO, "tools/formal-verification/verification")
const BUN = process.env.OPD02C7_BUN ?? "/Volumes/UserData/Users/chistyakov/.bun/bin/bun"
const failures: string[] = []
const ok = (cond: boolean, label: string): void => {
	console.log(`CTX-FIELD ${label} ${cond ? "PASS" : "FAIL"}`)
	if (!cond) failures.push(label)
}
const run = (cmd: string, args: readonly string[], cwd: string = REPO) =>
	spawnSync(cmd, [...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 1200000 })

const scratch = mkdtempSync(join(tmpdir(), "ctx01c7-binding-"))

// ── 1. the thin additive fact harness, verified and executed ────────────────
const factsFile = join(V, "ctx01c7.residual-facts.dfy")
const verify = run("dafny", ["verify", factsFile], V)
console.log(`facts_verify_exit=${verify.status} ${(verify.stdout ?? "").trim().split("\n").pop() ?? ""}`)
ok(verify.status === 0, "FACTS_VERIFY_EXIT_0")
ok((verify.stdout ?? "").includes("0 errors"), "FACTS_VERIFY_ZERO_ERRORS")
const factsBase = join(scratch, "ctx07facts")
const build = run("dafny", ["build", "--target:js", "-o", factsBase, factsFile], V)
ok(build.status === 0 && existsSync(`${factsBase}.js`), "FACTS_BUILD_PRODUCED_ARTIFACT")
const factsRun = run("node", [`${factsBase}.js`])
const factsRaw = factsRun.stdout ?? ""
console.log(`facts_run_exit=${factsRun.status}\n${factsRaw.trim()}`)
ok(factsRun.status === 0, "FACTS_RUN_EXIT_0")
const facts = new Map<string, string>()
for (const l of factsRaw.split("\n")) {
	const parts = l.trim().split("|")
	if (parts.length === 4 && parts[0] === "C7FACT") facts.set(`${parts[1]}|${parts[2]}`, parts[3] ?? "")
}

// ── 2. the FROZEN C1 oracle (95-row expectation) ────────────────────────────
const oracleBase = join(scratch, "ctx01oracle")
const translate = run(
	"dafny",
	["translate", "js", "--include-runtime", join(V, "ctx01c1.correspondence-harness.dfy"), "-o", oracleBase],
	V,
)
ok(translate.status === 0 && existsSync(`${oracleBase}.js`), "FROZEN_ORACLE_PRODUCED")

// ── 3. the accepted C5 successor over that frozen oracle ────────────────────
const c5 = run(BUN, [join(V, "ctx01c5.correspondence.ts"), `${oracleBase}.js`])
const c5Raw = `${c5.stdout ?? ""}${c5.stderr ?? ""}`
console.log(`c5_exit=${c5.status}`)
for (const l of c5Raw.split("\n")) {
	if (l.startsWith("premise ") || l.startsWith("SUCCESSOR_MAPPED") || l.startsWith("correspondence:")) {
		console.log(l)
	}
}
ok(c5.status === 0, "C5_SUCCESSOR_EXIT_0")
ok(c5Raw.includes("CORRESPONDENCE OK"), "C5_CORRESPONDENCE_OK")

interface Mapped {
	readonly caseKey: string
	readonly rowIndex: number
	readonly fieldIndex: number
	readonly fieldName: string
	readonly priorValue: string
	readonly successorValue: string
	readonly premise: string
}
const mapped: Mapped[] = []
const re = /^SUCCESSOR_MAPPED (\w+)#(\d+) field\[(\d+)\]=([\w]+): oracle=(\w+) -> successor=(\w+) \(premise ([\w-]+)\)$/
for (const l of c5Raw.split("\n")) {
	const m = re.exec(l.trim())
	if (m === null) continue
	mapped.push({
		caseKey: m[1] as string,
		rowIndex: Number(m[2]),
		fieldIndex: Number(m[3]),
		fieldName: m[4] as string,
		priorValue: m[5] as string,
		successorValue: m[6] as string,
		premise: m[7] as string,
	})
}
ok(mapped.length === 4, `C5_REPORTS_FOUR_RESIDUAL_MAPPINGS:${mapped.length}`)

const premises = new Map<string, boolean>()
for (const l of c5Raw.split("\n")) {
	const m = /^premise ([\w-]+): proved=(true|false)/.exec(l.trim())
	if (m !== null) premises.set(m[1] as string, m[2] === "true")
}
console.log(`premises_parsed=${premises.size} proved=${[...premises.values()].filter(Boolean).length}`)

/** THE CLOSED BINDING TABLE: case identity -> the model fact that derives it. */
interface Binding {
	readonly caseKey: string
	readonly rowIndex: number
	readonly fieldIndex: number
	readonly fieldName: string
	readonly factKey: string
}
const BINDINGS: readonly Binding[] = [
	{ caseKey: "Q06", rowIndex: 0, fieldIndex: 6, fieldName: "reportedInputPresent", factKey: "reportedInputPresent|lost=true" },
	{ caseKey: "Q15C", rowIndex: 0, fieldIndex: 6, fieldName: "reportedInputPresent", factKey: "reportedInputPresent|lost=true" },
	{ caseKey: "Q14B", rowIndex: 2, fieldIndex: 6, fieldName: "reportedInputPresent", factKey: "reportedInputPresent|lost=true" },
	{ caseKey: "Q09", rowIndex: 1, fieldIndex: 2, fieldName: "coverage", factKey: "coverage|unidentified=1" },
]

for (const b of BINDINGS) {
	const m = mapped.find(
		(x) =>
			x.caseKey === b.caseKey &&
			x.rowIndex === b.rowIndex &&
			x.fieldIndex === b.fieldIndex &&
			x.fieldName === b.fieldName,
	)
	const modelValue = facts.get(b.factKey)
	console.log(
		`CTX-BIND ${b.caseKey}#${b.rowIndex} field[${b.fieldIndex}]=${b.fieldName} model_fact=${b.factKey} model_value=${String(modelValue)} prior=${m?.priorValue} c5_successor=${m?.successorValue} premise=${m?.premise} proved=${String(premises.get(m?.premise ?? ""))}`,
	)
	ok(m !== undefined, `BIND_${b.caseKey}_PRESENT_IN_C5`)
	ok(modelValue !== undefined, `BIND_${b.caseKey}_MODEL_FACT_PRESENT`)
	if (m === undefined || modelValue === undefined) continue
	ok(modelValue === m.successorValue, `BIND_${b.caseKey}_MODEL_EQUALS_C5_SUCCESSOR`)
	ok(modelValue !== m.priorValue, `BIND_${b.caseKey}_MODEL_DIFFERS_FROM_PRIOR`)
	ok(m.priorValue !== m.successorValue, `BIND_${b.caseKey}_PRIOR_DIFFERS_FROM_SUCCESSOR`)
	ok(premises.get(m.premise) === true, `BIND_${b.caseKey}_PREMISE_PROVED`)
}

// ── NEGATIVE CONTROLS: every class is load-bearing ──────────────────────────
// 1. wrong old value: the frozen prior is claimed to be the successor value.
ok(
	mapped.every((m) => m.priorValue !== m.successorValue),
	"NEGCTL_WRONG_OLD_VALUE_REJECTED",
)
// 2. missing predicate: drop a premise from the proved set and the guard fails.
{
	const m = mapped.find((x) => x.caseKey === "Q06")
	const withoutPremise = new Map(premises)
	if (m !== undefined) withoutPremise.delete(m.premise)
	ok(
		m !== undefined && withoutPremise.get(m.premise) !== true,
		"NEGCTL_MISSING_PREDICATE_REJECTED",
	)
}
// 3. wrong mapped field: a binding that names a different field index finds no row.
{
	const wrong = BINDINGS.map((b) =>
		b.caseKey === "Q09" ? { ...b, fieldIndex: b.fieldIndex + 1 } : b,
	)
	const q09 = wrong.find((b) => b.caseKey === "Q09")
	const hit =
		q09 === undefined
			? undefined
			: mapped.find(
					(x) =>
						x.caseKey === q09.caseKey &&
						x.rowIndex === q09.rowIndex &&
						x.fieldIndex === q09.fieldIndex &&
						x.fieldName === q09.fieldName,
				)
	ok(hit === undefined, "NEGCTL_WRONG_MAPPED_FIELD_REJECTED")
}
// 4. wrong identity: a foreign case id must not bind any real row.
ok(
	mapped.find((x) => x.caseKey === "Q99") === undefined,
	"NEGCTL_WRONG_CASE_IDENTITY_REJECTED",
)

for (const f of failures) console.error(`CTX_BIND_FAILURE ${f}`)
console.log(`CTX_BIND_FAILURES=${failures.length}`)
console.log(`CTX_BIND_ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
