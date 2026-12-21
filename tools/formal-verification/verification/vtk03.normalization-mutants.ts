// VTK-03 W7 - PRODUCTION-ADAPTER NORMALIZATION MUTATION CAMPAIGN.
//
// The verified finite core is deliberately free of JavaScript numeric
// semantics; those live in the production ADAPTER (`decideTwlRenewal`). A
// core-only proof therefore CANNOT reject a defect introduced by the adapter.
// This campaign closes that gap: each mutant is MECHANICALLY derived from the
// ACTUAL production adapter by one minimal textual edit, executed over the same
// numeric-edge corpus as the conservation witness, and compared against the
// frozen entry-source oracle. A mutant that the corpus does NOT distinguish
// would mean the corpus is blind to that defect, which fails the campaign.
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { decideTwlRenewalOracle } from "./vtk03.oracle"
import type { ProgressSensitiveRenewalPolicy, TWLRenewalPolicyInput } from "../../../apps/vscode/src/sdk/task-work-ledger/renewal-policy"

const ROOT = resolve(import.meta.dir, "../../..")
const PROD = join(ROOT, "apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts")

function extractSpan(text: string, symbol: string): string {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`export function ${symbol}(`))
	if (start < 0) throw new Error(`adapter declaration '${symbol}' not found`)
	const out: string[] = []
	for (let i = start; i < lines.length; i += 1) {
		out.push(lines[i]!)
		if (i > start && lines[i] === "}") return out.join("\n")
	}
	throw new Error("adapter span not terminated")
}

interface MutantSpec {
	readonly id: string
	readonly defect: string
	readonly from: string
	readonly to: string
}

const MUTANTS: MutantSpec[] = [
	{
		id: "N01-COMMITTED-RENEWALS-ALWAYS-ZERO",
		defect: "committed-renewal normalization replaced by an unconditional zero, so an exhausted budget can never be observed",
		from: "? Number.isFinite(input.committedRenewals)",
		to: "? false",
	},
	{
		id: "N02-EXHAUSTION-COMPARISON-REVERSED",
		defect: "`committedRenewals >= budget` replaced by `<=`, so the exhaustion direction is inverted",
		from: "coveredWork && committedRenewals >= budget",
		to: "coveredWork && committedRenewals <= budget",
	},
	{
		id: "N03-GRACE-BOUNDARY-INCLUSIVE",
		defect: "`committedRenewals < grace` replaced by `<=`, so the exact grace boundary earns a grace renewal instead of a recovery renewal",
		from: "committedRenewals < grace",
		to: "committedRenewals <= grace",
	},
]

const NUM = [-2, -1, -0, 0, 0.5, 1, 1.5, 2, 3, Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER]
const POLICIES: ProgressSensitiveRenewalPolicy[] = [
	{ enabled: true, graceRenewalsWithoutProgress: 1, strategyRecoveryAttempts: 1 },
	{ enabled: true, graceRenewalsWithoutProgress: 0, strategyRecoveryAttempts: 0 },
	{ enabled: true, graceRenewalsWithoutProgress: 2.5, strategyRecoveryAttempts: 1.5 },
]

function corpus(): Array<{ input: TWLRenewalPolicyInput; policy: ProgressSensitiveRenewalPolicy }> {
	const out: Array<{ input: TWLRenewalPolicyInput; policy: ProgressSensitiveRenewalPolicy }> = []
	for (const policy of POLICIES)
		for (const credits of NUM)
			for (const committed of NUM)
				for (const ownedWait of [false, true])
					for (const externalBlocker of [false, true])
						for (const coverage of ["covered", "unknown"] as const)
							out.push({
								policy,
								input: { committedRenewals: committed, receiptCredits: credits, coverage, ownedWait, externalBlocker },
							})
	return out
}

const cases = corpus()
const work = mkdtempSync(join(tmpdir(), "vtk03-norm-"))
const adapter = extractSpan(readFileSync(PROD, "utf8"), "decideTwlRenewal")
const productionPath = pathToFileURL(PROD).href

