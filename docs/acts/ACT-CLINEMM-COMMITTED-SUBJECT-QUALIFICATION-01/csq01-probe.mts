/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-01, W3) —
 * BOUNDED APPLICABILITY PROBE.
 *
 * EVIDENCE CLASS: EXECUTABLE_PROBE. This is NOT production code and it is NOT
 * a production qualification decision. It answers one question: given the
 * observations this ACT actually recorded, does the committed-subject
 * conjunction
 *
 *     Q(T,C,G) = E(C) & A(T,C) & X(G,C) & P(G)
 *
 * hold, and if not, WHICH conjunct fails? Rejecting substituted evidence here
 * is a property of the PROBE, not evidence that the production consumer
 * already encodes this predicate.
 *
 * Usage: bun csq01-probe.mts <repository-root>
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"

const REPO = process.argv[2] ?? process.cwd()

function git(args: string[], cwd: string = REPO): { ok: boolean; out: string } {
	try {
		const out = execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
		return { ok: true, out: out.trim() }
	} catch (error) {
		const failure = error as { stdout?: string }
		return { ok: false, out: String(failure.stdout ?? "").trim() }
	}
}

/** The AUTHORIZED gate definition inputs. Changing any of them changes the gate. */
const GATE_DEFINITION_PATHS = [
	"apps/vscode/package.json",
	"apps/vscode/scripts/build-proto.mjs",
	"apps/vscode/tsconfig.json",
	"apps/vscode/tsconfig.vscode-compat.json",
]

const AUTHORIZED_EXECUTABLE = "bun"
const AUTHORIZED_ARGV = ["run", "check-types"]

interface Subject {
	readonly commit: string
	readonly tree: string
	readonly objectType: string
}

/** E(C): does this revision resolve to an actual commit object? */
function resolveSubject(rev: string): Subject | undefined {
	const commit = git(["--no-replace-objects", "rev-parse", "--verify", `${rev}^{commit}`])
	if (!commit.ok) return undefined
	const objectType = git(["--no-replace-objects", "cat-file", "-t", commit.out])
	const tree = git(["--no-replace-objects", "rev-parse", "--verify", `${commit.out}^{tree}`])
	if (!objectType.ok || !tree.ok) return undefined
	if (objectType.out !== "commit") return undefined
	return { commit: commit.out, tree: tree.out, objectType: objectType.out }
}

/**
 * The gate DEFINITION identity at a commit: the sorted (blob oid, path) manifest
 * of every authorized definition input, hashed. A commit that rewrites the gate
 * script into a no-op therefore has a DIFFERENT definition digest, so evidence
 * produced by it is evidence for a different gate.
 */
function gateDefinitionDigest(commit: string): string | undefined {
	const proto = git(["--no-replace-objects", "ls-tree", "-r", "--name-only", commit, "--", "apps/vscode/proto"])
	if (!proto.ok) return undefined
	const paths = [...GATE_DEFINITION_PATHS, ...proto.out.split("\n").filter((p) => p.length > 0)].sort()
	const manifest: string[] = []
	for (const path of paths) {
		const oid = git(["--no-replace-objects", "rev-parse", "--verify", `${commit}:${path}`])
		if (!oid.ok) return undefined
		manifest.push(`${oid.out} ${path}`)
	}
	return createHash("sha256").update(manifest.join("\n")).digest("hex")
}

interface Observation {
	readonly label: string
	readonly repositoryIdentity: string
	readonly subjectCommit: string
	readonly subjectTree: string
	/** The tree actually materialized in the evaluation worktree. */
	readonly evaluationTree: string
	/** Count of tracked changes in the evaluation worktree. MUST be 0. */
	readonly evaluationTrackedDelta: number
	readonly gateDefinitionDigest: string
	readonly executable: string
	readonly argv: readonly string[]
	/** The observed terminal exit status. */
	readonly exitCode: number
}

interface Decision {
	readonly label: string
	readonly E: boolean
	readonly repositoryMatch: boolean
	readonly A: boolean
	readonly X: boolean
	readonly P: boolean
	readonly Q: boolean
	readonly refusedFor: string | undefined
}

const here = git(["rev-parse", "--show-toplevel"]).out
const admittedSubjectCommit = "3cd483f4bb60aba039e32ae47bb6df56b3178b95"
const admitted = resolveSubject(admittedSubjectCommit)
if (admitted === undefined) throw new Error("the admitted subject does not resolve to a commit")
const authorizedDigest = gateDefinitionDigest(admitted.commit)
if (authorizedDigest === undefined) throw new Error("the authorized gate definition cannot be resolved")

const contract = {
	repositoryIdentity: here,
	admittedSubjectCommit: admitted.commit,
	admittedSubjectTree: admitted.tree,
	gateDefinitionDigest: authorizedDigest,
}

const defective = resolveSubject("fc1cbf400f2dac9152e0178d7c2103e87b36a05a")
if (defective === undefined) throw new Error("the defective subject does not resolve to a commit")
const predatingSubject = resolveSubject("3c5cddc564502d62063912bb7a86f7076f97727b")
if (predatingSubject === undefined) throw new Error("the entry head does not resolve")
const substitutedGateDigest = gateDefinitionDigest(defective.commit)
if (substitutedGateDigest === undefined) throw new Error("the substituted gate definition cannot be resolved")
// The COMMITTED subject whose gate definition was rewritten to `true`.
const tamperedGate = resolveSubject("f81f950bdb9bd7dd86f295e80c5b10425a64492c")
if (tamperedGate === undefined) throw new Error("the gate-substituted subject does not resolve")
const tamperedGateDigest = gateDefinitionDigest(tamperedGate.commit)
if (tamperedGateDigest === undefined) throw new Error("the tampered gate definition cannot be resolved")

