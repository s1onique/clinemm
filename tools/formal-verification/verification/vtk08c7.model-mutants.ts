// ACT-CLINEMM-VTK-08-C7 W2.1 — HARDENED MODEL-LAYER MUTATION PRODUCER.
//
// The C6 classifier accepted ANY non-zero exit carrying an "Error:" line as a
// KILL. That is not a semantic kill: a parse error, a resolution error, an
// infrastructure failure or an unrelated proof failure would all be counted.
// This producer applies ONE frozen surgical edit per variant to an ISOLATED
// copy of the byte-frozen C5 model and admits a kill ONLY when:
//   * the baseline and the restored baseline really verify (exit 0, exact
//     verified/error summary);
//   * the mutation anchor is UNIQUE and the mutant digest CHANGED;
//   * the verifier exits with a VERIFICATION failure (not parse/resolution);
//   * at least one semantic proof diagnostic resolves to a DESIGNATED lemma of
//     the mutated file, and NO non-semantic diagnostic is present.
// Every other outcome is classified explicitly and NEVER counts as a kill:
// INVALID_MUTANT, INFRA_ERROR, UNEXPECTED_FAILURE, SURVIVED, NOT_EXECUTED.
//
// Usage: VTK08_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk08c7.model-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	VTK08_DAFNY_VERSION,
	VTK08_MODEL,
	VTK08_MODEL_MUTANT_IDS,
	VTK08_MODEL_SHA,
} from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = "tools/formal-verification/verification/vtk08c7.model-mutants.ts"
const VERIFY_ARGS = ["verify", "--warn-contradictory-assumptions", "--warn-redundant-assumptions"]
const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

interface MutantSpec {
	readonly id: string
	readonly defect: string
	readonly from: string
	readonly to: string
	/** The lemma whose obligation must be the rejected one for a KILL. */
	readonly designated: string
}

const MUTANTS: readonly MutantSpec[] = [
	{
		id: "M01",
		defect: "TwlGate drops the upstream mandatory veto (B_TWL conjunct removed)",
		from: "function TwlGate(s: Runtime): Gate {\n  if B_TWL(s.ledger) != {} then TwlHold\n  else if HeldObs(s) then TwlHold\n  else TwlRelease\n}",
		to: "function TwlGate(s: Runtime): Gate {\n  if HeldObs(s) then TwlHold\n  else TwlRelease\n}",
		designated: "T01_gate_holds_on_mandatory_outstanding",
	},
	{
		id: "M02",
		defect: "Qualifying accepts a record that does not match the policy (RecordValidFor dropped)",
		from: "set o | o in l.mandatory && o in l.records && RecordValidFor(l.records[o], l.policy)",
		to: "set o | o in l.mandatory && o in l.records",
		designated: "T02_invalid_record_not_qualifying",
	},
	{
		id: "M03",
		defect: "HeldObs drops the unconsumed-observation conjunct (receipt/delivery treated as settlement)",
		from: "function HeldObs(s: Runtime): bool {\n  UnconsumedCount(s) > 0 || s.obsUnavailable\n}",
		to: "function HeldObs(s: Runtime): bool {\n  s.obsUnavailable\n}",
		designated: "T03_unsettled_observation_holds",
	},
	{
		id: "M04a",
		defect: "B_TWL clears the whole remaining mandatory blocker (incorrect blocker composition)",
		from: "function B_TWL(l: Ledger): set<string> {\n  l.mandatory - Qualifying(l)\n}",
		to: "function B_TWL(l: Ledger): set<string> {\n  {}\n}",
		designated: "T01_reachable_hold_and_legitimate_release",
	},
	{
		id: "M04b",
		defect: "LedgerFrozen always false (freeze conservation omitted)",
		from: "function LedgerFrozen(l: Ledger): bool { l.terminal }",
		to: "function LedgerFrozen(l: Ledger): bool { false }",
		designated: "StepConservesFrozenLedger",
	},
	{
		id: "M05",
		defect: "Decide denies every success (no reachable positive commit)",
		from: "  else if !Correlated(s, h) then Hold(InvalidCandidate)\n  else Admit",
		to: "  else if !Correlated(s, h) then Hold(InvalidCandidate)\n  else Hold(OwnerStillRunning)",
		designated: "T05_reachable_matched_positive_commit",
	},
	{
		id: "M06",
		defect: "Correlated drops candidate validity and epoch (continuation alone authorizes)",
		from: "  h.envelopeEpoch == s.candidateEpoch &&\n  s.candidate != {} &&\n  s.candidateValid &&\n",
		to: "  s.candidate != {} &&\n",
		designated: "T06_stale_envelope_cannot_borrow_the_candidate",
	},
	{
		id: "M07",
		defect: "OutstandingAutonomousWork always false (each autonomy guard dropped)",
		from: "function OutstandingAutonomousWork(s: Runtime): bool {\n  s.pendingPromptAuthorityUnknown || s.pendingPromptsKnown > 0 ||\n  s.activeNotifyCount > 0 || s.perJobOutstandingNotifyWork\n}",
		to: "function OutstandingAutonomousWork(s: Runtime): bool {\n  false\n}",
		designated: "T07_each_autonomous_disjunct_blocks_independently",
	},
	{
		id: "M08",
		defect: "Correlated drops the session envelope identity (mismatched session accepted)",
		from: "  h.envelopeSession == s.sessionId &&\n",
		to: "  true &&\n",
		designated: "T08_mandatory_exclusion_at_permitted_commit",
	},
]

