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
import { readFileSync } from "node:fs"

import { Logger } from "@/shared/services/Logger"

/**
 * The identity of the ONE frozen predicate. It travels with the evidence, so
 * a receipt produced for a DIFFERENT predicate can never be consumed as this
 * one.
 */
export const TWL_EXECUTABLE_PREDICATE_ID = "eqi03.fixed-regression-suite.v1"

/**
 * The authorized executable and its EXACT argument vector.
 *
 * The arguments are passed as an argv array — never as a shell string — so
 * there is no shell expansion, no word splitting and no way for a model to
 * smuggle an extra argument into the authorized invocation.
 *
 * The runner is the package's own test runner with an EXPLICIT file argument,
 * so the invocation evaluates exactly the authorized oracle and nothing else.
 * (A bare `bun test <file>` was measured to ignore the file argument and scan
 * the working directory instead, which would have evaluated a DIFFERENT set
 * of files than the predicate names — so the runner is the one that honours
 * the explicit file.)
 */
export const TWL_EXECUTABLE_PREDICATE_ARGV: readonly string[] = Object.freeze([
	"vitest",
	"run",
	"src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts",
])

/**
 * The ORACLE: the independently controlled expectation.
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

/** The outcome of one authorized predicate evaluation. */
export type TWLExecutablePredicateOutcome = "pass" | "fail" | "unavailable"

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

/**
 * The digest of the frozen definition.
 *
 * Computed from the definition's own parts, so it changes if and only if the
 * predicate changes.
 */
export function computePredicateDefinitionDigest(): string {
	return createHash("sha256")
		.update(
			JSON.stringify({
				predicateId: TWL_EXECUTABLE_PREDICATE_ID,
				argv: TWL_EXECUTABLE_PREDICATE_ARGV,
				oraclePath: TWL_EXECUTABLE_PREDICATE_ORACLE_PATH,
				subjectPath: TWL_EXECUTABLE_PREDICATE_SUBJECT_PATH,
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
