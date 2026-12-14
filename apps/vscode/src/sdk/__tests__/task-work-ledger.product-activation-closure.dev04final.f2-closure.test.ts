/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04 FINAL ACTIVATION
 * CLOSURE) — TWO LAST BYPASSES AT THE PRODUCTION SEAM.
 *
 * BYPASS 1 (AUTHORIZATION SERIALIZATION)
 * --------------------------------------
 * `recordProductExecutableObligationAuthorization()` is CREATE-ONCE: when a
 * record already exists it converges on the durable authorization. The
 * predecessor returned that durable authorization WITHOUT comparing it to the
 * one the caller requested, so a caller could ask the seam to record obligation
 * A / oracle A / predicate A and receive back B — a value that contradicts the
 * request while looking like a successful record. The production call site
 * happens to be protected by `decideProductExecutableObligationRestoration`
 * running first, but the FUNCTION CONTRACT is not: the return value must be the
 * requested authorization or a refusal, never a different one.
 *
 * BYPASS 2 (MANDATORY PROVISIONING SILENTLY ABSENT)
 * -------------------------------------------------
 * An EXPLICIT operator mandate plus an APPLICABLE repository makes executable
 * qualification MANDATORY work. Two refusal sources — `oracle_not_declarable`
 * and `no_executable_route` — mean the mandate was applicable but its
 * provisioning premise failed. The predecessor reported those as
 * `spec === undefined`, exactly like a legitimately inapplicable repository, so
 * the product caller silently attached the session WITHOUT the mandated
 * obligation. `mandatory` work disappearing without a decision is the defect.
 *
 * THE DISCRIMINATION THIS SUITE PINS
 * ----------------------------------
 *   requirement_not_explicit  -> no obligation is imposed      (lawful)
 *   repository_not_applicable -> no obligation is imposed      (lawful)
 *   oracle_not_declarable     -> MANDATORY PROVISIONING FAILED (must refuse)
 *   no_executable_route       -> MANDATORY PROVISIONING FAILED (must refuse)
 *   operator_mandated_catalog_check -> the obligation exists   (lawful)
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import type { TWLProductExecutableObligationSpec } from "../task-work-ledger/product-executable-obligation"
import {
	assertProductExecutableObligationProvisioning,
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorization,
	recordProductExecutableObligationAuthorization,
	resolveProductExecutableObligationActivation,
	type TWLProductExecutableObligationDecision,
} from "../task-work-ledger/product-executable-obligation-selection"

const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"

const tempRoots: string[] = []

