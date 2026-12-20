/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W1) —
 * THE FIRST TRUSTED EXECUTABLE PREDICATE.
 *
 * ONE host-owned executable predicate: a fixed, authorized test invocation
 * whose ORACLE is independently controlled and whose SUBJECT is identified by
 * an explicit, host-computed closure.
 *
 * It is deliberately NOT a framework: there is no registry, no plugin surface
 * and no model-provided command policy language. The definition is a frozen
 * constant in THIS file, established by the operator's activation switch, and
 * no model turn can alter it. The model cannot substitute the executable, the
 * arguments or the oracle.
 *
 * WHY A FIXED DEFINITION (invariant I01)
 * ---------------------------------------
 * The trusted definition must determine the applicable executable invocation
 * and oracle, and the operator must have a real production activation route. A
 * model-selectable or model-editable predicate would fail I01 by
 * construction. A general configuration language would be the
 * "general-purpose verifier framework" the ACT forbids.
 *
 * WHY THE ORACLE IS INDEPENDENTLY CONTROLLED
 * ------------------------------------------
 * A test that merely asserts a constant declared by the same test proves
 * nothing. This predicate's oracle is a SEPARATE, host-owned file whose digest
 * is part of the definition identity, and the subject under evaluation is a
 * SEPARATE file whose digest is part of the subject identity. The predicate
 * passes only when the subject satisfies the oracle. The two are independent
 * inputs, so the negative control (a deliberately wrong subject) genuinely
 * fails.
 *
 * THE TRUST BOUNDARY (invariant I04)
 * ----------------------------------
 * The MODEL may write the subject and the oracle (they are ordinary workspace
 * files), so it CANNOT be trusted to have produced either. The host therefore
 * computes the subject and oracle digests ITSELF, at execution time, from the
 * bytes on disk (never from a model-reported digest); binds the evidence to
 * those digests, so a later mutation invalidates it (I05); and produces the
 * evidence from the ACTUAL host execution path, so a receipt-shaped JSON
 * object cannot impersonate it.
 *
 * THE SUBJECT CLOSURE (invariant I03)
 * -----------------------------------
 * A Git commit SHA does not identify everything that was executed: HEAD, the
 * index, working-tree changes and untracked files are four different things.
 * So the subject identity is NOT a commit SHA. It is the digest of the ACTUAL
 * subject bytes plus the digest of the ACTUAL oracle bytes, computed by the
 * host over the exact files the invocation reads. That is the smallest
 * sufficient closure for this predicate, and it is honest about what it does
 * and does not cover.
 *
 * MUTATION SAFETY (the A -> B -> A concern)
 * -----------------------------------------
 * Observing the same digest before and after execution is NOT sufficient
 * against an intervening A -> B -> A mutation. So the host computes the
 * closure ONCE, immediately BEFORE the invocation, and the invocation reads
 * only those files.
 */

import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"

import { Logger } from "@/shared/services/Logger"

import { TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE, type TWLExecutableQualificationProfile } from "./activation-policy"

/**
 * The identity of the ONE frozen predicate. It travels with the evidence, so
 * a receipt produced for a DIFFERENT predicate can never be consumed as this
 * one.
 */
export const TWL_EXECUTABLE_PREDICATE_ID = "eqi03.fixed-regression-suite.v1"

/**
 * THE ORACLE: the independently controlled expectation.
 *
 * The oracle is a separate host-owned file. Its bytes are hashed into the
 * definition identity AND into the subject identity, so neither the model nor
 * a later mutation can silently change what "pass" means without invalidating
 * the evidence.
 */
export const TWL_EXECUTABLE_PREDICATE_ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"

/**
 * The SUBJECT: the implementation under evaluation.
 *
 * It is a separate file from the oracle. The oracle asserts a property of the
 * subject; the subject implements the behaviour. The negative control is the
 * same subject with a deliberately wrong implementation.
 */
export const TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"

