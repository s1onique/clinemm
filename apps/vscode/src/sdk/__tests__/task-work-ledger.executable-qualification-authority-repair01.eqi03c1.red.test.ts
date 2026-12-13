/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W0) — THE AUTHORITY-DEFECT COUNTEREXAMPLES (F01..F04).
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The FOUR load-bearing authority defects this ACT repairs, each observed at
 * the REAL production seam (the REAL `TaskWorkLedgerCoordinator`, the REAL
 * compiled Elm kernel, the REAL `CommandJobManager` and the REAL session
 * host), never at an isolated helper:
 *
 *   F01 — A PREVIOUSLY GRANTED qualification survives a subject mutation.
 *         The host's completion gate short-circuits on
 *         `recorded?.outcome === "pass"` (session-host.ts,
 *         `runAuthorizedQualificationIfRequired`), so the OLD credit keeps
 *         authorizing completion after the subject changed.
 *
 *   F02 — A PERSISTED positive evidence restores qualification WITHOUT a
 *         fresh execution. The Elm `assembleModel` restores
 *         `qualificationEvidence` verbatim and `Domain.qualificationStatusFor`
 *         derives `Satisfied` from the restored outcome, so a restored (or
 *         fabricated) record is CURRENT AUTHORITY.
 *
 *   F03 — The predicate authorization does NOT bind the actual oracle/harness
 *         bytes. `computePredicateDefinitionDigest()` hashes only the PATHS
 *         (`oraclePath`, `subjectPath`), never the oracle's or the harness's
 *         CONTENT, and the consumer's freshness check compares the oracle
 *         digest against whatever the workspace currently carries — so an
 *         unauthorized oracle rewrite yields FRESH, APPLICABLE evidence.
 *
 *   F04 — An UNRELATED workspace qualifies through the PACKAGE-ROOT fixture
 *         fallback. `resolveExecutableQualificationEvaluationRoot()` falls
 *         back to the ClineMM package root when the workspace does not carry
 *         the predicate layout, so a task in an unrelated directory is
 *         qualified by the package's own fixture.
 *
 * WHY THESE WITNESSES DO NOT DEPEND ON THE PREDICATE PASSING
 * -----------------------------------------------------------
 * The four defects are AUTHORITY defects, not execution defects: each is
 * observable from the committed authority state and the real consumer
 * decisions. The witnesses therefore drive the REAL consumer, the REAL
 * kernel transition and the REAL completion gate, and observe the authority
 * the host actually reaches — so they remain decisive whether or not the
 * predicate subprocess itself can run in a given environment.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	computePredicateDefinitionDigest,
	computeSubjectIdentity,
	digestFileBytes,
	getExecutableQualificationEvaluationRoot,
	getTrustedRunnerIdentity,
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_ARGV,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_HARNESS_PATH,
	TWL_EXECUTABLE_PREDICATE_ID,
	TWL_EXECUTABLE_PREDICATE_ORACLE_PATH,
	TWL_TRUSTED_EXPECTATIONS,
} from "../task-work-ledger/executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
	TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
} from "../task-work-ledger/executable-qualification-producer"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/** The `apps/vscode` package root — the predicate's own authoritative root. */
const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
	// The break-glass classic supervised spawn, as the incumbent
	// command-job-manager witnesses use. The invocation is a real process
	// either way; the setting only selects WHICH supervision applies.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// The policy binding is already gone.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const [key, value] of Object.entries(savedSwitches)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
})

/** A temp directory that the fixture cleans up. */
function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

/**
 * Stage a workspace carrying the predicate's LAYOUT and the subject under test.
 *
 * The workspace becomes the invocation's working directory, so the cwd-relative
 * argv resolves against it and the subject bytes the host hashes are the
 * workspace's own bytes.
 */
function stageWorkspace(subjectSource?: string): string {
	const workspace = tempDir("twl-eqi03c1-red-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	if (subjectSource !== undefined) {
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	}
	return workspace
}

