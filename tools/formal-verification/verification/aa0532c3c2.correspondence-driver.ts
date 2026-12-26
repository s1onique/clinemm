// ACT-CLINEMM-AA-05-32-C3-C2 -- W4 EXECUTABLE-CORRESPONDENCE DRIVER.
//
// 1. Runs the compiled model-derived oracle (`dafny run --target:py` on the
//    verified harness) and freezes the emitted AA0532C3C2_W4 rows.
// 2. Runs the strict comparator against the INDEPENDENTLY OBSERVED direct rows
//    (the frozen W3 witness rows) -> baseline PASS.
// 3. Executes each negative control: baseline PASS -> mutated FAIL -> unchanged
//    baseline PASS. Mutations touch only temp copies in memory/tempdir.
//
// Usage: bun aa0532c3c2.correspondence-driver.ts <directRowsPath> [sealedResultPath]
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

const HERE = dirname(new URL(import.meta.url).pathname)
const HARNESS = "aa0532c3c2.correspondence-harness.dfy"
const COMPARATOR = join(HERE, "aa0532c3c2.comparator.ts")
const MODEL_PREFIX = "AA0532C3C2_W4"
const DIRECT_PREFIX = "AA0532C3C2_W1"

const [, , directPath, outPath] = process.argv
if (!directPath) {
	console.log("AA0532C3C2_CORR|result=FAIL|reason=usage")
	process.exit(1)
}

const work = mkdtempSync(join(tmpdir(), "aa0532c3c2-corr-"))
const rows: string[] = []

// ---- 1. compiled oracle ----------------------------------------------------
const oracle = Bun.spawnSync({ cmd: ["dafny", "run", "--target:py", HARNESS], cwd: HERE })
const oracleOut = oracle.stdout.toString()
const modelRows =
	oracleOut
		.split("\n")
		.filter((l) => l.startsWith(MODEL_PREFIX + "|"))
		.join("\n") + "\n"
writeFileSync(join(work, "model-rows.txt"), modelRows)
rows.push(
	`AA0532C3C2_CORR|ORACLE|exit=${oracle.exitCode}|modelRows=${modelRows.split("\n").filter(Boolean).length}`,
)

function runComparator(model: string, direct: string, tag: string) {
	const mPath = join(work, `m-${tag}.txt`)
	const dPath = join(work, `d-${tag}.txt`)
	writeFileSync(mPath, model)
	writeFileSync(dPath, direct)
	const r = Bun.spawnSync({ cmd: [process.execPath, COMPARATOR, mPath, dPath] })
	const out = r.stdout.toString()
	const lines = out.split("\n").filter(Boolean)
	return {
		code: r.exitCode,
		resultLine: lines.find((l) => l.includes("|result=")) ?? "",
		failures: lines.filter((l) => l.includes("|failure=")),
	}
}

function lineOf(text: string, prefix: string, key: string): string {
	const l = text.split("\n").find((x) => x.startsWith(`${prefix}|${key}|`))
	if (!l) throw new Error(`missing line ${prefix}|${key}`)
	return l
}

function editField(text: string, prefix: string, key: string, field: string, value: string): string {
	const l = lineOf(text, prefix, key)
	const out = l.replace(new RegExp(`${field}=[^|]*`), `${field}=${value}`)
	return text.replace(l, out)
}

function dropLine(text: string, prefix: string, key: string): string {
	const l = lineOf(text, prefix, key)
	return text.replace(l + "\n", "").replace(l, "")
}

function appendLine(text: string, line: string): string {
	return (text.endsWith("\n") ? text : text + "\n") + line + "\n"
}

function addField(text: string, prefix: string, key: string, seg: string): string {
	const l = lineOf(text, prefix, key)
	return text.replace(l, l + "|" + seg)
}

// ---- 2. baseline -----------------------------------------------------------
const directBase = readFileSync(directPath, "utf8")
const baseline = runComparator(modelRows, directBase, "baseline")
rows.push(`AA0532C3C2_CORR|BASELINE|exit=${baseline.code}|${baseline.resultLine}`)

// ---- 3. negative controls ---------------------------------------------------
type Control = { id: string; desc: string; model?: (s: string) => string; direct?: (s: string) => string }