/**
 * THE HARNESS: the authorized test file the runner actually executes.
 *
 * It is the file the frozen argv names, and it wires the subject to the
 * oracle. It is part of the TRUSTED EXPECTATIONS, not merely of the layout:
 * a harness that asserts nothing (or asserts the wrong thing) changes what
 * "pass" means without changing the predicate's identity.
 *
 * So its BYTES are bound into the definition digest, exactly like the
 * oracle's.
 */
export const TWL_EXECUTABLE_PREDICATE_HARNESS_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/**
 * THE AUTHORIZED RUNNER, RESOLVED BY THE HOST.
 *
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W2): THE RUNNER IS PART OF THE TRUSTED EXECUTION CONTRACT.
 *
 * The predecessor named the runner by the BARE string "vitest" and let the
 * operating system's PATH decide which binary actually ran. That is an
 * AMBIENT dependency, and it is not a trusted definition:
 *
 *   - the invocation's working directory is the staged evaluation root, which
 *     is not a node package root, so `node_modules/.bin` is NOT on the PATH
 *     and the spawn fails with ENOENT (measured);
 *   - any directory earlier on the PATH could supply a DIFFERENT `vitest`,
 *     which would silently change what "pass" means without changing the
 *     predicate's definition identity;
 *   - a PATH-dependent runner therefore could not be bound by the definition
 *     digest at all.
 *
 * So the host RESOLVES the runner itself, from the installed package it
 * depends on, and the RESOLVED path plus the runner package's version are
 * part of the definition identity. Changing the runner changes the definition
 * digest, so evidence produced by a different runner is evidence for a
 * different predicate.
 *
 * The resolution is host-owned and happens at module load: the model cannot
 * influence it, and it is independent of whatever files the workspace
 * currently carries.
 */
const TWL_EXECUTABLE_PREDICATE_RUNNER = resolveTrustedRunner()

/**
 * The identity of the runner the trusted definition authorizes.
 *
 * It is the resolved runner's own bytes' digest plus its package version, so
 * the definition binds WHICH runner executed, not merely WHICH argv was
 * requested.
 */
export interface TWLExecutableRunnerIdentity {
	/** The resolved absolute path of the runner's entry point. */
	readonly runnerPath: string
	/** The runner package's version. */
	readonly runnerVersion: string
	/** The digest of the runner entry point's bytes. */
	readonly runnerDigest: string
}

/**
 * Resolve the runner entry point from the installed `vitest` package.
 *
 * It resolves the PACKAGE (not a PATH lookup), then reads the package's own
 * `bin` map, so the authorized executable is the package's declared entry
 * point. When the package cannot be resolved the runner is `undefined`, and
 * the predicate is permanently `unavailable` — never a pass.
 */
