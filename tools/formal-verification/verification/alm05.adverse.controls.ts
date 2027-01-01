/**
 * ALM-05 typed policy refusal — ADVERSE-CONTROL RUNNER (C9/R4).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * Executes the 16 declared adverse controls against the ACTUAL strict receipt
 * parser. Each control is an INDEPENDENT single-cause mutation of a SYNTHETIC
 * contract-shaped fixture (never accepted evidence); the control is REFUSED only
 * when the real parser rejects it with the INTENDED reason code.
 *
 * Writes into `--out-dir` (the campaign invocation root):
 *   adverse.<id>.log           REFUSED cause=intended / ACCEPTED cause=none
 *   summary-adverse-controls.json  derived per-control facts
 * Exit 0 ONLY when all 16 controls are refused for their intended cause.
 */
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseAlm05ComposedReceipt } from "../status/alm05.composed.receipt.ts"
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_ACT_ID,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_FINAL_PHASE_ID,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_ROSTER_PATHS,
} from "./alm05.composed.campaign.ts"

/* eslint-disable @typescript-eslint/no-explicit-any */
type Receipt = Record<string, any>

const COMMIT = "a".repeat(40)
const TREE = "b".repeat(40)
const RUNNER = "tools/formal-verification/verification/alm05.composed.campaign.ts"
const INVOCATION_ROOT = `${ALM05_COMPOSED_EVIDENCE_ROOT}/invocation-${COMMIT.slice(0, 12)}`

const sha = (s: string) => createHash("sha256").update(s).digest("hex")
const fakeSha = (label: string) => sha(`synthetic:${label}`)

function closureFingerprint(entries: { path: string; sha256: string }[]): string {
	const lines = entries.map((e) => `${e.sha256}  ${e.path}`)
	lines.sort()
	return sha(lines.join("\n"))
}

interface Fixture {
	receipt: Receipt
	evidence: { readText: (rel: string) => string | null; sha256: (rel: string) => string | null }
	provenance: {
		resolveTree: (c: string) => string | null
		readBlobSha256: (c: string, p: string) => string | null
		readBlobText: (c: string, p: string) => string | null
	}
}

function buildSyntheticPositive(): Fixture {
	const sourceShas = new Map<string, string>()
	for (const p of ALM05_ROSTER_PATHS) sourceShas.set(p, fakeSha(`src:${p}`))
	const closure = [...sourceShas.entries()].map(([path, sha256]) => ({ path, sha256 }))
	const closureFp = closureFingerprint(closure)

	const artifactShas = new Map<string, string>()
	const phases = ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => {
		const artifacts = ALM05_PHASE_ARTIFACT_FILES[phaseId].map((rel) => {
			const sha256 = fakeSha(`artifact:${phaseId}:${rel}`)
			artifactShas.set(`${INVOCATION_ROOT}/${rel}`, sha256)
			return { path: rel, sha256 }
		})
		return { phaseId, status: "PASS", exit: 0, artifacts }
	})

	const receipt: Receipt = {
		schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ALM05_COMPOSED_ACT_ID,
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		subject: { id: ALM05_COMPOSED_SUBJECT_ID, scope: ALM05_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: ALM05_FINAL_PHASE_ID,
		invocation: {
			runner: RUNNER,
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", COMMIT, "--out-dir", INVOCATION_ROOT],
		},
		qualifyingSubject: {
			requestedRef: COMMIT,
			head: COMMIT,
			tree: TREE,
			headAfter: COMMIT,
			treeAfter: TREE,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
		},
		sourceInputs: { closure, closureFingerprint: closureFp, closureFingerprintAfter: closureFp },
		phases,
		oracle: { subkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })) },
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id],
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({ id, refused: true, cause: "intended" })),
	}

	return {
		receipt,
		evidence: {
			readText: () => null,
			sha256: (rel: string) => artifactShas.get(rel) ?? null,
		},
		provenance: {
			resolveTree: (c: string) => (c === COMMIT ? TREE : null),
			readBlobSha256: (c: string, p: string) => (c === COMMIT ? (sourceShas.get(p) ?? null) : null),
			readBlobText: () => null,
		},
	}
}

