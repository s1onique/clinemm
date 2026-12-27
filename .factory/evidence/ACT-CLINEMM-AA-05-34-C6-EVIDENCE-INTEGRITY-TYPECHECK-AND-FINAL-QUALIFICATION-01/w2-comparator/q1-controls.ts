// AA-05-34-C6 W2 GREEN control harness.
// Drives the CORRECTED comparator entrypoint (aa0534c6.strict-comparator.ts) via
// a subprocess against a self-consistent scratch evidence set (test-owned
// subject files + independent manifest + independent receipt + oracle copy +
// baseline envelope built from the frozen C5 envelope structure). Baseline must
// exit 0 with all controls green; each Q1 perturbation must exit NONZERO with
// its intended cause. For payload corruptions the test-owned expected envelope
// digest is updated ONLY in the corrupted copy so the digest check cannot hide
// the duplicate-property/row validators. A separate tampered-envelope control
// keeps the expected digest unchanged to prove full digest validation is active.
//
// Usage: bun q1-controls.ts <repo-root>
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const REPO = process.argv[2] ?? process.cwd()
const C5 = ".factory/evidence/ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01"
const ENVELOPE_SRC = path.join(REPO, C5, "w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json")
const ORACLE_SRC = path.join(REPO, C5, "w3-correspondence/c5-oracle-rows.txt")
const COMPARATOR = path.join(REPO, "tools/formal-verification/verification/aa0534c6.strict-comparator.ts")

const DECLARED_KEYS = [
	"D01", "D02", "D03", "D04", "D05", "D06", "D07",
	"N01", "N02", "N03", "N04", "N05a", "N05b", "N05c", "N05d", "N05e",
	"N06", "N07a", "N07b", "N08", "N09a", "N09b", "N10a", "N10b",
	"N11a", "N11b", "N11c", "N12", "N13", "N14", "N15", "N16",
	"E01", "E01_BASELINE", "E02", "E03", "E03b", "E04a", "E04b", "E05a", "E05b",
	"E05c", "E06a", "E06b", "E07", "E08", "E09",
]

const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex")

const scratch = mkdtempSync(path.join(tmpdir(), "aa0534c6-w2-"))
const c5Env = JSON.parse(readFileSync(ENVELOPE_SRC, "utf8"))
const oracleText = readFileSync(ORACLE_SRC, "utf8")

// Test-owned subject files under the scratch root.
const subjectPaths = Object.keys(c5Env.subject)
const testSubject: Record<string, string> = {}
for (const rel of subjectPaths) {
	mkdirSync(path.dirname(path.join(scratch, rel)), { recursive: true })
	const bytes = `AA0534C6 W2 test-owned subject ${rel}\n`
	writeFileSync(path.join(scratch, rel), bytes, "utf8")
	testSubject[rel] = sha(bytes)
}

// Baseline envelope = frozen C5 envelope with subject bound to the test-owned
// subject digests (so the genuine baseline is an internally consistent set).
const baselineObj = JSON.parse(JSON.stringify(c5Env))
baselineObj.subject = { ...testSubject }
const baselineText = `${JSON.stringify(baselineObj, null, 2)}\n`

const ENV_FILE = path.join(scratch, "envelope.json")
const ORACLE_FILE = path.join(scratch, "oracle.txt")
const MANIFEST_FILE = path.join(scratch, "manifest.json")
const RECEIPT_FILE = path.join(scratch, "receipt.json")
writeFileSync(ORACLE_FILE, oracleText, "utf8")

const baseManifest = {
	runId: baselineObj.runId,
	invocationId: baselineObj.invocationId,
	panel: baselineObj.panel,
	rowCount: baselineObj.rowCount,
	keys: DECLARED_KEYS,
	subject: { ...testSubject },
	envelopeDigest: sha(baselineText),
}
const baseReceipt = {
	runId: baselineObj.runId,
	invocationId: baselineObj.invocationId,
	panel: baselineObj.panel,
	success: true,
	envelopeDigest: sha(baselineText),
	subject: { ...testSubject },
}

