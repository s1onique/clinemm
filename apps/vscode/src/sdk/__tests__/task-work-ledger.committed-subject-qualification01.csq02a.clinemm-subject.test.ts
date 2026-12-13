/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01 (CSQ-02A) — W2.7: A REAL
 * ClineMM ENGINEERING CHECK AGAINST AN EXACT MATERIALIZED ClineMM COMMIT.
 *
 * WHAT THIS IS
 * ------------
 * The producer is pointed at THIS repository, at the commit that is HEAD when the
 * witness runs (discovered at execution time — never pre-baked), and it runs one
 * bounded incumbent ClineMM test file from the materialized committed tree.
 *
 * The selected check is `factory/scripts/fwl02/source-refs-line-range.test.ts`: a
 * real engineering gate (line/range accounting of committed source references)
 * whose module under test is `factory/scripts/fwl02/source-refs.ts`. It needs no
 * installed package tree — its only imports are `bun:test` and the module under
 * test — so the dependency-preparation contract is "none required", which the
 * retained manifest records.
 *
 * WHAT IT DOES NOT CLAIM
 * ----------------------
 * This establishes the result of THAT check against THAT commit. It does not
 * establish that ClineMM's engineering acceptance conditions pass, and it grants no
 * qualification credit.
 *
 * EVIDENCE CLASS: REAL (an actual committed ClineMM subject, materialized and
 * executed), with the bounded scope above.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	defineCommittedSubjectCheck,
	resolveCommittedSubject,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"

/**
 * The ClineMM repository this witness qualifies.
 *
 * From `apps/vscode/src/sdk/__tests__/<file>` five levels up is the repository
 * root; four would be `apps/`, which is NOT a repository identity.
 */
const REPOSITORY_ROOT = path.resolve(fileURLToPath(new URL("../../../../..", import.meta.url)))

/** The ONE bounded incumbent ClineMM check this witness executes. */
const CLINEMM_CHECK_SELECTION = "factory/scripts/fwl02/source-refs-line-range.test.ts"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [
		path.join(process.env.HOME ?? "", ".bun", "bin", "bun"),
		"/usr/local/bin/bun",
		"/opt/homebrew/bin/bun",
	]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the CSQ-02A ClineMM witnesses require a bun runtime")
	return found
})()

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function git(args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: REPOSITORY_ROOT, encoding: "utf8" }).trim()
}

function gitRaw(args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: REPOSITORY_ROOT, encoding: "utf8" })
}

beforeEach(() => {
	// The Seatbelt default refuses the spawn in this hermetic witness; the
	// break-glass `off` setting selects the CLASSIC supervised spawn the incumbent
	// command-job-manager witnesses use. The invocation is a REAL process either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("W2.7 — a real ClineMM committed subject", () => {
	test("the authorized ClineMM check executes against the exact materialized commit", async () => {
		// THE SUBJECT IS DISCOVERED, not pre-baked.
		const entryHead = git(["rev-parse", "HEAD"])
		const resolved = resolveCommittedSubject({ repositoryRoot: REPOSITORY_ROOT, revision: entryHead })
		expect(resolved.kind).toBe("resolved")
		if (resolved.kind !== "resolved") return
		expect(resolved.subject.commitOid).toBe(entryHead)

		// The operator's repository state BEFORE the qualification.
		const before = {
			head: git(["rev-parse", "HEAD"]),
			branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
			status: gitRaw(["status", "--porcelain"]),
			stashes: git(["stash", "list"]),
			refs: git(["for-each-ref", "--format=%(refname) %(objectname)"]),
		}

		const definition = defineCommittedSubjectCheck({
			checkId: "clinemm.incumbent.fwl02-source-refs-line-range.v1",
			executablePath: BUN_EXECUTABLE,
			testSelection: [CLINEMM_CHECK_SELECTION],
		})
		expect(definition.kind).toBe("defined")
		if (definition.kind !== "defined") return

		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 })
		managers.push(manager)
		const evidenceDestination = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-clinemm-ev-"))
		tempRoots.push(evidenceDestination)

		const result = await runCommittedSubjectQualification({
			invocationId: "inv-csq02a-clinemm",
			taskId: "task-csq02a-clinemm",
			repositoryRoot: REPOSITORY_ROOT,
			revision: entryHead,
			check: definition.check,
			manager,
			evidenceDestination,
			waitBudgetMs: 300_000,
		})

		expect({ outcome: result.outcome, cause: result.cause }).toEqual({ outcome: "pass", cause: null })
		expect(result.subject?.treeOid).toBe(git(["rev-parse", `${entryHead}^{tree}`]))
		expect(result.execution?.terminalState).toBe("exited")
		expect(result.execution?.exitCode).toBe(0)
		expect(result.checkResult?.failures).toBe(0)
		expect(result.checkResult?.tests).toBeGreaterThanOrEqual(10)
		expect(result.sourceIntegrity?.conserved).toBe(true)
		expect(result.dependency?.strategy).toBe("none_required_builtin_test_module")
		expect(result.dependency?.hermeticity).toBe("NOT_ESTABLISHED")
		// The committed lockfile is recorded by the HOST from the materialized tree.
		expect(result.dependency?.lockfilePath).toBe("bun.lock")
		expect(result.dependency?.lockfileSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(result.workspaceDisposed).toBe(true)

		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath: result.evidence?.manifestPath ?? "",
			expectation: {
				invocationId: "inv-csq02a-clinemm",
				repositoryRoot: REPOSITORY_ROOT,
				commitOid: entryHead,
				checkDefinitionDigest: definition.check.definitionDigest,
			},
		})
		expect(validation.cause).toBeNull()
		expect(validation.valid).toBe(true)
		expect(validation.manifest?.committedFileCount).toBeGreaterThan(100)
		expect(validation.manifest?.authority.authoritativeQualificationCreditIssued).toBe(false)

		// C16 over the REAL repository: qualification execution changed nothing.
		expect({
			head: git(["rev-parse", "HEAD"]),
			branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
			status: gitRaw(["status", "--porcelain"]),
			stashes: git(["stash", "list"]),
			refs: git(["for-each-ref", "--format=%(refname) %(objectname)"]),
		}).toEqual(before)
	}, 600_000)
})
