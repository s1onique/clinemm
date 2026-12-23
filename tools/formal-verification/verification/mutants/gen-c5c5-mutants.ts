/**
 * ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
 * SUCCESSOR SEMANTIC MUTANT GENERATOR.
 *
 * WHY A GENERATOR. The successor mutants are single-point semantic mutations of
 * the verified successor model. Generating them by a mechanical substitution
 * (instead of hand-copying 640 lines twelve times) keeps each mutant provably a
 * ONE-CHANGE variant of the qualified model: every substitution is asserted to
 * apply EXACTLY ONCE, and the generated file is otherwise byte-identical.
 *
 * The generated mutants are COMMITTED artifacts (the gate verifies the committed
 * bytes); this script is the reproducible derivation.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "..", "opd01c5c5.source-admission-successor.dfy")
const source = readFileSync(MODEL, "utf8")

interface Mutant {
	readonly id: string
	readonly file: string
	readonly obligation: string
	readonly from: string
	readonly to: string
}

const MUTANTS: readonly Mutant[] = [
	{
		id: "c5c5_m1",
		file: "opd01c5c5_m1.digest_ignored.dfy",
		obligation: "P1 — changed bytes of the same subject would inherit admission",
		from: "    s.key == r.subjectKey && s.digest == r.subjectDigest && ScopeCovers(r.scope, deps)",
		to: "    s.key == r.subjectKey && ScopeCovers(r.scope, deps) // MUTANT M1: digest identity ignored",
	},
	{
		id: "c5c5_m2",
		file: "opd01c5c5_m2.scope_ignored.dfy",
		obligation: "P1 — an UNBOUND dependency would be admitted",
		from: "    forall d :: d in deps ==> d in scope",
		to: "    true // MUTANT M2: dependency scope ignored",
	},
	{
		id: "c5c5_m3",
		file: "opd01c5c5_m3.partial_evidence_admits.dfy",
		obligation: "P2 — PARTIAL evidence would admit a successor",
		from: "    e.semanticVerified && e.executableCorrespondence && e.mutantsRejected",
		to: "    e.semanticVerified || e.executableCorrespondence || e.mutantsRejected // MUTANT M3",
	},
	{
		id: "c5c5_m4",
		file: "opd01c5c5_m4.authority_ignored.dfy",
		obligation: "P2 — evidence alone would admit WITHOUT the authorized lineage transition",
		from: "    if EvidenceComplete(e) && authority then Ledger(l.receipts + [candidate]) else l",
		to: "    if EvidenceComplete(e) then Ledger(l.receipts + [candidate]) else l // MUTANT M4: authority ignored",
	},
	{
		id: "c5c5_m5",
		file: "opd01c5c5_m5.observation_changes_verdict.dfy",
		obligation: "P4 — the observation would alter the governing verdict",
		from: "    var v := C8.Admits(st, arriving);\n    var cap := CaptureOf(st, arriving, recorded, matches, rc);",
		to: "    var v := C8.Admits(st, arriving) || (recorded && matches == 1); // MUTANT M5\n    var cap := CaptureOf(st, arriving, recorded, matches, rc);",
	},
	{
		id: "c5c5_m6",
		file: "opd01c5c5_m6.absent_reason_defaulted.dfy",
		obligation: "P5 — an ABSENT reason would be defaulted into a recognised class",
		from: "    if r.AbsentString? then ReasonUnknown",
		to: "    if r.AbsentString? then ReasonCompleted // MUTANT M6: absent defaulted",
	},
	{
		id: "c5c5_m7",
		file: "opd01c5c5_m7.freeform_not_redacted.dfy",
		obligation: "P5 — a FREE-FORM value would be recorded as a recognised class instead of REDACTED",
		from: "    else if !RecognizeLegacyReason(r.s) then ReasonRedacted",
		to: "    else if !RecognizeLegacyReason(r.s) then ReasonError // MUTANT M7: free-form not redacted",
	},
	{
		id: "c5c5_m8",
		file: "opd01c5c5_m8.ambiguous_matches_bind.dfy",
		obligation: "P5 — AMBIGUOUS attribution evidence would be stated as correlated",
		from: "    else if matches == 1 then (RuntimeTerminalRecord, BoundExactOccurrence)",
		to: "    else if matches >= 1 then (RuntimeTerminalRecord, BoundExactOccurrence) // MUTANT M8: ambiguous binds",
	},
	{
		id: "c5c5_m9",
		file: "opd01c5c5_m9.partial_promoted_to_pass.dfy",
		obligation: "P6 — a PARTIAL verification outcome would be promoted to PASS",
		from: "    else if (exists i :: 0 <= i < |outcomes| && outcomes[i] == Partial) then Partial",
		to: "    else if (exists i :: 0 <= i < |outcomes| && outcomes[i] == Partial) then Pass // MUTANT M9: partial promoted",
	},
	{
		id: "c5c5_m10",
		file: "opd01c5c5_m10.empty_roster_passes.dfy",
		obligation: "P6 — an EMPTY verification roster would yield a vacuous PASS",
		from: "    if |outcomes| == 0 then Unavailable",
		to: "    if |outcomes| == 0 then Pass // MUTANT M10: vacuous success",
	},
	{
		id: "c5c5_m11",
		file: "opd01c5c5_m11.idle_predicate_generalized.dfy",
		obligation: "P3 — one observed non-idle predicate generalized to every lifecycle state",
		from: "  function Admitted(st: C8.State, arriving: C8.OptRun): bool { C8.Admits(st, arriving) }",
		to: "  function Admitted(st: C8.State, arriving: C8.OptRun): bool { if st.phase == C8.Idle then false else C8.Admits(st, arriving) } // MUTANT M11",
	},
	{
		id: "c5c5_m12",
		file: "opd01c5c5_m12.diagnostic_side_effect.dfy",
		obligation: "P4 — the diagnostic would add a side effect to the functional state updater",
		from: "    (v, C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase), cap)",
		to: "    (v, (if cap.YesCapture? && !v then C8.Supersede(C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase)) else C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase)), cap) // MUTANT M12",
	},
]

function occurrences(haystack: string, needle: string): number {
	let count = 0
	let index = haystack.indexOf(needle)
	while (index >= 0) {
		count += 1
		index = haystack.indexOf(needle, index + needle.length)
	}
	return count
}

const includeFromVerificationDir = 'include "opd01c3c8.terminal-admission-atomicity.dfy"'
const includeFromMutantDir = 'include "../opd01c3c8.terminal-admission-atomicity.dfy"'

let generated = 0
for (const m of MUTANTS) {
	const base = source.replace(includeFromVerificationDir, includeFromMutantDir)
	const hits = occurrences(base, m.from)
	if (hits !== 1) {
		throw new Error(`mutant ${m.id}: substitution must apply EXACTLY once, applied ${hits} time(s)`)
	}
	const mutated = base.replace(m.from, m.to)
	const header = [
		`// MUTANT ${m.id} of tools/formal-verification/verification/opd01c5c5.source-admission-successor.dfy`,
		`// Intended rejection obligation: ${m.obligation}`,
		"// The gate REQUIRES this file to fail verification on its intended postcondition.",
		"",
	].join("\n")
	writeFileSync(join(HERE, m.file), `${header}${mutated}`, "utf8")
	generated += 1
	console.log(`WROTE ${m.file}`)
}
console.log(`GENERATED=${generated}`)