function writeSet(envText: string, manifest: unknown, receipt: unknown): void {
	writeFileSync(ENV_FILE, envText, "utf8")
	writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2), "utf8")
	writeFileSync(RECEIPT_FILE, JSON.stringify(receipt, null, 2), "utf8")
}

type RunOut = { exit: number; baselineOk: boolean; admissionErrors: string[]; bindingErrors: string[]; allControlsOk: boolean; controlCount: number }
function runComparator(): RunOut {
	const r = Bun.spawnSync([process.execPath, COMPARATOR], {
		cwd: REPO,
		env: {
			...process.env,
			AA0534C6_ENVELOPE: ENV_FILE,
			AA0534C6_ORACLE: ORACLE_FILE,
			AA0534C6_MANIFEST: MANIFEST_FILE,
			AA0534C6_RECEIPT: RECEIPT_FILE,
			AA0534C6_REPO_ROOT: scratch,
		},
		stdout: "pipe",
		stderr: "pipe",
	})
	const out = r.stdout.toString()
	let j: any = {}
	try {
		j = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1))
	} catch {
		j = {}
	}
	const b = j.baseline ?? {}
	return {
		exit: r.exitCode ?? -1,
		baselineOk: b.ok === true,
		admissionErrors: b.admissionErrors ?? [],
		bindingErrors: b.bindingErrors ?? [],
		allControlsOk: j.allControlsOk === true,
		controlCount: j.controlCount ?? 0,
	}
}
type Case = { id: string; family: string; expect: string; envText: string; updateDigest: boolean; manifest?: unknown; receipt?: unknown }
const cases: Case[] = []
const asText = (o: unknown) => `${JSON.stringify(o, null, 2)}\n`
const cloneBase = () => JSON.parse(JSON.stringify(baselineObj))