/** One adverse control: an INDEPENDENT single-cause mutation + the intended refusal. */
export interface Alm05AdverseControl {
	readonly id: string
	readonly intendedCode: string
	readonly mutate: (fixture: Fixture) => void
}

export const ALM05_ADVERSE_CONTROLS: readonly Alm05AdverseControl[] = [
	{
		id: "absent-phase",
		intendedCode: "ALM05_PHASE_REQUIRED_MISSING",
		mutate: (f) => {
			f.receipt.phases = f.receipt.phases.filter((p: any) => p.phaseId !== "MUTANT_ROSTER")
		},
	},
	{
		id: "duplicate-phase",
		intendedCode: "ALM05_PHASE_DUPLICATE",
		mutate: (f) => {
			f.receipt.phases.push(JSON.parse(JSON.stringify(f.receipt.phases[0])))
		},
	},
	{
		id: "foreign-phase",
		intendedCode: "ALM05_PHASE_FOREIGN",
		mutate: (f) => {
			f.receipt.phases.push({ phaseId: "FOREIGN_PHASE", status: "PASS", exit: 0, artifacts: [] })
		},
	},
	{
		id: "stale-phase",
		intendedCode: "ALM05_PHASE_NOT_PASS",
		mutate: (f) => {
			f.receipt.phases[0].status = "FAIL"
		},
	},
	{
		id: "swapped-phase",
		intendedCode: "ALM05_PHASE_ARTIFACT_REQUIRED_MISSING",
		mutate: (f) => {
			const a = f.receipt.phases[0].artifacts
			f.receipt.phases[0].artifacts = f.receipt.phases[1].artifacts
			f.receipt.phases[1].artifacts = a
		},
	},
	{
		id: "malformed-phase",
		intendedCode: "ALM05_PHASE_MALFORMED",
		mutate: (f) => {
			f.receipt.phases[0].phaseId = 42
		},
	},
	{
		id: "wrong-target",
		intendedCode: "ALM05_SUBJECT_ID_MISMATCH",
		mutate: (f) => {
			f.receipt.subject.id = "foreign.subject"
		},
	},
	{
		id: "wrong-source-fingerprint",
		intendedCode: "ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED",
		mutate: (f) => {
			f.receipt.sourceInputs.closureFingerprint = fakeSha("wrong-fingerprint")
		},
	},
	{
		id: "changed-load-bearing-file",
		intendedCode: "ALM05_SOURCE_INPUT_CHANGED_LOAD_BEARING_FILE",
		mutate: (f) => {
			const changedPath = ALM05_ROSTER_PATHS[0] as string
			const original = f.provenance.readBlobSha256
			f.provenance.readBlobSha256 = (c: string, p: string) =>
				c === COMMIT && p === changedPath ? fakeSha("changed-blob") : original(c, p)
		},
	},
	{
		id: "invalid-receipt-digest",
		intendedCode: "ALM05_PHASE_ARTIFACT_MALFORMED",
		mutate: (f) => {
			// a receipt-declared digest that is not a sha256 at all
			f.receipt.phases[0].artifacts[0].sha256 = "not-a-digest"
		},
	},
	{
		id: "invalid-output-digest",
		intendedCode: "ALM05_OUTPUT_DIGEST_INVALID",
		mutate: (f) => {
			const rel = `${INVOCATION_ROOT}/${ALM05_PHASE_ARTIFACT_FILES.MODEL_VERIFY_AUDIT[0] as string}`
			const original = f.evidence.sha256
			f.evidence.sha256 = (r: string) => (r === rel ? fakeSha("tampered-artifact") : original(r))
		},
	},
	{
		id: "wrong-intended-mutant-cause",
		intendedCode: "ALM05_MUTATION_WRONG_INTENDED_CAUSE",
		mutate: (f) => {
			f.receipt.mutations[0].intendedObligation = "WrongObligation"
		},
	},
	{
		id: "missing-required-positive-control",
		intendedCode: "ALM05_ORACLE_SUBKEY_REQUIRED_MISSING",
		mutate: (f) => {
			f.receipt.oracle.subkeys = f.receipt.oracle.subkeys.slice(1)
		},
	},
	{
		id: "missing-required-adverse-control",
		intendedCode: "ALM05_ADVERSE_CONTROL_REQUIRED_MISSING",
		mutate: (f) => {
			f.receipt.adverseControls = f.receipt.adverseControls.slice(1)
		},
	},
	{
		id: "false-verified-metadata",
		intendedCode: "ALM05_FALSE_VERIFIED_METADATA",
		mutate: (f) => {
			f.receipt.schema = "FOREIGN_SCHEMA" // a genuine reason also exists
			f.receipt.verified = true
		},
	},
	{
		id: "false-accepted-metadata",
		intendedCode: "ALM05_FALSE_ACCEPTED_METADATA",
		mutate: (f) => {
			f.receipt.schema = "FOREIGN_SCHEMA"
			f.receipt.accepted = true
		},
	},
] as const

