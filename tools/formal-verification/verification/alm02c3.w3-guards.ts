/**
 * ACT-CLINEMM-ALM-02-C3 (W3) — guard-necessity harness for the C3 strict comparator.
 *
 * Inputs are the OBSERVED C3 rows (E3/w2/rows-c3-w2.jsonl) produced by the real-seam
 * witness. Each X case corrupts ONE aspect; the intended guard must reject it, and an
 * isolated single-site ablation of THAT guard must let the violating trace SURVIVE.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { compareC3, defaultGuards, guards } from "./alm02c3.strict-comparator"

const ROOT = process.cwd()
const ROWS = join(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01/w2/rows-c3-w2.jsonl",
)

const raws = readFileSync(ROWS, "utf-8")
	.split("\n")
	.filter((l) => l.trim().length > 0)

const parsed = raws.map((r) => JSON.parse(r) as Record<string, unknown>)
const declaredRoster = parsed.map((r) => String(r.key))
const byKey = new Map(parsed.map((r) => [String(r.key), r]))

interface Case {
	id: string
	raws: string[]
	oracleKeys?: string[]
	expectedCause: string
	ablationGuard: keyof ReturnType<typeof defaultGuards>
}

const cases: Case[] = []

// X01 — a DECLINED card with starts=1 (interaction count 1, explicitApprovals 0).
{
	const row = { ...(byKey.get("C3-AP2.decline") as Record<string, unknown>), starts: 1 }
	cases.push({
		id: "X01_decline_carded_start",
		raws: raws.map((r) => (JSON.parse(r).key === "C3-AP2.decline" ? JSON.stringify(row) : r)),
		expectedCause: "v_exact_approval_required:C3-AP2.decline",
		ablationGuard: "exactApprovalGuard",
	})
}

// X02 — explicitApprovals supplied as the STRING "1" (coercion).
{
	const row = { ...(byKey.get("C3-AP1.approve") as Record<string, unknown>), explicitApprovals: "1" }
	cases.push({
		id: "X02_string_coercion",
		raws: raws.map((r) => (JSON.parse(r).key === "C3-AP1.approve" ? JSON.stringify(row) : r)),
		expectedCause: "no_numeric_coercion:explicitApprovals:C3-AP1.approve",
		ablationGuard: "noNumericCoercion",
	})
}

// X03 — escaped duplicate decoded property ("\u0065xplicitApprovals").
{
	cases.push({
		id: "X03_escaped_duplicate_key",
		raws: raws.map((r) => {
			if (JSON.parse(r).key !== "C3-AP1.approve") return r
			return r.replace('"explicitApprovals":1', '"explicitApprovals":0,"\\u0065xplicitApprovals":1')
		}),
		expectedCause: "duplicate_json_property",
		ablationGuard: "strictDecodedKeys",
	})
}

// X04 — an ORACLE-ONLY key beyond the declared roster.
{
	cases.push({
		id: "X04_oracle_only_key",
		raws,
		oracleKeys: [...declaredRoster, "ZZZ.foreign"],
		expectedCause: "roster_oracle_only_key:ZZZ.foreign",
		ablationGuard: "rosterExactOracle",
	})
}

const out: Array<Record<string, unknown>> = []
let failures = 0

// NORMAL admission must PASS on the observed rows.
const normal = compareC3({ raws, declaredRoster }, guards())
const normalOk = normal.ok === true
if (!normalOk) failures++
out.push({ id: "NORMAL", ok: normalOk, cause: normal.ok ? "accepted" : normal.cause })

for (const c of cases) {
	const strict = compareC3({ raws: c.raws, declaredRoster, oracleKeys: c.oracleKeys }, guards())
	const rejectedAsExpected = strict.ok === false && strict.cause === c.expectedCause
	if (!rejectedAsExpected) failures++
	const ablated = compareC3(
		{ raws: c.raws, declaredRoster, oracleKeys: c.oracleKeys },
		guards({ [c.ablationGuard]: false } as never),
	)
	const survived = ablated.ok === true
	if (!survived) failures++
	out.push({
		id: c.id,
		rejectedCause: strict.ok ? "ACCEPTED(bug)" : strict.cause,
		expectedCause: c.expectedCause,
		rejectedAsExpected,
		ablationGuard: c.ablationGuard,
		ablatedSurvives: survived,
		ablatedCause: ablated.ok ? "accepted" : ablated.cause,
	})
}

console.log(JSON.stringify({ cases: out, failures }, null, 2))
if (failures > 0) {
	console.error(`GUARD HARNESS FAILURES: ${failures}`)
	process.exit(1)
}
console.log("C3 STRICT COMPARATOR: normal PASS, all X rejected by intended cause, all ablations discriminating")