const controls: Control[] = [
	{
		id: "CTL01",
		desc: "shared/declared token treated as sufficient (N1 promoted to KNOWN_AVAILABLE)",
		model: (s) => editField(s, MODEL_PREFIX, "N1", "readiness", "KNOWN_AVAILABLE"),
	},
	{
		id: "CTL02",
		desc: "unknown promoted (P promoted to KNOWN_AVAILABLE)",
		model: (s) => editField(s, MODEL_PREFIX, "P", "readiness", "KNOWN_AVAILABLE"),
	},
	{
		id: "CTL03",
		desc: "completion re-stamped (direct P reason replaced by observed-available)",
		direct: (s) =>
			editField(s, DIRECT_PREFIX, "P", "reason", "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"),
	},
	{
		id: "CTL04",
		desc: "equivalent positive suppressed (R04-A KNOWN_AVAILABLE -> UNKNOWN)",
		model: (s) => editField(s, MODEL_PREFIX, "R04-A", "readiness", "UNKNOWN"),
	},
	{
		id: "CTL05",
		desc: "wrong cwd/route (N3 reason -> CONTEXT_BINDING_MISMATCH)",
		model: (s) => editField(s, MODEL_PREFIX, "N3", "reason", "CONTEXT_BINDING_MISMATCH"),
	},
	{
		id: "CTL06",
		desc: "counter-only start flip (model C started 0 -> 1)",
		model: (s) => editField(s, MODEL_PREFIX, "C", "started", "1"),
	},
	{
		id: "CTL07",
		desc: "stale owner/revision (R04-B KNOWN_UNAVAILABLE -> KNOWN_AVAILABLE)",
		model: (s) => editField(s, MODEL_PREFIX, "R04-B", "readiness", "KNOWN_AVAILABLE"),
	},
	{
		id: "CTL08",
		desc: "wrong supersession (direct R04 readinessB -> KNOWN_AVAILABLE)",
		direct: (s) => editField(s, DIRECT_PREFIX, "R04", "readinessB", "KNOWN_AVAILABLE"),
	},
	{
		id: "CTL09",
		desc: "merge/admission/write flip (model C grantsAuthority false -> true)",
		model: (s) => editField(s, MODEL_PREFIX, "C", "grantsAuthority", "true"),
	},
	{
		id: "CTL10",
		desc: "same invalid enum on BOTH sides (P readiness -> MAYBE)",
		model: (s) => editField(s, MODEL_PREFIX, "P", "readiness", "MAYBE"),
		direct: (s) => editField(s, DIRECT_PREFIX, "P", "readiness", "MAYBE"),
	},
	{
		id: "CTL11",
		desc: "malformed row appended (model)",
		model: (s) => appendLine(s, "AA0532C3C2_W4|MALFORMED|garbage"),
	},
	{
		id: "CTL12",
		desc: "duplicate row appended (model P)",
		model: (s) => appendLine(s, lineOf(s, MODEL_PREFIX, "P")),
	},
	{
		id: "CTL13",
		desc: "missing row (model N2 dropped)",
		model: (s) => dropLine(s, MODEL_PREFIX, "N2"),
	},
	{
		id: "CTL14",
		desc: "extra row (unexpected model key ZZ)",
		model: (s) => appendLine(s, "AA0532C3C2_W4|ZZ|readiness=UNKNOWN"),
	},
	{
		id: "CTL15",
		desc: "wrong type (model C grantsAuthority -> 0)",
		model: (s) => editField(s, MODEL_PREFIX, "C", "grantsAuthority", "0"),
	},
	{
		id: "CTL16",
		desc: "missing model-only row (R04-cross dropped)",
		model: (s) => dropLine(s, MODEL_PREFIX, "R04-cross"),
	},
	{
		id: "CTL17",
		desc: "inappropriate field appended to model P",
		model: (s) => addField(s, MODEL_PREFIX, "P", "bogus=1"),
	},
	{
		id: "CTL18",
		desc: "counter-only intake flip (model C acceptedDelta 0 -> 1)",
		model: (s) => editField(s, MODEL_PREFIX, "C", "acceptedDelta", "1"),
	},
]

let intendedFail = 0
for (const c of controls) {
	const m = c.model ? c.model(modelRows) : modelRows
	const d = c.direct ? c.direct(directBase) : directBase
	const mutated = (c.model !== undefined && m !== modelRows) || (c.direct !== undefined && d !== directBase)
	if (!mutated) {
		rows.push(`AA0532C3C2_CTL|${c.id}|desc=${c.desc}|status=SITE_MISSING|intendedFail=NO`)
		continue
	}
	const r = runComparator(m, d, c.id)
	const okFail = r.code === 1
	if (okFail) intendedFail += 1
	const first = r.failures[0] ?? "none"
	rows.push(
		`AA0532C3C2_CTL|${c.id}|desc=${c.desc}|exit=${r.code}|intendedFail=${okFail ? "YES" : "NO"}|first=${first}`,
	)
}

// ---- 4. restore: unchanged baseline PASS again ------------------------------
const restored = runComparator(modelRows, directBase, "restore")
rows.push(`AA0532C3C2_CORR|RESTORE|exit=${restored.code}|${restored.resultLine}`)
rows.push(
	`AA0532C3C2_CORR|SUMMARY|baselineExit=${baseline.code}|controls=${controls.length}|intendedFailures=${intendedFail}|restoreExit=${restored.code}|verdict=${
		baseline.code === 0 && restored.code === 0 && intendedFail === controls.length ? "PASS" : "FAIL"
	}`,
)

const sealed = rows.join("\n") + "\n"
if (outPath) writeFileSync(outPath, sealed)
process.stdout.write(sealed)
process.exit(
	baseline.code === 0 && restored.code === 0 && intendedFail === controls.length ? 0 : 1,
)