export interface VerifyResult {
	readonly exitCode: number
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly timedOut: boolean
	readonly output: string
}

function verify(modelPath: string): VerifyResult {
	const res = spawnSync("dafny", [...VERIFY_ARGS, modelPath], {
		cwd: REPO,
		encoding: "utf8",
		timeout: 600_000,
		maxBuffer: 64 * 1024 * 1024,
	})
	const out = `${res.stdout ?? ""}${res.stderr ?? ""}`
	const code = (res.error as { code?: string } | undefined)?.code
	return {
		exitCode: typeof res.status === "number" ? res.status : -1,
		signal: res.signal ?? null,
		spawnFailed: res.error !== undefined && code !== "ETIMEDOUT",
		timedOut: code === "ETIMEDOUT" || res.signal === "SIGTERM",
		output: out.trim(),
	}
}

/** Dafny diagnostic line: `<file>(<line>,<col>): Error: <message>` */
const DIAGNOSTIC = /^(.*)\((\d+),\d+\): Error: (.*)$/
/** Verifier semantic (proof) diagnostics — NOT parse/resolution/type errors. */
const SEMANTIC = /(could not be proved|might not hold|cannot be proved|does not hold|insufficient|assertion could not|could not be established|might fail)/i
/** Parse / resolution / type diagnostics that are NOT a semantic kill. */
const NONSEMANTIC = /(syntax error|parser|rbrace expected|unresolved|undeclared|duplicate|already declared|expected .* but got|cannot be applied|wrong number of arguments|type mismatch|does not exist|is not a|unknown member|not a function|name clash)/i

interface Diagnostic {
	readonly file: string
	readonly line: number
	readonly message: string
	readonly semantic: boolean
	readonly designated: string | null
}

