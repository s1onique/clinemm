// ACT-CLINEMM-VTK-08-C6 W3 — DETERMINISTIC MODEL-LAYER MUTATION CAMPAIGN.
//
// Each variant below is MECHANICALLY derived from the baseline C5 model by ONE
// minimal textual edit, written into an ISOLATED scratch directory (never into the
// tracked tree), verified with the SAME `dafny verify` invocation the qualification
// uses, and reported with its real exit code and diagnostics. A variant the verifier
// still proves is a SURVIVOR and fails the run. The restored baseline is re-verified.
//
// NOTE: this runner covers the MODEL layer only. The production-mapping layer is a
// SEPARATE campaign and must not be claimed from this receipt.
// Usage: bun tools/formal-verification/verification/vtk08c6.model-mutants.ts
//        (optional) VTK08C6_MUTANTS_OUT=<path> writes the receipt lines to a file
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dir, "../../..")
const MODEL = join(ROOT, "tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy")
const VERIFY_ARGS = ["verify", "--warn-contradictory-assumptions", "--warn-redundant-assumptions"]

interface MutantSpec {
	readonly id: string
	readonly defect: string
	readonly from: string
	readonly to: string
}

const MUTANTS: readonly MutantSpec[] = [
	{
		id: "M01",
		defect: "TwlGate drops the upstream mandatory veto (B_TWL conjunct removed)",
		from: "function TwlGate(s: Runtime): Gate {\n  if B_TWL(s.ledger) != {} then TwlHold\n  else if HeldObs(s) then TwlHold\n  else TwlRelease\n}",
		to: "function TwlGate(s: Runtime): Gate {\n  if HeldObs(s) then TwlHold\n  else TwlRelease\n}",
	},
	{
		id: "M02",
		defect: "Qualifying accepts a record that does not match the policy (RecordValidFor dropped)",
		from: "set o | o in l.mandatory && o in l.records && RecordValidFor(l.records[o], l.policy)",
		to: "set o | o in l.mandatory && o in l.records",
	},
	{
		id: "M03",
		defect: "HeldObs drops the unconsumed-observation conjunct (receipt/delivery treated as settlement)",
		from: "function HeldObs(s: Runtime): bool {\n  UnconsumedCount(s) > 0 || s.obsUnavailable\n}",
		to: "function HeldObs(s: Runtime): bool {\n  s.obsUnavailable\n}",
	},
	{
		id: "M04a",
		defect: "B_TWL clears the whole remaining mandatory blocker (incorrect blocker composition)",
		from: "function B_TWL(l: Ledger): set<string> {\n  l.mandatory - Qualifying(l)\n}",
		to: "function B_TWL(l: Ledger): set<string> {\n  {}\n}",
	},
	{
		id: "M04b",
		defect: "LedgerFrozen always false (freeze conservation omitted)",
		from: "function LedgerFrozen(l: Ledger): bool { l.terminal }",
		to: "function LedgerFrozen(l: Ledger): bool { false }",
	},
	{
		id: "M05",
		defect: "Decide denies every success (no reachable positive commit)",
		from: "  else if !Correlated(s, h) then Hold(InvalidCandidate)\n  else Admit",
		to: "  else if !Correlated(s, h) then Hold(InvalidCandidate)\n  else Hold(OwnerStillRunning)",
	},
	{
		id: "M06",
		defect: "Correlated drops candidate validity and epoch (continuation alone authorizes)",
		from: "  h.envelopeEpoch == s.candidateEpoch &&\n  s.candidate != {} &&\n  s.candidateValid &&\n",
		to: "  s.candidate != {} &&\n",
	},
	{
		id: "M07",
		defect: "OutstandingAutonomousWork always false (each autonomy guard dropped)",
		from: "function OutstandingAutonomousWork(s: Runtime): bool {\n  s.pendingPromptAuthorityUnknown || s.pendingPromptsKnown > 0 ||\n  s.activeNotifyCount > 0 || s.perJobOutstandingNotifyWork\n}",
		to: "function OutstandingAutonomousWork(s: Runtime): bool {\n  false\n}",
	},
	{
		id: "M08",
		defect: "Correlated drops the session envelope identity (mismatched session accepted)",
		from: "  h.envelopeSession == s.sessionId &&\n",
		to: "  true &&\n",
	},
]

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

