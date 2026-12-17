/**
 * ACT-CLINEMM-VTK-06-C2 — EXECUTABLE CONSERVATION WITNESSES for the EXTRACTED
 * local receipt consumption decision core.
 *
 * PART 1 (this section) compares the two extracted pure kernels against an
 * INDEPENDENT expected relation derived from the frozen sixteen-discriminant
 * contract over the complete finite fact domains (16384 + 64 cases). It proves
 * precedence, payload/absence semantics and non-vacuity over the whole abstract
 * domain without performing IO.
 *
 * PART 2 (below) drives the PRODUCTION ENTRY
 * `consumeLocalWorkingCopyQualification` with REAL receipts produced by
 * `runLocalWorkingCopyQualification` and real disposable git workspaces, so the
 * adapter's observation ordering, capability suppression, exception control and
 * exact refusal payloads are witnessed on the real production seam.
 */

import { execFileSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	classifyLocalReceiptGate,
	classifyObservedLocalSubject,
	consumeLocalWorkingCopyQualification,
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"

const BOOLS = [false, true]
const REASONS = ["outcome_not_pass", "oracle_not_authorized"]
const HEADS = ["head-1", "head-2"]

interface GateFacts {
	readonly requiredAssurance: string
	readonly receiptCapable: boolean
	readonly receiptScheme: string
	readonly expectedScheme: string
	readonly receiptProducerIdentity: string
	readonly expectedProducerIdentity: string
	readonly receiptTaskId: string
	readonly taskId: string
	readonly receiptSessionId: string
	readonly sessionId: string
	readonly receiptWorkspaceRoot: string
	readonly workspaceRoot: string
	readonly receiptCheckId: string
	readonly checkId: string
	readonly receiptCheckDefinitionDigest: string
	readonly checkDefinitionDigest: string
	readonly checkCapable: boolean
	readonly receiptOutcome: string
	readonly receiptRefusalReason: string
	readonly receiptSourcePresent: boolean
	readonly receiptPostSourcePresent: boolean
}

/** The INDEPENDENT expected relation: the frozen sixteen-discriminant contract. */
function expectedGate(f: GateFacts): string {
	if (f.requiredAssurance !== "LOCAL_ENGINEERING_CHECK") return `assurance_downgrade_refused:${f.requiredAssurance}`
	if (!f.receiptCapable) return "receipt_capability_unverified"
	if (f.receiptScheme !== f.expectedScheme) return `receipt_scheme_unverified:${f.receiptScheme}`
	if (f.receiptProducerIdentity !== f.expectedProducerIdentity)
		return `receipt_producer_unverified:${f.receiptProducerIdentity}`
	if (f.receiptTaskId !== f.taskId) return `task_mismatch:${f.receiptTaskId}`
	if (f.receiptSessionId !== f.sessionId) return `session_mismatch:${f.receiptSessionId}`
	if (f.receiptWorkspaceRoot !== f.workspaceRoot) return `workspace_mismatch:${f.receiptWorkspaceRoot}`
	if (f.receiptCheckId !== f.checkId) return `check_mismatch:${f.receiptCheckId}`
	if (f.receiptCheckDefinitionDigest !== f.checkDefinitionDigest || !f.checkCapable) return "definition_mismatch"
	if (f.receiptOutcome !== "pass") return `outcome_not_pass:${f.receiptRefusalReason}:${f.receiptOutcome}`
	if (!f.receiptSourcePresent || !f.receiptPostSourcePresent) return "stale_source"
	return "observe"
}

function actualGate(d: ReturnType<typeof classifyLocalReceiptGate>): string {
	switch (d.kind) {
		case "assurance_downgrade_refused":
			return `assurance_downgrade_refused:${d.detail}`
		case "receipt_capability_unverified":
			return "receipt_capability_unverified"
		case "receipt_scheme_unverified":
			return `receipt_scheme_unverified:${d.detail}`
		case "receipt_producer_unverified":
			return `receipt_producer_unverified:${d.detail}`
		case "task_mismatch":
			return `task_mismatch:${d.detail}`
		case "session_mismatch":
			return `session_mismatch:${d.detail}`
		case "workspace_mismatch":
			return `workspace_mismatch:${d.detail}`
		case "check_mismatch":
			return `check_mismatch:${d.detail}`
		case "definition_mismatch":
			return "definition_mismatch"
		case "outcome_not_pass":
			return `outcome_not_pass:${d.reason}:${d.detail}`
		case "stale_source":
			return "stale_source"
		case "observe":
			return "observe"
	}
}

function expectedObserved(f: {
	sourceAvailable: boolean
	unsupportedIndexStatePresent: boolean
	unsupportedIndexState: string
	unreadableRelevantPathsPresent: boolean
	unsupportedRelevantPathsPresent: boolean
	currentSubjectDigest: string
	postSourceSubjectDigest: string
	currentHead: string
}): string {
	if (!f.sourceAvailable) return "source_unavailable"
	if (f.unsupportedIndexStatePresent) return `unsupported_index_state:${f.unsupportedIndexState}`
	if (f.unreadableRelevantPathsPresent) return "relevant_source_unreadable"
	if (f.unsupportedRelevantPathsPresent) return "relevant_source_unsupported"
	if (f.currentSubjectDigest !== f.postSourceSubjectDigest) return `stale_source:${f.currentHead}`
	return "accepted"
}

function actualObserved(d: ReturnType<typeof classifyObservedLocalSubject>): string {
	switch (d.kind) {
		case "source_unavailable":
			return "source_unavailable"
		case "unsupported_index_state":
			return `unsupported_index_state:${d.detail}`
		case "relevant_source_unreadable":
			return "relevant_source_unreadable"
		case "relevant_source_unsupported":
			return "relevant_source_unsupported"
		case "stale_source":
			return `stale_source:${d.detail}`
		case "accepted":
			return "accepted"
	}
}

describe("VTK-06 C2 — extracted local receipt consumption decision core", () => {
	test("W1/W2 CONSERVATION: the pre-observation gate equals the independent frozen relation on all 16384 fact cases", () => {
		let seen = 0
		let acceptedOrObserve = 0
		for (const assuranceOk of BOOLS)
			for (const receiptCapable of BOOLS)
				for (const schemeOk of BOOLS)
					for (const producerOk of BOOLS)
						for (const taskOk of BOOLS)
							for (const sessionOk of BOOLS)
								for (const workspaceOk of BOOLS)
									for (const checkOk of BOOLS)
										for (const digestOk of BOOLS)
											for (const checkCapable of BOOLS)
												for (const outcomeOk of BOOLS)
													for (const refusal of REASONS)
														for (const sourcePresent of BOOLS)
															for (const postSourcePresent of BOOLS) {
																const facts: GateFacts = {
																	requiredAssurance: assuranceOk
																		? "LOCAL_ENGINEERING_CHECK"
																		: "ISOLATED_COMMITTED_SUBJECT",
																	receiptCapable,
																	receiptScheme: schemeOk ? "SCHEME_OK" : "SCHEME_BAD",
																	expectedScheme: "SCHEME_OK",
																	receiptProducerIdentity: producerOk
																		? "PRODUCER_OK"
																		: "PRODUCER_BAD",
																	expectedProducerIdentity: "PRODUCER_OK",
																	receiptTaskId: taskOk ? "TASK_OK" : "TASK_BAD",
																	taskId: "TASK_OK",
																	receiptSessionId: sessionOk ? "SESSION_OK" : "SESSION_BAD",
																	sessionId: "SESSION_OK",
																	receiptWorkspaceRoot: workspaceOk ? "WS_OK" : "WS_BAD",
																	workspaceRoot: "WS_OK",
																	receiptCheckId: checkOk ? "CHECK_OK" : "CHECK_BAD",
																	checkId: "CHECK_OK",
																	receiptCheckDefinitionDigest: digestOk
																		? "DIGEST_OK"
																		: "DIGEST_BAD",
																	checkDefinitionDigest: "DIGEST_OK",
																	checkCapable,
																	receiptOutcome: outcomeOk ? "pass" : "fail",
																	receiptRefusalReason: refusal,
																	receiptSourcePresent: sourcePresent,
																	receiptPostSourcePresent: postSourcePresent,
																}
																const actual = actualGate(classifyLocalReceiptGate(facts))
																expect(actual).toBe(expectedGate(facts))
																seen += 1
																if (actual === "observe") acceptedOrObserve += 1
															}
		expect(seen).toBe(16384)
		// P04 NON-VACUITY: the qualifying all-pass region of the domain exists.
		expect(acceptedOrObserve).toBeGreaterThan(0)
	})

	test("W1/W2 CONSERVATION: the post-observation gate equals the independent frozen relation on all 64 fact cases", () => {
		let seen = 0
		let accepted = 0
		for (const sourceAvailable of BOOLS)
			for (const unsupportedIndexStatePresent of BOOLS)
				for (const unreadableRelevantPathsPresent of BOOLS)
					for (const unsupportedRelevantPathsPresent of BOOLS)
						for (const digestOk of BOOLS)
							for (const head of HEADS) {
								const facts = {
									sourceAvailable,
									unsupportedIndexStatePresent,
									unsupportedIndexState: unsupportedIndexStatePresent ? "assume_unchanged" : "",
									unreadableRelevantPathsPresent,
									unsupportedRelevantPathsPresent,
									currentSubjectDigest: digestOk ? "sha256:aaa" : "sha256:bbb",
									postSourceSubjectDigest: "sha256:aaa",
									currentHead: head,
								}
								const actual = actualObserved(classifyObservedLocalSubject(facts))
								expect(actual).toBe(expectedObserved(facts))
								seen += 1
								if (actual === "accepted") accepted += 1
							}
		expect(seen).toBe(64)
		// P04 NON-VACUITY: the qualifying observable region of the domain exists.
		expect(accepted).toBeGreaterThan(0)
	})
})

// --------------------------------------------------------------- PART 2
// PRODUCTION-ENTRY conservation: REAL receipts from the real producer, real
// disposable git workspaces, no mocks.
const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const TASK = "task-vtk06"
const SESSION = "session-vtk06"
const PASS_SCRIPT = "process.exit(0)\n"
const FAIL_SCRIPT = "process.exit(3)\n"

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function makeRepo(files: Record<string, string>): string {
	const root = mkdtempSync(path.join(tmpdir(), "vtk06-fixture-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vtk06@example.invalid"])
	gitIn(root, ["config", "user.name", "VTK06 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	for (const [relative, content] of Object.entries(files)) writeFileSync(path.join(root, relative), content)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function newManager(): CommandJobManager {
	const created = new CommandJobManager()
	managers.push(created)
	return created
}

function checkFor(checkId: string, scriptRelative: string) {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: process.execPath,
		argv: [scriptRelative],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function produce(workspace: string, script: string, checkId = "vtk06-check") {
	const check = checkFor(checkId, script)
	const receipt = await runLocalWorkingCopyQualification({
		manager: newManager(),
		taskId: TASK,
		sessionId: SESSION,
		workspaceRoot: workspace,
		check,
	})
	return { check, receipt }
}

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
})

afterAll(() => {
	for (const manager of managers) {
		try {
			manager.dispose()
		} catch {
			// best effort
		}
	}
	for (const root of tempRoots) {
		try {
			chmodSync(root, 0o755)
		} catch {
			// best effort
		}
		try {
			rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

describe("VTK-06 C2 — production entry adapter conservation (real receipts)", () => {
	test("E01/P04: a real passing receipt on an unchanged subject is ACCEPTED", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		expect(receipt.outcome).toBe("pass")
		expect(
			consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
		).toEqual({
			accepted: true,
			scope: "LOCAL_ENGINEERING_CHECK",
			qualificationStatus: "satisfied",
		})
	})

	test("E02/P02: a moved subject (subjectDigest drift) is refused stale_source with the current HEAD detail", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		writeFileSync(path.join(root, "subject.txt"), "subject-v2\n")
		gitIn(root, ["add", "-A"])
		gitIn(root, ["commit", "-qm", "implementation B"])
		const head = gitIn(root, ["rev-parse", "HEAD"])
		expect(
			consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
		).toEqual({
			accepted: false,
			reason: "stale_source",
			detail: head,
		})
	})

	test("E05: identity discriminants refuse with the exact reason and the receipt payload", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: "other-task",
				sessionId: SESSION,
				workspaceRoot: root,
				check,
			}),
		).toEqual({
			accepted: false,
			reason: "task_mismatch",
			detail: TASK,
		})
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK,
				sessionId: "other-session",
				workspaceRoot: root,
				check,
			}),
		).toEqual({
			accepted: false,
			reason: "session_mismatch",
			detail: SESSION,
		})
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK,
				sessionId: SESSION,
				workspaceRoot: path.join(root, "elsewhere"),
				check,
			}),
		).toEqual({ accepted: false, reason: "workspace_mismatch", detail: root })
		const otherCheck = checkFor("vtk06-other-check", "check.js")
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK,
				sessionId: SESSION,
				workspaceRoot: root,
				check: otherCheck,
			}),
		).toEqual({
			accepted: false,
			reason: "check_mismatch",
			detail: "vtk06-check",
		})
	})

	test("E06/P03: the SAME checkId with a MOVED authorized definition digest is definition_mismatch (no detail); a look-alike receipt lacks capability", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		const movedCheck = declareAuthorizedLocalCheck({
			checkId: "vtk06-check",
			executable: process.execPath,
			argv: ["check.js", "--moved"],
			cwdRelative: "",
			executionDeadlineMs: 30_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["subject.txt"],
		})
		expect(movedCheck.checkId).toBe(check.checkId)
		expect(movedCheck.definitionDigest).not.toBe(check.definitionDigest)
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK,
				sessionId: SESSION,
				workspaceRoot: root,
				check: movedCheck,
			}),
		).toEqual({ accepted: false, reason: "definition_mismatch" })
		const fabricated = { ...receipt } as TWLLocalQualificationReceipt
		expect(
			consumeLocalWorkingCopyQualification({
				receipt: fabricated,
				taskId: TASK,
				sessionId: SESSION,
				workspaceRoot: root,
				check,
			}),
		).toEqual({ accepted: false, reason: "receipt_unverified" })
	})

	test("P01: a genuinely failing check refuses outcome_not_pass with the resolved refusal reason and the outcome detail", async () => {
		const root = makeRepo({ "check.js": FAIL_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		expect(receipt.outcome).toBe("fail")
		expect(
			consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
		).toEqual({
			accepted: false,
			reason: receipt.refusalReason ?? "outcome_not_pass",
			detail: "fail",
		})
	})

	test("P01: a demanded stronger assurance is REFUSED assurance_downgrade_refused with the required detail", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK,
				sessionId: SESSION,
				workspaceRoot: root,
				check,
				requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
			}),
		).toEqual({ accepted: false, reason: "assurance_downgrade_refused", detail: "ISOLATED_COMMITTED_SUBJECT" })
	})

	test("W1/W2 effect ordering: an early refusal NEVER reaches the live observation; an unavailable observation refuses WITHOUT throwing", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		rmSync(path.join(root, ".git"), { recursive: true, force: true })
		// Pre-observation refusal is decided without consulting the now-unavailable observation.
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: "other-task",
				sessionId: SESSION,
				workspaceRoot: root,
				check,
			}),
		).toEqual({
			accepted: false,
			reason: "task_mismatch",
			detail: TASK,
		})
		// The gate passes, the live observation runs, and absence is classified WITHOUT dereferencing null.
		expect(
			consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
		).toEqual({
			accepted: false,
			reason: "source_unavailable",
		})
	})

	test("P01: an unreadable relevant path refuses relevant_source_unreadable", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		chmodSync(path.join(root, "subject.txt"), 0o000)
		try {
			expect(
				consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
			).toEqual({ accepted: false, reason: "relevant_source_unreadable" })
		} finally {
			chmodSync(path.join(root, "subject.txt"), 0o644)
		}
	})

	test("P01: a symlinked relevant path refuses relevant_source_unsupported", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		const target = path.join(tmpdir(), `vtk06-symlink-target-${process.pid}.txt`)
		writeFileSync(target, "subject-v1\n")
		rmSync(path.join(root, "subject.txt"))
		symlinkSync(target, path.join(root, "subject.txt"))
		try {
			expect(
				consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
			).toEqual({ accepted: false, reason: "relevant_source_unsupported" })
		} finally {
			rmSync(target, { force: true })
		}
	})
})