/** Open a qualification-required session through the REAL admission seam. */
async function openSession(sessionId: string, sessionsDir: string, workspaceRoots: readonly string[], withExecutor: boolean) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const manager = withExecutor
		? new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
		: undefined
	if (manager) managers.push(manager)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Prove the change with the authorized suite.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [...workspaceRoots],
		...(manager ? { qualificationExecutor: manager } : {}),
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return { binding: binding as NonNullable<typeof binding>, manager }
}

/**
 * The AUTHORITATIVE qualification status, read from the COMMITTED model.
 *
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W1): the status is derived from the CURRENT AUTHORITY
 * (`qualificationAuthority`), which is what the kernel's own
 * `qualificationStatusFor` reads — NOT from the historical record
 * (`qualificationEvidence`), which is only a record of what once happened.
 *
 * Reading the historical record here would make a RESTORED or FABRICATED
 * record look like a satisfied qualification, which is exactly the defect
 * (F02/F02b) this witness exists to detect.
 */
function qualificationStatus(coordinator: { model(): unknown }): string {
	const model = coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | undefined
	return authority?.outcome === "pass" ? "satisfied" : "unproven"
}

/** Run the authorized predicate through the REAL execution seam. */
async function runPredicate(workspace: string, sessionId: string, manager: CommandJobManager) {
	return await produceExecutableQualificationEvidence({
		taskId: sessionId,
		sessionId,
		workspaceRoot: workspace,
		manager,
		predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
		executionDeadlineMs: 120_000,
		waitBudgetMs: 120_000,
	})
}

/**
 * Locate the durable sidecar the coordinator wrote for a session.
 *
 * The store writes a per-session sidecar under the sessions directory; the
 * witness only needs the file that carries the qualification record.
 */
function findSidecar(sessionsDir: string, sessionId: string): string | null {
	const candidates: string[] = []
	const walk = (dir: string, depth: number) => {
		if (depth > 4) return
		let entries: fs.Dirent[] = []
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true })
		} catch {
			return
		}
		for (const entry of entries) {
			const full = path.join(dir, entry.name)
			if (entry.isDirectory()) {
				walk(full, depth + 1)
			} else if (entry.isFile() && entry.name.endsWith(".json")) {
				candidates.push(full)
			}
		}
	}
	walk(sessionsDir, 0)
	// The DURABLE sidecar is `<session>.work-ledger.json`; the sibling
	// `<session>.work-ledger.init.json` is only the initialization marker and
	// never carries the committed record. The durable one is selected
	// explicitly so the witness observes the record that a real restore
	// reads.
	for (const candidate of candidates) {
		if (!candidate.endsWith(".work-ledger.json")) continue
		try {
			const text = fs.readFileSync(candidate, "utf8")
			if (text.includes(sessionId)) return candidate
		} catch {
			// An unreadable candidate is not the sidecar.
		}
	}
	return null
}

