// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// MODEL-LAYER MUTATION PRODUCER (hardened classifier).
//
// A KILL requires a VERIFICATION-level rejection whose semantic diagnostic
// resolves to the DESIGNATED lemma. Parse/resolution/type errors, timeouts,
// empty output and unrelated proof failures are NEVER kills.
//
// Usage: VTK09_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk09c1.model-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK09_DAFNY_VERSION, VTK09_MODEL, VTK09_MODEL_MUTANT_IDS, VTK09_MODEL_SHA, VTK09_VERIFIED } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = "tools/formal-verification/verification/vtk09c1.model-mutants.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

interface MutantSpec {
	readonly id: string
	readonly defect: string
	readonly from: string
	readonly to: string
	readonly designated: string
}
const MUTANTS: readonly MutantSpec[] = [
	{
		id: "M01",
		defect: "lower-epoch fence removed (Accept accepts a lower epoch)",
		from: "  if r.epoch < cur.epoch then\n    false\n  else if SameIdentity(cur, r) then",
		to: "  if r.epoch < cur.epoch then\n    true\n  else if SameIdentity(cur, r) then",
		designated: "L_F02_StaleContextExcluded",
	},
	{
		id: "M02",
		defect: "parent defect restored (epoch fence nested in identity scope)",
		from: "predicate Accept(cur: Record, r: Record) {\n  if r.epoch < cur.epoch then\n    false\n  else if SameIdentity(cur, r) then\n    !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)\n  else\n    true\n}",
		to: "predicate Accept(cur: Record, r: Record) {\n  if SameIdentity(cur, r) then\n    !(r.epoch < cur.epoch) && !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)\n  else\n    true\n}",
		designated: "L_F02_StaleContextExcluded",
	},
	{
		id: "M04",
		defect: "ordering reversed (accepts strictly older stateVersion within epoch)",
		from: "  else if SameIdentity(cur, r) then\n    !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)",
		to: "  else if SameIdentity(cur, r) then\n    !(r.epoch == cur.epoch && r.stateVersion >= cur.stateVersion)",
		designated: "L_F05_OrderingWithinEpoch",
	},
	{
		id: "M05_READFENCE",
		defect: "read fence drops the session identity check",
		from: "  rec.sessionId == sid && rec.taskId == tid && rec.epoch == ep",
		to: "  rec.taskId == tid && rec.epoch == ep",
		designated: "L_F09_ReadFenceMismatch",
	},
	{
		id: "M06_INVALIDATE",
		defect: "invalidate does not clear the record (empty window removed)",
		from: "function Invalidate(s: Store): Store {\n  Store(NoRecord)\n}",
		to: "function Invalidate(s: Store): Store {\n  s\n}",
		designated: "L_F07_InvalidateEmpties",
	},
	{
		id: "M07_CONSERVE",
		defect: "rejection overwrites the store instead of conserving the record",
		from: "  case Rec(cur) => if Accept(cur, r) then Store(Rec(r)) else Store(Rec(cur))",
		to: "  case Rec(cur) => Store(Rec(r))",
		designated: "L_F08_RejectionConserves",
	},
	{
		id: "M09_OWNERSHIP_NO_BUMP",
		defect: "ownership change no longer advances the epoch (P2 premise removed)",
		from: "  case LEOwnershipChange(o) => Lifecycle(Invalidate(a.store), a.currentEpoch + 1, o)",
		to: "  case LEOwnershipChange(o) => Lifecycle(Invalidate(a.store), a.currentEpoch, o)",
		designated: "L_S01_SuccessorPublishesAndProjects",
	},
	{
		id: "M10_INVALIDATE_NOOP",
		defect: "independent invalidate no longer clears the store (S05 boundary removed)",
		from: "  case LEInvalidate => Lifecycle(Invalidate(a.store), a.currentEpoch, a.owner)",
		to: "  case LEInvalidate => Lifecycle(a.store, a.currentEpoch, a.owner)",
		designated: "L_S05_InvalidateClearsProjection",
	},
	{
		id: "M08_ACCEPTALL",
		defect: "Accept always returns true (non-vacuity / fence removed)",
		from: "  if r.epoch < cur.epoch then\n    false\n  else if SameIdentity(cur, r) then\n    !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)\n  else\n    true\n}",
		to: "  true\n}",
		designated: "L_F02_StaleContextExcluded",
	},
]

