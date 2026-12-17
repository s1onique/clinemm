// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — COMMITTED-HANDOFF MUTATION CAMPAIGN + GATE
// NEGATIVE CONTROLS.
//
// W3 adversarial controls for the V2 committed-handoff settlement model:
//
//   M01..M08  SEMANTIC MODEL MUTANTS. Each mutant applies ONE surgical,
//             described change to a DISPOSABLE copy of the frozen V2 model and
//             requires `dafny verify` to REJECT it with a recognized
//             PROOF-OBLIGATION failure (never a parse/resolution failure). A
//             mutant that verifies, times out or fails to parse is NOT killed.
//   G01..G04  CANONICAL-GATE NEGATIVE CONTROLS over the REAL gate validation
//             functions: omitted required row, stale model/receipt, empty
//             verification, weakened/failing producer. Each must be REJECTED
//             for the intended reason, and the unmutated inputs must be
//             ACCEPTED (positive control) so a broken validator cannot pass by
//             rejecting everything.
//
// The canonical model bytes are NEVER modified (mutants run in a temp dir).
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import { sha256, type RunResult } from "./vtk_toca.comparator"
import { classifyVerification } from "../gate/outcome"
import {
	TOCA_COMMITTED_HANDOFF_TARGET,
	TOCA_HANDOFF_FORMAL_GATE,
	TOCA_HANDOFF_MODEL,
	TOCA_HANDOFF_MODEL_SHA,
	TOCA_HANDOFF_MUTANT_IDS,
	TOCA_HANDOFF_REQUIRED_ROWS,
} from "../gate/kernels"
import {
	executeTocaHandoffExternalGate,
	validateTocaHandoffGateReceipt,
} from "../gate/vtk-qualify"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = fileURLToPath(import.meta.url)
const INVOCATION_NONCE = randomBytes(16).toString("hex")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const MODEL = join(REPO, TOCA_HANDOFF_MODEL)

interface ModelMutant {
	readonly id: string
	readonly description: string
	readonly oldText: string
	readonly newText: string
}

/**
 * The EXACT M01–M08 mutation roster. Each edit is a single exact occurrence in
 * the frozen V2 model; the campaign asserts the old text occurs EXACTLY ONCE so
 * a model change can never silently turn a mutant into a no-op.
 */
const MODEL_MUTANTS: readonly ModelMutant[] = [
	{
		id: "M01",
		description: "host forwarding stage always drops the configured identity (L01 violation)",
		oldText: "  if c.hostForwards && s.Present? then s else Absent",
		newText: "  if c.hostForwards && s.Present? then Absent else Absent",
	},
	{
		id: "M02",
		description: "builder forwarding stage replaces the configured identity (L01 violation)",
		oldText: "  if c.builderForwards && s.Present? then s else Absent",
		newText: "  if c.builderForwards && s.Present? then Absent else Absent",
	},
	{
		id: "M03",
		description: "an error payload authenticates and discharges (L03/L08 violation)",
		oldText: "  h.run == s.run &&\n  !h.isError &&\n",
		newText: "  h.run == s.run &&\n",
	},
	{
		id: "M04",
		description: "eviction erases owed obligations instead of conserving them (L02 violation)",
		oldText: "  if |s.pending| == 0 then s else s.(pending := s.pending[1..])",
		newText: "  if |s.pending| == 0 then s else s.(pending := s.pending[1..], owed := s.owed - s.owed.Keys)",
	},
	{
		id: "M05",
		description: "stale predecessor run authority can govern the successor (L04 violation)",
		oldText: "  else if h.owner != s.owner || h.run != s.run then s",
		newText: "  else if h.owner != s.owner then s",
	},
	{
		id: "M06",
		description: "ordinary pause erases the exhaustion reason (L05 violation)",
		oldText: "  if s.phase == PhaseCompleted then s else s.(phase := PhaseResumable)",
		newText: "  if s.phase == PhaseCompleted then s else s.(phase := PhaseResumable, exhaustion := NoExhaustion)",
	},
	{
		id: "M07",
		description: "redundant registration replenishes the autonomous recovery budget (L06) ",
		oldText: "    s1.(pending := s1.pending + [Invocation(inv, [d])])",
		newText: "    s1.(pending := s1.pending + [Invocation(inv, [d])], recoveryBudget := RECOVERY_BUDGET)",
	},
	{
		id: "M08",
		description: "duplicate publication while already published (L07 violation)",
		oldText: "  else if s.publications > 0 then s\n  else s.(publications := 1, phase := PhaseCompleted)",
		newText: "  else s.(publications := s.publications + 1, phase := PhaseCompleted)",
	},
]

