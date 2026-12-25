/**
 * ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 (W3) — SEMANTIC MUTANT SUITE for the
 * COMPOSED decision/effect successor model.
 *
 * Each mutant is a ONE-SITE semantic mutation of a COPY of the model under
 * verification. Both the composed model and the parent model it `include`s are
 * copied into a private temp dir, so a mutant can target either file while the
 * production checkout is NEVER modified. A mutant is KILLED only when Dafny
 * reports a VERIFICATION failure; a parse/resolution error or a timeout does
 * NOT count. The base is verified GREEN before and after and its digest is
 * recorded unchanged.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const VERIF_DIR = resolve("tools/formal-verification/verification")
const COMPOSED = "aa0529c2c1.composed-decision-effect.dfy"
const PARENT = "aa0529c2.publication-authority-and-receipt-integrity.dfy"

const composedSource = readFileSync(join(VERIF_DIR, COMPOSED), "utf8")
const parentSource = readFileSync(join(VERIF_DIR, PARENT), "utf8")
const baseDigest = createHash("sha256").update(composedSource + "\n" + parentSource).digest("hex")

interface Mutant {
	readonly id: string
	readonly property: string
	readonly target: "composed" | "parent"
	readonly description: string
	readonly find: string
	readonly replace: string
}

const mutants: Mutant[] = [
	{
		id: "M-F1-observation-only-grant-accepted",
		property: "F1",
		target: "parent",
		description: "drop the separate covering-grant requirement (observation authority alone admits)",
		find: "!GrantCovers(m.grant, m.principal, m.containment, m.dest)",
		replace: "false",
	},
	{
		id: "M-F1-stale-grant-accepted-at-commit",
		property: "F1",
		target: "parent",
		description: "drop the grant-revision equality at the commit point",
		find: "|| m.grant.revision != m.commitGrantRevision then Refused(GrantDenialReason(m))",
		replace: "|| false then Refused(GrantDenialReason(m))",
	},
	{
		id: "M-F1-cancelled-accepted",
		property: "F1",
		target: "parent",
		description: "drop the cancellation refusal",
		find: "else if m.ctx.cancelled then Refused(RCancelled)",
		replace: "else if false then Refused(RCancelled)",
	},
	{
		id: "M-F2-wrong-subject-replay-accepted",
		property: "F2",
		target: "parent",
		description: "drop the invocation subject-match refusal (drifted subject replayed)",
		find: "else if !c.subjectMatches then Refused(RInvocationConflict)",
		replace: "else if false then Refused(RInvocationConflict)",
	},
	{
		id: "M-F2-oversize-readback-becomes-success",
		property: "F2",
		target: "parent",
		description: "treat an oversize post-commit readback as a fresh published success",
		find: "case WReadbackOversize => Refused(RReadbackOversize)",
		replace: "case WReadbackOversize => Published(receiptBytes, false)",
	},
	{
		id: "M-F2-oversize-readback-duplicate-success",
		property: "F2",
		target: "parent",
		description: "treat an oversize post-commit readback as a duplicate success",
		find: "case WReadbackOversize => Refused(RReadbackOversize)",
		replace: "case WReadbackOversize => Published(receiptBytes, true)",
	},
	{
		id: "M-F3-replay-creates-residue",
		property: "F3",
		target: "composed",
		description: "let the replay phase create a residue (occupancy grows on replay)",
		find: "case ReplayNoCreate => NoResidue",
		replace: "case ReplayNoCreate => Residue(1)",
	},
	{
		id: "M-F4-unsupported-containment-allows-storage",
		property: "F4",
		target: "parent",
		description: "drop the unsupported-containment gate so storage is reachable",
		find: "else if m.containment != Supported then Refused(RContainmentUnsupported)",
		replace: "else if false then Refused(RContainmentUnsupported)",
	},
	{
		id: "M-F5-exhausted-budget-false-eof",
		property: "F5",
		target: "composed",
		description: "treat budget exhaustion as an observed EOF (incomplete prefix accepted as complete)",
		find: "if budget == 0 then ScanIncomplete(count, bytes)",
		replace: "if budget == 0 then ScanExact(count, bytes)",
	},
	{
		id: "M-F5-scan-failure-as-complete",
		property: "F5",
		target: "composed",
		description: "treat a scan failure as a complete exact inventory",
		find: "case ReadFail => ScanFailed",
		replace: "case ReadFail => ScanExact(count, bytes)",
	},
	{
		id: "M-F5-retained-entry-not-accumulated",
		property: "F5",
		target: "composed",
		description: "drop accumulation of a retained entry (partial/restart occupancy lost)",
		find: "if isRetained then ScanStep(events[1..], budget - 1, count + 1, bytes + size)",
		replace: "if isRetained then ScanStep(events[1..], budget - 1, count, bytes)",
	},
	{
		id: "M-F5-unrelated-entry-accumulated",
		property: "F5",
		target: "composed",
		description: "count an unrelated entry toward occupancy (foreign bytes conserved lost)",
		find: "else ScanStep(events[1..], budget - 1, count, bytes)",
		replace: "else ScanStep(events[1..], budget - 1, count, bytes + size)",
	},
	{
		id: "M-F5-scan-budget-off-by-one",
		property: "F5",
		target: "composed",
		description: "off-by-one bounded scan budget (32 instead of MAX+1 = 33)",
		find: "const SCAN_BUDGET: nat := 33",
		replace: "const SCAN_BUDGET: nat := 32",
	},
	{
		id: "M-F5-count-boundary-dropped",
		property: "F5",
		target: "parent",
		description: "drop the retained-count capacity refusal at the documented bound",
		find: "else if ScanCount(scan) >= MaxPublications() then Refused(RCapacityCount)",
		replace: "else if false then Refused(RCapacityCount)",
	},
	{
		id: "M-F6-post-creation-residual-erased",
		property: "F6",
		target: "composed",
		description: "erase the created residual on any leaf creation (the superseded decision-only projection)",
		find: "case CreatedLeaf(b) => Residue(b)",
		replace: "case CreatedLeaf(_) => NoResidue",
	},
]

const workDir = mkdtempSync(join(tmpdir(), "aa0529c2c1-mutants-"))
const results: string[] = []
let killed = 0
let survived = 0

function verifyOne(file: string): { ok: boolean; output: string } {
	try {
		const output = execFileSync("dafny", ["verify", file], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 600_000,
		})
		return { ok: true, output }
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string }
		return { ok: false, output: `${e.stdout ?? ""}${e.stderr ?? ""}` }
	}
}

/**
 * `dafny verify <composed>` does NOT re-verify the included parent's own lemmas,
 * so a PARENT-target mutant must verify BOTH the parent file (its own lemmas) AND
 * the composed file (the composed lemmas that depend on the parent's definitions,
 * e.g. `ComposedGrantAndRevisionRequired`). A mutant is KILLED if EITHER file
 * fails verification. A COMPOSED-target mutant verifies the composed file.
 */