const DECL = /^(lemma|function|predicate|method|const|class|datatype|type)\s+([A-Za-z0-9_']+)/

/** Resolve the top-level declaration that ENCLOSES `line` (1-based) in `text`. */
function enclosingDeclaration(text: string, line: number): string | null {
	const lines = text.split("\n")
	for (let i = Math.min(line, lines.length) - 1; i >= 0; i -= 1) {
		const m = DECL.exec(lines[i] ?? "")
		if (m !== null) return m[2]!
	}
	return null
}

function parseDiagnostics(output: string, mutatedText: string): Diagnostic[] {
	const out: Diagnostic[] = []
	for (const raw of output.split("\n")) {
		const m = DIAGNOSTIC.exec(raw.trim())
		if (m === null) continue
		const line = Number(m[2])
		out.push({
			file: m[1]!,
			line,
			message: m[3]!,
			semantic: SEMANTIC.test(m[3]!),
			designated: enclosingDeclaration(mutatedText, line),
		})
	}
	return out
}

type Verdict =
	| "KILLED"
	| "SURVIVED"
	| "INVALID_MUTANT"
	| "INFRA_ERROR"
	| "UNEXPECTED_FAILURE"
	| "NOT_EXECUTED"

export interface Classified {
	readonly verdict: Verdict
	readonly reason: string
	readonly diagnostics: readonly Diagnostic[]
}

/**
 * THE CLASSIFIER. A KILL requires a VERIFICATION-level rejection whose semantic
 * diagnostic resolves to the DESIGNATED lemma. Parse/resolution/type failures,
 * infrastructure failures, timeouts, empty output and unrelated proof failures
 * are NEVER kills.
 */
export function classifyMutant(spec: MutantSpec, mutatedText: string, result: VerifyResult): Classified {
	const diagnostics = parseDiagnostics(result.output, mutatedText)
	if (result.spawnFailed) return { verdict: "INFRA_ERROR", reason: "SPAWN_FAILED", diagnostics }
	if (result.timedOut || result.signal !== null) {
		return { verdict: "INFRA_ERROR", reason: `SIGNALLED(${String(result.signal)})`, diagnostics }
	}
	if (result.exitCode === 0) return { verdict: "SURVIVED", reason: "VERIFIED_UNMUTATED_OBLIGATION", diagnostics }
	if (result.output.length === 0) {
		return { verdict: "UNEXPECTED_FAILURE", reason: `EMPTY_OUTPUT(exit=${result.exitCode})`, diagnostics }
	}
	if (diagnostics.length === 0) {
		return { verdict: "UNEXPECTED_FAILURE", reason: `NO_DIAGNOSTIC(exit=${result.exitCode})`, diagnostics }
	}
	const nonSemantic = diagnostics.filter((d) => NONSEMANTIC.test(d.message) || !d.semantic)
	if (nonSemantic.length > 0) {
		return {
			verdict: "INVALID_MUTANT",
			reason: `NON_SEMANTIC_DIAGNOSTIC(exit=${result.exitCode}): ${nonSemantic[0]!.message.slice(0, 120)}`,
			diagnostics,
		}
	}
	if (result.exitCode !== 4) {
		return { verdict: "UNEXPECTED_FAILURE", reason: `UNEXPECTED_EXIT(${result.exitCode})`, diagnostics }
	}
	const designated = diagnostics.filter((d) => d.designated === spec.designated)
	if (designated.length === 0) {
		return {
			verdict: "UNEXPECTED_FAILURE",
			reason: `NO_DESIGNATED_OBLIGATION_DIAGNOSTIC(${spec.designated}); observed: ${[...new Set(diagnostics.map((d) => d.designated ?? "?"))].join(",")}`,
			diagnostics,
		}
	}
	return {
		verdict: "KILLED",
		reason: `DESIGNATED_OBLIGATION(${spec.designated}) at line ${designated[0]!.line}: ${designated[0]!.message.slice(0, 120)}`,
		diagnostics,
	}
}

/** Baseline acceptance: exit 0 AND the exact frozen verified count with 0 errors. */
export function baselineAccepted(result: VerifyResult): boolean {
	if (result.spawnFailed || result.timedOut || result.signal !== null || result.exitCode !== 0) return false
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(result.output)
	if (m === null) return false
	return m[1] === "67" && m[2] === "0"
}

function dafnyVersion(): string {
	const res = spawnSync("dafny", ["--version"], { cwd: REPO, encoding: "utf8" })
	return `${res.stdout ?? ""}${res.stderr ?? ""}`.trim().split("\n").pop()?.trim() ?? "UNAVAILABLE"
}

function main(): number {
	const outDir = (process.env.VTK08_EVIDENCE_OUT ?? "").trim()
	if (outDir.length === 0) {
		process.stderr.write("VTK08_EVIDENCE_OUT is not set: a fresh evidence destination is required\n")
		process.exit(2)
	}
	mkdirSync(outDir, { recursive: true })
	const baseline = readFileSync(join(REPO, VTK08_MODEL), "utf8")
	const baselineSha = sha256(baseline)
	const version = dafnyVersion()
	const receipt: string[] = [
		`VTK08C7_MODEL_SHA256=${baselineSha}`,
		`VTK08C7_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
		`VTK08C7_GATE=${GATE}`,
		`VTK08C7_DAFNY_VERSION=${version}`,
	]
	const detail: string[] = [`MODEL=${VTK08_MODEL}`, `MODEL_SHA256=${baselineSha}`]
	const failures: string[] = []
	if (baselineSha !== VTK08_MODEL_SHA) failures.push(`MODEL_IDENTITY: ${baselineSha} != frozen ${VTK08_MODEL_SHA}`)
	if (version !== VTK08_DAFNY_VERSION) failures.push(`DAFNY_VERSION: ${version} != frozen ${VTK08_DAFNY_VERSION}`)
	const work = mkdtempSync(join(tmpdir(), "vtk08c7-model-mutants-"))
	const verdicts: Array<{ id: string; verdict: Verdict }> = []
	let baseOk = false
	let restoredOk = false
	try {
		const basePath = join(work, "baseline.dfy")
		writeFileSync(basePath, baseline, "utf8")
		const base = verify(basePath)
		baseOk = baselineAccepted(base)
		detail.push(`BASELINE_EXIT=${base.exitCode}`, `BASELINE_VERDICT=${baseOk ? "PASS" : "FAIL"}`, `BASELINE_OUTPUT=${base.output}`)
		if (!baseOk) failures.push(`BASELINE_NOT_VERIFIED: exit=${base.exitCode}`)
		for (const spec of MUTANTS) {
			if (!VTK08_MODEL_MUTANT_IDS.includes(spec.id)) {
				failures.push(`ROSTER: variant ${spec.id} is not registered`)
				continue
			}
			const anchors = baseline.split(spec.from).length - 1
			if (anchors !== 1) {
				verdicts.push({ id: spec.id, verdict: "INVALID_MUTANT" })
				detail.push(`VARIANT ${spec.id} DEFECT=${spec.defect}`, `VARIANT ${spec.id} VERDICT=INVALID_MUTANT(anchor_count=${anchors})`)
				failures.push(`${spec.id}: anchor count ${anchors} != 1`)
				continue
			}
			const mutated = baseline.replace(spec.from, spec.to)
			if (sha256(mutated) === baselineSha) {
				verdicts.push({ id: spec.id, verdict: "INVALID_MUTANT" })
				detail.push(`VARIANT ${spec.id} VERDICT=INVALID_MUTANT(unchanged_digest)`)
				failures.push(`${spec.id}: mutant digest unchanged`)
				continue
			}
			const dir = join(work, spec.id.toLowerCase())
			mkdirSync(dir, { recursive: true })
			const path = join(dir, "model.dfy")
			writeFileSync(path, mutated, "utf8")
			const result = verify(path)
			const c = classifyMutant(spec, mutated, result)
			verdicts.push({ id: spec.id, verdict: c.verdict })
			detail.push(
				`VARIANT ${spec.id} DEFECT=${spec.defect}`,
				`VARIANT ${spec.id} MUTANT_SHA256=${sha256(mutated)}`,
				`VARIANT ${spec.id} DESIGNATED=${spec.designated}`,
				`VARIANT ${spec.id} EXIT=${result.exitCode}`,
				`VARIANT ${spec.id} VERDICT=${c.verdict}`,
				`VARIANT ${spec.id} REASON=${c.reason}`,
				...c.diagnostics.slice(0, 8).map((d) => `VARIANT ${spec.id} DIAGNOSTIC=(${d.line}) [${d.designated ?? "?"}] ${d.message}`),
			)
			if (c.verdict !== "KILLED") failures.push(`${spec.id}: ${c.verdict} ${c.reason}`)
		}
		const missing = VTK08_MODEL_MUTANT_IDS.filter((id) => !verdicts.some((v) => v.id === id))
		if (missing.length > 0) failures.push(`ROSTER: registered variants not executed: ${missing.join(",")}`)
		const restoredPath = join(work, "restored.dfy")
		writeFileSync(restoredPath, baseline, "utf8")
		const restored = verify(restoredPath)
		restoredOk = baselineAccepted(restored)
		detail.push(`RESTORED_EXIT=${restored.exitCode}`, `RESTORED_VERDICT=${restoredOk ? "PASS" : "FAIL"}`, `RESTORED_OUTPUT=${restored.output}`)
		if (!restoredOk) failures.push(`RESTORED_BASELINE_NOT_VERIFIED: exit=${restored.exitCode}`)
		receipt.push(
			`VTK08C7_MODEL_MUTANT_IDS=${VTK08_MODEL_MUTANT_IDS.join(",")}`,
			`VTK08C7_MODEL_MUTANTS_KILLED=${verdicts.filter((v) => v.verdict === "KILLED").length}/${VTK08_MODEL_MUTANT_IDS.length}`,
			`VTK08C7_MODEL_BASELINE=${baseOk ? "PASS" : "FAIL"}`,
			`VTK08C7_MODEL_RESTORED_BASELINE=${restoredOk ? "PASS" : "FAIL"}`,
		)
		// ACT-CLINEMM-VTK-08-C8 W2: the producer OBSERVES the committed subject
		// itself and refuses a differing expectation (never echoes the caller).
		const subject = (args: readonly string[]): string => {
			const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
			return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
		}
		const subjectHead = subject(["rev-parse", "HEAD"])
		const subjectTree = subject(["rev-parse", "HEAD^{tree}"])
		receipt.push(`VTK08C7_MODEL_SUBJECT_HEAD=${subjectHead}`)
		receipt.push(`VTK08C7_MODEL_SUBJECT_TREE=${subjectTree}`)
		if (!/^[0-9a-f]{40}$/.test(subjectHead) || /^0+$/.test(subjectHead)) failures.push(`SUBJECT_HEAD: ${subjectHead}`)
		if (!/^[0-9a-f]{40}$/.test(subjectTree) || /^0+$/.test(subjectTree)) failures.push(`SUBJECT_TREE: ${subjectTree}`)
		const expectedHead = (process.env.VTK08_EXPECTED_SUBJECT_HEAD ?? "").trim()
		const expectedTree = (process.env.VTK08_EXPECTED_SUBJECT_TREE ?? "").trim()
		if (expectedHead.length > 0 && expectedHead !== subjectHead) {
			failures.push(`SUBJECT_HEAD_MISMATCH: observed ${subjectHead} != expected ${expectedHead}`)
		}
		if (expectedTree.length > 0 && expectedTree !== subjectTree) {
			failures.push(`SUBJECT_TREE_MISMATCH: observed ${subjectTree} != expected ${expectedTree}`)
		}
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
	const ok = failures.length === 0
	receipt.push(`VTK08C7_MODEL_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
	writeFileSync(join(outDir, "model-mutants-receipt.txt"), `${receipt.join("\n")}\n`, "utf8")
	writeFileSync(join(outDir, "model-mutants-detail.txt"), `${detail.join("\n")}\n`, "utf8")
	process.stdout.write(`${receipt.join("\n")}\n${detail.join("\n")}\n`)
	if (!ok) {
		process.stderr.write(`failures:\n${failures.join("\n")}\n`)
		process.exit(1)
	}
	process.exit(0)
}

if (import.meta.main) process.exit(main())