// --------------------------------------------------------------- PART 3 (C3)
// ACT-CLINEMM-VTK-06-C3 — ORDERED ADAPTER CONSERVATION WITNESSES.
//
// The pre-C2 production entry refused on the assurance ceiling and on the
// unauthenticated-receipt guard BEFORE reading any receipt field, and it only
// probed the authorized-check capability AFTER the definition-digest identity
// comparison matched. The C2 adapter built its facts object EAGERLY, so those
// ordered guards no longer suppressed the later reads/probes. These witnesses
// discriminate the two shapes on the exported production entry:
//
//   - hostile (unauthenticated) accessors are used ONLY as a BOUNDARY
//     ROBUSTNESS observation of read suppression; they are never claimed as
//     production reachability, and no host capability is manufactured;
//   - the trusted arm uses REAL capability-bearing receipts minted by
//     `runLocalWorkingCopyQualification`;
//   - live-observation suppression/identity is observed on the ACTUAL git
//     invocation through a PATH shim that logs argv and execs the real git.

const C3_CHECK_ID = "vtk06-c3-check"

function recordingReceiptProxy(): { receipt: TWLLocalQualificationReceipt; reads: string[] } {
	const reads: string[] = []
	const values: Record<string, unknown> = {
		scheme: "hostile-scheme",
		producerIdentity: "hostile-producer",
		taskId: TASK,
		sessionId: SESSION,
		workspaceRoot: "/hostile-workspace",
		checkId: C3_CHECK_ID,
		checkDefinitionDigest: "sha256:hostile",
		outcome: "pass",
		source: "hostile-source",
		postSource: "hostile-post-source",
	}
	const receipt = new Proxy({} as Record<string, unknown>, {
		get(_target, property) {
			reads.push(String(property))
			return values[String(property)]
		},
	}) as unknown as TWLLocalQualificationReceipt
	return { receipt, reads }
}