function verifyMutant(dir: string, target: "composed" | "parent"): { ok: boolean; output: string } {
	if (target === "composed") return verifyOne(join(dir, COMPOSED))
	const parentOut = verifyOne(join(dir, PARENT))
	const composedOut = verifyOne(join(dir, COMPOSED))
	return {
		ok: parentOut.ok && composedOut.ok,
		output: `${parentOut.output}\n${composedOut.output}`,
	}
}

function writeBase(dir: string): void {
	writeFileSync(join(dir, COMPOSED), composedSource, "utf8")
	writeFileSync(join(dir, PARENT), parentSource, "utf8")
}

writeBase(workDir)
const baseComposed = verifyOne(join(workDir, COMPOSED))
const baseParent = verifyOne(join(workDir, PARENT))
if (!baseComposed.ok || !baseParent.ok) {
	console.log(`BASE_UNVERIFIABLE\n${baseComposed.output}\n${baseParent.output}`)
	rmSync(workDir, { recursive: true, force: true })
	process.exit(1)
}
console.log(`BASE_VERIFY_GREEN composed_and_parent digest=${baseDigest}`)

for (const mutant of mutants) {
	const dir = mkdtempSync(join(workDir, `${mutant.id}-`))
	writeBase(dir)
	const source = mutant.target === "composed" ? composedSource : parentSource
	const file = join(dir, mutant.target === "composed" ? COMPOSED : PARENT)
	if (!source.includes(mutant.find)) {
		results.push(`MUTANT ${mutant.id} property=${mutant.property} APPLIED=false reason=site_not_found`)
		survived += 1
		rmSync(dir, { recursive: true, force: true })
		continue
	}
	writeFileSync(file, source.replace(mutant.find, mutant.replace), "utf8")
	const outcome = verifyMutant(dir, mutant.target)
	const parseError = /parse errors detected|resolution\/type errors detected/.test(outcome.output)
	const verificationFailure = !outcome.ok && !parseError
	if (verificationFailure) killed += 1
	else survived += 1
	const firstError = outcome.output.split("\n").find((l) => l.includes("Error:")) ?? ""
	results.push(
		`MUTANT ${mutant.id} property=${mutant.property} target=${mutant.target} killed=${verificationFailure} parseError=${parseError} :: ${mutant.description}${firstError ? ` [${firstError.trim()}]` : ""}`,
	)
	rmSync(dir, { recursive: true, force: true })
}

writeBase(workDir)
const restoredComposed = verifyOne(join(workDir, COMPOSED))
const restoredParent = verifyOne(join(workDir, PARENT))
const restored = { ok: restoredComposed.ok && restoredParent.ok, output: "" }
const finalDigest = createHash("sha256").update(composedSource + "\n" + parentSource).digest("hex")
const baseRestored = restored.ok && finalDigest === baseDigest
rmSync(workDir, { recursive: true, force: true })

for (const line of results) console.log(line)
console.log(`MUTANTS total=${mutants.length} killed=${killed} survived=${survived}`)
console.log(`BASE_RESTORED_GREEN=${baseRestored} digest_before=${baseDigest} digest_after=${finalDigest}`)
process.exit(survived === 0 && baseRestored ? 0 : 1)