function runDafnyVerify(modelPath: string, modelText: string): { outcome: ReturnType<typeof classifyVerification>; out: string } {
	const r: RunResult = (() => {
		const p = spawnSync(DAFNY, ["verify", "--verification-time-limit:120", modelPath], {
			cwd: REPO,
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
		})
		return {
			status: p.status,
			signal: p.signal,
			error: p.error ? p.error.message : null,
			out: `${p.stdout ?? ""}${p.stderr ?? ""}`,
		}
	})()
	const resp = {
		status: r.status ?? -1,
		signal: r.signal,
		spawnFailed: r.error !== null,
		out: r.out,
	}
	return { outcome: classifyVerification(resp, modelText), out: r.out }
}

function runModelMutants(originalText: string, workDir: string, note: (l: string) => void): { killed: string[]; failed: string[] } {
	const killed: string[] = []
	const failed: string[] = []
	for (const m of MODEL_MUTANTS) {
		const occurrences = originalText.split(m.oldText).length - 1
		if (occurrences !== 1) {
			failed.push(`${m.id}:MUTATION_TARGET_OCCURRED_${occurrences}_TIMES`)
			note(`MUTANT ${m.id} FAILED: mutation target occurred ${occurrences} times (must be exactly 1)`)
			continue
		}
		const mutated = originalText.replace(m.oldText, m.newText)
		const mutantPath = join(workDir, `mutant-${m.id}.dfy`)
		writeFileSync(mutantPath, mutated, "utf8")
		const { outcome, out } = runDafnyVerify(mutantPath, mutated)
		writeFileSync(join(workDir, `mutant-${m.id}.log`), out, "utf8")
		if (outcome.kind === "proof_failed") {
			killed.push(m.id)
			note(`MUTANT ${m.id} KILLED (proof_failed, ${outcome.errors} error(s)): ${m.description}`)
		} else {
			failed.push(`${m.id}:${outcome.kind}`)
			note(`MUTANT ${m.id} SURVIVED or mis-failed: kind=${outcome.kind}`)
		}
	}
	return { killed, failed }
}

// ---- G01..G04 canonical-gate negative controls -----------------------------

function validFormalReceipt(): string {
	const rows = TOCA_HANDOFF_REQUIRED_ROWS.map((r) => `${r.rowId}=${r.declarations.length}/${r.declarations.length}`).join(",")
	const total = TOCA_HANDOFF_REQUIRED_ROWS.reduce((n, r) => n + r.declarations.length, 0)
	return [
		"VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS",
		"ERRORS=0",
		"TIMEOUTS=0",
		"AUDIT_FINDINGS=0",
		"NO_BYPASS_STATIC_SCAN=CLEAN",
		"DAFNY_VERSION=4.11.0",
		`MODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}`,
		`VERIFIED=${TOCA_COMMITTED_HANDOFF_TARGET.expectedVerified}`,
		`REQUIRED_DECLARATIONS=${total}`,
		"REQUIRED_ROWS_L01_L08=8/8",
		"REQUIRED_ROWS_R01_R07=7/7",
		`REQUIRED_ROW_COUNTS=${rows}`,
		"CONTROL_OMITTED_REQUIRED_DECLARATION=DETECTED",
		`GATE=${TOCA_HANDOFF_FORMAL_GATE}`,
	].join("\n")
}

function rejectedWith(fn: () => unknown, boundaryFragment: string): boolean {
	try {
		fn()
		return false
	} catch (error) {
		return error instanceof Error && error.message.includes(boundaryFragment)
	}
}