// ACT-CLINEMM-VTK03-NORMALIZATION-CAMPAIGN-BUN-MODULE-CACHE-REPAIR-01 — TWO PHASES.
//
// Bun (<= 1.4.2) caches a directory's entries on the FIRST module import from
// that directory when the path is reached through a symlink, as on macOS where
// `/tmp` -> `/private/tmp` and `TMPDIR` is a nix-shell directory below it. A
// module WRITTEN into that same directory AFTER the first import is therefore
// never found: `import()` fails with `Cannot find module '<dir>/N02-....ts'`.
// The incumbent loop materialized one mutant and immediately imported it, so
// mutants 2 and 3 were created after the directory had already been scanned.
//
// Phase 1 VALIDATES every anchor and MATERIALIZES every valid mutant file.
// Phase 2, and only after every intended module write has completed, IMPORTS
// and EVALUATES each mutant ONCE, in the same order, over the same corpus, with
// the same semantic discrimination. Nothing about the mutants, the oracle, the
// corpus or the acceptance condition changes: only WHEN the files are written.
interface MaterializedMutant {
	readonly mutant: MutantSpec
	readonly modulePath: string
}

let blind = 0
const materialized: MaterializedMutant[] = []
for (const mutant of MUTANTS) {
	// The anchor MUST occur EXACTLY ONCE in the executable span. A non-unique
	// anchor can be satisfied by a comment (or an earlier identical expression),
	// which produces an INERT mutant that looks like a blind corpus while the
	// executable code is untouched. That is a campaign defect, not a rejection.
	const occurrences = adapter.split(mutant.from).length - 1
	if (occurrences !== 1) {
		console.log(`  FAIL  ${mutant.id}=NOT_DERIVABLE (anchor occurs ${occurrences} times in the adapter; exactly one is required)`)
		blind += 1
		continue
	}
	const mutated = adapter.replace(mutant.from, mutant.to).replace("export function decideTwlRenewal(", "export function decideMutant(")
	const modulePath = join(work, `${mutant.id}.ts`)
	writeFileSync(
		modulePath,
		`import { classifyRenewalProgress, decideRenewalCore, renewalBudget, DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY, type ProgressSensitiveRenewalPolicy, type TWLRenewalPolicyInput, type TWLRenewalDecision } from ${JSON.stringify(productionPath)}\n\n${mutated}\n`,
		"utf8",
	)
	materialized.push({ mutant, modulePath })
}

// PHASE 2. EVERY module write is complete before this loop begins, so no import
// can depend on a file that a later iteration has yet to create.
let rejected = 0
for (const { mutant, modulePath } of materialized) {
	const mod = (await import(pathToFileURL(modulePath).href)) as {
		decideMutant: (input: TWLRenewalPolicyInput, policy?: ProgressSensitiveRenewalPolicy) => TWLRenewalDecision
	}
	let mismatches = 0
	let firstDiff = ""
	for (const c of cases) {
		const a = JSON.stringify(decideTwlRenewalOracle(c.input, c.policy))
		const b = JSON.stringify(mod.decideMutant(c.input, c.policy))
		if (a === b) continue
		mismatches += 1
		if (!firstDiff) firstDiff = `credits=${String(c.input.receiptCredits)} committed=${String(c.input.committedRenewals)} coverage=${c.input.coverage} oracle=${a} mutant=${b}`
	}
	if (mismatches > 0) {
		rejected += 1
		console.log(`  PASS  NORMALIZATION_MUTANT ${mutant.id}=REJECTED_BY_CORPUS (${mismatches}/${cases.length} cases diverge; first: ${firstDiff})`)
	} else {
		blind += 1
		console.log(`  FAIL  NORMALIZATION_MUTANT ${mutant.id}=NOT_REJECTED (${mutant.defect})`)
	}
}

console.log(`NORMALIZATION_CAMPAIGN mutants=${MUTANTS.length} rejected=${rejected} not_rejected=${blind}`)
process.exit(blind === 0 && rejected >= 2 ? 0 : 1)