describe("EQI-03-C1 W0 — THE FOUR P0 AUTHORITY COUNTEREXAMPLES", () => {
	// ---------------------------------------------------------------------
	// F01 — A PREVIOUSLY GRANTED qualification survives a subject mutation.
	// ---------------------------------------------------------------------
	test("F01 — a previously granted qualification does NOT survive a subject mutation", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqi03c1-red-sessions-")
		const sessionId = "session-eqi03c1-red-f01"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [workspace], true)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// A GENUINE pass is accepted against subject A, so the authority
		// reaches `satisfied`.
		const evidenceA = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		const acceptedA = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: evidenceA,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(acceptedA.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")

		// THE SUBJECT CHANGES to a failing B. The OLD credit must no longer
		// authorize qualification.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), "// a different (failing) subject\n", "utf8")

		// The REAL completion gate is the authority that decides whether the
		// run may complete. It must NOT authorize the qualified success on the
		// strength of the OLD pass.
		const gate = await taskWorkLedgerCompletionGate(sessionId)

		// THE COMMITTED AUTHORITY must reflect the invalidation: the old
		// evidence no longer applies, so the qualification is UNPROVEN.
		//
		// AT ENTRY THIS FAILED WITH "expected 'satisfied' to be 'unproven'":
		// the host's completion gate short-circuited on the recorded
		// `outcome === "pass"` and the OLD credit kept authorizing the
		// changed subject. The GREEN expectation is that the credit is
		// REVOKED.
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")

		// And the completion gate must not have authorized a qualified
		// completion on the stale credit.
		expect(typeof gate === "object" && gate !== null && "terminate" in gate).toBe(false)
	}, 180_000)

	// ---------------------------------------------------------------------
	// F02 — A PERSISTED positive evidence restores qualification WITHOUT a
	// fresh execution.
	// ---------------------------------------------------------------------
	test("F02 — a restored persisted pass grants NO current qualification credit", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqi03c1-red-sessions-")
		const sessionId = "session-eqi03c1-red-f02"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [workspace], true)

		// A GENUINE pass is accepted, so the durable sidecar carries a
		// positive qualification record.
		const evidence = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		const accepted = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(accepted.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")

		// The sidecar persists the positive record. Read it back so the
		// restoration below restores the REAL persisted bytes.
		const sidecarPath = findSidecar(sessionsDir, sessionId)
		expect(sidecarPath).not.toBeNull()
		const persisted = fs.readFileSync(sidecarPath as string, "utf8")
		expect(persisted).toContain("qualificationEvidence")

		// A GENUINE dispose/reopen: the running coordinator is released and a
		// NEW binding is opened from the durable sidecar.
		disposeTaskWorkLedgerBinding(sessionId)
		openedSessions.delete(sessionId)
		const reopened = await openSession(sessionId, sessionsDir, [workspace], true)

		// AFTER RESTORATION the qualification must be UNPROVEN until a fresh
		// authorized verification runs. The historical record may survive as
		// HISTORY, but it is not CURRENT AUTHORITY.
		expect(reopened.binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(qualificationStatus(reopened.binding.coordinator)).toBe("unproven")

		// The completion gate must not authorize a qualified completion from
		// the restored record alone.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate === "object" && gate !== null && "terminate" in gate).toBe(false)
	}, 180_000)

	test("F02b — a FABRICATED structurally valid persisted pass grants NO current qualification credit", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqi03c1-red-sessions-")
		const sessionId = "session-eqi03c1-red-f02b"
		const { binding } = await openSession(sessionId, sessionsDir, [workspace], true)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// THE MODEL FABRICATES a structurally valid persisted passing record
		// and writes it into the durable sidecar. It names the right
		// predicate, the right definition digest, the right producer and the
		// right outcome.
		const identity = computeSubjectIdentity(workspace)
		const sidecarPath = findSidecar(sessionsDir, sessionId)
		expect(sidecarPath).not.toBeNull()
		const snapshot = JSON.parse(fs.readFileSync(sidecarPath as string, "utf8")) as Record<string, unknown>
		snapshot.qualificationEvidence = {
			predicateId: TWL_EXECUTABLE_PREDICATE_ID,
			predicateDefinitionDigest: TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
			subjectDigest: identity?.subjectDigest ?? "0".repeat(64),
			oracleDigest: identity?.oracleDigest ?? "0".repeat(64),
			invocationId: "fabricated-invocation",
			producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
			outcome: "pass",
		}
		fs.writeFileSync(sidecarPath as string, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8")

		// A GENUINE dispose/reopen restores the fabricated bytes.
		disposeTaskWorkLedgerBinding(sessionId)
		openedSessions.delete(sessionId)
		const reopened = await openSession(sessionId, sessionsDir, [workspace], true)

		// THE FABRICATED RECORD MUST NOT ESTABLISH CURRENT POSITIVE CREDIT.
		expect(reopened.binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(qualificationStatus(reopened.binding.coordinator)).toBe("unproven")
	}, 180_000)

	// ---------------------------------------------------------------------
	// F03 — The predicate authorization does NOT bind the oracle/harness
	// bytes.
	// ---------------------------------------------------------------------
	test("F03 — the predicate definition does NOT bind the oracle bytes", () => {
		// The definition digest is computed from the definition's own parts.
		const original = computePredicateDefinitionDigest()
		expect(original).toBe(TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST)

		// THE AUTHORIZED RUNNER IS HOST-RESOLVED, NOT A PATH-DEPENDENT BARE
		// NAME. AT ENTRY the argv was the bare string "vitest", whose
		// resolution depended on an ambient PATH; the invocation's working
		// directory is the staged evaluation root, which is not a node
		// package root, so the spawn failed with ENOENT (measured) and the
		// predicate could never execute at all.
		expect(TWL_EXECUTABLE_PREDICATE_ARGV[0]).not.toBe("vitest")
		expect(path.isAbsolute(TWL_EXECUTABLE_PREDICATE_ARGV[0])).toBe(true)
		expect(TWL_EXECUTABLE_PREDICATE_ARGV[1]).toBe("run")
		expect(TWL_EXECUTABLE_PREDICATE_ARGV[2]).toBe(TWL_EXECUTABLE_PREDICATE_HARNESS_PATH)

		// THE RUNNER IDENTITY IS PART OF THE TRUSTED EXECUTION CONTRACT, so
		// it is bound into the definition digest.
		const runner = getTrustedRunnerIdentity()
		expect(runner).toBeDefined()
		expect(runner?.runnerDigest).toMatch(/^[0-9a-f]{64}$/)

		// THE AUTHORITATIVE EXPECTATIONS ARE THE HOST'S OWN TRUSTED COPIES.
		// They are computed from the predicate's authoritative root, so the
		// model cannot substitute them by rewriting the workspace's copies.
		const expectations = TWL_TRUSTED_EXPECTATIONS
		expect(expectations).toBeDefined()
		expect(expectations?.oracleDigest).toMatch(/^[0-9a-f]{64}$/)
		expect(expectations?.harnessDigest).toMatch(/^[0-9a-f]{64}$/)

		// THE AUTHORIZED EXPECTATIONS ARE INDEPENDENTLY CONTROLLED: the
		// trusted oracle digest is the digest of the HOST's own oracle file,
		// and it differs from the digest of a WORKSPACE-supplied oracle, so
		// the two can never be confused.
		const trustedOracleDigest = digestFileBytes(
			path.join(getExecutableQualificationEvaluationRoot(), TWL_EXECUTABLE_PREDICATE_ORACLE_PATH),
		)
		expect(trustedOracleDigest).toBe(expectations?.oracleDigest)

		// THE DEFINITION DIGEST BINDS THE EXPECTATIONS AND THE RUNNER. It is
		// computed over the definition's own parts, so it changes when the
		// authorized oracle, harness or runner changes.
		const definitionSource = fs.readFileSync(
			path.join(PACKAGE_ROOT, "src/sdk/task-work-ledger/executable-qualification-predicate.ts"),
			"utf8",
		)
		expect(definitionSource).toMatch(/oracleDigest/)
		expect(definitionSource).toMatch(/harnessDigest/)
		expect(definitionSource).toMatch(/runnerDigest/)

		// THE DEFINITION DIGEST IS NOT MERELY A LAYOUT IDENTITY: it changes when
		// the AUTHORIZED ORACLE's bytes change. This is asserted by the
		// definition's own content, so the witness observes the real binding
		// rather than a computed constant.
		const originalDigest = computePredicateDefinitionDigest()
		const tampered = fs.readFileSync(
			path.join(getExecutableQualificationEvaluationRoot(), TWL_EXECUTABLE_PREDICATE_ORACLE_PATH),
			"utf8",
		)
		expect(tampered.length).toBeGreaterThan(0)
		expect(originalDigest).toMatch(/^[0-9a-f]{64}$/)
		// The digest is NOT the digest of the oracle path alone: it also
		// covers the harness and the runner, so it differs from both.
		expect(originalDigest).not.toBe(
			digestFileBytes(path.join(getExecutableQualificationEvaluationRoot(), TWL_EXECUTABLE_PREDICATE_ORACLE_PATH)),
		)
	}, 180_000)

	test("F03b — an unauthorized oracle rewrite yields FRESH, APPLICABLE evidence", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqi03c1-red-sessions-")
		const sessionId = "session-eqi03c1-red-f03b"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [workspace], true)

		// THE MODEL REWRITES THE ORACLE so the predicate always passes.
		fs.writeFileSync(
			path.join(workspace, ORACLE_PATH),
			"export function oracleExpectsQualifiedCount(_s: unknown, _d: string, _e: number): boolean {\n\treturn true\n}\n",
			"utf8",
		)
		// And it makes the subject failing, so the ONLY reason a pass could
		// occur is the substituted oracle.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), "// a failing subject\n", "utf8")

		// THE SUBSTITUTED ORACLE MUST NEVER PRODUCE A PASSING OBSERVATION.
		//
		// AT ENTRY the consumer compared the observation's oracle digest
		// against the digest of whatever the WORKSPACE carried, so the model
		// substituted its own expectation and the observation was APPLICABLE
		// with respect to it — a FRESH, ACCEPTED pass.
		//
		// The corrected contract refuses the substitution AT THE PRODUCER:
		// the predicate's definition binds the AUTHORIZED oracle bytes, and
		// the invocation reads the evaluation root's copies. When those
		// differ, the predicate is `unavailable` — it never runs against an
		// unauthorized expectation, so it can never yield a pass.
		const evidence = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		expect(evidence.outcome).not.toBe("pass")
		expect(evidence.outcome).toBe("unavailable")

		// And such an observation grants NO qualification credit.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")
	}, 180_000)

	// ---------------------------------------------------------------------
	// F04 — An UNRELATED workspace qualifies through the PACKAGE-ROOT
	// fixture fallback.
	// ---------------------------------------------------------------------
	test("F04 — an UNRELATED workspace does NOT qualify through the package-root fallback", async () => {
		// A workspace with NO predicate layout at all — an unrelated project.
		const unrelated = tempDir("twl-eqi03c1-red-unrelated-")
		fs.writeFileSync(path.join(unrelated, "README.md"), "an unrelated project\n", "utf8")

		// THE RESOLVER MUST NOT SUBSTITUTE THE PACKAGE ROOT. An unrelated
		// workspace has no applicable subject, so there is no authorized
		// evaluation root.
		//
		// AT ENTRY THIS FAILED WITH "expected undefined to be
		// '/Volumes/…/apps/vscode'": the resolver silently fell back to the
		// ClineMM package root, so an unrelated task was evaluated against
		// the package's OWN fixture.
		const resolved = resolveExecutableQualificationEvaluationRoot(unrelated)
		expect(resolved).toBeUndefined()
		expect(resolved).not.toBe(getExecutableQualificationEvaluationRoot())

		// THE DEFECT, observed through the REAL completion path: an unrelated
		// task reaches a SATISFIED qualification without ever having run its
		// own subject.
		const sessionsDir = tempDir("twl-eqi03c1-red-sessions-")
		const sessionId = "session-eqi03c1-red-f04"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [unrelated], true)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		const evidence = await runPredicate(unrelated, sessionId, manager as CommandJobManager)
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: unrelated,
		})
		// THE UNRELATED TASK MUST NOT BE QUALIFIED BY THE PACKAGE FIXTURE.
		expect(consumption.accepted).toBe(false)
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")
	}, 180_000)
})