function resolveTrustedRunner(): { path: string; version: string } | undefined {
	try {
		// ACT-CLINEMM-LQA-01-C3: `__filename` is the same module path that the
		// production esbuild bundle substitutes for `import.meta.url`
		// (`pathToFileURL(__filename)`), and the canonical CommonJS
		// integration-test compile cannot emit the `import.meta` token.
		const requireFromHere = createRequire(__filename)
		const packageJsonPath = requireFromHere.resolve("vitest/package.json")
		const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
			bin?: Record<string, string>
			version?: string
		}
		const binRelative = packageJson.bin?.vitest
		if (typeof binRelative !== "string" || binRelative.length === 0) return undefined
		const runnerPath = resolve(dirname(packageJsonPath), binRelative)
		if (!existsSync(runnerPath)) return undefined
		return { path: runnerPath, version: String(packageJson.version ?? "unknown") }
	} catch (error) {
		Logger.warn(
			`[TWL] the trusted executable qualification runner could not be resolved: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		return undefined
	}
}

/**
 * The runner identity bound into the trusted definition.
 *
 * It is `undefined` when the runner cannot be resolved, which makes the
 * predicate permanently `unavailable` — the honest state for a predicate whose
 * authorized execution environment does not exist.
 */
export function getTrustedRunnerIdentity(): TWLExecutableRunnerIdentity | undefined {
	if (TWL_EXECUTABLE_PREDICATE_RUNNER === undefined) return undefined
	const runnerDigest = digestFileBytes(TWL_EXECUTABLE_PREDICATE_RUNNER.path)
	if (runnerDigest === null) return undefined
	return {
		runnerPath: TWL_EXECUTABLE_PREDICATE_RUNNER.path,
		runnerVersion: TWL_EXECUTABLE_PREDICATE_RUNNER.version,
		runnerDigest,
	}
}

/**
 * The authorized executable and its EXACT argument vector.
 *
 * The arguments are passed as an argv array — never as a shell string — so
 * there is no shell expansion, no word splitting and no way for a model to
 * smuggle an extra argument into the authorized invocation.
 *
 * The FIRST element is the HOST-RESOLVED runner path, not a bare name: the
 * invocation must not depend on an ambient PATH (see
 * `TWL_EXECUTABLE_PREDICATE_RUNNER` above).
 */
export function computeTrustedPredicateArgv(): readonly string[] {
	return Object.freeze([TWL_EXECUTABLE_PREDICATE_RUNNER?.path ?? "vitest", "run", TWL_EXECUTABLE_PREDICATE_HARNESS_PATH])
}

/**
 * The authorized executable and its EXACT argument vector.
 *
 * It is resolved from the host-owned runner path, so it is stable for the
 * lifetime of the process and independent of the workspace's contents.
 */
export const TWL_EXECUTABLE_PREDICATE_ARGV: readonly string[] = computeTrustedPredicateArgv()

/**
 * THE AUTHORITATIVE EVALUATION ROOT OF THIS PREDICATE.
 *
 * The subject, the oracle and the argv are all RELATIVE to the `apps/vscode`
 * package root: the argv is `vitest run src/sdk/__tests__/fixtures/...`, which
 * the runner resolves against ITS OWN working directory, and the subject and
 * oracle digests are read from the same relative paths.
 *
 * So the evaluation root is a property of THE PREDICATE, not of the session
 * that happens to be qualified. The session's cwd is a DIFFERENT directory in
 * production (the operator's workspace), and binding the evaluation to it
 * would make the subject unreadable — the predicate would then be permanently
 * `unavailable` and could never pass.
 *
 * This constant is resolved from THIS module's own location, so it is the
 * single place the layout is named and it cannot be redirected by the model.
 */
const TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT = resolve(__dirname, "../../..")

/**
 * The authoritative evaluation root for this predicate.
 *
 * It is the package root that owns the subject, the oracle and the runner
 * argv. It is deliberately NOT the session's cwd: the two differ in
 * production, and only this one is where the predicate's inputs actually live.
 */
export function getExecutableQualificationEvaluationRoot(): string {
	return TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT
}

/**
 * Resolve the evaluation root for a workspace root.
 *
 * The rule is decided by the workspace's own LAYOUT, not by whether its files
 * happen to be readable:
 *
 *   - A workspace root that carries the predicate's LAYOUT (the subject's
 *     directory exists) is the evaluation root. Its subject and oracle bytes
 *     are then read from THERE, so a subject that was deliberately deleted
 *     is genuinely UNREADABLE and the predicate reports `unavailable` — the
 *     fallback must never mask a deleted or broken subject.
 *   - A workspace root with NO such layout is not this predicate's workspace
 *     at all (in production it is the operator's own directory), so the
 *     predicate's authoritative root is used. Without this, the subject would
 *     be permanently unreadable in production and the predicate could never
 *     pass, whatever the implementation did.
 *
 * So a production session whose cwd is elsewhere still evaluates the real
 * subject, while a staged workspace that genuinely lost its subject still
 * fails closed.
 */
export function resolveExecutableQualificationEvaluationRoot(workspaceRoot: string | undefined): string | undefined {
	if (workspaceRoot === undefined) return undefined
	const subjectDirectory = dirname(joinPath(workspaceRoot, TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH))
	if (!existsSync(subjectDirectory)) {
		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
		// (EQI-03-C1, W2): QUALIFICATION IS TASK-APPLICABLE — THERE IS NO
		// FIXTURE FALLBACK.
		//
		// The predecessor fell back to the ClineMM package root whenever the
		// workspace did not carry the predicate's layout. That is an AUTHORITY
		// SUBSTITUTION: an unrelated task was evaluated against the package's
		// OWN fixture and could therefore be qualified by it.
		//
		// The trusted task-subject contract is: a workspace that carries the
		// layout IS the evaluation root; a workspace that does NOT is not this
		// predicate's subject, so there is no authorized evaluation root and
		// the predicate is `unavailable` for it.
		return undefined
	}
	// The workspace carries the predicate's layout: evaluate THERE, so the
	// observed bytes are the workspace's own bytes.
	return workspaceRoot
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W3): THE OBSERVED EXECUTION CLASSES.
 *
 * The predecessor had only three outcomes and derived them from the job's
 * terminal state alone, so every non-`exited` state collapsed into `fail`.
 * That conflated semantically DIFFERENT situations:
 *
 *   - a genuine predicate failure (the subject does not satisfy the oracle),
 *     which is a REAL, REPAIRABLE result;
 *   - an invocation that never started or was refused (no execution route),
 *     which is `unavailable` — not a failure of the subject;
 *   - a NONTERMINAL observation (the job is still running), which is
 *     `pending` — the result is not yet available at all, and must never be
 *     read as a terminal failure.
 */
export type TWLExecutablePredicateOutcome =
	/** The authorized assertions ran and the subject satisfied the oracle. */
	| "pass"
	/** The authorized assertions ran and the subject did NOT satisfy the oracle. */
	| "fail"
	/** The invocation is still running: no terminal result exists yet. */
	| "pending"
	/** The authorized invocation could not be executed or observed at all. */
	| "unavailable"

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W2): THE AUTHORIZED EXPECTATIONS: the oracle and harness bytes the host
 * trusts.
 *
 * The predecessor hashed the oracle's bytes from whatever the WORKSPACE
 * carried, and compared the observation against that same workspace-supplied
 * digest. So a model that rewrote the oracle produced an observation that was
 * "fresh" and "applicable" with respect to its OWN substituted expectation —
 * the digest identified the bytes, but never established that those bytes
 * were the AUTHORIZED expectation.
 *
 * These digests are computed from the host's OWN trusted copies of the
 * oracle and harness at the predicate's authoritative root, and they are
 * fixed at module load. The model cannot substitute them by rewriting the
 * workspace: a rewritten workspace oracle produces an observation whose
 * oracle digest does not match the trusted one, and the producer refuses the
 * evaluation entirely.
 *
 * Changing the trusted oracle legitimately changes these digests (and the
 * definition digest with them), which is the required behaviour.
 */
export interface TWLTrustedExpectations {
	/** The digest of the AUTHORIZED oracle's bytes. */
	readonly oracleDigest: string
	/** The digest of the AUTHORIZED harness's bytes. */
	readonly harnessDigest: string
}

/**
 * Compute the authorized expectations from the host's trusted copies.
 *
 * It returns `undefined` when the trusted oracle or harness is unreadable, in
 * which case the predicate is permanently `unavailable` — never a pass.
 */
function computeTrustedExpectations(): TWLTrustedExpectations | undefined {
	const oracleDigest = digestFileBytes(joinPath(TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT, TWL_EXECUTABLE_PREDICATE_ORACLE_PATH))
	if (oracleDigest === null) return undefined
	const harnessDigest = digestFileBytes(
		joinPath(TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT, TWL_EXECUTABLE_PREDICATE_HARNESS_PATH),
	)
	if (harnessDigest === null) return undefined
	return { oracleDigest, harnessDigest }
}

/**
 * The AUTHORIZED expectations of this predicate.
 *
 * `undefined` means the host's own trusted oracle or harness is unreadable:
 * the predicate cannot be evaluated against an authorized expectation, so it
 * is permanently `unavailable`.
 */
export const TWL_TRUSTED_EXPECTATIONS: TWLTrustedExpectations | undefined = computeTrustedExpectations()

/**
 * The subject identity of one evaluation: the digests of the exact bytes the
 * invocation read.
 */
export interface TWLExecutableSubjectIdentity {
	/** The digest of the subject file's bytes. */
	readonly subjectDigest: string
	/** The digest of the oracle file's bytes. */
	readonly oracleDigest: string
}

/**
 * Join a workspace root with a repository-relative path.
 *
 * Written out rather than imported so this module has no filesystem-layout
 * dependency, and so the predicate's relative paths are the single place the
 * layout is named.
 */
function joinPath(root: string, relative: string): string {
	const normalizedRoot = root.replace(/\/+$/, "")
	return `${normalizedRoot}/${relative}`
}

/**
 * Compute the digest of a file's bytes.
 *
 * The host computes this ITSELF, from the bytes on disk. A model-reported
 * digest is never accepted.
 */
export function digestFileBytes(absolutePath: string): string | null {
	try {
		return createHash("sha256").update(readFileSync(absolutePath)).digest("hex")
	} catch {
		return null
	}
}

/**
 * Compute the subject identity for a workspace root.
 *
 * Returns `null` when either input is unreadable: an unreadable subject or
 * oracle means the predicate CANNOT be evaluated, which is `unavailable` —
 * never a pass.
 */
export function computeSubjectIdentity(workspaceRoot: string): TWLExecutableSubjectIdentity | null {
	const subjectDigest = digestFileBytes(joinPath(workspaceRoot, TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH))
	if (subjectDigest === null) return null
	const oracleDigest = digestFileBytes(joinPath(workspaceRoot, TWL_EXECUTABLE_PREDICATE_ORACLE_PATH))
	if (oracleDigest === null) return null
	return { subjectDigest, oracleDigest }
}

const TWL_EXECUTION_SNAPSHOT_CONFIG_FILE = "vitest.config.mjs"

/**
 * The host-owned runner configuration. Its bytes are part of the definition.
 *
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): THE SNAPSHOT'S LOCATION IS NOT A PROTECTION
 * CLAIM.
 *
 * The predecessor's header said "The model has no surface that can add,
 * replace or read this file". That is FALSE, and it was the whole of the
 * protection argument: the snapshot is an ordinary directory the host process
 * creates, and a model with filesystem tools runs with the same authority, so
 * it can add, replace and read exactly what the host can. Staging under the
 * installed package directory (`node_modules/.twl-qualification`) does not
 * change that.
 *
 * What the snapshot actually establishes is EXACT-SUBJECT EXECUTION: the bytes
 * that are hashed are the bytes that are executed. It never establishes
 * protected execution or model-inaccessible authority storage. See
 * `TWL_EXECUTION_CONTAINMENT_ASSURANCE`.
 */
export const TWL_EXECUTION_SNAPSHOT_CONFIG_SOURCE = `// Host-owned runner configuration for the authorized executable predicate.
// It is written into a fresh per-invocation snapshot that is removed
// afterwards. The snapshot makes the executed bytes exactly the hashed bytes;
// it does NOT make its directory model-inaccessible.
export default {
	root: new URL(".", import.meta.url).pathname,
	test: {
		include: ["src/sdk/__tests__/fixtures/*.test.ts"],
		environment: "node",
		setupFiles: [],
		passWithNoTests: false,
		globals: false,
	},
}
`

/**
 * The identity of the execution policy itself.
 *
 * It is part of the predicate's definition digest, so evidence produced under
 * a different execution contract is evidence for a different predicate.
 */
export const TWL_EXECUTION_SNAPSHOT_POLICY_ID = "eqi-sc-01.host-owned-snapshot.explicit-config.v1"

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): THE HONEST CONTAINMENT CLASSIFICATION.
 *
 * WHY THIS EXISTS
 * ---------------
 * The snapshot is created under the installed package directory
 * (`node_modules/.twl-qualification`), and the predecessor treated THAT
 * LOCATION as if it were a protection boundary: the file header claimed the
 * model had "no surface" that could add, replace or read the runner
 * configuration, and therefore that a positive result was a protected
 * execution.
 *
 * It is not. The directory is created by the host process, in a filesystem the
 * model's own tools can write, and no ownership, permission or sandbox
 * property of that path is established anywhere. A claim of protected
 * execution or of model-inaccessible authority storage would be FALSE, and a
 * false protection claim is exactly what makes a positive qualification
 * untrustworthy.
 *
 * So the assurance is an EXPLICIT, TYPED, NON-NEGATIVE fact that travels with
 * the definition: the snapshot is host-OWNED (created and disposed by the
 * host) and UNPROTECTED (not model-inaccessible). It establishes exact-subject
 * execution and nothing more. A consumer that needs protection must therefore
 * not read it from this predicate.
 *
 * The safe consequence is encoded in `admitPositiveQualification`: because the
 * required protection is NOT available, a positive qualification is supported
 * only inside the explicitly dedicated experimental profile.
 */
export const TWL_EXECUTION_SNAPSHOT_PARENT_SEGMENTS = ["node_modules", ".twl-qualification"] as const

/** What the execution snapshot does and does not establish. */
export interface TWLExecutionContainmentAssurance {
	/** The containment class of the snapshot. It is not a protection class. */
	readonly classification: "host_owned_unprotected"
	/** Whether the snapshot is model-inaccessible. It is not. */
	readonly modelInaccessible: false
	/** What the snapshot DOES establish. */
	readonly establishes: "exact_subject_execution"
	/** What the snapshot does NOT establish, named so no consumer can assume it. */
	readonly doesNotEstablish: readonly ["protected_execution", "model_inaccessible_authority_storage"]
}

/**
 * The containment assurance of the authorized execution snapshot.
 *
 * It is a FROZEN constant of the definition, so no caller, no configuration
 * and no model turn can upgrade it to a protected execution claim.
 */
export const TWL_EXECUTION_CONTAINMENT_ASSURANCE: TWLExecutionContainmentAssurance = Object.freeze({
	classification: "host_owned_unprotected",
	modelInaccessible: false,
	establishes: "exact_subject_execution",
	doesNotEstablish: Object.freeze(["protected_execution", "model_inaccessible_authority_storage"] as const),
})

/** Why a positive qualification is not supported. */
export type TWLPositiveQualificationRefusal = "positive_qualification_requires_experimental_profile"

/** The admission decision for a positive qualification. */
export type TWLPositiveQualificationAdmission =
	| { readonly admitted: true }
	| { readonly admitted: false; readonly reason: TWLPositiveQualificationRefusal }

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): POSITIVE QUALIFICATION IS SUPPORTED ONLY
 * INSIDE THE DEDICATED EXPERIMENTAL PROFILE.
 *
 * The predicate's snapshot is host-owned but NOT protected (see
 * `TWL_EXECUTION_CONTAINMENT_ASSURANCE`), and the required protection is
 * unavailable rather than merely unimplemented. So a POSITIVE result — the one
 * outcome that authorizes anything — is refused outside the explicitly
 * dedicated experimental profile, where the result is an experiment rather than
 * an engineering qualification.
 *
 * The refusal is an `unavailable`, never a `fail`: an unsupported execution is
 * not a statement about the subject.
 */
export function admitPositiveQualification(profile: TWLExecutableQualificationProfile): TWLPositiveQualificationAdmission {
	if (profile !== TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE) {
		return { admitted: false, reason: "positive_qualification_requires_experimental_profile" }
	}
	return { admitted: true }
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W2):
 * THE EXACT-SUBJECT EXECUTION SNAPSHOT.
 *
 * The predecessor hashed the subject and then ran the harness IN THE SAME
 * MUTABLE WORKSPACE, where the runner discovers the workspace's own
 * configuration (a different `include`, `setupFiles`, `passWithNoTests`). A
 * zero exit status therefore did not establish that the AUTHORIZED harness
 * evaluated the IDENTIFIED subject.
 *
 * So the host materialises a fresh snapshot containing exactly the closed set
 * of inputs the invocation may read — the staged subject, the staged oracle,
 * the staged harness and a host-owned runner configuration — and runs the
 * invocation with the SNAPSHOT as its working directory. The bytes that are
 * hashed are then the bytes that are executed: execution-time subject identity
 * holds BY CONSTRUCTION, not by comparing a digest before and after a
 * mutable directory.
 *
 * The predicate's relative layout is preserved, so the frozen argv still names
 * the harness by its relative path and the harness's relative imports resolve
 * to the STAGED oracle and subject.
 */
function executionSnapshotParent(): string {
	return join(TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT, ...TWL_EXECUTION_SNAPSHOT_PARENT_SEGMENTS)
}

/** One staged, host-owned execution snapshot. */
export interface TWLExecutableExecutionSnapshot {
	/** The directory the invocation runs in. */
	readonly root: string
	/** The identity of the STAGED subject bytes — the bytes that are executed. */
	readonly subjectIdentity: TWLExecutableSubjectIdentity
	/** The digest of the STAGED harness bytes. */
	readonly harnessDigest: string
	/** Remove the snapshot. Safe to call more than once. */
	dispose(): void
}

/**
 * Materialise the execution snapshot for one evaluation.
 *
 * Returns `null` when the inputs cannot be read or staged: the predicate is
 * then `unavailable` — never a pass.
 */
export function stageExecutableQualificationSnapshot(evaluationRoot: string): TWLExecutableExecutionSnapshot | null {
	let root: string | undefined
	try {
		mkdirSync(executionSnapshotParent(), { recursive: true })
		root = mkdtempSync(join(executionSnapshotParent(), "run-"))
		const stagedRoot = root
		const stage = (relative: string): void => {
			const target = join(stagedRoot, relative)
			mkdirSync(dirname(target), { recursive: true })
			copyFileSync(join(evaluationRoot, relative), target)
		}
		stage(TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH)
		stage(TWL_EXECUTABLE_PREDICATE_ORACLE_PATH)
		stage(TWL_EXECUTABLE_PREDICATE_HARNESS_PATH)
		writeFileSync(join(stagedRoot, TWL_EXECUTION_SNAPSHOT_CONFIG_FILE), TWL_EXECUTION_SNAPSHOT_CONFIG_SOURCE)
		const subjectIdentity = computeSubjectIdentity(stagedRoot)
		if (subjectIdentity === null) return null
		const harnessDigest = digestFileBytes(join(stagedRoot, TWL_EXECUTABLE_PREDICATE_HARNESS_PATH))
		if (harnessDigest === null) return null
		let disposed = false
		return {
			root: stagedRoot,
			subjectIdentity,
			harnessDigest,
			dispose(): void {
				if (disposed) return
				disposed = true
				try {
					rmSync(stagedRoot, { recursive: true, force: true })
				} catch {
					// A snapshot that cannot be removed grants nothing: it is not
					// part of the predicate's layout and never becomes subject
					// material.
				}
			},
		}
	} catch (error) {
		Logger.warn(
			`[TWL] the execution snapshot could not be materialised: ${error instanceof Error ? error.message : String(error)}`,
		)
		if (root !== undefined) {
			try {
				rmSync(root, { recursive: true, force: true })
			} catch {
				// Best effort: the staging failure already denies qualification.
			}
		}
		return null
	}
}

/**
 * Build the CONCRETE invocation for a staged snapshot.
 *
 * `TWL_EXECUTABLE_PREDICATE_ARGV` is the predicate's IDENTITY (the resolved
 * runner, `run`, and the harness by its relative path). The invocation adds the
 * host-owned pins — the snapshot root and the host-owned configuration — so
 * the runner cannot discover a workspace configuration.
 */
export function buildExecutablePredicateInvocation(snapshotRoot: string): {
	readonly cwd: string
	readonly argv: readonly string[]
} {
	const [executable, ...rest] = TWL_EXECUTABLE_PREDICATE_ARGV
	return {
		cwd: snapshotRoot,
		argv: Object.freeze([
			executable,
			...rest,
			"--root",
			snapshotRoot,
			"--config",
			join(snapshotRoot, TWL_EXECUTION_SNAPSHOT_CONFIG_FILE),
		]),
	}
}

/**
 * The digest of the frozen definition.
 *
 * Computed from the definition's own parts, so it changes if and only if the
 * predicate changes.
 */
export function computePredicateDefinitionDigest(): string {
	const runner = getTrustedRunnerIdentity()
	return createHash("sha256")
		.update(
			JSON.stringify({
				predicateId: TWL_EXECUTABLE_PREDICATE_ID,
				argv: TWL_EXECUTABLE_PREDICATE_ARGV,
				// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01
				// (EQI-SC-01, W2): the EXECUTION CONTRACT is part of the
				// definition. Evidence produced under a different contract
				// (a different root pin, a different runner configuration) is
				// evidence for a different predicate.
				invocationPolicy: TWL_EXECUTION_SNAPSHOT_POLICY_ID,
				// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01
				// (EQI-SC-01, TERMINAL CONTAINMENT AMENDMENT): the CONTAINMENT
				// ASSURANCE is part of the definition. Evidence produced under a
				// different containment class — in particular under a claimed
				// but unavailable protection — is evidence for a different
				// predicate.
				containmentAssurance: TWL_EXECUTION_CONTAINMENT_ASSURANCE.classification,
				snapshotConfigDigest: createHash("sha256").update(TWL_EXECUTION_SNAPSHOT_CONFIG_SOURCE).digest("hex"),
				oraclePath: TWL_EXECUTABLE_PREDICATE_ORACLE_PATH,
				oracleDigest: digestFileBytes(
					joinPath(TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT, TWL_EXECUTABLE_PREDICATE_ORACLE_PATH),
				),
				harnessPath: TWL_EXECUTABLE_PREDICATE_HARNESS_PATH,
				harnessDigest: digestFileBytes(
					joinPath(TWL_EXECUTABLE_PREDICATE_EVALUATION_ROOT, TWL_EXECUTABLE_PREDICATE_HARNESS_PATH),
				),
				subjectPath: TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH,
				runnerPath: runner?.runnerPath ?? null,
				runnerVersion: runner?.runnerVersion ?? null,
				runnerDigest: runner?.runnerDigest ?? null,
			}),
		)
		.digest("hex")
}

/**
 * The immutable definition identity of the predicate.
 *
 * It is the digest of the frozen definition itself — the executable, the
 * argument vector, the oracle's relative path and the subject's relative
 * path. Changing ANY of those changes this digest, so an evidence item
 * carrying a different digest is evidence for a different predicate.
 */
export const TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST = computePredicateDefinitionDigest()

/**
 * Read the subject and oracle bytes for an evaluation.
 *
 * The evaluation itself is performed by the incumbent execution subsystem
 * (the `CommandJobManager`), so this function only supplies the inputs the
 * host will hash and bind.
 */
export function readPredicateInputs(workspaceRoot: string): { subject: string; oracle: string } | null {
	try {
		const subject = readFileSync(joinPath(workspaceRoot, TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH), "utf8")
		const oracle = readFileSync(joinPath(workspaceRoot, TWL_EXECUTABLE_PREDICATE_ORACLE_PATH), "utf8")
		return { subject, oracle }
	} catch (error) {
		Logger.warn(
			`[TWL] the executable qualification predicate inputs are unreadable: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		return null
	}
}