function decide(observation: Observation): Decision {
	const subject = resolveSubject(observation.subjectCommit)
	const E = subject !== undefined && subject.tree === observation.subjectTree
	const repositoryMatch = observation.repositoryIdentity === contract.repositoryIdentity
	const A =
		repositoryMatch &&
		observation.subjectCommit === contract.admittedSubjectCommit &&
		observation.subjectTree === contract.admittedSubjectTree
	const X =
		E &&
		observation.evaluationTree === observation.subjectTree &&
		observation.evaluationTrackedDelta === 0 &&
		observation.gateDefinitionDigest === contract.gateDefinitionDigest &&
		observation.executable === AUTHORIZED_EXECUTABLE &&
		observation.argv.length === AUTHORIZED_ARGV.length &&
		observation.argv.every((arg, index) => arg === AUTHORIZED_ARGV[index])
	const P = observation.exitCode === 0
	let refusedFor: string | undefined
	if (!E) {
		refusedFor = "commit_absent_or_not_a_commit"
	} else if (!repositoryMatch) {
		refusedFor = "repository_mismatch"
	} else if (!A) {
		refusedFor = "not_the_admitted_subject"
	} else if (observation.evaluationTrackedDelta !== 0) {
		refusedFor = "uncommitted_implementation_changes"
	} else if (observation.evaluationTree !== observation.subjectTree) {
		refusedFor = "subject_mismatch"
	} else if (!X) {
		refusedFor = "gate_not_authorized"
	} else if (!P) {
		refusedFor = "gate_failed"
	}
	return { label: observation.label, E, repositoryMatch, A, X, P, Q: E && A && X && P, refusedFor }
}

const positive: Observation = {
	label: "A  correct subject + authorized gate",
	repositoryIdentity: contract.repositoryIdentity,
	subjectCommit: contract.admittedSubjectCommit,
	subjectTree: contract.admittedSubjectTree,
	evaluationTree: contract.admittedSubjectTree,
	evaluationTrackedDelta: 0,
	gateDefinitionDigest: contract.gateDefinitionDigest,
	executable: AUTHORIZED_EXECUTABLE,
	argv: AUTHORIZED_ARGV,
	exitCode: 0,
}

const observations: readonly Observation[] = [
	positive,
	{
		...positive,
		label: "B  defective subject + same authorized gate",
		subjectCommit: defective.commit,
		subjectTree: defective.tree,
		evaluationTree: defective.tree,
		exitCode: 2,
	},
	{
		...positive,
		label: "C  correct subject + unrelated SUCCESSFUL command",
		executable: "/usr/bin/true",
		argv: [],
		exitCode: 0,
	},
	{
		...positive,
		label: "D  admitted subject claimed, materialized from B's tree",
		evaluationTree: defective.tree,
		exitCode: 0,
	},
	{
		...positive,
		label: "E  modified gate definition that always succeeds",
		gateDefinitionDigest: tamperedGateDigest,
		exitCode: 0,
	},
	{
		...positive,
		label: "F  required implementation commit absent",
		subjectCommit: "0000000000000000000000000000000000000000",
		subjectTree: "0000000000000000000000000000000000000000",
	},
	{
		...positive,
		label: "W3.2a unrelated commit in the same repository",
		subjectCommit: predatingSubject.commit,
		subjectTree: predatingSubject.tree,
		evaluationTree: predatingSubject.tree,
	},
	{
		...positive,
		label: "W3.2b commit claimed from another repository",
		repositoryIdentity: "/tmp/not-this-repository",
	},
	{
		...positive,
		label: "W3.2c uncommitted implementation changes after subject",
		evaluationTrackedDelta: 1,
	},
]

const decisions = observations.map(decide)

const pad = (text: string, width: number): string => text.padEnd(width)
const flag = (value: boolean): string => (value ? "1" : "0")

console.log("REPOSITORY_IDENTITY=" + contract.repositoryIdentity)
console.log("ADMITTED_SUBJECT=" + contract.admittedSubjectCommit)
console.log("ADMITTED_SUBJECT_TREE=" + contract.admittedSubjectTree)
console.log("TAMPERED_GATE_SUBJECT=" + tamperedGate.commit)
console.log("AUTHORIZED_GATE_DEFINITION_DIGEST=" + contract.gateDefinitionDigest)
console.log("GATE_DEFINITION_DIGEST_OF_TYPE_DEFECT_SUBJECT=" + substitutedGateDigest)
console.log("GATE_DEFINITION_DIGEST_OF_TAMPERED_GATE_SUBJECT=" + tamperedGateDigest)
console.log("GATE_DEFINITION_TAMPER_DETECTED=" + String(tamperedGateDigest !== contract.gateDefinitionDigest))
console.log("")
console.log(
	pad("CASE", 52) + pad("E", 3) + pad("REPO", 6) + pad("A", 3) + pad("X", 3) + pad("P", 3) + pad("Q", 3) + "REFUSED_FOR",
)
for (const decision of decisions) {
	console.log(
		pad(decision.label, 52) +
			pad(flag(decision.E), 3) +
			pad(flag(decision.repositoryMatch), 6) +
			pad(flag(decision.A), 3) +
			pad(flag(decision.X), 3) +
			pad(flag(decision.P), 3) +
			pad(flag(decision.Q), 3) +
			(decision.refusedFor ?? "-"),
	)
}
console.log("")
console.log("A_QUALIFIED_UNDER_CONTRACT=" + (decisions[0].Q ? "YES" : "NO"))
console.log("B_QUALIFIED_FROM_A_EVIDENCE=" + (decisions[3].Q ? "YES" : "NO"))