interface VerifyResult {
	readonly exitCode: number
	readonly signal: string | null
	readonly timedOut: boolean
	readonly output: string
}
function verify(path: string): VerifyResult {
	const r = spawnSync("dafny", ["verify", "--warn-contradictory-assumptions", path], { cwd: REPO, encoding: "utf8", timeout: 900_000, maxBuffer: 128 * 1024 * 1024 })
	const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim()
	const code = (r.error as { code?: string } | undefined)?.code
	return { exitCode: typeof r.status === "number" ? r.status : -1, signal: r.signal ?? null, timedOut: code === "ETIMEDOUT" || r.signal === "SIGTERM", output: out }
}
const DIAGNOSTIC = /^(.*)\((\d+),\d+\): Error: (.*)$/
const SEMANTIC = /(could not be proved|might not hold|cannot be proved|does not hold|insufficient|assertion could not|could not be established|might fail|postcondition)/i
const NONSEMANTIC = /(syntax error|parser|rbrace expected|unresolved|undeclared|duplicate|already declared|expected .* but got|cannot be applied|wrong number of arguments|type mismatch|does not exist|is not a|unknown member|not a function|name clash)/i
const DECL = /^(lemma|function|predicate|method|const|class|datatype|type)\s+([A-Za-z0-9_']+)/
function enclosing(text: string, line: number): string | null {
	const ls = text.split("\n")
	for (let i = Math.min(line, ls.length) - 1; i >= 0; i -= 1) {
		const m = DECL.exec(ls[i] ?? "")
		if (m !== null) return m[2]!
	}
	return null
}
type Verdict = "KILLED" | "SURVIVED" | "INVALID_MUTANT" | "INFRA_ERROR" | "UNEXPECTED_FAILURE"
function classify(spec: MutantSpec, mutated: string, r: VerifyResult): { verdict: Verdict; reason: string } {
	if (r.timedOut || r.signal !== null) return { verdict: "INFRA_ERROR", reason: `SIGNALLED(${String(r.signal)})` }
	if (r.exitCode === 0) return { verdict: "SURVIVED", reason: "VERIFIED_UNMUTATED" }
	if (r.output.length === 0) return { verdict: "UNEXPECTED_FAILURE", reason: `EMPTY(exit=${r.exitCode})` }
	const diags: Array<{ line: number; message: string; decl: string | null }> = []
	for (const raw of r.output.split("\n")) {
		const m = DIAGNOSTIC.exec(raw.trim())
		if (m) diags.push({ line: Number(m[2]), message: m[3]!, decl: enclosing(mutated, Number(m[2])) })
	}
	if (diags.length === 0) return { verdict: "UNEXPECTED_FAILURE", reason: `NO_DIAGNOSTIC(exit=${r.exitCode})` }
	const nonSem = diags.filter((d) => NONSEMANTIC.test(d.message) || !SEMANTIC.test(d.message))
	if (nonSem.length > 0) return { verdict: "INVALID_MUTANT", reason: `NON_SEMANTIC: ${nonSem[0]!.message.slice(0, 100)}` }
	if (r.exitCode !== 4) return { verdict: "UNEXPECTED_FAILURE", reason: `UNEXPECTED_EXIT(${r.exitCode})` }
	const des = diags.filter((d) => d.decl === spec.designated)
	if (des.length === 0) return { verdict: "UNEXPECTED_FAILURE", reason: `NO_DESIGNATED(${spec.designated}); observed ${[...new Set(diags.map((d) => d.decl ?? "?"))].join(",")}` }
	return { verdict: "KILLED", reason: `DESIGNATED(${spec.designated})@${des[0]!.line}: ${des[0]!.message.slice(0, 100)}` }
}
function baselineAccepted(r: VerifyResult): boolean {
	if (r.timedOut || r.signal !== null || r.exitCode !== 0) return false
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(r.output)
	return m !== null && m[1] === String(VTK09_VERIFIED) && m[2] === "0"
}

const outDir = (process.env.VTK09_EVIDENCE_OUT ?? "").trim()
if (outDir.length === 0) { process.stderr.write("VTK09_EVIDENCE_OUT is not set\n"); process.exit(2) }
mkdirSync(outDir, { recursive: true })
const baseline = readFileSync(join(REPO, VTK09_MODEL), "utf8")
const baselineSha = sha256(baseline)
const ver = spawnSync("dafny", ["--version"], { cwd: REPO, encoding: "utf8" })
const dafnyVer = `${ver.stdout ?? ""}${ver.stderr ?? ""}`.trim().split("\n").pop()?.trim() ?? "UNAVAILABLE"
const lines: string[] = [
	`VTK09C1_MODEL_SHA256=${baselineSha}`,
	`VTK09C1_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
	`VTK09C1_GATE=${GATE}`,
	`VTK09C1_DAFNY_VERSION=${dafnyVer}`,
]
const detail: string[] = [`MODEL=${VTK09_MODEL}`, `MODEL_SHA256=${baselineSha}`]
const failures: string[] = []
if (baselineSha !== VTK09_MODEL_SHA) failures.push(`MODEL_IDENTITY ${baselineSha} != ${VTK09_MODEL_SHA}`)
if (dafnyVer !== VTK09_DAFNY_VERSION) failures.push(`DAFNY_VERSION ${dafnyVer} != ${VTK09_DAFNY_VERSION}`)
const work = mkdtempSync(join(tmpdir(), "vtk09c1-model-mutants-"))
let baseOk = false
let restoredOk = false
const verdicts: Array<{ id: string; verdict: Verdict }> = []
try {
	const basePath = join(work, "baseline.dfy")
	writeFileSync(basePath, baseline, "utf8")
	const base = verify(basePath)
	baseOk = baselineAccepted(base)
	detail.push(`BASELINE_EXIT=${base.exitCode}`, `BASELINE_VERDICT=${baseOk ? "PASS" : "FAIL"}`)
	if (!baseOk) failures.push(`BASELINE_NOT_VERIFIED exit=${base.exitCode}`)
	for (const spec of MUTANTS) {
		if (!VTK09_MODEL_MUTANT_IDS.includes(spec.id)) { failures.push(`ROSTER ${spec.id} unregistered`); continue }
		const anchors = baseline.split(spec.from).length - 1
		if (anchors !== 1) { verdicts.push({ id: spec.id, verdict: "INVALID_MUTANT" }); detail.push(`VARIANT ${spec.id} VERDICT=INVALID_MUTANT(anchor=${anchors})`); failures.push(`${spec.id}: anchor ${anchors} != 1`); continue }
		const mutated = baseline.replace(spec.from, spec.to)
		if (sha256(mutated) === baselineSha) { verdicts.push({ id: spec.id, verdict: "INVALID_MUTANT" }); failures.push(`${spec.id}: digest unchanged`); continue }
		const dir = join(work, spec.id.toLowerCase())
		mkdirSync(dir, { recursive: true })
		const p = join(dir, "model.dfy")
		writeFileSync(p, mutated, "utf8")
		const r = verify(p)
		const c = classify(spec, mutated, r)
		verdicts.push({ id: spec.id, verdict: c.verdict })
		detail.push(`VARIANT ${spec.id} DEFECT=${spec.defect}`, `VARIANT ${spec.id} MUTANT_SHA256=${sha256(mutated)}`, `VARIANT ${spec.id} DESIGNATED=${spec.designated}`, `VARIANT ${spec.id} EXIT=${r.exitCode}`, `VARIANT ${spec.id} VERDICT=${c.verdict}`, `VARIANT ${spec.id} REASON=${c.reason}`)
		if (c.verdict !== "KILLED") failures.push(`${spec.id}: ${c.verdict} ${c.reason}`)
	}
	const missing = VTK09_MODEL_MUTANT_IDS.filter((id) => !verdicts.some((v) => v.id === id))
	if (missing.length > 0) failures.push(`ROSTER not executed: ${missing.join(",")}`)
	const rp = join(work, "restored.dfy")
	writeFileSync(rp, baseline, "utf8")
	const restored = verify(rp)
	restoredOk = baselineAccepted(restored)
	detail.push(`RESTORED_EXIT=${restored.exitCode}`, `RESTORED_VERDICT=${restoredOk ? "PASS" : "FAIL"}`)
	if (!restoredOk) failures.push(`RESTORED_BASELINE_NOT_VERIFIED exit=${restored.exitCode}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}
const subj = (a: string[]): string => {
	const r = spawnSync("git", a, { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}
lines.push(`VTK09C1_MODEL_MUTANT_IDS=${VTK09_MODEL_MUTANT_IDS.join(",")}`)
lines.push(`VTK09C1_MODEL_MUTANTS_KILLED=${verdicts.filter((v) => v.verdict === "KILLED").length}/${VTK09_MODEL_MUTANT_IDS.length}`)
lines.push(`VTK09C1_MODEL_BASELINE=${baseOk ? "PASS" : "FAIL"}`)
lines.push(`VTK09C1_MODEL_RESTORED_BASELINE=${restoredOk ? "PASS" : "FAIL"}`)
lines.push(`VTK09C1_MODEL_SUBJECT_HEAD=${subj(["rev-parse", "HEAD"])}`)
lines.push(`VTK09C1_MODEL_SUBJECT_TREE=${subj(["rev-parse", "HEAD^{tree}"])}`)
const ok = failures.length === 0
lines.push(`VTK09C1_MODEL_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=MODEL_MUTANTS: ${failures.slice(0, 6).join(" | ")}`)
writeFileSync(join(outDir, "model-mutants-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
writeFileSync(join(outDir, "model-mutants-detail.txt"), `${detail.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n${detail.join("\n")}\n`)
if (!ok) { process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`); process.exit(1) }
process.exit(0)