function runGateControls(note: (l: string) => void): { detected: string[]; failed: string[] } {
	const target = TOCA_COMMITTED_HANDOFF_TARGET
	const formalGate = target.externalGates.find((g) => g.gateId === "formal-verify")!
	const correspondenceGate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const detected: string[] = []
	const failed: string[] = []
	const control = (id: string, ok: boolean, why: string) => {
		if (ok) detected.push(id)
		else failed.push(id)
		note(`GATE_CONTROL ${id}=${ok ? "DETECTED" : "MISSED"} :: ${why}`)
	}

	// G01 — an omitted required row in the proof receipt is rejected.
	const goodReceipt = validFormalReceipt()
	control(
		"G01_OMITTED_TARGET_OR_THEOREM",
		rejectedWith(
			() => validateTocaHandoffGateReceipt(formalGate, target, goodReceipt.replace(/L03=4\/4,/, "")),
			"TOCA_HANDOFF_REQUIRED_ROW_ROSTER",
		),
		"a receipt with one required row REMOVED is rejected at TOCA_HANDOFF_REQUIRED_ROW_ROSTER (and the unmutated receipt is accepted)",
	)
	// Positive control for the same validator (a broken validator must not pass by rejecting everything).
	// ACT-CLINEMM-EAC-TOCA-C5-C3-C5: the previous control used
	// `rejectedWith(..., "never")`, which silently PASSED whenever the validator
	// threw any error whose message did not contain "never" — a rejected valid
	// receipt was therefore recorded as an accepted one. The control is now a
	// normal successful-RETURN assertion: the validator must RETURN the receipt
	// digest, and ANY throw fails the control by name.
	let positiveAccepted = false
	try {
		const digest = validateTocaHandoffGateReceipt(formalGate, target, goodReceipt)
		positiveAccepted = typeof digest === "string" && /^[0-9a-f]{64}$/.test(digest)
	} catch (error) {
		positiveAccepted = false
		note(
			`GATE_CONTROL G01_POSITIVE_CONTROL=THREW :: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
	if (!positiveAccepted) {
		failed.push("G01_POSITIVE_CONTROL_REJECTED_VALID_RECEIPT")
		note("GATE_CONTROL G01_POSITIVE_CONTROL=FAILED :: the unmutated valid receipt was NOT accepted")
	}

	// G02 — stale model identity in the receipt is rejected; stale evidence dir rejected.
	control(
		"G02_STALE_SOURCE_MODEL_RECEIPT",
		rejectedWith(
			() =>
				validateTocaHandoffGateReceipt(
					formalGate,
					target,
					goodReceipt.replace(`MODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}`, `MODEL_SHA256=${"0".repeat(64)}`),
				),
			"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
		),
		"a receipt bound to a different model sha is rejected",
	)

	// G03 — an EMPTY verification (0 verified) is not evidence; a receipt missing a marker is rejected.
	const zeroVerified = classifyVerification(
		{ status: 0, signal: null, spawnFailed: false, out: "Dafny program verifier finished with 0 verified, 0 errors" },
		null,
	)
	control(
		"G03_MISSING_CASE_OR_EMPTY_VERIFICATION",
		zeroVerified.kind === "unrecognized_output" &&
			rejectedWith(
				() => validateTocaHandoffGateReceipt(formalGate, target, goodReceipt.replace("CONTROL_OMITTED_REQUIRED_DECLARATION=DETECTED\n", "")),
				"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
			),
		"0 verified is classified unrecognized_output and a receipt missing a required marker is rejected",
	)

	// G04 — a failing producer (nonzero exit) is rejected even when it prints a PASS string.
	let producerRejected = false
	try {
		const gateOut = join(tmpdir(), `toca-handoff-control-${INVOCATION_NONCE}`)
		mkdirSync(gateOut, { recursive: true })
		executeTocaHandoffExternalGate(target, formalGate, gateOut, () => ({
			status: 4,
			signal: null,
			spawnFailed: false,
			out: "VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS",
		}))
	} catch (error) {
		producerRejected = error instanceof Error && error.message.includes("TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION")
	}
	const staleBindingRejected = rejectedWith(
		() =>
			validateTocaHandoffGateReceipt(
				correspondenceGate,
				target,
				`VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS\nMODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}\nBRIDGE_EXIT=0\nEVIDENCE_CLASS=REAL_PRODUCTION_SEAM\nBRIDGE_SHA256=${"a".repeat(64)}\nBRIDGE_CONFIG_SHA256=${"b".repeat(64)}\nGATE=tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts\n`,
			),
		"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
	)
	control(
		"G04_WEAKENED_CONTRACT_OR_FAILING_PRODUCER",
		producerRejected && staleBindingRejected,
		"a nonzero-exit producer is rejected despite a PASS string, and a receipt with a stale bridge digest is rejected",
	)

	return { detected, failed }
}

// ---- main ------------------------------------------------------------------

let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(
		`VTK_TOCA_HANDOFF_MUTANTS=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`,
	)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "mutants-receipt.txt")
const LOGBOOK = join(evidenceDir, "mutants.log")

const log: string[] = []
const failures: string[] = []
function note(line: string): void {
	log.push(line)
}

note(`GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.mutants.ts`)
note(`INVOCATION_NONCE=${INVOCATION_NONCE}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL_SHA256=${modelSha}`)
note(`GATE_SHA256=${sha256(readFileSync(GATE))}`)
if (modelSha !== TOCA_HANDOFF_MODEL_SHA) {
	failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != frozen ${TOCA_HANDOFF_MODEL_SHA}`)
}

