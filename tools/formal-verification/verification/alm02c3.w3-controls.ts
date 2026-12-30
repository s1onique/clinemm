/**
 * ACT-CLINEMM-ALM-02-C3 (W3) — additional STRUCTURAL controls for the C3 strict
 * comparator (exact keys/types/enums/ranges, roster exactness, no missing-field
 * as zero). Each control must be rejected by its intended cause.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { compareC3, guards } from "./alm02c3.strict-comparator"

const ROOT = process.cwd()
const ROWS = join(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01/w2/rows-c3-w2.jsonl",
)
const raws = readFileSync(ROWS, "utf-8")
	.split("\n")
	.filter((l) => l.trim().length > 0)
const declaredRoster = raws.map((r) => String((JSON.parse(r) as { key: string }).key))

function mutate(key: string, over: Record<string, unknown>): string[] {
	return raws.map((r) => {
		const o = JSON.parse(r) as Record<string, unknown>
		return o.key === key ? JSON.stringify({ ...o, ...over }) : r
	})
}

const controls: Array<{ id: string; run: () => { ok: boolean; cause?: string }; expected: string }> = [
	{
		id: "C_ENUM_decision_kind",
		run: () => compareC3({ raws: mutate("C3-AP1.approve", { decisionKind: "maybe" }), declaredRoster }, guards()),
		expected: "bad_enum:decisionKind:C3-AP1.approve",
	},
	{
		id: "C_FRACTION_cards",
		run: () => compareC3({ raws: mutate("C3-AP1.approve", { cards: 0.5 }), declaredRoster }, guards()),
		expected: "fraction:cards:C3-AP1.approve",
	},
	{
		id: "C_TYPE_delivered_string",
		run: () => compareC3({ raws: mutate("C3-AP1.approve", { deliveredMarker: "true" }), declaredRoster }, guards()),
		expected: "wrong_type:delivered:C3-AP1.approve",
	},
	{
		id: "C_DUPLICATE_ROW",
		run: () => compareC3({ raws: [...raws, raws[0] ?? ""] , declaredRoster }, guards()),
		expected: "duplicate_row:C3-AP1.approve",
	},
	{
		id: "C_MISSING_FIELD_no_default_zero",
		run: () =>
			compareC3(
				{
					raws: raws.map((r) => {
						const o = JSON.parse(r) as Record<string, unknown>
						if (o.key !== "C3-AP1.approve") return r
						delete o.explicitApprovals
						return JSON.stringify(o)
					}),
					declaredRoster,
				},
				guards(),
			),
		expected: "missing_field:explicitApprovals:C3-AP1.approve",
	},
	{
		id: "C_EXTRA_ROW",
		run: () =>
			compareC3(
				{
					raws: [...raws, JSON.stringify({ ...(JSON.parse(raws[0] ?? "{}") as object), key: "ZZZ.extra" })],
					declaredRoster,
				},
				guards(),
			),
		expected: "extra_row:ZZZ.extra",
	},
	{
		id: "C_MISSING_ROW",
		run: () => compareC3({ raws: raws.slice(1), declaredRoster }, guards()),
		expected: `missing_row:${declaredRoster[0]}`,
	},
]

let failures = 0
const out: Array<Record<string, unknown>> = []
for (const c of controls) {
	const res = c.run() as { ok: boolean; cause?: string }
	const rejected = res.ok === false && res.cause === c.expected
	if (!rejected) failures++
	out.push({ id: c.id, rejected, cause: res.ok ? "ACCEPTED(bug)" : res.cause, expected: c.expected })
}
console.log(JSON.stringify({ controls: out, failures }, null, 2))
if (failures > 0) {
	console.error(`CONTROL FAILURES: ${failures}`)
	process.exit(1)
}
console.log("C3 STRUCTURAL CONTROLS: all rejected by intended cause")