function recordingCheckProxy(real: ReturnType<typeof declareAuthorizedLocalCheck>): {
	check: ReturnType<typeof declareAuthorizedLocalCheck>
	reads: string[]
} {
	const reads: string[] = []
	const check = new Proxy(real as unknown as Record<string, unknown>, {
		get(target, property) {
			reads.push(String(property))
			return Reflect.get(target, property)
		},
	}) as unknown as ReturnType<typeof declareAuthorizedLocalCheck>
	return { check, reads }
}

/**
 * Observe ACTUAL `git status` invocations of a disposable fixture repository
 * through git's own `core.fsmonitor` hook. The hook is configured on the
 * fixture ONLY and is removed in `finally`; it is not a production hook, a
 * PATH shim (which the Bun test runtime does not propagate) or a test hook in
 * production code. `observeLocalSourceSubject` is the ONLY path in the consumer
 * that runs `git status`, so each observed hook line is one live observation.
 */
function withGitStatusObservation<T>(root: string, body: (observations: () => number) => T): T {
	const dir = mkdtempSync(path.join(tmpdir(), "vtk06-git-probe-"))
	const logPath = path.join(dir, "observations.log")
	const hook = path.join(dir, "fsmonitor-hook.sh")
	writeFileSync(
		hook,
		`#!/bin/sh\nps -o args= -p $PPID >> "${logPath}" 2>/dev/null || echo "ps-failed" >> "${logPath}"\nexit 0\n`,
		{ mode: 0o755 },
	)
	gitIn(root, ["config", "core.fsmonitor", hook])
	try {
		return body(() =>
			existsSync(logPath)
				? readFileSync(logPath, "utf8")
						.split("\n")
						.filter((line) => line.startsWith("git status ")).length
				: 0,
		)
	} finally {
		gitIn(root, ["config", "--unset", "core.fsmonitor"])
		rmSync(dir, { recursive: true, force: true })
	}
}