const work = mkdtempSync(join(tmpdir(), `toca-handoff-mutants-${INVOCATION_NONCE}-`))
let killed: string[] = []
let mutantFailed: string[] = []
let detected: string[] = []
let controlFailed: string[] = []
try {
	// Positive control: the UNMUTATED model verifies (a campaign that cannot
	// verify the original proves nothing about the mutants).
	const original = runDafnyVerify(MODEL, modelText)
	writeFileSync(join(evidenceDir, "positive-control-verify.log"), original.out, "utf8")
	note(`POSITIVE_CONTROL kind=${original.outcome.kind}`)
	if (original.outcome.kind !== "verified") {
		failures.push(`POSITIVE_CONTROL: the unmutated model did not verify (${original.outcome.kind})`)
	} else {
		note(`POSITIVE_CONTROL_VERIFIED=${original.outcome.verified}`)
	}

	const mut = runModelMutants(modelText, work, note)
	killed = mut.killed
	mutantFailed = mut.failed
	if (mutantFailed.length > 0) failures.push(`MUTANTS_NOT_KILLED: ${mutantFailed.join(",")}`)

	// Copy every mutant log into the evidence directory for custody.
	for (const m of MODEL_MUTANTS) {
		const src = join(work, `mutant-${m.id}.log`)
		const dst = join(evidenceDir, `mutant-${m.id}.log`)
		writeFileSync(dst, readFileSync(src, "utf8"), "utf8")
	}

	const ctl = runGateControls(note)
	detected = ctl.detected
	controlFailed = ctl.failed
	if (controlFailed.length > 0) failures.push(`GATE_CONTROLS_MISSED: ${controlFailed.join(",")}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}

const pass = failures.length === 0 && killed.length === TOCA_HANDOFF_MUTANT_IDS.length && detected.length === 4
const receiptLines = pass
	? [
			"VTK_TOCA_HANDOFF_MUTANTS=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`MUTANT_IDS=${killed.join(",")}`,
			`MUTANTS_KILLED=${killed.length}/${TOCA_HANDOFF_MUTANT_IDS.length}`,
			`GATE_CONTROLS_DETECTED=${detected.length}/4`,
			`GATE_CONTROL_IDS=${detected.join(",")}`,
			"GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.mutants.ts",
		]
	: [
			"VTK_TOCA_HANDOFF_MUTANTS=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`MUTANT_IDS=${killed.join(",")}`,
			`MUTANTS_KILLED=${killed.length}/${TOCA_HANDOFF_MUTANT_IDS.length}`,
			`GATE_CONTROLS_DETECTED=${detected.length}/4`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(LOGBOOK, `${log.join("\n")}\n`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
if (!pass) {
	console.error(`VTK_TOCA_HANDOFF_MUTANTS=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
console.log(`VTK_TOCA_HANDOFF_MUTANTS=PASS killed=${killed.length}/${TOCA_HANDOFF_MUTANT_IDS.length} controls=${detected.length}/4`)
