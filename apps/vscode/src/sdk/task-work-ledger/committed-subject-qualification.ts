/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01 (CSQ-02A) — THE FIRST
 * REAL COMMITTED-SUBJECT EXECUTABLE QUALIFICATION PRODUCER.
 *
 * WHAT IT IS
 * ----------
 * One bounded producer that
 *
 *   1. resolves an EXACT, IMMUTABLE Git subject (commit object id + tree object
 *      id + the repository's own object format);
 *   2. MATERIALIZES that subject into a producer-owned workspace whose content is
 *      the committed tree and nothing else;
 *   3. VERIFIES the materialized content against the subject by recomputing every
 *      committed blob's Git object id over the extracted bytes;
 *   4. EXECUTES one HOST-DEFINED engineering check through the incumbent
 *      `CommandJobManager` (argv-only, no shell, no model input);
 *   5. evaluates the check's own SUCCESS CRITERIA (a zero exit status is
 *      necessary, never sufficient);
 *   6. re-verifies the subject content AFTER execution, so a workload that
 *      mutated the subject cannot yield a pass;
 *   7. writes a HOST-PRODUCED evidence manifest (artifact byte sizes and SHA-256
 *      values) into a host-owned evidence destination; and
 *   8. offers a bounded VALIDATION contract so the future consumer (CSQ-02B) can
 *      establish that an artifact really is the evidence for THIS invocation,
 *      THIS subject, THIS check and THIS execution.
 *
 * WHAT IT IS NOT
 * --------------
 *   - it is NOT a completion authority: it never grants qualification credit,
 *     never settles a ledger obligation and never changes the Elm completion gate
 *     (`AUTHORITATIVE_QUALIFICATION_CREDIT_ISSUED=NO`);
 *   - it is NOT a scheduler: the invocation runs through the incumbent
 *     `CommandJobManager`, so process lifecycle, terminal observation,
 *     cancellation, deadline clamping and cleanup are the incumbent's;
 *   - it is NOT a generic CI engine: there is ONE check FAMILY (a bounded test
 *     selection executed by a host-resolved runner with a structured JUnit
 *     result artifact), and no configuration language, no registry surface and
 *     no model-selectable policy;
 *   - it is NOT a sandbox claim: materialization isolates WHICH BYTES are
 *     qualified (exact committed content), not what the workload may do. The
 *     established trust model is recorded honestly in the evidence.
 *
 * THE ISOLATION THAT IS ACTUALLY ESTABLISHED
 * ------------------------------------------
 * `git archive` exports the COMMITTED tree only. Uncommitted tracked
 * modifications, untracked files, ignored files, stale generated outputs and
 * pre-existing test reports in the operator's checkout are therefore absent BY
 * CONSTRUCTION rather than by a cleanliness check — the operator's dirty
 * checkout cannot influence the result, and a moving branch cannot either,
 * because every subsequent operation names the frozen object id, never a ref.
 *
 * The extracted tree is verified by RECOMPUTING Git object ids (a blob's id is
 * `H("blob <len>\0" + bytes)` under the repository's own object format) and
 * comparing the full manifest of paths, modes and ids with
 * `git ls-tree -r --full-tree <commit>`. A final `git status` is deliberately NOT
 * used: it can only observe the operator's checkout, never a transient mutation
 * of the materialized subject.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { isAbsolute, join, resolve, sep } from "node:path"

import { Logger } from "@/shared/services/Logger"

import type { CommandJobManager } from "../command-job-manager"

/**
 * The identity of the producer whose FACTS an evidence manifest carries.
 *
 * It is a constant of the host, never a value a caller or a workload supplies.
 */
export const CSQ_PRODUCER_IDENTITY = "clinemm.task-work-ledger.committed-subject-producer.v1"

/** The ONE check family this producer supports. */
export const CSQ_CHECK_FAMILY_ID = "clinemm.commit-subject.bun-test.v1"

/** Temporary workspace prefix. Producer-owned; nothing else may use it. */
const CSQ_TEMP_PREFIX = "clinemm-csq-"

/** Bounded execution-log retention inside the evidence destination. */
const CSQ_MAX_RETAINED_LOG_CHARS = 200_000

/** Host ceiling on the execution budget a check definition may request. */
export const CSQ_MAX_CHECK_EXECUTION_MS = 10 * 60 * 1000

/**
 * How long `start` is allowed to hold control before the producer observes the
 * invocation.
 *
 * It is deliberately SHORT. `CommandJobManager.start` blocks for its wait budget
 * when the job has not yet terminated, so a producer that asked it to wait for the
 * whole qualification window would (a) not know the job identity while the job was
 * actually running and (b) make cancellation — which the incumbent authority offers
 * on a RUNNING job — impossible. The producer therefore takes the job identity back
 * promptly and observes the terminal record through `status`.
 */
const CSQ_START_HANDOFF_WAIT_MS = 1_000

/**
 * How long the producer may spend SETTLING an invocation whose terminal record did
 * not arrive inside the observation budget.
 *
 * Without this budget the producer has only two bad choices: delete a workspace the
 * process still owns, or abandon responsibility for it forever. It therefore
 * re-acquires ownership through the incumbent cancellation authority and drains one
 * bounded terminal observation before disposing.
 */
const CSQ_SETTLEMENT_WAIT_MS = 10_000

/** Git object formats that are understood. A hard-coded SHA-1 length is NOT assumed. */
export type CommittedSubjectObjectFormat = "sha1" | "sha256"

/** THE EXACT COMMITTED SUBJECT a qualification is bound to. */
export interface CommittedSubjectIdentity {
	/** Canonical repository root (`git rev-parse --show-toplevel`). */
	readonly repositoryRoot: string
	/** The immutable commit object id. */
	readonly commitOid: string
	/** The immutable tree object id of that commit. */
	readonly treeOid: string
	/** The repository's own object format. */
	readonly objectFormat: CommittedSubjectObjectFormat
}

/**
 * The subject a check is authorized to be executed against.
 *
 * This is the HOST-AUTHORIZED qualification contract. It is NOT model-facing: no
 * tool, protocol field or command argument can supply one.
 */
export interface CommittedSubjectQualificationSubject {
	/** The host-authorized repository root. A model-supplied path is never used. */
	readonly repositoryRoot: string
	/**
	 * The revision the subject is FROZEN from. It is resolved to an immutable
	 * object id IMMEDIATELY, and every later operation names that object id — never
	 * this expression and never a branch name.
	 */
	readonly revision: string
}

/** Why a subject could not be resolved. */
export type CommittedSubjectResolutionRefusal =
	| "repository_root_unusable"
	| "revision_unusable"
	| "repository_not_a_git_worktree"
	| "revision_not_resolvable"
	| "object_format_unsupported"

export type CommittedSubjectResolution =
	| { readonly kind: "resolved"; readonly subject: CommittedSubjectIdentity }
	| { readonly kind: "refused"; readonly cause: CommittedSubjectResolutionRefusal; readonly detail: string }

/**
 * A revision input must be a SINGLE, safe token.
 *
 * It may be a branch, a tag or a hex object id — that is what the host
 * legitimately names — but it may not carry option syntax, whitespace, shell
 * metacharacters, paths or a range expression, because none of those can be given
 * to `git rev-parse` as one positional argument without changing what it means.
 * The FROZEN identity is always the resolved object id, never this.
 */
function isUsableRevisionInput(revision: string): boolean {
	if (typeof revision !== "string") return false
	if (revision.length === 0 || revision.length > 200) return false
	if (revision !== revision.trim()) return false
	if (revision.startsWith("-")) return false
	if (revision.includes("..") || revision.includes("\\")) return false
	if (revision.includes("\0") || revision.includes(" ")) return false
	return /^[A-Za-z0-9._/@^~{}:+-]+$/.test(revision)
}

/** What `git` is invoked as. Resolved from the host environment, never by the workload. */
const CSQ_GIT_EXECUTABLE = "git"

/**
 * Producer-owned Git plumbing.
 *
 * A bounded, argv-only invocation of the repository's own Git binary. It is NOT a
 * command scheduler: nothing supplied by the model reaches it, no shell is
 * involved, and the only verbs used are read-only object inspection
 * (`rev-parse`, `ls-tree`) plus `archive --output`, which EXPORTS the frozen tree.
 */
function runGit(repositoryRoot: string, args: readonly string[]): string {
	return execFileSync(CSQ_GIT_EXECUTABLE, [...args], {
		cwd: repositoryRoot,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 64 * 1024 * 1024,
	})
}

/**
 * Resolve a subject expression to an EXACT committed subject.
 *
 * The order is load-bearing: the canonical repository root is established first,
 * the commit second, the tree third and the object format last — so nothing
 * downstream has to guess any of them, and no caller can substitute a different
 * repository by naming a subdirectory.
 */
export function resolveCommittedSubject(subject: CommittedSubjectQualificationSubject): CommittedSubjectResolution {
	if (typeof subject?.repositoryRoot !== "string" || !isAbsolute(subject.repositoryRoot)) {
		return { kind: "refused", cause: "repository_root_unusable", detail: `${String(subject?.repositoryRoot)}` }
	}
	if (!isUsableRevisionInput(subject.revision)) {
		return { kind: "refused", cause: "revision_unusable", detail: JSON.stringify(subject.revision) }
	}
	const requestedRoot = resolve(subject.repositoryRoot)
	let repositoryRoot: string
	try {
		repositoryRoot = runGit(requestedRoot, ["rev-parse", "--show-toplevel"]).trim()
	} catch (error) {
		return {
			kind: "refused",
			cause: "repository_not_a_git_worktree",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	if (repositoryRoot.length === 0 || !isAbsolute(repositoryRoot)) {
		return { kind: "refused", cause: "repository_not_a_git_worktree", detail: "no canonical toplevel" }
	}
	// THE AUTHORIZED REPOSITORY IS THE AUTHORITY. A requested root the repository
	// does not contain names a DIFFERENT repository.
	const relationshipPrefix = `${repositoryRoot}${sep}`
	if (requestedRoot !== repositoryRoot && !requestedRoot.startsWith(relationshipPrefix)) {
		return {
			kind: "refused",
			cause: "repository_root_unusable",
			detail: `${requestedRoot} is not inside ${repositoryRoot}`,
		}
	}
	let commitOid: string
	let treeOid: string
	let objectFormat: string
	try {
		commitOid = runGit(repositoryRoot, ["rev-parse", "--verify", `${subject.revision}^{commit}`]).trim()
		treeOid = runGit(repositoryRoot, ["rev-parse", "--verify", `${commitOid}^{tree}`]).trim()
		objectFormat = runGit(repositoryRoot, ["rev-parse", "--show-object-format"]).trim()
	} catch (error) {
		return {
			kind: "refused",
			cause: "revision_not_resolvable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	if (objectFormat !== "sha1" && objectFormat !== "sha256") {
		return { kind: "refused", cause: "object_format_unsupported", detail: objectFormat }
	}
	const hexLength = objectFormat === "sha1" ? 40 : 64
	const hexPattern = new RegExp(`^[0-9a-f]{${hexLength}}$`)
	if (!hexPattern.test(commitOid) || !hexPattern.test(treeOid)) {
		return {
			kind: "refused",
			cause: "revision_not_resolvable",
			detail: `commit=${commitOid} tree=${treeOid} format=${objectFormat}`,
		}
	}
	return { kind: "resolved", subject: { repositoryRoot, commitOid, treeOid, objectFormat } }
}

/** One committed blob entry of the subject tree. */
interface CommittedTreeEntry {
	readonly path: string
	readonly mode: string
	readonly oid: string
}

/**
 * Read the subject tree's blob manifest from Git.
 *
 * Only blobs participate: a gitlink (submodule) is recorded in the tree by a
 * commit id but is NOT part of the exported content, so including it in the
 * content digest would claim content that was never materialized.
 */
function readCommittedTreeManifest(subject: CommittedSubjectIdentity): CommittedTreeEntry[] | null {
	let raw: string
	try {
		raw = execFileSync(CSQ_GIT_EXECUTABLE, ["ls-tree", "-r", "-z", "--full-tree", subject.commitOid], {
			cwd: subject.repositoryRoot,
			encoding: "utf8",
			maxBuffer: 1024 * 1024 * 1024,
		})
	} catch {
		return null
	}
	const entries: CommittedTreeEntry[] = []
	for (const record of raw.split("\0")) {
		if (record.length === 0) continue
		const tabIndex = record.indexOf("\t")
		if (tabIndex < 0) return null
		const [mode, type, oid] = record.slice(0, tabIndex).split(" ")
		if (mode === undefined || type === undefined || oid === undefined) return null
		if (type !== "blob") continue
		entries.push({ path: record.slice(tabIndex + 1), mode, oid })
	}
	entries.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
	return entries
}

/**
 * The Git object id of a set of bytes, under the repository's object format.
 *
 * This is the SAME predicate Git itself applies, so comparing it with the
 * manifest's id is a comparison against the COMMITTED OBJECT — not against a
 * digest this module invented.
 */
export function gitBlobOid(bytes: Buffer, objectFormat: CommittedSubjectObjectFormat): string {
	return createHash(objectFormat).update(`blob ${bytes.length}\0`).update(bytes).digest("hex")
}

/**
 * The digest that identifies the CONTENT of one subject tree.
 *
 * It is derived from (path, mode, blob id) triples only, so it is a statement
 * about the committed subject rather than about file timestamps, ownership or the
 * order the filesystem happened to return.
 */
export function computeSubjectContentDigest(entries: readonly CommittedTreeEntry[]): string {
	const hash = createHash("sha256")
	for (const entry of entries) hash.update(`${entry.path}\0${entry.mode}\0${entry.oid}\n`)
	return hash.digest("hex")
}

/** One observed deviation between the materialized workspace and the subject. */
export interface CommittedSubjectContentViolation {
	readonly path: string
	readonly kind: "missing" | "modified" | "mode_changed" | "unexpected"
}

/** The result of verifying a materialized workspace against its subject. */
export interface CommittedSubjectContentVerification {
	readonly verified: boolean
	readonly contentDigest: string
	/** Total committed files the manifest declares. */
	readonly committedFileCount: number
	/** Committed files the workspace actually satisfied. */
	readonly satisfiedFileCount: number
	/** The FIRST deviations, bounded so a divergent tree cannot flood the record. */
	readonly violations: readonly CommittedSubjectContentViolation[]
	readonly violationCount: number
}

/** How many deviations are retained in a verification record. */
const CSQ_MAX_RETAINED_VIOLATIONS = 16

/**
 * Enumerate every NON-DIRECTORY entry actually present under a root.
 *
 * Walking the real tree is what makes the workspace claim honest: iterating the
 * committed manifest only proves that the committed files are present and correct,
 * NOT that the tree contains nothing else. A file the workload added during
 * execution is invisible to a manifest-driven loop.
 */
function enumerateWorkspaceEntries(root: string): Set<string> {
	const found = new Set<string>()
	const walk = (relative: string): void => {
		let entries: ReturnType<typeof readdirSync>
		try {
			entries = readdirSync(relative === "" ? root : join(root, relative), { withFileTypes: true })
		} catch {
			return
		}
		for (const entry of entries) {
			const child = relative === "" ? entry.name : `${relative}/${entry.name}`
			if (entry.isDirectory()) {
				walk(child)
				continue
			}
			found.add(child)
		}
	}
	walk("")
	return found
}

/**
 * Verify a materialized workspace against the frozen subject.
 *
 * Every committed blob is re-read from the workspace and re-hashed with Git's own
 * blob predicate. This is the ONLY thing that establishes that the bytes the check
 * executed are the bytes the subject names — a workspace pathname proves nothing,
 * and a Git status of the operator's checkout proves nothing about THIS tree.
 */
function verifyMaterializedContent(
	workspaceRoot: string,
	manifest: readonly CommittedTreeEntry[],
	objectFormat: CommittedSubjectObjectFormat,
): CommittedSubjectContentVerification {
	let satisfied = 0
	const violations: CommittedSubjectContentViolation[] = []
	let violationCount = 0
	for (const entry of manifest) {
		const absolute = join(workspaceRoot, entry.path)
		let bytes: Buffer
		try {
			// A SYMLINK's committed content is its TARGET STRING (mode 120000), so the
			// bytes that must equal the blob are the link text — NOT the target's
			// content. Reading through the link would hash another file's bytes and
			// report a false mismatch on a perfectly materialized subject.
			bytes = entry.mode === "120000" ? Buffer.from(readlinkSync(absolute), "utf8") : readFileSync(absolute)
		} catch {
			violationCount += 1
			if (violations.length < CSQ_MAX_RETAINED_VIOLATIONS) violations.push({ path: entry.path, kind: "missing" })
			continue
		}
		if (gitBlobOid(bytes, objectFormat) !== entry.oid) {
			violationCount += 1
			if (violations.length < CSQ_MAX_RETAINED_VIOLATIONS) violations.push({ path: entry.path, kind: "modified" })
			continue
		}
		// The executable bit is part of the committed mode, and a check that runs a
		// committed script depends on it.
		const executableBit = entry.mode === "100755"
		if (executableBit) {
			try {
				const stats = statSync(absolute)
				if ((stats.mode & 0o100) === 0) {
					violationCount += 1
					if (violations.length < CSQ_MAX_RETAINED_VIOLATIONS) {
						violations.push({ path: entry.path, kind: "mode_changed" })
					}
					continue
				}
			} catch {
				violationCount += 1
				if (violations.length < CSQ_MAX_RETAINED_VIOLATIONS) violations.push({ path: entry.path, kind: "missing" })
				continue
			}
		}
		satisfied += 1
	}
	// THE WORKSPACE MUST CONTAIN NOTHING ELSE. Iterating the committed manifest
	// establishes that the committed files are present and byte-identical; only
	// walking the ACTUAL tree establishes that nothing was ADDED.
	const committedPaths = new Set(manifest.map((entry) => entry.path))
	for (const observed of enumerateWorkspaceEntries(workspaceRoot)) {
		if (committedPaths.has(observed)) continue
		violationCount += 1
		if (violations.length < CSQ_MAX_RETAINED_VIOLATIONS) violations.push({ path: observed, kind: "unexpected" })
	}
	return {
		verified: violationCount === 0 && satisfied === manifest.length,
		contentDigest: computeSubjectContentDigest(manifest),
		committedFileCount: manifest.length,
		satisfiedFileCount: satisfied,
		violations,
		violationCount,
	}
}

/** The absolute extractor binaries this producer will use, in preference order. */
const CSQ_ARCHIVE_EXTRACTORS = ["/usr/bin/tar", "/bin/tar", "/usr/bin/gtar", "/opt/homebrew/bin/gtar"] as const

/** Resolve the archive extractor ONCE. A workload never chooses it. */
function resolveArchiveExtractor(): string | undefined {
	return CSQ_ARCHIVE_EXTRACTORS.find((candidate) => existsSync(candidate))
}

/**
 * A materialized subject: the producer-owned workspace that holds EXACTLY the
 * committed tree, plus the artifacts directory the check's structured result is
 * written to — deliberately OUTSIDE the materialized tree, so no committed file
 * can ever be mistaken for a newly produced result.
 */
export interface CommittedSubjectWorkspace {
	readonly subject: CommittedSubjectIdentity
	/** The materialized committed tree. The check's working directory. */
	readonly root: string
	/** Producer-owned artifact directory, a sibling of the tree. */
	readonly artifactRoot: string
	/** The extractor that materialized the tree (part of the trust record). */
	readonly extractorPath: string
	/** Verification performed BEFORE execution. */
	readonly preExecution: CommittedSubjectContentVerification
}

/** Why a subject could not be materialized. */
export type CommittedSubjectMaterializationRefusal =
	| "workspace_not_creatable"
	| "archive_extractor_unavailable"
	| "archive_export_failed"
	| "archive_extraction_failed"
	| "tree_manifest_unavailable"
	| "materialized_content_mismatch"

export type CommittedSubjectMaterialization =
	| { readonly kind: "materialized"; readonly workspace: CommittedSubjectWorkspace }
	| {
			readonly kind: "refused"
			readonly cause: CommittedSubjectMaterializationRefusal
			readonly detail: string
			readonly contentVerification?: CommittedSubjectContentVerification
	  }

/** Producer-owned roots, so cleanup can never touch anything else. */
const CSQ_OWNED_ROOTS = new Set<string>()

function createOwnedRoot(): string | null {
	try {
		const root = mkdtempSync(join(tmpdir(), CSQ_TEMP_PREFIX))
		CSQ_OWNED_ROOTS.add(root)
		return root
	} catch {
		return null
	}
}

/**
 * Remove a producer-owned root.
 *
 * The ownership check is not decoration: recursive removal is only ever applied to
 * a path this process created with `mkdtempSync`, and the producer forgets the root
 * once it is gone. Nothing else — no workspace, no operator directory and no
 * evidence destination — is ever removed here.
 */
export function disposeCommittedSubjectRoot(root: string): boolean {
	if (!CSQ_OWNED_ROOTS.has(root)) return false
	CSQ_OWNED_ROOTS.delete(root)
	try {
		rmSync(root, { recursive: true, force: true })
		return true
	} catch {
		return false
	}
}

/**
 * Materialize the frozen subject.
 *
 * The mechanism is deliberately the SMALLEST one that satisfies the execution
 * contract:
 *
 *   - `git archive` exports COMMITTED content only, so uncommitted modifications,
 *     untracked files and ignored artifacts cannot enter the workspace at all;
 *   - it runs no checkout filter and no hook, and extraction is a plain archive
 *     expansion, so materialization executes no subject-controlled code;
 *   - it shares NO Git metadata with the operator's repository: the workspace has
 *     no `.git` at all, so the workload cannot reach the operator's refs, index or
 *     objects.
 *
 * A detached shared-metadata worktree was rejected for that last reason: it would
 * give the workload write access to the operator's Git metadata.
 */
export function materializeCommittedSubject(subject: CommittedSubjectIdentity): CommittedSubjectMaterialization {
	const extractorPath = resolveArchiveExtractor()
	if (extractorPath === undefined) {
		return { kind: "refused", cause: "archive_extractor_unavailable", detail: "no tar extractor found" }
	}
	const ownedRoot = createOwnedRoot()
	if (ownedRoot === null) {
		return { kind: "refused", cause: "workspace_not_creatable", detail: tmpdir() }
	}
	const workspaceRoot = join(ownedRoot, "subject")
	const artifactRoot = join(ownedRoot, "artifacts")
	const archivePath = join(ownedRoot, "subject.tar")
	try {
		mkdirSync(workspaceRoot)
		mkdirSync(artifactRoot)
	} catch (error) {
		disposeCommittedSubjectRoot(ownedRoot)
		return {
			kind: "refused",
			cause: "workspace_not_creatable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	const refuse = (cause: CommittedSubjectMaterializationRefusal, detail: string) => {
		disposeCommittedSubjectRoot(ownedRoot)
		return { kind: "refused" as const, cause, detail }
	}
	try {
		runGit(subject.repositoryRoot, [
			"archive",
			"--format=tar",
			`--output=${archivePath}`,
			// THE FROZEN OBJECT ID, never a ref: a branch that moves after this point
			// cannot change what is materialized.
			subject.commitOid,
		])
	} catch (error) {
		return refuse("archive_export_failed", error instanceof Error ? error.message : String(error))
	}
	try {
		execFileSync(extractorPath, ["-xf", archivePath, "-C", workspaceRoot], {
			stdio: ["ignore", "pipe", "pipe"],
			maxBuffer: 16 * 1024 * 1024,
		})
	} catch (error) {
		return refuse("archive_extraction_failed", error instanceof Error ? error.message : String(error))
	}
	const manifest = readCommittedTreeManifest(subject)
	if (manifest === null) {
		return refuse("tree_manifest_unavailable", `ls-tree ${subject.commitOid}`)
	}
	const preExecution = verifyMaterializedContent(workspaceRoot, manifest, subject.objectFormat)
	if (!preExecution.verified) {
		const refusal = refuse(
			"materialized_content_mismatch",
			`${preExecution.violationCount} of ${preExecution.committedFileCount} committed files did not match ${subject.commitOid}`,
		)
		return refusal.kind === "refused" ? { ...refusal, contentVerification: preExecution } : refusal
	}
	return {
		kind: "materialized",
		workspace: { subject, root: workspaceRoot, artifactRoot, extractorPath, preExecution },
	}
}

/**
 * Re-verify a materialized workspace AFTER execution.
 *
 * The manifest is re-read from Git rather than cached: the post-execution check
 * must establish agreement with the SUBJECT, not with the producer's earlier
 * expectation of it.
 */
export function verifyMaterializedSubject(workspace: CommittedSubjectWorkspace): CommittedSubjectContentVerification {
	const manifest = readCommittedTreeManifest(workspace.subject)
	if (manifest === null) {
		return {
			verified: false,
			contentDigest: workspace.preExecution.contentDigest,
			committedFileCount: workspace.preExecution.committedFileCount,
			satisfiedFileCount: 0,
			violations: [],
			violationCount: workspace.preExecution.committedFileCount,
		}
	}
	return verifyMaterializedContent(workspace.root, manifest, workspace.subject.objectFormat)
}

/**
 * THE HOST-OWNED CHECK DEFINITION.
 *
 * A definition is created by the HOST (never by the model and never by the
 * subject) and it fixes:
 *
 *   - the EXECUTABLE, by absolute path and by the SHA-256 of its bytes;
 *   - the ARGUMENT VECTOR TEMPLATE — argv only, so there is no shell, no expansion
 *     and no way to smuggle an extra argument;
 *   - the bounded TEST SELECTION the check family is authorized to execute;
 *   - the structured RESULT ARTIFACT the runner must produce;
 *   - the MINIMUM number of tests that must actually be discovered (so an empty
 *     invocation cannot pass);
 *   - the maximum execution duration.
 *
 * `definitionDigest` is the immutable identity of THOSE bytes and THAT selection,
 * and it travels with the evidence so a result produced under a different
 * definition can never be consumed as this one.
 */
export interface CommittedSubjectCheckDefinition {
	readonly familyId: string
	readonly checkId: string
	readonly definitionDigest: string
	/** Absolute path of the runner. Resolved by the host. */
	readonly executablePath: string
	/** SHA-256 of the runner's bytes at definition time. */
	readonly executableDigest: string
	/**
	 * The frozen argument vector TEMPLATE. The single placeholder
	 * {@link CSQ_ARTIFACT_ARGUMENT_PLACEHOLDER} is replaced with the absolute
	 * result-artifact path at execution time — that path is producer-owned
	 * (`<workspace>/artifacts/...`), so no argument is ever subject-controlled.
	 */
	readonly argumentVectorTemplate: readonly string[]
	/** The bounded test selection, relative to the subject root. */
	readonly testSelection: readonly string[]
	/** The result-artifact entry name inside the producer-owned artifact root. */
	readonly resultArtifactName: string
	/** How many tests must be discovered for the check to have established anything. */
	readonly minimumDiscoveredTests: number
	/** The maximum duration the check may run. */
	readonly maximumExecutionMs: number
}

/** The placeholder substituted with the producer-owned result-artifact path. */
export const CSQ_ARTIFACT_ARGUMENT_PLACEHOLDER = "{resultArtifact}"

/** Why a check definition was refused. */
export type CommittedSubjectCheckDefinitionRefusal =
	| "executable_not_absolute"
	| "executable_not_readable"
	| "executable_not_executable"
	| "test_selection_empty"
	| "test_selection_unusable"
	| "minimum_tests_unusable"
	| "maximum_execution_unusable"

export type CommittedSubjectCheckDefinitionResult =
	| { readonly kind: "defined"; readonly check: CommittedSubjectCheckDefinition }
	| { readonly kind: "refused"; readonly cause: CommittedSubjectCheckDefinitionRefusal; readonly detail: string }

/** Deterministic serialization, so a digest never depends on key order. */
export function canonicalJson(value: unknown): string {
	if (value === null || typeof value !== "object") return JSON.stringify(value)
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
	const record = value as Record<string, unknown>
	const keys = Object.keys(record).sort()
	return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`
}

/** The immutable identity of a check definition. */
function computeCheckDefinitionDigest(definition: Omit<CommittedSubjectCheckDefinition, "definitionDigest">): string {
	return createHash("sha256").update(canonicalJson(definition)).digest("hex")
}

/** A test-selection entry must name ONE bounded test file inside the subject. */
function isUsableTestSelectionEntry(entry: string): boolean {
	if (typeof entry !== "string") return false
	if (entry.length === 0 || entry.length > 400) return false
	if (entry.includes("\0") || entry.includes("\\")) return false
	if (entry.startsWith("-") || entry.startsWith("/")) return false
	if (entry.split("/").includes("..")) return false
	if (entry.startsWith("./")) return false
	// The family is a TEST-RUNNER family: a selection that does not name a test
	// file could silently execute an arbitrary committed script.
	return /\.test\.tsx?$/.test(entry)
}

/**
 * Normalize a test-file path for inventory comparison.
 *
 * The runner reports repository-relative paths (`test/calc.test.ts`) while the
 * exact-selection form it needs in argv is `./test/calc.test.ts`. Comparison
 * therefore happens on ONE canonical spelling.
 */
function normalizeCheckSelectionPath(path: string): string {
	return path.replace(/^\.\//, "")
}

/**
 * Establish ONE host-owned check definition.
 *
 * This is the ONLY way a check comes into existence. Any refusal yields NO
 * definition, so no execution is possible — a refused definition never degrades
 * into a weaker check.
 */
export function defineCommittedSubjectCheck(input: {
	readonly checkId?: string
	readonly executablePath: string
	readonly testSelection: readonly string[]
	readonly minimumDiscoveredTests?: number
	readonly maximumExecutionMs?: number
}): CommittedSubjectCheckDefinitionResult {
	if (typeof input?.executablePath !== "string" || !isAbsolute(input.executablePath)) {
		return { kind: "refused", cause: "executable_not_absolute", detail: String(input?.executablePath) }
	}
	let executableStats: ReturnType<typeof statSync>
	try {
		executableStats = statSync(input.executablePath)
	} catch (error) {
		return {
			kind: "refused",
			cause: "executable_not_readable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	if (!executableStats.isFile()) {
		return { kind: "refused", cause: "executable_not_readable", detail: `${input.executablePath} is not a file` }
	}
	if ((executableStats.mode & 0o100) === 0) {
		return {
			kind: "refused",
			cause: "executable_not_executable",
			detail: `${input.executablePath} has no executable bit`,
		}
	}
	const selection = [...input.testSelection]
	if (selection.length === 0) {
		return { kind: "refused", cause: "test_selection_empty", detail: "no test paths" }
	}
	for (const entry of selection) {
		if (!isUsableTestSelectionEntry(entry)) {
			return { kind: "refused", cause: "test_selection_unusable", detail: JSON.stringify(entry) }
		}
	}
	const minimumDiscoveredTests = input.minimumDiscoveredTests ?? 1
	if (!Number.isInteger(minimumDiscoveredTests) || minimumDiscoveredTests < 1) {
		return { kind: "refused", cause: "minimum_tests_unusable", detail: `${minimumDiscoveredTests}` }
	}
	const maximumExecutionMs = input.maximumExecutionMs ?? 120_000
	if (!Number.isInteger(maximumExecutionMs) || maximumExecutionMs <= 0 || maximumExecutionMs > CSQ_MAX_CHECK_EXECUTION_MS) {
		return { kind: "refused", cause: "maximum_execution_unusable", detail: `${maximumExecutionMs}` }
	}
	const executableDigest = createHash("sha256").update(readFileSync(input.executablePath)).digest("hex")
	const definitionWithoutDigest: Omit<CommittedSubjectCheckDefinition, "definitionDigest"> = {
		familyId: CSQ_CHECK_FAMILY_ID,
		checkId: input.checkId ?? CSQ_CHECK_FAMILY_ID,
		executablePath: input.executablePath,
		executableDigest,
		argumentVectorTemplate: [
			"test",
			// C1 CORRECTION: Bun treats a BARE positional argument as a SUBSTRING
			// FILTER over test file paths, so `test/calc.test.ts` also selects
			// `fixtures/test/calc.test.ts`. A path that begins with `./` selects
			// exactly that file. The definition keeps normalized repository-relative
			// selection entries; only the argv entry carries the exact-selection
			// prefix, because that is what the runner understands.
			...selection.map((entry) => `./${entry}`),
			"--reporter=junit",
			`--reporter-outfile=${CSQ_ARTIFACT_ARGUMENT_PLACEHOLDER}`,
		],
		testSelection: selection,
		resultArtifactName: "result.junit.xml",
		minimumDiscoveredTests,
		maximumExecutionMs,
	}
	return {
		kind: "defined",
		check: { ...definitionWithoutDigest, definitionDigest: computeCheckDefinitionDigest(definitionWithoutDigest) },
	}
}

/**
 * The concrete argv the check executes.
 *
 * The ONLY substitution is the producer-owned result-artifact path. The executable,
 * the selection and the reporter flags come from the frozen definition, so no
 * caller — and certainly no workload — contributes an argument.
 */
export function buildCheckArgumentVector(check: CommittedSubjectCheckDefinition, resultArtifactPath: string): string[] {
	return check.argumentVectorTemplate.map((entry) => entry.split(CSQ_ARTIFACT_ARGUMENT_PLACEHOLDER).join(resultArtifactPath))
}

/** ONE test suite the runner reported, identified by the FILE it ran. */
export interface CommittedSubjectCheckResultSuite {
	readonly file: string | null
	readonly tests: number | null
}

/** The structured result counts the check family requires. */
export interface CommittedSubjectCheckResultCounts {
	readonly tests: number
	readonly assertions: number
	readonly failures: number
	readonly errors: number
	readonly skipped: number
	readonly testCaseElements: number
	readonly failureElements: number
	readonly errorElements: number
	readonly skippedElements: number
	/** The ACTUAL selected inventory: one entry per reported test file. */
	readonly suites: readonly CommittedSubjectCheckResultSuite[]
}

/** One well-formed element found in the report. */
interface ScannedJUnitElement {
	readonly name: string
	readonly attributes: ReadonlyMap<string, string>
}

/** Decode the five predefined XML entities plus numeric character references. */
function decodeXmlAttribute(raw: string): string | null {
	let decoded = ""
	let index = 0
	while (index < raw.length) {
		const ampersand = raw.indexOf("&", index)
		if (ampersand === -1) {
			decoded += raw.slice(index)
			break
		}
		decoded += raw.slice(index, ampersand)
		const semicolon = raw.indexOf(";", ampersand)
		if (semicolon === -1) return null
		const entity = raw.slice(ampersand + 1, semicolon)
		const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
		if (entity in named) {
			decoded += named[entity]
		} else if (/^#\d+$/.test(entity)) {
			decoded += String.fromCodePoint(Number(entity.slice(1)))
		} else if (/^#x[0-9a-fA-F]+$/.test(entity)) {
			decoded += String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
		} else {
			return null
		}
		index = semicolon + 1
	}
	return decoded
}

/**
 * Scan the report as a DOCUMENT, not as a bag of strings.
 *
 * The CSQ-02A parser matched a `<testsuites …>` opening tag with a regular
 * expression and counted substrings, so TRUNCATED or ILL-NESTED XML was accepted
 * as a well-formed report whose missing counters defaulted to zero. This scanner
 * requires exactly one root element, balanced nesting with matching closing tags,
 * quoted attributes and nothing but whitespace outside the root. Any violation
 * makes the whole document unparseable, which the producer already treats as a
 * non-qualifying execution.
 *
 * It is deliberately bounded: it understands the ELEMENT/ATTRIBUTE subset the JUnit
 * family emits (no DTD, no comments, no CDATA, no namespaces beyond a dotted name).
 */
function scanJUnitElements(xml: string): ScannedJUnitElement[] | null {
	const elements: ScannedJUnitElement[] = []
	const open: string[] = []
	let index = 0
	while (index < xml.length) {
		const lessThan = xml.indexOf("<", index)
		if (lessThan === -1) {
			const trailing = xml.slice(index)
			return open.length === 0 && trailing.trim().length === 0 ? elements : null
		}
		if (xml.slice(index, lessThan).trim().length !== 0 && open.length === 0) return null
		if (xml.startsWith("<?", lessThan)) {
			const end = xml.indexOf("?>", lessThan)
			if (end === -1 || elements.length !== 0) return null
			index = end + 2
			continue
		}
		if (xml.startsWith("<!", lessThan)) return null
		let cursor = lessThan + 1
		const closing = xml[cursor] === "/"
		if (closing) cursor += 1
		const name = /^[A-Za-z_][\w.-]*/.exec(xml.slice(cursor))?.[0]
		if (name === undefined) return null
		cursor += name.length
		const attributes = new Map<string, string>()
		let selfClosing = false
		for (;;) {
			cursor += /^\s*/.exec(xml.slice(cursor))?.[0].length ?? 0
			if (cursor >= xml.length) return null
			if (xml[cursor] === ">") {
				cursor += 1
				break
			}
			if (closing) return null
			if (xml[cursor] === "/" && xml[cursor + 1] === ">") {
				cursor += 2
				selfClosing = true
				break
			}
			const attribute = /^([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(xml.slice(cursor))
			if (attribute === null) return null
			const value = decodeXmlAttribute(attribute[2] ?? attribute[3] ?? "")
			if (value === null || attributes.has(attribute[1])) return null
			attributes.set(attribute[1], value)
			cursor += attribute[0].length
		}
		if (closing) {
			if (open.pop() !== name) return null
		} else {
			// EXACTLY ONE ROOT ELEMENT: a second top-level element means the document
			// has more than one root, which no XML document may have.
			if (open.length === 0 && elements.length > 0) return null
			elements.push({ name, attributes })
			if (!selfClosing) open.push(name)
		}
		index = cursor
	}
	return open.length === 0 ? elements : null
}

/** Read a non-negative integer attribute, or null when it is absent or malformed. */
function readJUnitCount(attributes: ReadonlyMap<string, string>, name: string): number | null {
	const raw = attributes.get(name)
	if (raw === undefined) return null
	const value = Number(raw)
	return Number.isInteger(value) && value >= 0 ? value : null
}

/**
 * Parse the runner's structured result artifact.
 *
 * The artifact is EVIDENCE DATA, never authority: it is produced by the workload,
 * so the host's terminal observation and the host's own criteria predicate decide
 * the outcome. What this parse adds is the check-specific part of that predicate —
 * that the authorized tests were actually DISCOVERED and EXECUTED, that none of
 * them failed, and that the artifact's own counts agree with its own elements (so a
 * `PASS`-shaped file with no tests cannot satisfy a definition that requires them).
 */
export function parseCommittedSubjectCheckResult(xml: string): CommittedSubjectCheckResultCounts | null {
	// The document must be WELL-FORMED before any of its content is believed.
	const elements = scanJUnitElements(xml)
	if (elements === null || elements.length === 0) return null
	const root = elements[0]
	if (root.name !== "testsuites") return null
	const tests = readJUnitCount(root.attributes, "tests")
	if (tests === null) return null
	const suites = elements
		.filter((element) => element.name === "testsuite")
		.map((element) => ({
			file: element.attributes.get("file") ?? element.attributes.get("name") ?? null,
			tests: readJUnitCount(element.attributes, "tests"),
		}))
	const countElements = (name: string): number => elements.filter((element) => element.name === name).length
	return {
		tests,
		assertions: readJUnitCount(root.attributes, "assertions") ?? 0,
		failures: readJUnitCount(root.attributes, "failures") ?? 0,
		errors: readJUnitCount(root.attributes, "errors") ?? 0,
		skipped: readJUnitCount(root.attributes, "skipped") ?? 0,
		testCaseElements: countElements("testcase"),
		failureElements: countElements("failure"),
		errorElements: countElements("error"),
		skippedElements: countElements("skipped"),
		suites,
	}
}

/**
 * The producer's outcome classes.
 *
 * Every class is a SEPARATE truth, and only `pass` may ever support a
 * qualification. In particular `timeout`, `cancelled` and `unavailable` are NOT
 * failures of the subject: they are absences of a trustworthy verdict, and
 * reporting them as `fail` would invite a "repair" that has nothing to repair.
 */
export type CommittedSubjectQualificationOutcome = "pass" | "fail" | "timeout" | "cancelled" | "unavailable" | "invalid_evidence"

/** What the incumbent execution authority actually observed. */
export interface CommittedSubjectExecutionObservation {
	readonly jobId: string
	readonly executablePath: string
	readonly executableDigest: string
	readonly argumentVector: readonly string[]
	readonly workingDirectory: string
	readonly startedAtMs: number
	readonly terminalObservedAtMs: number
	readonly terminalState: string
	readonly exitCode: number | undefined
	readonly terminationSignal: string | undefined
	readonly outputTruncated: boolean
	readonly timeout: boolean
	readonly cancelled: boolean
}

/** ONE retained evidence artifact, with the host-computed identity of its bytes. */
export interface CommittedSubjectEvidenceArtifact {
	readonly kind: "structured_result" | "execution_log"
	readonly path: string
	readonly byteSize: number
	readonly sha256: string
}

/**
 * The dependency-preparation record.
 *
 * Exact source identity and fully reproducible dependencies are SEPARATE claims.
 * The selected check family needs no installed package tree (its tests use the
 * runtime's built-in test module), so the strategy is "none"; the committed
 * lockfile is still recorded, because it is the subject's own declaration of what
 * dependencies WOULD be, and hermeticity is explicitly NOT claimed.
 */
export interface CommittedSubjectDependencyRecord {
	readonly strategy: "none_required_builtin_test_module"
	readonly runtimeVersion: string
	readonly lockfilePath: string | null
	readonly lockfileSha256: string | null
	readonly hermeticity: "NOT_ESTABLISHED"
}

/** The host-produced evidence record written next to the artifacts. */
export interface CommittedSubjectEvidenceManifest {
	readonly schema: "clinemm.committed-subject-qualification.evidence.v1"
	readonly producerIdentity: string
	readonly qualificationInvocationId: string
	readonly taskIdentity: string
	readonly repositoryIdentity: CommittedSubjectIdentity
	readonly subjectCommitOid: string
	readonly subjectTreeOid: string
	readonly subjectObjectFormat: CommittedSubjectObjectFormat
	readonly subjectContentDigest: string
	readonly committedFileCount: number
	readonly checkId: string
	readonly checkFamilyId: string
	readonly checkDefinitionDigest: string
	readonly execution: CommittedSubjectExecutionObservation
	readonly dependency: CommittedSubjectDependencyRecord
	readonly checkCriteria: {
		readonly minimumDiscoveredTests: number
		readonly tests: number
		readonly assertions: number
		readonly failures: number
		readonly errors: number
		readonly skipped: number
		readonly satisfied: boolean
	}
	readonly sourceIntegrity: {
		readonly preExecutionDigest: string
		readonly postExecutionDigest: string
		readonly conserved: boolean
		readonly violationCount: number
		/**
		 * WHAT the conservation claim actually covers: a comparison of the two
		 * ENDPOINTS of the execution window. It is deliberately NOT "continuous
		 * integrity": a workload that modified a committed file and restored it before
		 * the process exited is outside what endpoint comparison can observe.
		 */
		readonly scope: "pre_post_endpoint_comparison"
		readonly continuousIntegrity: "NOT_ESTABLISHED"
	}
	readonly artifacts: readonly CommittedSubjectEvidenceArtifact[]
	readonly producerOutcome: CommittedSubjectQualificationOutcome
	readonly producerCause: string | null
	readonly authority: {
		readonly authoritativeQualificationCreditIssued: false
		readonly completionAuthorityChanged: false
	}
	readonly trustModel: {
		readonly materialization: "git-archive-export"
		readonly sharedGitMetadata: false
		readonly executionIsolation: "incumbent-command-job-manager"
		readonly filesystemEnforcement: "NOT_ESTABLISHED_BY_PRODUCER"
		readonly networkEnforcement: "NOT_ESTABLISHED_BY_PRODUCER"
		readonly workloadCanModifyEvidenceDirectory: boolean
	}
}

/**
 * A host-authorized qualification invocation.
 *
 * Every identity is supplied by the HOST. The model has no surface that can build
 * one, and the subject is a repository plus a revision the host names — never a
 * model-supplied path, a claimed remote URL or a branch expression that survives
 * past resolution.
 */
export interface CommittedSubjectQualificationRequest {
	/** The host-minted invocation identity. It correlates the evidence. */
	readonly invocationId: string
	/** The task or qualification scope this invocation belongs to. */
	readonly taskId: string
	/** The host-authorized repository root. */
	readonly repositoryRoot: string
	/** The revision to FREEZE (resolved to an object id before anything runs). */
	readonly revision: string
	/** The host-owned check definition. */
	readonly check: CommittedSubjectCheckDefinition
	/** The incumbent execution authority. */
	readonly manager: CommandJobManager
	/** Host-owned evidence destination (an absolute directory). */
	readonly evidenceDestination: string
	/** How long the producer may wait for the terminal record. */
	readonly waitBudgetMs: number
	/**
	 * A bounded in-process observation hook, invoked once the job exists.
	 *
	 * It exists so an operator or an authorized supervisor can CANCEL the running
	 * invocation through the incumbent authority (`manager.cancel`) without the
	 * producer inventing a second cancellation route. It carries the job id only —
	 * no capability to alter, forge or short-circuit the result.
	 */
	readonly onExecutionStarted?: (observation: { readonly jobId: string }) => void
}

/** The producer's answer for one invocation. */
export interface CommittedSubjectQualificationResult {
	readonly producerIdentity: string
	readonly invocationId: string
	readonly taskId: string
	readonly outcome: CommittedSubjectQualificationOutcome
	/** The reason for a non-pass outcome, in the producer's own vocabulary. */
	readonly cause: string | null
	/** The frozen subject, when one was resolved. */
	readonly subject: CommittedSubjectIdentity | null
	readonly checkId: string
	readonly checkDefinitionDigest: string
	/** The terminal execution observation, when an invocation actually ran. */
	readonly execution: CommittedSubjectExecutionObservation | null
	/** The check's structured result counts, when one was produced and parsed. */
	readonly checkResult: CommittedSubjectCheckResultCounts | null
	/** Pre/post source-integrity verification, when a workspace was materialized. */
	readonly sourceIntegrity: {
		readonly preExecutionDigest: string
		readonly postExecutionDigest: string
		readonly conserved: boolean
		readonly violationCount: number
		/**
		 * The exact scope of the claim: ENDPOINT comparison, not continuous
		 * integrity. A modification performed and reverted inside the execution
		 * window is outside what this record observes.
		 */
		readonly scope: "pre_post_endpoint_comparison"
		readonly continuousIntegrity: "NOT_ESTABLISHED"
	} | null
	/** The dependency-preparation record, when a workspace was materialized. */
	readonly dependency: CommittedSubjectDependencyRecord | null
	/** The host-produced evidence manifest, when it was written. */
	readonly evidence: {
		readonly manifestPath: string
		readonly manifestByteSize: number
		readonly manifestSha256: string
		readonly artifacts: readonly CommittedSubjectEvidenceArtifact[]
	} | null
	/** Whether the producer-owned workspace was removed. */
	readonly workspaceDisposed: boolean
	/**
	 * WHAT THE PRODUCER CAN SAY ABOUT THE AUTHENTICITY OF ITS OWN EVIDENCE.
	 *
	 * The workload and the host share filesystem authority, so the producer cannot
	 * bind its evidence to a record the workload could not rewrite. Every result it
	 * returns is therefore classified NON-AUTHORITATIVE; a consumer may upgrade a
	 * bundle only by validating it against an ANCHOR the host recorded independently
	 * (`CommittedSubjectEvidenceExpectation.manifestSha256`).
	 */
	readonly evidenceAuthority: "NON_AUTHORITATIVE_UNBOUND"
	/** The reason, in the producer's own vocabulary. */
	readonly evidenceAuthorityCause: "workload_shares_evidence_filesystem_authority"
}

/** The lockfile candidates the dependency record inspects, in preference order. */
const CSQ_LOCKFILE_CANDIDATES = ["bun.lock", "bun.lockb", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"] as const

/**
 * Record the subject's OWN dependency declaration.
 *
 * The digest is computed from the MATERIALIZED (committed) lockfile, so it names
 * what the subject committed rather than what the operator's checkout happens to
 * contain.
 */
function recordDependencyPreparation(workspace: CommittedSubjectWorkspace): CommittedSubjectDependencyRecord {
	let lockfilePath: string | null = null
	let lockfileSha256: string | null = null
	for (const candidate of CSQ_LOCKFILE_CANDIDATES) {
		const absolute = join(workspace.root, candidate)
		if (!existsSync(absolute)) continue
		try {
			lockfilePath = candidate
			lockfileSha256 = createHash("sha256").update(readFileSync(absolute)).digest("hex")
		} catch {
			lockfilePath = null
			lockfileSha256 = null
		}
		break
	}
	const versions = process.versions as Record<string, string | undefined>
	return {
		strategy: "none_required_builtin_test_module",
		runtimeVersion: versions.bun ?? versions.node ?? "unknown",
		lockfilePath,
		lockfileSha256,
		hermeticity: "NOT_ESTABLISHED",
	}
}

/** Retain one artifact: copy the bytes, then record the HOST-computed identity. */
function retainArtifact(input: {
	readonly sourcePath: string
	readonly destinationPath: string
	readonly kind: CommittedSubjectEvidenceArtifact["kind"]
}): CommittedSubjectEvidenceArtifact | null {
	try {
		copyFileSync(input.sourcePath, input.destinationPath)
		const bytes = readFileSync(input.destinationPath)
		return {
			kind: input.kind,
			path: input.destinationPath,
			byteSize: bytes.length,
			sha256: createHash("sha256").update(bytes).digest("hex"),
		}
	} catch {
		return null
	}
}

/** An invocation identity must name ONE evidence entry, never a path. */
function isUsableInvocationIdentity(identity: string): boolean {
	if (typeof identity !== "string") return false
	if (identity.length === 0 || identity.length > 200) return false
	if (identity !== identity.trim()) return false
	return /^[A-Za-z0-9._:-]+$/.test(identity)
}

/**
 * Re-establish the check definition's identity from its own fields.
 *
 * A request may carry only a definition the HOST established: if the digest does
 * not follow from the definition's content, the object was edited after the fact
 * and no execution happens.
 */
function checkDefinitionDigestOf(check: CommittedSubjectCheckDefinition): string {
	const { definitionDigest: _ignored, ...rest } = check
	return computeCheckDefinitionDigest(rest)
}

/**
 * ACT-CLINEMM-VE-BRQ-03: additive read-only projection of a check definition's
 * identity, so a separately typed evidence-admission path can re-derive the digest
 * from the SAME rule the producer uses instead of restating it. No behaviour of the
 * absolute qualification route changes.
 */
export function computeCommittedSubjectCheckDefinitionDigest(check: CommittedSubjectCheckDefinition): string {
	return checkDefinitionDigestOf(check)
}

/** SHA-256 of a file's bytes, or `null` when it cannot be read. */
function fileSha256(path: string): string | null {
	try {
		return createHash("sha256").update(readFileSync(path)).digest("hex")
	} catch {
		return null
	}
}

/**
 * The identity of a repository directory for CORRELATION purposes.
 *
 * A path can name the same directory in more than one way (a platform alias such
 * as `/tmp` → `/private/tmp`, or a mounted volume reached through a link). The
 * correlation question is "is this the same repository?", so both sides are
 * canonicalized the same way. This is NOT an authority check: it never widens what
 * a consumer accepts.
 */
function canonicalRepositoryPath(path: string): string {
	try {
		return realpathSync(path)
	} catch {
		return resolve(path)
	}
}

/** Write the evidence manifest and return the host-computed identity of its bytes. */
function writeEvidenceManifest(
	destination: string,
	invocationId: string,
	manifest: CommittedSubjectEvidenceManifest,
): { manifestPath: string; manifestByteSize: number; manifestSha256: string } | null {
	const manifestPath = join(destination, `${invocationId}.committed-subject-qualification.json`)
	try {
		writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
		const bytes = readFileSync(manifestPath)
		return {
			manifestPath,
			manifestByteSize: bytes.length,
			manifestSha256: createHash("sha256").update(bytes).digest("hex"),
		}
	} catch {
		return null
	}
}

/** Retain the bounded execution log as evidence data. */
function retainExecutionLog(input: {
	readonly destinationPath: string
	readonly stdout: string
	readonly stderr: string
	readonly truncated: boolean
}): CommittedSubjectEvidenceArtifact | null {
	const combined = `--- stdout ---\n${input.stdout}\n--- stderr ---\n${input.stderr}\n--- output_truncated ---\n${input.truncated}\n`
	const bounded =
		combined.length > CSQ_MAX_RETAINED_LOG_CHARS
			? `${combined.slice(0, CSQ_MAX_RETAINED_LOG_CHARS)}\n--- log_truncated_at_${CSQ_MAX_RETAINED_LOG_CHARS}_chars ---\n`
			: combined
	try {
		writeFileSync(input.destinationPath, bounded)
		const bytes = readFileSync(input.destinationPath)
		return {
			kind: "execution_log",
			path: input.destinationPath,
			byteSize: bytes.length,
			sha256: createHash("sha256").update(bytes).digest("hex"),
		}
	} catch {
		return null
	}
}

/**
 * Whether the producer can prove the qualification workload cannot write to the
 * evidence destination.
 *
 * It cannot: both run under the same user and filesystem authority. The producer
 * mitigates the realistic sequence by writing the retained artifacts and the
 * manifest AFTER the workload has terminated, and by never disclosing the
 * invocation identity or the evidence path to the workload — but that is a
 * mitigation, not enforcement, and it is recorded as such.
 */
const CSQ_WORKLOAD_CAN_MODIFY_EVIDENCE_DIRECTORY = true

/**
 * RUN ONE COMMITTED-SUBJECT QUALIFICATION.
 *
 * The order is load-bearing, and each step can only make the answer WEAKER:
 *
 *   1. the invocation contract is validated (the definition must be the host's);
 *   2. the subject is resolved to immutable object identities;
 *   3. the subject is materialized and VERIFIED against those identities;
 *   4. the authorized check runs through the incumbent `CommandJobManager`;
 *   5. the terminal observation and the check's own criteria decide the outcome;
 *   6. the subject is re-verified, and mutation invalidates the result;
 *   7. artifacts and the manifest are written and hashed by the host; and
 *   8. the producer-owned workspace is removed.
 *
 * A failure at any step yields a non-pass outcome. There is no path on which an
 * absent, unobserved or unverifiable execution becomes a pass.
 */
export async function runCommittedSubjectQualification(
	request: CommittedSubjectQualificationRequest,
): Promise<CommittedSubjectQualificationResult> {
	const check = request.check
	const base = {
		producerIdentity: CSQ_PRODUCER_IDENTITY,
		invocationId: typeof request.invocationId === "string" ? request.invocationId : "",
		taskId: typeof request.taskId === "string" ? request.taskId : "",
		checkId: check?.checkId ?? "",
		checkDefinitionDigest: check?.definitionDigest ?? "",
		subject: null,
		execution: null,
		checkResult: null,
		sourceIntegrity: null,
		dependency: null,
		evidence: null,
		workspaceDisposed: false,
		evidenceAuthority: "NON_AUTHORITATIVE_UNBOUND",
		evidenceAuthorityCause: "workload_shares_evidence_filesystem_authority",
	} satisfies Omit<CommittedSubjectQualificationResult, "outcome" | "cause">
	const unavailable = (cause: string): CommittedSubjectQualificationResult => {
		Logger.warn(`[CSQ] committed-subject qualification is unavailable: ${cause}`)
		return { ...base, outcome: "unavailable", cause }
	}

	// 1. THE INVOCATION CONTRACT. The check must be one the host actually defined:
	//    its digest has to follow from its content, and the runner's bytes must
	//    still be the bytes the definition names.
	if (!isUsableInvocationIdentity(base.invocationId)) return unavailable("invocation_identity_unusable")
	if (!isAbsolute(request.evidenceDestination)) return unavailable("evidence_destination_unusable")
	if (check === undefined || check === null) return unavailable("check_definition_absent")
	if (checkDefinitionDigestOf(check) !== check.definitionDigest) {
		return unavailable("check_definition_not_established_by_host")
	}
	if (fileSha256(check.executablePath) !== check.executableDigest) {
		return unavailable("executable_identity_changed")
	}
	if (check.maximumExecutionMs > CSQ_MAX_CHECK_EXECUTION_MS) return unavailable("check_deadline_not_authorized")

	// 2. THE IMMUTABLE SUBJECT. Resolution completes before anything runs, and only
	//    object ids are used from here on.
	const resolution = resolveCommittedSubject({ repositoryRoot: request.repositoryRoot, revision: request.revision })
	if (resolution.kind === "refused") return unavailable(`subject_${resolution.cause}`)
	const subject = resolution.subject
	const withSubject: Omit<CommittedSubjectQualificationResult, "outcome" | "cause"> = { ...base, subject }

	// 3. MATERIALIZE the committed tree and VERIFY it against the subject.
	const materialization = materializeCommittedSubject(subject)
	if (materialization.kind === "refused") {
		return { ...withSubject, outcome: "unavailable", cause: `materialization_${materialization.cause}` }
	}
	const workspace = materialization.workspace
	const ownedRoot = resolve(join(workspace.root, ".."))
	const dependency = recordDependencyPreparation(workspace)
	const scoped: Omit<CommittedSubjectQualificationResult, "outcome" | "cause"> = {
		...withSubject,
		dependency,
		sourceIntegrity: {
			preExecutionDigest: workspace.preExecution.contentDigest,
			postExecutionDigest: workspace.preExecution.contentDigest,
			conserved: true,
			violationCount: 0,
			scope: "pre_post_endpoint_comparison",
			continuousIntegrity: "NOT_ESTABLISHED",
		},
	}
	const disposeAnd = (result: CommittedSubjectQualificationResult): CommittedSubjectQualificationResult => {
		const removed = disposeCommittedSubjectRoot(ownedRoot)
		if (!removed) Logger.warn(`[CSQ] the producer-owned workspace could not be removed: ${ownedRoot}`)
		return { ...result, workspaceDisposed: removed }
	}

	// The authorized selection must EXIST in the subject. Its absence means the
	// authorized check cannot be evaluated, which is not a subject failure.
	const absentSelection = check.testSelection.filter((entry) => !existsSync(join(workspace.root, entry)))
	if (absentSelection.length > 0) {
		return disposeAnd({ ...scoped, outcome: "invalid_evidence", cause: "check_selection_absent_from_subject" })
	}
	try {
		mkdirSync(request.evidenceDestination, { recursive: true })
	} catch {
		return disposeAnd({ ...scoped, outcome: "unavailable", cause: "evidence_destination_unusable" })
	}

	// 4. EXECUTE the authorized check through the incumbent execution authority.
	const resultArtifactPath = join(workspace.artifactRoot, check.resultArtifactName)
	const argumentVector = buildCheckArgumentVector(check, resultArtifactPath)
	let jobId: string
	let startedAtMs: number
	try {
		const started = await request.manager.start(
			{
				// A STRUCTURED command: executable plus argv, with NO shell parsing and
				// NO expansion.
				command: { command: check.executablePath, args: argumentVector },
				cwd: workspace.root,
				// Only the HANDOFF wait: the job identity must come back while the
				// invocation is still running, and the terminal record is awaited
				// through `status` below.
				waitBudgetMs: Math.min(request.waitBudgetMs, CSQ_START_HANDOFF_WAIT_MS),
				executionDeadlineMs: check.maximumExecutionMs,
			},
			{ sessionId: request.taskId } as never,
		)
		jobId = started.jobId
		startedAtMs = Date.now()
	} catch (error) {
		Logger.warn(
			`[CSQ] the authorized committed-subject invocation could not start: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		return disposeAnd({ ...scoped, outcome: "unavailable", cause: "invocation_start_failed" })
	}
	try {
		request.onExecutionStarted?.({ jobId })
	} catch (error) {
		Logger.warn(`[CSQ] the execution-start observation hook threw: ${error instanceof Error ? error.message : String(error)}`)
	}

	// 5. THE ACTUAL TERMINAL OBSERVATION, consumed through the manager's own seam.
	let snapshot: {
		state: string
		exitCode: number | undefined
		signal: string | undefined
		stdout: string
		stderr: string
		outputTruncated: boolean
	} | null = null
	try {
		const status = await request.manager.status({ jobId, waitMs: request.waitBudgetMs })
		if (status.ok) {
			snapshot = {
				state: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
				signal: status.snapshot.signal,
				stdout: String(status.snapshot.stdout ?? ""),
				stderr: String(status.snapshot.stderr ?? ""),
				outputTruncated: status.snapshot.outputTruncated === true,
			}
		}
	} catch {
		snapshot = null
	}
	/**
	 * SETTLE OWNERSHIP when no terminal record arrived inside the observation budget.
	 *
	 * A running invocation still OWNS its workspace, so nothing may be deleted
	 * underneath the process. But returning control without taking responsibility for
	 * eventual disposal abandons the workspace forever. The producer therefore
	 * re-acquires ownership through the incumbent cancellation authority, drains ONE
	 * bounded terminal observation, and disposes only once the invocation is terminal.
	 * If it still is not terminal, retention stays the safe disposition AND the record
	 * says that settlement did not complete.
	 */
	const settleUnobservedExecution = async (cause: string): Promise<CommittedSubjectQualificationResult> => {
		let cancellation: "manager_cancel" | "manager_cancel_refused" | "unavailable" = "unavailable"
		try {
			const cancelled = await request.manager.cancel({ jobId })
			cancellation = cancelled.ok ? "manager_cancel" : "manager_cancel_refused"
		} catch (error) {
			Logger.warn(
				`[CSQ] the producer could not cancel the unsettled invocation: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
		}
		let settled: typeof snapshot = snapshot
		try {
			const drained = await request.manager.status({ jobId, waitMs: CSQ_SETTLEMENT_WAIT_MS })
			if (drained.ok) {
				settled = {
					state: drained.snapshot.state,
					exitCode: drained.snapshot.exitCode,
					signal: drained.snapshot.signal,
					stdout: String(drained.snapshot.stdout ?? ""),
					stderr: String(drained.snapshot.stderr ?? ""),
					outputTruncated: drained.snapshot.outputTruncated === true,
				}
			}
		} catch (error) {
			Logger.warn(
				`[CSQ] the producer could not drain the unsettled invocation: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
		}
		if (settled === null || settled.state === "running") {
			Logger.warn(`[CSQ] the invocation could not be settled; its workspace is retained: ${ownedRoot}`)
			return { ...scoped, outcome: "unavailable", cause: `${cause}_workspace_retained:${cancellation}` }
		}
		const settledExecution: CommittedSubjectExecutionObservation = {
			jobId,
			executablePath: check.executablePath,
			executableDigest: check.executableDigest,
			argumentVector,
			workingDirectory: workspace.root,
			startedAtMs,
			terminalObservedAtMs: Date.now(),
			terminalState: settled.state,
			exitCode: settled.exitCode,
			terminationSignal: settled.signal,
			outputTruncated: settled.outputTruncated,
			timeout: settled.state === "deadline_exceeded",
			cancelled: settled.state === "cancelled",
		}
		const settledPost = verifyMaterializedSubject(workspace)
		return disposeAnd({
			...scoped,
			execution: settledExecution,
			sourceIntegrity: {
				preExecutionDigest: workspace.preExecution.contentDigest,
				postExecutionDigest: settledPost.contentDigest,
				conserved: settledPost.verified && settledPost.contentDigest === workspace.preExecution.contentDigest,
				violationCount: settledPost.violationCount,
				scope: "pre_post_endpoint_comparison",
				continuousIntegrity: "NOT_ESTABLISHED",
			},
			outcome: settled.state === "cancelled" ? "cancelled" : "unavailable",
			cause: `${cause}_settled_by_${cancellation}:${settled.state}`,
		})
	}

	if (snapshot === null) return settleUnobservedExecution("terminal_observation_unavailable")
	if (snapshot.state === "running") return settleUnobservedExecution("terminal_not_observed_within_wait_budget")
	const execution: CommittedSubjectExecutionObservation = {
		jobId,
		executablePath: check.executablePath,
		executableDigest: check.executableDigest,
		argumentVector,
		workingDirectory: workspace.root,
		startedAtMs,
		terminalObservedAtMs: Date.now(),
		terminalState: snapshot.state,
		exitCode: snapshot.exitCode,
		terminationSignal: snapshot.signal,
		outputTruncated: snapshot.outputTruncated,
		timeout: snapshot.state === "deadline_exceeded",
		cancelled: snapshot.state === "cancelled",
	}
	const observed: Omit<CommittedSubjectQualificationResult, "outcome" | "cause"> = { ...scoped, execution }

	// 6. POST-EXECUTION SOURCE INTEGRITY. A workload that mutated the subject has
	//    produced evidence about a tree that no longer matches the commit, so the
	//    result cannot be `pass` however the process exited.
	const postExecution = verifyMaterializedSubject(workspace)
	const sourceIntegrity: CommittedSubjectEvidenceManifest["sourceIntegrity"] = {
		preExecutionDigest: workspace.preExecution.contentDigest,
		postExecutionDigest: postExecution.contentDigest,
		conserved: postExecution.verified && postExecution.contentDigest === workspace.preExecution.contentDigest,
		violationCount: postExecution.violationCount,
		scope: "pre_post_endpoint_comparison",
		continuousIntegrity: "NOT_ESTABLISHED",
	}
	const observedWithIntegrity: Omit<CommittedSubjectQualificationResult, "outcome" | "cause"> = {
		...observed,
		sourceIntegrity,
	}

	// 7. THE CHECK'S OWN SUCCESS CRITERIA. Exit zero is necessary and NOT
	//    sufficient: the authorized tests must actually have been discovered and
	//    executed, and the artifact's counts must agree with its own elements.
	let checkResult: CommittedSubjectCheckResultCounts | null = null
	const retainedArtifacts: CommittedSubjectEvidenceArtifact[] = []
	const structuredArtifact = retainArtifact({
		sourcePath: resultArtifactPath,
		destinationPath: join(request.evidenceDestination, `${request.invocationId}.${check.resultArtifactName}`),
		kind: "structured_result",
	})
	if (structuredArtifact !== null) {
		retainedArtifacts.push(structuredArtifact)
		try {
			checkResult = parseCommittedSubjectCheckResult(readFileSync(structuredArtifact.path, "utf8"))
		} catch {
			checkResult = null
		}
	}
	const executionLog = retainExecutionLog({
		destinationPath: join(request.evidenceDestination, `${request.invocationId}.execution.log.txt`),
		stdout: snapshot.stdout,
		stderr: snapshot.stderr,
		truncated: snapshot.outputTruncated,
	})
	if (executionLog !== null) retainedArtifacts.push(executionLog)
	const withCheck: Omit<CommittedSubjectQualificationResult, "outcome" | "cause"> = {
		...observedWithIntegrity,
		checkResult,
	}

	/** Decide the outcome from the HOST-observed terminal result and the criteria. */
	const decide = (): { outcome: CommittedSubjectQualificationOutcome; cause: string | null } => {
		if (execution.timeout) return { outcome: "timeout", cause: "execution_deadline_exceeded" }
		if (execution.cancelled) return { outcome: "cancelled", cause: "execution_cancelled" }
		if (execution.terminalState === "spawn_failed") {
			return { outcome: "unavailable", cause: "execution_spawn_failed" }
		}
		if (execution.terminalState !== "exited") {
			return { outcome: "unavailable", cause: `execution_${execution.terminalState}` }
		}
		if (!sourceIntegrity.conserved) {
			return { outcome: "invalid_evidence", cause: "subject_content_mutated_during_execution" }
		}
		if (execution.exitCode === 0) {
			if (structuredArtifact === null) {
				return { outcome: "invalid_evidence", cause: "check_result_artifact_missing" }
			}
			if (checkResult === null) {
				return { outcome: "invalid_evidence", cause: "check_result_artifact_unparseable" }
			}
			if (checkResult.testCaseElements !== checkResult.tests) {
				return { outcome: "invalid_evidence", cause: "check_result_artifact_inconsistent" }
			}
			// The artifact's counters must agree with its OWN elements, so a report that
			// claims zero failures while containing failure/skipped elements cannot pass.
			if (checkResult.failures !== checkResult.failureElements) {
				return { outcome: "invalid_evidence", cause: "check_result_failure_count_inconsistent" }
			}
			if (checkResult.skipped !== checkResult.skippedElements) {
				return { outcome: "invalid_evidence", cause: "check_result_skipped_count_inconsistent" }
			}
			if (checkResult.tests < check.minimumDiscoveredTests) {
				return { outcome: "invalid_evidence", cause: "check_discovered_insufficient_tests" }
			}
			// A SKIPPED TEST DID NOT EXECUTE. The required minimum applies to tests that
			// actually ran, so an exit-zero run whose required tests were all skipped is
			// not a qualification of anything.
			if (checkResult.tests - checkResult.skipped < check.minimumDiscoveredTests) {
				return { outcome: "invalid_evidence", cause: "check_executed_insufficient_tests" }
			}
			// The ACTUAL selected inventory must be exactly the authorized selection: a
			// runner filter that swept in an unauthorized file would otherwise qualify the
			// subject with tests nobody authorized.
			const authorizedSelection = new Set(check.testSelection.map(normalizeCheckSelectionPath))
			const reportedSelection = new Set(
				checkResult.suites
					.map((suite) => (suite.file === null ? null : normalizeCheckSelectionPath(suite.file)))
					.filter((file): file is string => file !== null),
			)
			for (const reported of reportedSelection) {
				if (!authorizedSelection.has(reported)) {
					return { outcome: "invalid_evidence", cause: `check_result_includes_unauthorized_test_file:${reported}` }
				}
			}
			for (const authorized of authorizedSelection) {
				if (!reportedSelection.has(authorized)) {
					return { outcome: "invalid_evidence", cause: `check_authorized_test_file_not_reported:${authorized}` }
				}
			}
			if (checkResult.tests < check.minimumDiscoveredTests) {
				return { outcome: "invalid_evidence", cause: "check_discovered_insufficient_tests" }
			}
			if (checkResult.failures !== 0 || checkResult.errors !== 0) {
				return { outcome: "invalid_evidence", cause: "check_result_artifact_contradicts_exit_status" }
			}
			// The identified authorized check executed against the identified
			// committed subject under the recorded contract and satisfied its
			// success criteria. THAT is the whole meaning of a pass.
			return { outcome: "pass", cause: null }
		}
		return { outcome: "fail", cause: "check_success_criteria_not_satisfied" }
	}
	const decision = decide()

	// 8. THE EVIDENCE MANIFEST, produced by the host from the host's own facts.
	const manifest: CommittedSubjectEvidenceManifest = {
		schema: "clinemm.committed-subject-qualification.evidence.v1",
		producerIdentity: CSQ_PRODUCER_IDENTITY,
		qualificationInvocationId: request.invocationId,
		taskIdentity: request.taskId,
		repositoryIdentity: subject,
		subjectCommitOid: subject.commitOid,
		subjectTreeOid: subject.treeOid,
		subjectObjectFormat: subject.objectFormat,
		subjectContentDigest: workspace.preExecution.contentDigest,
		committedFileCount: workspace.preExecution.committedFileCount,
		checkId: check.checkId,
		checkFamilyId: check.familyId,
		checkDefinitionDigest: check.definitionDigest,
		execution,
		dependency,
		checkCriteria: {
			minimumDiscoveredTests: check.minimumDiscoveredTests,
			tests: checkResult?.tests ?? 0,
			assertions: checkResult?.assertions ?? 0,
			failures: checkResult?.failures ?? 0,
			errors: checkResult?.errors ?? 0,
			skipped: checkResult?.skipped ?? 0,
			satisfied: decision.outcome === "pass",
		},
		sourceIntegrity,
		artifacts: retainedArtifacts,
		producerOutcome: decision.outcome,
		producerCause: decision.cause,
		authority: { authoritativeQualificationCreditIssued: false, completionAuthorityChanged: false },
		trustModel: {
			materialization: "git-archive-export",
			sharedGitMetadata: false,
			executionIsolation: "incumbent-command-job-manager",
			filesystemEnforcement: "NOT_ESTABLISHED_BY_PRODUCER",
			networkEnforcement: "NOT_ESTABLISHED_BY_PRODUCER",
			workloadCanModifyEvidenceDirectory: CSQ_WORKLOAD_CAN_MODIFY_EVIDENCE_DIRECTORY,
		},
	}
	const written = writeEvidenceManifest(request.evidenceDestination, request.invocationId, manifest)
	// A RESULT THAT COULD NOT BE PUBLISHED IS NOT A PASS. This producer's contract is
	// that an unverifiable execution cannot become success; returning `pass` with
	// `evidence: null` would hand a consumer a claim with nothing behind it.
	const publishedOutcome: CommittedSubjectQualificationOutcome =
		written === null && decision.outcome === "pass" ? "invalid_evidence" : decision.outcome
	const publishedCause = written === null && decision.outcome === "pass" ? "evidence_manifest_not_published" : decision.cause
	return disposeAnd({
		...withCheck,
		outcome: publishedOutcome,
		cause: publishedCause,
		evidence: written === null ? null : { ...written, artifacts: retainedArtifacts },
	})
}

/** Why an evidence manifest was not accepted. */
export type CommittedSubjectEvidenceValidationRefusal =
	| "manifest_missing"
	| "manifest_unparseable"
	| "manifest_shape_invalid"
	| "artifact_missing"
	| "artifact_digest_mismatch"
	| "artifact_outside_evidence_destination"
	| "required_artifact_absent"
	| "invocation_mismatch"
	| "task_mismatch"
	| "repository_mismatch"
	| "subject_mismatch"
	| "check_mismatch"
	| "outcome_not_pass"
	| "outcome_not_supported_by_manifest"
	| "manifest_not_host_bound"

/**
 * The correlation a consumer demands of a manifest.
 *
 * Every field is OPTIONAL, so a consumer can demand exactly the identities it
 * actually knows. What is never optional is the manifest's own internal integrity.
 */
export interface CommittedSubjectEvidenceExpectation {
	readonly invocationId?: string
	readonly taskId?: string
	readonly repositoryRoot?: string
	readonly commitOid?: string
	readonly treeOid?: string
	readonly checkId?: string
	readonly checkDefinitionDigest?: string
	/**
	 * The SHA-256 of the manifest BYTES as recorded by an INDEPENDENTLY TRUSTED host
	 * record — a value the qualifying workload could not rewrite, because it was
	 * captured outside the filesystem the workload can reach.
	 *
	 * Supplying it is what turns internal consistency into AUTHENTICITY: a manifest and
	 * its artifacts can be edited together, but they cannot be edited into agreement
	 * with a digest the host already recorded. When it is absent, the evidence is
	 * validated for consistency only and classified NON-AUTHORITATIVE.
	 */
	readonly manifestSha256?: string
}

/** Whether validated evidence is bound to an independently trusted anchor. */
export type CommittedSubjectEvidenceAuthority = "authoritative" | "non_authoritative"

export interface CommittedSubjectEvidenceValidation {
	readonly valid: boolean
	readonly cause: CommittedSubjectEvidenceValidationRefusal | null
	readonly detail: string | null
	readonly manifest: CommittedSubjectEvidenceManifest | null
	/**
	 * `authoritative` ONLY when the manifest matched a trusted anchor the consumer
	 * supplied. A valid-but-unbound result is consistent evidence, never qualification
	 * credit: the workload shares filesystem authority with the evidence directory.
	 */
	readonly authority: CommittedSubjectEvidenceAuthority
}

function refusedValidation(
	cause: CommittedSubjectEvidenceValidationRefusal,
	detail: string | null,
	manifest: CommittedSubjectEvidenceManifest | null,
): CommittedSubjectEvidenceValidation {
	return { valid: false, cause, detail, manifest, authority: "non_authoritative" }
}

/**
 * Inspect a manifest's OWN internal consistency.
 *
 * It answers only "is this a producer manifest that describes one coherent
 * execution?" — never "was that execution authorized". Authorization is the
 * consumer's correlation check, and it is deliberately separate.
 */
export function inspectEvidenceManifestShape(manifest: CommittedSubjectEvidenceManifest): string | null {
	if (manifest.schema !== "clinemm.committed-subject-qualification.evidence.v1") return `schema=${String(manifest.schema)}`
	if (manifest.producerIdentity !== CSQ_PRODUCER_IDENTITY) return `producer=${String(manifest.producerIdentity)}`
	if (!isUsableInvocationIdentity(manifest.qualificationInvocationId)) return "invocation identity unusable"
	const repository = manifest.repositoryIdentity
	if (repository === null || typeof repository !== "object") return "repository identity absent"
	if (typeof repository.repositoryRoot !== "string" || !isAbsolute(repository.repositoryRoot)) return "repository root"
	if (repository.objectFormat !== "sha1" && repository.objectFormat !== "sha256") return "object format"
	const hexLength = repository.objectFormat === "sha1" ? 40 : 64
	const hexPattern = new RegExp(`^[0-9a-f]{${hexLength}}$`)
	if (!hexPattern.test(manifest.subjectCommitOid)) return "subject commit id"
	if (!hexPattern.test(manifest.subjectTreeOid)) return "subject tree id"
	if (manifest.subjectCommitOid !== repository.commitOid) return "commit identity disagrees with repository identity"
	if (manifest.subjectTreeOid !== repository.treeOid) return "tree identity disagrees with repository identity"
	if (!Array.isArray(manifest.artifacts)) return "artifacts absent"
	if (manifest.execution === null || typeof manifest.execution !== "object") return "execution observation absent"
	if (typeof manifest.execution.jobId !== "string" || manifest.execution.jobId.length === 0) return "execution job id"
	if (typeof manifest.execution.terminalState !== "string") return "execution terminal state"
	if (manifest.execution.timeout !== true && manifest.execution.timeout !== false) return "execution timeout flag"
	if (manifest.execution.cancelled !== true && manifest.execution.cancelled !== false) return "execution cancelled flag"
	if (manifest.checkCriteria === null || typeof manifest.checkCriteria !== "object") return "check criteria absent"
	if (manifest.sourceIntegrity === null || typeof manifest.sourceIntegrity !== "object") return "source integrity absent"
	if (manifest.producerCause !== null && typeof manifest.producerCause !== "string") return "producer cause"
	// THE AUTHORITY CLAIM IS PART OF THE MANIFEST'S HONESTY: a producer manifest
	// always states that it issued no qualification credit and changed no
	// completion authority, and it always names the materialization it used.
	if (manifest.authority?.authoritativeQualificationCreditIssued !== false) return "authority claim absent"
	if (manifest.authority?.completionAuthorityChanged !== false) return "completion authority claim"
	if (manifest.trustModel?.materialization !== "git-archive-export") return "materialization claim"
	return null
}

/**
 * RE-DERIVE PASS ELIGIBILITY from the manifest's OWN recorded facts.
 *
 * This is the C1 correction of the CSQ-02A defect: `producerOutcome` is one STRING
 * inside a record written by the same filesystem authority that writes every other
 * field, so reading it back and trusting it is not validation. A qualifying
 * manifest must be internally SUFFICIENT for PASS: the terminal record must show a
 * clean exit, the check criteria must be satisfied with the authorized tests
 * ACTUALLY EXECUTED (a skipped test did not run and establishes nothing), the
 * subject content must have been conserved across execution, and the check's own
 * structured result artifact must be present.
 *
 * Every clause below is a fact the producer itself recorded, re-read by a
 * consumer. This establishes internal SUFFICIENCY, never AUTHENTICITY: see the
 * trust boundary in the validator's contract.
 */
const CSQ_REQUIRED_ARTIFACT_KIND: CommittedSubjectEvidenceArtifact["kind"] = "structured_result"

function inspectPassEligibility(
	manifest: CommittedSubjectEvidenceManifest,
): { cause: "outcome_not_supported_by_manifest" | "required_artifact_absent"; detail: string } | null {
	const unsuitable = (detail: string) => ({ cause: "outcome_not_supported_by_manifest" as const, detail })
	const execution = manifest.execution
	if (execution.terminalState !== "exited") return unsuitable(`terminal_state=${execution.terminalState}`)
	if (execution.timeout) return unsuitable("terminal record is a timeout")
	if (execution.cancelled) return unsuitable("terminal record is a cancellation")
	if (execution.exitCode !== 0) return unsuitable(`exit_code=${String(execution.exitCode)}`)
	const criteria = manifest.checkCriteria
	if (criteria.satisfied !== true) return unsuitable("check criteria are not satisfied")
	if (!Number.isInteger(criteria.minimumDiscoveredTests) || criteria.minimumDiscoveredTests < 1) {
		return unsuitable(`minimum_discovered_tests=${String(criteria.minimumDiscoveredTests)}`)
	}
	if (!Number.isInteger(criteria.tests) || criteria.tests < criteria.minimumDiscoveredTests) {
		return unsuitable(`tests=${String(criteria.tests)} below the required minimum`)
	}
	if (criteria.failures !== 0 || criteria.errors !== 0) {
		return unsuitable(`failures=${String(criteria.failures)} errors=${String(criteria.errors)}`)
	}
	if (!Number.isInteger(criteria.skipped) || criteria.skipped < 0) {
		return unsuitable(`skipped=${String(criteria.skipped)}`)
	}
	// A SKIPPED TEST DID NOT EXECUTE. Only tests that actually ran can establish
	// anything about the subject, so the required minimum applies to EXECUTED
	// tests, never to the reported total.
	if (criteria.tests - criteria.skipped < criteria.minimumDiscoveredTests) {
		return unsuitable(`executed_tests=${criteria.tests - criteria.skipped} below the required minimum`)
	}
	if (!Number.isInteger(criteria.assertions) || criteria.assertions < 0) {
		return unsuitable(`assertions=${String(criteria.assertions)}`)
	}
	const integrity = manifest.sourceIntegrity
	if (integrity.conserved !== true) return unsuitable("subject content was not conserved")
	if (integrity.violationCount !== 0) return unsuitable(`source_integrity_violations=${String(integrity.violationCount)}`)
	if (integrity.preExecutionDigest !== integrity.postExecutionDigest) {
		return unsuitable("pre/post-execution subject digests disagree")
	}
	if (manifest.producerCause !== null) return unsuitable(`producer_cause=${String(manifest.producerCause)}`)
	if (!manifest.artifacts.some((artifact) => artifact?.kind === CSQ_REQUIRED_ARTIFACT_KIND)) {
		// A PASS without the check's own structured result artifact has no evidence
		// behind the claim: the mandatory artifact is part of the qualification.
		return { cause: "required_artifact_absent", detail: `kind=${CSQ_REQUIRED_ARTIFACT_KIND}` }
	}
	return null
}

/**
 * VALIDATE a producer evidence manifest for a FUTURE authorized consumer.
 *
 * This is a bounded contract, not a provenance framework. It establishes:
 *
 *   - the manifest is a producer manifest of the expected schema, internally
 *     consistent (object format vs id length, commit/tree agreement, one real
 *     execution job, an explicit no-credit claim);
 *   - every retained artifact is INSIDE the evidence destination, still present,
 *     and still has the byte size and SHA-256 the manifest recorded — so an
 *     artifact edited after production is detected;
 *   - the manifest is about the invocation, task, repository, subject and check
 *     the consumer expects — so evidence for subject A cannot satisfy subject B;
 *   - the producer's outcome is `pass`. A `fail`, `timeout`, `cancelled`,
 *     `unavailable` or `invalid_evidence` manifest is a truthful record of a
 *     NON-qualifying execution and is NEVER accepted as qualification.
 *
 * A digest establishes CONTENT IDENTITY, not authorization: it cannot show who
 * wrote the file, and it says nothing about whether the execution was authorized.
 * It is used here as a mismatch detector, and that is all it is claimed to be.
 */
export function validateCommittedSubjectQualificationEvidence(input: {
	readonly manifestPath: string
	readonly expectation?: CommittedSubjectEvidenceExpectation
}): CommittedSubjectEvidenceValidation {
	let bytes: Buffer
	let raw: string
	try {
		bytes = readFileSync(input.manifestPath)
		raw = bytes.toString("utf8")
	} catch (error) {
		return refusedValidation("manifest_missing", error instanceof Error ? error.message : String(error), null)
	}
	// THE ANCHOR CHECK COMES FIRST. A trusted digest the workload could not rewrite is
	// the only thing that distinguishes AUTHENTIC evidence from self-consistent bytes.
	const expectation = input.expectation ?? {}
	const manifestSha256 = createHash("sha256").update(bytes).digest("hex")
	if (expectation.manifestSha256 !== undefined && manifestSha256 !== expectation.manifestSha256) {
		return refusedValidation("manifest_not_host_bound", manifestSha256, null)
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch (error) {
		return refusedValidation("manifest_unparseable", error instanceof Error ? error.message : String(error), null)
	}
	if (parsed === null || typeof parsed !== "object") {
		return refusedValidation("manifest_shape_invalid", "not an object", null)
	}
	const manifest = parsed as CommittedSubjectEvidenceManifest
	const shapeProblem = inspectEvidenceManifestShape(manifest)
	if (shapeProblem !== null) return refusedValidation("manifest_shape_invalid", shapeProblem, manifest)

	if (expectation.invocationId !== undefined && manifest.qualificationInvocationId !== expectation.invocationId) {
		return refusedValidation("invocation_mismatch", manifest.qualificationInvocationId, manifest)
	}
	if (expectation.taskId !== undefined && manifest.taskIdentity !== expectation.taskId) {
		return refusedValidation("task_mismatch", manifest.taskIdentity, manifest)
	}
	if (
		expectation.repositoryRoot !== undefined &&
		canonicalRepositoryPath(manifest.repositoryIdentity.repositoryRoot) !==
			canonicalRepositoryPath(expectation.repositoryRoot)
	) {
		return refusedValidation("repository_mismatch", manifest.repositoryIdentity.repositoryRoot, manifest)
	}
	if (expectation.commitOid !== undefined && manifest.subjectCommitOid !== expectation.commitOid) {
		return refusedValidation("subject_mismatch", manifest.subjectCommitOid, manifest)
	}
	if (expectation.treeOid !== undefined && manifest.subjectTreeOid !== expectation.treeOid) {
		return refusedValidation("subject_mismatch", manifest.subjectTreeOid, manifest)
	}
	if (expectation.checkId !== undefined && manifest.checkId !== expectation.checkId) {
		return refusedValidation("check_mismatch", manifest.checkId, manifest)
	}
	if (expectation.checkDefinitionDigest !== undefined && manifest.checkDefinitionDigest !== expectation.checkDefinitionDigest) {
		return refusedValidation("check_mismatch", manifest.checkDefinitionDigest, manifest)
	}

	const evidenceRoot = resolve(input.manifestPath, "..")
	for (const artifact of manifest.artifacts) {
		if (typeof artifact?.path !== "string" || typeof artifact?.sha256 !== "string") {
			return refusedValidation("manifest_shape_invalid", "artifact entry", manifest)
		}
		const artifactPath = resolve(artifact.path)
		if (artifactPath !== evidenceRoot && !artifactPath.startsWith(`${evidenceRoot}${sep}`)) {
			return refusedValidation("artifact_outside_evidence_destination", artifact.path, manifest)
		}
		let bytes: Buffer
		try {
			bytes = readFileSync(artifactPath)
		} catch {
			return refusedValidation("artifact_missing", artifact.path, manifest)
		}
		if (bytes.length !== artifact.byteSize) {
			return refusedValidation("artifact_digest_mismatch", `${artifact.path} size`, manifest)
		}
		if (createHash("sha256").update(bytes).digest("hex") !== artifact.sha256) {
			return refusedValidation("artifact_digest_mismatch", `${artifact.path} sha256`, manifest)
		}
	}
	if (manifest.producerOutcome !== "pass") {
		return refusedValidation("outcome_not_pass", manifest.producerOutcome, manifest)
	}
	// The outcome STRING is not evidence for itself: the manifest's own recorded
	// facts must independently support PASS before this evidence may be used.
	const ineligibility = inspectPassEligibility(manifest)
	if (ineligibility !== null) {
		return refusedValidation(ineligibility.cause, ineligibility.detail, manifest)
	}
	// CONSISTENCY IS ESTABLISHED. AUTHENTICITY exists only when the caller supplied an
	// anchor the workload could not rewrite; without one this evidence is consistent
	// but NON-AUTHORITATIVE.
	return {
		valid: true,
		cause: null,
		detail: null,
		manifest,
		authority: expectation.manifestSha256 === undefined ? "non_authoritative" : "authoritative",
	}
}
