/**
 * ACT-CLINEMM-AA-05-29-C1 — SEMANTIC MUTANT SUITE.
 *
 * Each mutant is a ONE-SITE semantic mutation of a COPY of the successor model.
 * A mutant is KILLED only when Dafny reports a VERIFICATION failure (a parse
 * error or a timeout does NOT count as a killed mutant). The frozen source is
 * never modified: the suite copies, mutates the copy, verifies, then restores
 * the base and re-verifies it GREEN, recording the base digest before and after.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const basePath = resolve(
	process.argv[2] ?? "tools/formal-verification/verification/aa0529c1.bounded-session-evidence-publication.dfy",
)
const baseSource = readFileSync(basePath, "utf8")
const baseDigest = createHash("sha256").update(baseSource).digest("hex")

interface Mutant {
	readonly id: string
	readonly property: string
	readonly description: string
	readonly find: string
	readonly replace: string
}

const mutants: Mutant[] = [
	{
		id: "M1-observation-only-grants-publish",
		property: "P1",
		description: "drop the SEPARATE publication-capability requirement",
		find: "else if !p.hasCapability then DRefused(RDestinationUnavailable)",
		replace: "else if false then DRefused(RDestinationUnavailable)",
	},
	{
		id: "M2-wrong-task-or-session",
		property: "P2",
		description: "drop the same-principal requirement between the two capabilities",
		find: "else if !SamePrincipal(o.principal, p.principal) then DRefused(RPrincipalMismatch)",
		replace: "else if false then DRefused(RPrincipalMismatch)",
	},
	{
		id: "M3-stale-or-disposed-destination",
		property: "P2",
		description: "drop the live-destination-incarnation requirement",
		find: "else if !p.destinationLive then DRefused(RIncarnationLost)",
		replace: "else if false then DRefused(RIncarnationLost)",
	},
	{
		id: "M4-request-data-selects-identity",
		property: "P2",
		description: "let request correlation data select the minted session identity",
		find: 'HostIdentity(hostSession, hostTask, key, "custody-observation-" + key)',
		replace: 'HostIdentity(operationId, hostTask, key, "custody-observation-" + key)',
	},
	{
		id: "M5-partial-observation-upgraded",
		property: "P3",
		description: "drop the COMPLETE-observation requirement",
		find: "else if i.status != Complete then DRefused(RObsNotComplete)",
		replace: "else if false then DRefused(RObsNotComplete)",
	},
	{
		id: "M6-subject-identity-not-required",
		property: "P3",
		description: "accept an observation with no valid head identity as a subject",
		find: "function SubjectUsable(s: Subject): bool { s.headValid && s.treeValid }",
		replace: "function SubjectUsable(s: Subject): bool { true }",
	},
	{
		id: "M7-failed-write-mints-success",
		property: "P4",
		description: "drop the failed-write refusal",
		find: "else if adapter.AdapterFault? && adapter.reason == RWriteFailed then DRefused(RWriteFailed)",
		replace: "else if false then DRefused(RWriteFailed)",
	},
	{
		id: "M8-collision-accepted",
		property: "P4",
		description: "drop the collision refusal",
		find: "else if adapter.AdapterFault? && adapter.reason == RCollision then DRefused(RCollision)",
		replace: "else if false then DRefused(RCollision)",
	},
	{
		id: "M9-capacity-bound-dropped",
		property: "P4",
		description: "drop the bounded-publication refusal",
		find: "else if !capacityOk then DRefused(RCapacityExceeded)",
		replace: "else if false then DRefused(RCapacityExceeded)",
	},
	{
		id: "M10-digest-treated-as-authority",
		property: "P5",
		description: "treat a durable digest as independent authority",
		find: "function IsAuthoritative(r: Receipt): bool { r.hostAnchor }",
		replace: "function IsAuthoritative(r: Receipt): bool { r.digestBound }",
	},
	{
		id: "M11-refusal-fallback-accepted",
		property: "P6",
		description: "permit a fallback destination after a denial",
		find: "!e.incumbentContractBroken && !e.fallbackDestinationUsed &&",
		replace: "!e.incumbentContractBroken && true &&",
	},
	{
		id: "M12-model-only-counted-as-occurrence",
		property: "P7",
		description: "count a model-only witness as a positive occurrence",
		find: "else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CCountPositive(rows[1..])",
		replace: "else (if rows[0].kind == K_ModelOnlyWitness then 1 else 0) + CCountPositive(rows[1..])",
	},
	{
		id: "M13-readback-not-required",
		property: "P4",
		description: "publish without a matching readback",
		find: "else if !readbackOk then DRefused(RReadbackMismatch)",
		replace: "else if false then DRefused(RReadbackMismatch)",
	},
]

const workDir = mkdtempSync(join(tmpdir(), "aa0529c1-mutants-"))
const results: string[] = []
let killed = 0
let survived = 0

function verify(path: string): { ok: boolean; output: string } {
	try {
		const output = execFileSync("dafny", ["verify", path], {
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

const baseVerify = verify(basePath)
if (!baseVerify.ok) {
	console.log(`BASE_UNVERIFIABLE\n${baseVerify.output}`)
	process.exit(1)
}
console.log(`BASE_VERIFY_GREEN digest=${baseDigest}`)

for (const mutant of mutants) {
	if (!baseSource.includes(mutant.find)) {
		results.push(`MUTANT ${mutant.id} property=${mutant.property} APPLIED=false reason=site_not_found`)
		survived += 1
		continue
	}
	const mutated = baseSource.replace(mutant.find, mutant.replace)
	const path = join(workDir, `${mutant.id}.dfy`)
	writeFileSync(path, mutated, "utf8")
	const outcome = verify(path)
	const parseError = /parse errors detected|resolution\/type errors detected/.test(outcome.output)
	const verificationFailure = !outcome.ok && !parseError
	if (verificationFailure) killed += 1
	else survived += 1
	results.push(
		`MUTANT ${mutant.id} property=${mutant.property} killed=${verificationFailure} parseError=${parseError} :: ${mutant.description}`,
	)
}

rmSync(workDir, { recursive: true, force: true })

const restored = verify(basePath)
const finalDigest = createHash("sha256").update(readFileSync(basePath, "utf8")).digest("hex")
const baseRestored = restored.ok && finalDigest === baseDigest

for (const line of results) console.log(line)
console.log(`MUTANTS total=${mutants.length} killed=${killed} survived=${survived}`)
console.log(`BASE_RESTORED_GREEN=${baseRestored} digest_before=${baseDigest} digest_after=${finalDigest}`)
process.exit(survived === 0 && baseRestored ? 0 : 1)