export interface Alm05AdverseOutcome {
	readonly id: string
	readonly intendedCode: string
	readonly refused: boolean
	readonly cause: string
}

/** Run every adverse control against the ACTUAL parser. Returns derived facts. */
export function runAlm05AdverseControls(): readonly Alm05AdverseOutcome[] {
	if (ALM05_ADVERSE_CONTROLS.length !== ALM05_ADVERSE_CONTROL_IDS.length) {
		throw new Error(
			`alm05_adverse_roster_size_mismatch:${ALM05_ADVERSE_CONTROLS.length}:${ALM05_ADVERSE_CONTROL_IDS.length}`,
		)
	}
	const outcomes: Alm05AdverseOutcome[] = []
	for (const control of ALM05_ADVERSE_CONTROLS) {
		const fixture = buildSyntheticPositive()
		const baseline = parseAlm05ComposedReceipt(JSON.stringify(fixture.receipt), {
			evidence: fixture.evidence,
			provenance: fixture.provenance,
		})
		if (!baseline.acceptanceValid) {
			// the positive base must accept, otherwise the control proves nothing
			outcomes.push({
				id: control.id,
				intendedCode: control.intendedCode,
				refused: false,
				cause: `baseline_not_accepted:${baseline.acceptanceReasons.map((r) => r.code).join(",")}`,
			})
			continue
		}
		control.mutate(fixture)
		const result = parseAlm05ComposedReceipt(JSON.stringify(fixture.receipt), {
			evidence: fixture.evidence,
			provenance: fixture.provenance,
		})
		const codes = result.acceptanceReasons.map((r) => r.code)
		const refused = !result.acceptanceValid
		outcomes.push({
			id: control.id,
			intendedCode: control.intendedCode,
			refused,
			cause: refused
				? codes.includes(control.intendedCode)
					? "intended"
					: `wrong_cause:${codes.join(",")}`
				: "none",
		})
	}
	return outcomes
}

function main(): number {
	const argv = process.argv.slice(2)
	let outDir: string | undefined
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--out-dir") {
			outDir = argv[i + 1]
			i += 1
		}
	}
	if (outDir === undefined || outDir.trim() === "") {
		process.stderr.write("alm05_adverse_controls: --out-dir is required\n")
		return 2
	}
	mkdirSync(outDir, { recursive: true })
	const outcomes = runAlm05AdverseControls()
	let intendedCount = 0
	for (const outcome of outcomes) {
		const line = outcome.refused
			? `REFUSED cause=${outcome.cause === "intended" ? "intended" : outcome.cause} (${outcome.id}, intended=${outcome.intendedCode})\n`
			: `ACCEPTED cause=none (${outcome.id})\n`
		writeFileSync(join(outDir, `adverse.${outcome.id}.log`), line, "utf8")
		if (outcome.refused && outcome.cause === "intended") intendedCount += 1
	}
	const summary = {
		schema: "ALM05_ADVERSE_CONTROLS_SUMMARY",
		rosterSize: outcomes.length,
		intendedCount,
		controls: outcomes,
	}
	writeFileSync(
		join(outDir, "summary-adverse-controls.json"),
		JSON.stringify(summary, null, 2),
		"utf8",
	)
	process.stdout.write(
		`${JSON.stringify({ rosterSize: outcomes.length, intendedCount, complete: intendedCount === outcomes.length })}\n`,
	)
	return intendedCount === outcomes.length ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