afterEach(() => {
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.rmSync(dir, { recursive: true, force: true })
		} catch {
			// already gone
		}
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

/** A working copy that carries the CLOSED catalog's host artifacts AND its oracle. */
function makeApplicableWorkspace(): string {
	const root = tempDir("dev04final-applicable-")
	fs.mkdirSync(path.join(root, "factory/scripts"), { recursive: true })
	fs.mkdirSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger"), { recursive: true })
	fs.writeFileSync(path.join(root, "factory/scripts/repository-hygiene.test.ts"), "export {}\n")
	fs.writeFileSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger/activation-policy.ts"), "export {}\n")
	return root
}

/** A working copy WITHOUT any catalog artifact: an unrelated repository. */
function makeUnrelatedWorkspace(): string {
	const root = tempDir("dev04final-unrelated-")
	fs.writeFileSync(path.join(root, "impl.js"), "exports.total = (v) => v.length\n")
	return root
}

/** The host's own obligation spec, matching the spec the catalog composes. */
function catalogSpec(): TWLProductExecutableObligationSpec {
	return {
		itemId: "repository-hygiene",
		title: "The authorized repository-hygiene check passes on the committed subject",
		verificationCondition: "the host-authorized repository-hygiene check exits zero on the committed working copy",
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
		cwdRelative: "",
		executionDeadlineMs: 180_000,
		relevantPaths: ["factory/scripts"],
		oracleRelativePath: "factory/scripts/repository-hygiene.test.ts",
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
	}
}

function mandateEnv(): NodeJS.ProcessEnv {
	return { [MANDATE_SWITCH]: "1" } as NodeJS.ProcessEnv
}

describe("DEV-04 FINAL — BYPASS 1: the recorded authorization is the REQUESTED one", () => {
	test("a CONFLICTING authorization is refused instead of silently returned", () => {
		const sessionsDir = tempDir("dev04final-auth-")
		const sessionId = "dev04final-auth-conflict"
		const requested = {
			itemId: "repository-hygiene",
			oracleDigest: "a".repeat(64),
			contractDigest: "b".repeat(64),
		}

		// The first record establishes the durable authorization.
		expect(recordProductExecutableObligationAuthorization(sessionsDir, sessionId, requested)).toEqual(requested)

		// A DIFFERENT ORACLE under the same obligation identity is a different
		// authorization. Returning the durable one would contradict the request.
		expect(() =>
			recordProductExecutableObligationAuthorization(sessionsDir, sessionId, {
				...requested,
				oracleDigest: "c".repeat(64),
			}),
		).toThrow(/twl-executable-obligation-authorization/)

		// A DIFFERENT PREDICATE CONTRACT is likewise a different authorization.
		expect(() =>
			recordProductExecutableObligationAuthorization(sessionsDir, sessionId, {
				...requested,
				contractDigest: "d".repeat(64),
			}),
		).toThrow(/twl-executable-obligation-authorization/)

		// A DIFFERENT OBLIGATION IDENTITY is likewise a different authorization.
		expect(() =>
			recordProductExecutableObligationAuthorization(sessionsDir, sessionId, {
				...requested,
				itemId: "some-other-obligation",
			}),
		).toThrow(/twl-executable-obligation-authorization/)

		// The durable record was never rewritten by any refused attempt.
		expect(readProductExecutableObligationAuthorization(sessionsDir, sessionId)).toEqual(requested)
	})

	test("CONTROL: re-recording the SAME authorization converges and returns the request", () => {
		const sessionsDir = tempDir("dev04final-auth-same-")
		const sessionId = "dev04final-auth-same"
		const requested = {
			itemId: "repository-hygiene",
			oracleDigest: "e".repeat(64),
			contractDigest: "f".repeat(64),
		}

		expect(recordProductExecutableObligationAuthorization(sessionsDir, sessionId, requested)).toEqual(requested)
		expect(recordProductExecutableObligationAuthorization(sessionsDir, sessionId, requested)).toEqual(requested)
		expect(readProductExecutableObligationAuthorization(sessionsDir, sessionId)).toEqual(requested)
	})
})

describe("DEV-04 FINAL — BYPASS 2: mandated applicable work cannot silently disappear", () => {
	test("LAWFUL ABSENCE: no mandate and an inapplicable repository impose nothing", () => {
		const applicable = makeApplicableWorkspace()
		const unrelated = makeUnrelatedWorkspace()

		const notExplicit = resolveProductExecutableObligationActivation({ workspaceRoots: [applicable], env: {} })
		expect(notExplicit.source).toBe("requirement_not_explicit")
		expect(notExplicit.spec).toBeUndefined()
		// A lawful absence is NOT a provisioning failure.
		expect(() => assertProductExecutableObligationProvisioning(notExplicit)).not.toThrow()

		const notApplicable = resolveProductExecutableObligationActivation({
			workspaceRoots: [unrelated],
			env: mandateEnv(),
		})
		expect(notApplicable.source).toBe("repository_not_applicable")
		expect(notApplicable.spec).toBeUndefined()
		// An unrelated repository is NOT a provisioning failure: it is inapplicable.
		expect(() => assertProductExecutableObligationProvisioning(notApplicable)).not.toThrow()
	})

	test("MANDATED + APPLICABLE BUT ORACLE UNREADABLE is a PROVISIONING FAILURE, never an absence", () => {
		const applicable = makeApplicableWorkspace()
		const unrelated = makeUnrelatedWorkspace()

		// A REAL production shape: a multi-root workspace whose applicable root is
		// not the verification root. Applicability is established from the roots,
		// but the authorized oracle is read from the verification root — so the
		// mandate is applicable and its oracle cannot be declared.
		const decision = resolveProductExecutableObligationActivation({
			workspaceRoots: [unrelated, applicable],
			env: mandateEnv(),
		})
		expect(decision.source).toBe("oracle_not_declarable")
		expect(decision.spec).toBeUndefined()

		// THE DISCRIMINATION: this absence is a FAILED MANDATED PROVISIONING.
		expect(() => assertProductExecutableObligationProvisioning(decision)).toThrow(/twl-executable-obligation-provisioning/)
	})

	test("MANDATED + APPLICABLE is provisioned when the oracle and runtime exist", () => {
		const applicable = makeApplicableWorkspace()
		const decision = resolveProductExecutableObligationActivation({
			workspaceRoots: [applicable],
			env: mandateEnv(),
		})
		if (resolveBunExecutable() === null) {
			// Truthful environment outcome: no runtime means no executed
			// expectation, so this host cannot provision the mandate.
			expect(decision.source).toBe("no_executable_route")
			expect(decision.spec).toBeUndefined()
			expect(() => assertProductExecutableObligationProvisioning(decision)).toThrow(
				/twl-executable-obligation-provisioning/,
			)
			return
		}
		expect(decision.source).toBe("operator_mandated_catalog_check")
		expect(decision.spec?.itemId).toBe("repository-hygiene")
		expect(() => assertProductExecutableObligationProvisioning(decision)).not.toThrow()
	})

	test("CLASSIFICATION: both provisioning-failure sources refuse", () => {
		// `no_executable_route` cannot be produced on a host that IS the Bun
		// runtime, so its classification is asserted directly on the decision the
		// resolver emits. The producible sources are asserted above from REAL
		// compositions.
		const failure = (source: "oracle_not_declarable" | "no_executable_route"): TWLProductExecutableObligationDecision => ({
			source,
			detail: "fixture",
		})
		expect(() => assertProductExecutableObligationProvisioning(failure("oracle_not_declarable"))).toThrow(
			/twl-executable-obligation-provisioning/,
		)
		expect(() => assertProductExecutableObligationProvisioning(failure("no_executable_route"))).toThrow(
			/twl-executable-obligation-provisioning/,
		)
	})
})

describe("DEV-04 FINAL — the contract digest binds the whole authorized predicate", () => {
	test("a different predicate produces a different contract digest for the same oracle", () => {
		const base = catalogSpec()
		const admitted = {
			itemId: base.itemId,
			verificationCondition: base.verificationCondition,
			check: { definitionDigest: "1".repeat(64) } as never,
		}
		const relaxed = {
			...admitted,
			check: { definitionDigest: "2".repeat(64) } as never,
		}
		expect(productExecutableObligationContractDigest(admitted)).not.toBe(productExecutableObligationContractDigest(relaxed))
	})
})
