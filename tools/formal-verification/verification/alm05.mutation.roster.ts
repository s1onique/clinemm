/**
 * ALM-05 typed policy refusal — ORIGINAL 14-MUTANT ROSTER RUNNER (C9/R4 + W6).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * Applies the ORIGINAL 14 documented semantic mutations (verbatim from the
 * C5→C8 runner, no new mutant, no denominator change) each ONCE to an isolated
 * copy of the model, runs the pinned `dafny verify` directly, classifies the
 * result (a syntax/type/import error, a survived mutant, a missing output or a
 * timeout is NOT a kill) and proves the committed model bytes are untouched.
 *
 * Writes into `--out-dir` (the campaign invocation root):
 *   mutant.<ID>.log            the ACTUAL dafny verify output
 *   summary-mutant-roster.json derived per-mutant facts
 * Exit 0 ONLY when all 14 mutants are killed with the intended obligation.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { ALM05_MUTATION_IDS, ALM05_MUTATION_OBLIGATIONS } from "./alm05.composed.campaign.ts"

export const ALM05_MODEL_PATH = "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
export const ALM05_MODEL_SHA256 = "4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade"

export interface Alm05MutationSpec {
	readonly id: string
	readonly pattern: string
	readonly replacement: string
}

/** The ORIGINAL 14 mutations — exact source substitutions, unchanged. */
export const ALM05_MUTATIONS: readonly Alm05MutationSpec[] = [
	{
		id: "M01",
		pattern: "c.claimedClass == PolicyRefused &&\n  c.fromHostDecision &&",
		replacement: "c.claimedClass == PolicyRefused &&",
	},
	{
		id: "M02",
		pattern: "c.occurrenceCurrent &&\n  c.authorityGenerationCurrent &&",
		replacement: "",
	},
	{
		id: "M03",
		pattern: "c.reasonKnown &&\n  !c.reasonIsOperatorSentence",
		replacement: "!c.reasonIsOperatorSentence",
	},
	{
		id: "M04",
		pattern: "if AdmittedRefusal(c) then PolicyRefused",
		replacement: "if AdmittedRefusal(c) then ToolFailure",
	},
	{
		id: "M05",
		pattern: "AdmittedRefusal(c) && c.executedClaimsNoStart && c.dispatch == NotStarted",
		replacement: "AdmittedRefusal(c) && c.executedClaimsNoStart",
	},
	{
		id: "M06",
		pattern: "forall e :: e in entries ==> e.dispatch == NotStarted",
		replacement: "exists e :: e in entries && e.dispatch == NotStarted",
	},
	{
		id: "M07",
		pattern: "RecoveryPlan(false, false, false, false, true, indispensableBlocked)",
		replacement: "RecoveryPlan(true, false, false, false, true, indispensableBlocked)",
	},
	{
		id: "M08",
		pattern: "RecoveryPlan(false, false, false, false, true, indispensableBlocked)",
		replacement: "RecoveryPlan(false, true, false, false, true, indispensableBlocked)",
	},
	{
		id: "M09",
		pattern: "plan.continueIndependentAlternatives && independentAuthority",
		replacement: "plan.continueIndependentAlternatives || true",
	},
	{
		id: "M10",
		pattern: "priorRefusal && !freshAuthorityEstablished",
		replacement: "priorRefusal && freshAuthorityEstablished",
	},
	{
		id: "M11",
		pattern: "equivalentProven && !ambiguousIdentity",
		replacement: "equivalentProven",
	},
	{
		id: "M12",
		pattern: "if indispensableBlocked && !deliveredEvidence then false else deliveredEvidence",
		replacement: "true",
	},
	{
		id: "M13",
		pattern: '      "authorized_alternative_or_report_blocker",\n      false,\n      false',
		replacement: '      "authorized_alternative_or_report_blocker",\n      true,\n      false',
	},
	{
		id: "M14",
		pattern: 'if AdmittedRefusal(c) then "policy_refused"',
		replacement:
			'if AdmittedRefusal(c) || c.claimedClass == OperatorDeclined then "policy_refused"',
	},
] as const

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const SYNTAX_LIKE =
	/syntax error|type error|cannot resolve|unresolved import|unresolved identifier/i

export interface Alm05MutationOutcome {
	readonly id: string
	readonly intendedObligation: string
	readonly changedSha256: string
	readonly exit: number
	readonly killed: boolean
	readonly restored: boolean
	readonly cause: string
	readonly logSha256: string
}

interface RunOptions {
	readonly repoRoot: string
	readonly outDir: string
	readonly dafny: string
}