{
	const o = cloneBase()
	o.rows.push(JSON.parse(JSON.stringify(o.rows[0])))
	cases.push({ id: "Q1a_dup_row_identical", family: "Q1a", expect: "duplicate_row_key", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	const conflict = JSON.parse(JSON.stringify(o.rows[0]))
	conflict.fields.catalogued = false
	o.rows = [conflict, ...o.rows]
	cases.push({ id: "Q1a_dup_row_conflicting_masked", family: "Q1a", expect: "duplicate_row_key", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	o.runId = "foreign-nonempty-run-2026"
	cases.push({ id: "Q1b_foreign_run_only", family: "Q1b", expect: "foreign_run_id", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	o.invocationId = "foreign-nonempty-invocation-2026"
	cases.push({ id: "Q1b_foreign_invocation_only", family: "Q1b", expect: "foreign_invocation_id", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	o.runId = "foreign-nonempty-run-2026"
	o.invocationId = "foreign-nonempty-invocation-2026"
	cases.push({ id: "Q1b_foreign_both", family: "Q1b", expect: "foreign_run_id", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	for (const k of Object.keys(o.subject)) o.subject[k] = "0".repeat(64)
	cases.push({ id: "Q1c_zero_digests", family: "Q1c", expect: "envelope_subject_digest_mismatch", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	const k = Object.keys(o.subject)[0]
	o.subject[k] = `${o.subject[k].slice(0, 63)}${o.subject[k].endsWith("0") ? "1" : "0"}`
	cases.push({ id: "Q1c_one_wrong_digest", family: "Q1c", expect: "envelope_subject_digest_mismatch", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	o.subject["apps/vscode/src/sdk/foreign-injected.ts"] = "a".repeat(64)
	cases.push({ id: "Q1c_extra_subject_key", family: "Q1c", expect: "envelope_subject_key_set_mismatch", envText: asText(o), updateDigest: true })
}
{
	const o = cloneBase()
	delete o.subject[Object.keys(o.subject)[0]]
	cases.push({ id: "Q1c_missing_subject_key", family: "Q1c", expect: "envelope_subject_key_set_mismatch", envText: asText(o), updateDigest: true })
}
{
	const t = baselineText.replace('"rowCount": 47,', '"rowCount": 47,\n  "rowCount": 47,')
	cases.push({ id: "Q1d_dup_rowcount_property", family: "Q1d", expect: "duplicate_json_property", envText: t, updateDigest: true })
}
{
	const t = baselineText.replace(
		'"catalogued": true,\n        "argv": "--version",',
		'"catalogued": true,\n        "catalogued": true,\n        "argv": "--version",',
	)
	cases.push({ id: "Q1d_dup_fields_identical", family: "Q1d", expect: "duplicate_json_property", envText: t, updateDigest: true })
}
{
	const t = baselineText.replace(
		'"catalogued": true,\n        "argv": "--version",',
		'"catalogued": false,\n        "catalogued": true,\n        "argv": "--version",',
	)
	cases.push({ id: "Q1d_dup_fields_conflicting_masked", family: "Q1d", expect: "duplicate_json_property", envText: t, updateDigest: true })
}
{
	const o = cloneBase()
	o.rows[0].fields.catalogued = false
	cases.push({ id: "TAMPERED_envelope_digest_active", family: "digest", expect: "envelope_digest_mismatch", envText: asText(o), updateDigest: false })
}
{
	const rc = JSON.parse(JSON.stringify(baseReceipt))
	rc.runId = "foreign-receipt-run-2026"
	cases.push({ id: "RECEIPT_foreign_run", family: "receipt", expect: "receipt_foreign_run_id", envText: baselineText, updateDigest: false, receipt: rc })
}
const results: Array<Record<string, unknown>> = []

writeSet(baselineText, baseManifest, baseReceipt)
const baseOut = runComparator()
results.push({
	id: "BASELINE",
	family: "baseline",
	exit: baseOut.exit,
	baselineOk: baseOut.baselineOk,
	allControlsOk: baseOut.allControlsOk,
	controlCount: baseOut.controlCount,
	admissionErrors: baseOut.admissionErrors,
	bindingErrors: baseOut.bindingErrors,
	pass: baseOut.exit === 0 && baseOut.baselineOk && baseOut.allControlsOk,
})

for (const c of cases) {
	const envText = c.envText
	const newDigest = sha(envText)
	const manifest = c.manifest ?? JSON.parse(JSON.stringify(baseManifest))
	const receipt = c.receipt ?? JSON.parse(JSON.stringify(baseReceipt))
	if (c.updateDigest) {
		;(manifest as any).envelopeDigest = newDigest
		;(receipt as any).envelopeDigest = newDigest
	}
	writeSet(envText, manifest, receipt)
	const out = runComparator()
	const all = [...out.admissionErrors, ...out.bindingErrors].join(" | ")
	const intendedFound = all.includes(c.expect)
	results.push({
		id: c.id,
		family: c.family,
		expect: c.expect,
		exit: out.exit,
		intendedFound,
		sample: (out.admissionErrors[0] ?? out.bindingErrors[0] ?? "").slice(0, 120),
		pass: out.exit !== 0 && intendedFound,
	})
}

writeSet(baselineText, baseManifest, baseReceipt)
const restoreOut = runComparator()
results.push({
	id: "BASELINE_RESTORED",
	family: "baseline",
	exit: restoreOut.exit,
	baselineOk: restoreOut.baselineOk,
	allControlsOk: restoreOut.allControlsOk,
	pass: restoreOut.exit === 0 && restoreOut.baselineOk && restoreOut.allControlsOk,
})

try {
	rmSync(scratch, { recursive: true, force: true })
} catch {
	/* narrow best-effort cleanup of ACT-owned scratch */
}

const allPass = results.every((r) => r.pass === true)
console.log(JSON.stringify({ comparator: "aa0534c6.strict-comparator.ts", allPass, results }, null, 2))
if (!allPass) process.exit(1)