interface VerifyResult {
	readonly exitCode: number
	readonly output: string
	readonly errorLines: readonly string[]
}

function verify(modelPath: string): VerifyResult {
	let exitCode = 0
	let output = ""
	try {
		output = execFileSync("dafny", [...VERIFY_ARGS, modelPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
	} catch (error) {
		const e = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = typeof e.status === "number" ? e.status : 1
		output = `${e.stdout ?? ""}${e.stderr ?? ""}`
	}
	return { exitCode, output: output.trim(), errorLines: output.split("\n").filter((line) => line.includes("Error:")) }
}

function main(): number {
	const baseline = readFileSync(MODEL, "utf8")
	const lines: string[] = [
		"VTK08C6_MODEL_MUTANTS_LAYER=MODEL",
		`VTK08C6_MODEL=${MODEL.slice(ROOT.length + 1)}`,
		`VTK08C6_MODEL_SHA256=${sha256(baseline)}`,
		`VTK08C6_MUTANT_COUNT=${MUTANTS.length}`,
	]
	let failed = false
	const work = mkdtempSync(join(tmpdir(), "vtk08c6-model-mutants-"))
	try {
		const basePath = join(work, "baseline.dfy")
		writeFileSync(basePath, baseline, "utf8")
		const base = verify(basePath)
		lines.push(`VTK08C6_BASELINE_EXIT=${base.exitCode}`)
		lines.push(`VTK08C6_BASELINE_VERDICT=${base.exitCode === 0 ? "PASS" : "FAIL"}`)
		if (base.exitCode !== 0) failed = true
		for (const spec of MUTANTS) {
			const anchorCount = baseline.split(spec.from).length - 1
			if (anchorCount !== 1) {
				lines.push(`VTK08C6_${spec.id}_RESULT=PATCH_ANCHOR_ERROR(count=${anchorCount})`)
				failed = true
				continue
			}
			const mutant = baseline.replace(spec.from, spec.to)
			const dir = join(work, spec.id.toLowerCase())
			mkdirSync(dir, { recursive: true })
			const path = join(dir, "model.dfy")
			writeFileSync(path, mutant, "utf8")
			const result = verify(path)
			const killed = result.exitCode !== 0 && result.errorLines.length > 0
			if (!killed) failed = true
			lines.push(
				`VTK08C6_${spec.id}_DEFECT=${spec.defect}`,
				`VTK08C6_${spec.id}_MUTANT_SHA256=${sha256(mutant)}`,
				`VTK08C6_${spec.id}_EXIT=${result.exitCode}`,
				`VTK08C6_${spec.id}_ERROR_COUNT=${result.errorLines.length}`,
				`VTK08C6_${spec.id}_RESULT=${killed ? "KILLED" : "SURVIVED"}`,
			)
			for (const errorLine of result.errorLines.slice(0, 8)) {
				lines.push(`VTK08C6_${spec.id}_DIAGNOSTIC=${errorLine.trim()}`)
			}
		}
		const restoredPath = join(work, "restored.dfy")
		writeFileSync(restoredPath, baseline, "utf8")
		const restored = verify(restoredPath)
		lines.push(`VTK08C6_RESTORED_EXIT=${restored.exitCode}`)
		lines.push(`VTK08C6_RESTORED_VERDICT=${restored.exitCode === 0 ? "PASS" : "FAIL"}`)
		if (restored.exitCode !== 0) failed = true
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
	lines.push(`VTK08C6_CAMPAIGN_VERDICT=${failed ? "FAIL" : "PASS"}`)
	const text = `${lines.join("\n")}\n`
	const outPath = process.env.VTK08C6_MUTANTS_OUT ?? ""
	if (outPath.length > 0) writeFileSync(outPath, text, "utf8")
	process.stdout.write(text)
	return failed ? 1 : 0
}

process.exit(main())