/** Execute the original 14-mutant roster. Returns the derived outcomes. */
export function runAlm05MutationRoster(options: RunOptions): readonly Alm05MutationOutcome[] {
	const modelAbs = join(options.repoRoot, ALM05_MODEL_PATH)
	const original = readFileSync(modelAbs, "utf8")
	const originalSha = sha256(original)
	if (originalSha !== ALM05_MODEL_SHA256) {
		throw new Error(`alm05_mutation_model_hash_mismatch:${originalSha}`)
	}
	const workDir = join(options.outDir, "mutant-work")
	mkdirSync(workDir, { recursive: true })
	const outcomes: Alm05MutationOutcome[] = []
	for (const spec of ALM05_MUTATIONS) {
		const obligation = ALM05_MUTATION_OBLIGATIONS[spec.id] ?? ""
		if (!ALM05_MUTATION_IDS.includes(spec.id)) {
			throw new Error(`alm05_mutation_unknown_id:${spec.id}`)
		}
		const occurrences = original.split(spec.pattern).length - 1
		if (occurrences < 1) {
			throw new Error(`alm05_mutation_pattern_arity:${spec.id}:${occurrences}`)
		}
		// The ORIGINAL runner substituted with `perl -e 's/\Q$pattern\E/$repl/'`
		// — FIRST occurrence only, no /g. `String.prototype.replace` with a
		// string pattern has the same first-occurrence semantics, so M06 (whose
		// pattern also appears in a later lemma precondition) mutates exactly
		// the function body at line 275, as the C8 M06.dfy copy did.
		const mutated = original.replace(spec.pattern, spec.replacement)
		if (mutated === original) {
			throw new Error(`alm05_mutation_no_change:${spec.id}`)
		}
		const copyPath = join(workDir, `${spec.id}.dfy`)
		writeFileSync(copyPath, mutated, "utf8")
		const child = spawnSync(options.dafny, ["verify", copyPath], {
			cwd: options.repoRoot,
			encoding: "utf8",
			timeout: 600_000,
		})
		const raw = `${child.stdout ?? ""}${child.stderr ?? ""}`
		const logText = `# ALM-05 C9 original mutant ${spec.id} (${obligation})\n# dafny verify ${spec.id}.dfy\n# exit=${child.status ?? -1}\n${raw}`
		writeFileSync(join(options.outDir, `mutant.${spec.id}.log`), logText, "utf8")
		const exit = child.status ?? -1
		const errorLines = raw
			.split("\n")
			.filter((line) => line.includes("Error"))
		const hasPostcondition = errorLines.some((line) => line.includes("postcondition"))
		const syntaxLike = SYNTAX_LIKE.test(errorLines.join("\n"))
		const timedOut = child.error !== undefined && child.error !== null
		let killed = exit !== 0 && errorLines.length >= 1 && hasPostcondition && !syntaxLike && !timedOut
		let cause = killed ? `postcondition:${obligation}` : ""
		if (exit === 0) {
			cause = "survived:exit0"
			killed = false
		} else if (errorLines.length === 0) {
			cause = `no_error_lines:exit${exit}`
			killed = false
		} else if (syntaxLike) {
			cause = `syntax_like:exit${exit}`
			killed = false
		} else if (!hasPostcondition) {
			cause = `no_postcondition_diagnostic:exit${exit}`
			killed = false
		}
		if (spec.id === "M14") {
			// The intended lemma-level diagnostic: the postcondition at line 433.
			const lemma = errorLines.find((line) => line.includes("M14.dfy(433,"))
			if (killed && lemma === undefined) {
				killed = false
				cause = "m14_intended_lemma_diagnostic_missing"
			}
		}
		// Restore proof: the COMMITTED model bytes must be byte-identical now.
		const afterSha = sha256(readFileSync(modelAbs, "utf8"))
		const restored = afterSha === ALM05_MODEL_SHA256
		outcomes.push({
			id: spec.id,
			intendedObligation: obligation,
			changedSha256: sha256(mutated),
			exit,
			killed,
			restored,
			cause: restored ? cause : `model_not_restored:${afterSha}`,
			logSha256: sha256(logText),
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
		process.stderr.write("alm05_mutation_roster: --out-dir is required\n")
		return 2
	}
	const repoRoot = process.cwd()
	const dafny = process.env.VTK_DAFNY_BIN?.trim() || "dafny"
	if (!existsSync(join(repoRoot, ALM05_MODEL_PATH))) {
		process.stderr.write(`alm05_mutation_roster: model missing at ${ALM05_MODEL_PATH}\n`)
		return 2
	}
	const outcomes = runAlm05MutationRoster({ repoRoot, outDir, dafny })
	const killedCount = outcomes.filter((o) => o.killed).length
	const restoredAll = outcomes.every((o) => o.restored)
	const summary = {
		schema: "ALM05_MUTANT_ROSTER_SUMMARY",
		rosterSize: outcomes.length,
		killedCount,
		restoredAll,
		modelSha256: ALM05_MODEL_SHA256,
		mutants: outcomes,
	}
	writeFileSync(join(outDir, "summary-mutant-roster.json"), JSON.stringify(summary, null, 2), "utf8")
	const complete =
		killedCount === ALM05_MUTATION_IDS.length &&
		outcomes.length === ALM05_MUTATION_IDS.length &&
		restoredAll
	process.stdout.write(
		`${JSON.stringify({ rosterSize: outcomes.length, killedCount, restoredAll, complete })}\n`,
	)
	return complete ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