describe("VTK-06 C3 — ordered adapter conservation (boundary robustness + effect ordering)", () => {
	test("C3-D1: absent receipt capability refuses BEFORE any receipt field is read", () => {
		const { receipt, reads } = recordingReceiptProxy()
		const result = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: "/hostile-workspace",
			check: checkFor(C3_CHECK_ID, "check.js"),
		})
		expect(result).toEqual({ accepted: false, reason: "receipt_unverified" })
		expect(reads).toEqual([])
	})

	test("C3-D2: demanded stronger assurance refuses BEFORE receipt or check evaluation", () => {
		const { receipt, reads: receiptReads } = recordingReceiptProxy()
		const { check, reads: checkReads } = recordingCheckProxy(checkFor(C3_CHECK_ID, "check.js"))
		const result = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: "/hostile-workspace",
			check,
			requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
		})
		expect(result).toEqual({
			accepted: false,
			reason: "assurance_downgrade_refused",
			detail: "ISOLATED_COMMITTED_SUBJECT",
		})
		expect(receiptReads).toEqual([])
		expect(checkReads).toEqual([])
	})

	test("C3-D3: an earlier identity failure suppresses later check evaluation", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check: realCheck, receipt } = await produce(root, "check.js")
		const { check, reads } = recordingCheckProxy(realCheck)
		const result = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: "other-task",
			sessionId: SESSION,
			workspaceRoot: root,
			check,
		})
		expect(result).toEqual({ accepted: false, reason: "task_mismatch", detail: TASK })
		expect(reads).toEqual([])
	})

	test("C3-D3n: an earlier identity failure does not dereference an absent check", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { receipt } = await produce(root, "check.js")
		const result = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: "other-task",
			sessionId: SESSION,
			workspaceRoot: root,
			check: undefined as unknown as ReturnType<typeof declareAuthorizedLocalCheck>,
		})
		expect(result).toEqual({ accepted: false, reason: "task_mismatch", detail: TASK })
	})

	test("C3-O1: an early refusal performs NO git invocation; an admitted input performs exactly ONE live source observation", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "subject.txt": "subject-v1\n" })
		const { check, receipt } = await produce(root, "check.js")
		withGitStatusObservation(root, (observations) => {
			expect(
				consumeLocalWorkingCopyQualification({
					receipt,
					taskId: "other-task",
					sessionId: SESSION,
					workspaceRoot: root,
					check,
				}),
			).toEqual({ accepted: false, reason: "task_mismatch", detail: TASK })
			expect(observations()).toBe(0)
			// Positive control: the SAME fixture and observer DO see the admitted path.
			expect(
				consumeLocalWorkingCopyQualification({ receipt, taskId: TASK, sessionId: SESSION, workspaceRoot: root, check }),
			).toEqual({
				accepted: true,
				scope: "LOCAL_ENGINEERING_CHECK",
				qualificationStatus: "satisfied",
			})
			expect(observations()).toBe(1)
		})
	})
})
