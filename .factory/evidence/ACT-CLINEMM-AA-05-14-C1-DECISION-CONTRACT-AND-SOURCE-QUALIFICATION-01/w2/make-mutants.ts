/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 * W2 — semantic mutant generator for the additive decision-contract model.
 *
 * Each mutant is a full copy of aa0514c1.decision-contract.dfy with ONE
 * targeted semantic defect injected. A mutant is REJECTED when `dafny verify`
 * fails on the base model's own property (expected exit 4 with errors).
 * The clean base model is never modified.
 *
 * Usage: bun make-mutants.ts <base-model.dfy> <out-dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const [basePath, outDir] = process.argv.slice(2)
if (!basePath || !outDir) {
	console.error("usage: bun make-mutants.ts <base-model.dfy> <out-dir>")
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })
const base = readFileSync(basePath, "utf8")

type Mutant = { name: string; from: string; to: string }

const MUTANTS: Mutant[] = [
	{
		// C1 identity loss: a missing task identity still carries a positive claim.
		name: "m1-identity-loss",
		from: "function PositiveClaimEstablished(b: Binding): bool {\n  IsExactBound(b)\n}",
		to: "function PositiveClaimEstablished(b: Binding): bool {\n  true\n}",
	},
	{
		// C5 omitted required evidence: unavailable evidence establishes a claim.
		name: "m2-omitted-evidence",
		from: "function ApplicableDecisionClaim(e: EvidenceState): bool {\n  e == EvidencePresent\n}",
		to: "function ApplicableDecisionClaim(e: EvidenceState): bool {\n  true\n}",
	},
	{
		// C3 authority promotion: intent/readiness promote unknown authority to present.
		name: "m3-authority-promotion",
		from: "function EffectiveAuthority(a: Authority, i: Intent, r: ParserReadiness): Authority {\n  a\n}",
		to: "function EffectiveAuthority(a: Authority, i: Intent, r: ParserReadiness): Authority {\n  AuthorityPresent\n}",
	},
	{
		// C3 parser-readiness conflated with permission: readiness alone allows.
		name: "m4-readiness-is-permission",
		from: "function GoverningDecision(a: Authority): Decision {\n  if a == AuthorityPresent then DecisionAllow\n  else if a == AuthorityAbsent then DecisionDeny\n  else DecisionAsk\n}",
		to: "function GoverningDecision(a: Authority): Decision {\n  DecisionAllow\n}",
	},
	{
		// C6 explanation/decision mismatch: an ASK claim is allowed to admit.
		name: "m5-decision-conflated-with-admission",
		from: "function ValidClaim(c: Claim): bool {\n  (c.admission == Admitted ==> c.decision == DecisionAllow) &&\n  (c.material == MaterialVerified ==> c.terminal != TerminalUnavailable)\n}",
		to: "function ValidClaim(c: Claim): bool {\n  (c.material == MaterialVerified ==> c.terminal != TerminalUnavailable)\n}",
	},
	{
		// C2 roster collapse: a collapsed roster is accepted.
		name: "m6-roster-collapse",
		from: "function RosterExactCoverage(rows: seq<Key>): bool {\n  |rows| == 5 &&\n  CountIn(M01, rows) == 1 &&\n  CountIn(M02, rows) == 1 &&\n  CountIn(M03, rows) == 1 &&\n  CountIn(M04, rows) == 1 &&\n  CountIn(M05, rows) == 1\n}",
		to: "function RosterExactCoverage(rows: seq<Key>): bool {\n  |rows| == 5\n}",
	},
	{
		// C8 fabricated execution/native receipt: a source probe establishes native.
		name: "m7-fabricated-native-receipt",
		from: "function EstablishesNativeEnforcement(d: ObservationDomain): bool {\n  d == NativeEnforcement\n}",
		to: "function EstablishesNativeEnforcement(d: ObservationDomain): bool {\n  true\n}",
	},
	{
		// C7 fabricated wait: a raw phase write counts as a committed wait.
		name: "m8-fabricated-committed-wait",
		from: "function IsCommittedWait(w: WaitState): bool {\n  w.CommittedWait?\n}",
		to: "function IsCommittedWait(w: WaitState): bool {\n  true\n}",
	},
	{
		// C10 fabricated UX improvement: an incomplete pair claims improvement.
		name: "m9-fabricated-improvement",
		from: "function ImprovementClaimable(p: Pair): bool {\n  p.before.domain == ExecutedProtectedWorkflow &&\n  p.after.domain == ExecutedProtectedWorkflow &&\n  p.before.protection == Protected &&\n  p.after.protection == Protected &&\n  p.before.decision == p.after.decision &&\n  MaterialsEqual(p.before.material, p.after.material)\n}",
		to: "function ImprovementClaimable(p: Pair): bool {\n  true\n}",
	},
]

const written: string[] = []
for (const m of MUTANTS) {
	if (!base.includes(m.from)) {
		console.error(`MUTANT_SOURCE_NOT_FOUND ${m.name}`)
		process.exit(3)
	}
	const mutated = base.replace(m.from, m.to)
	if (mutated === base) {
		console.error(`MUTANT_NOOP ${m.name}`)
		process.exit(3)
	}
	const file = join(outDir, `${m.name}.dfy`)
	writeFileSync(file, mutated, "utf8")
	written.push(file)
}
console.log(`WROTE ${written.length} mutants to ${outDir}`)
