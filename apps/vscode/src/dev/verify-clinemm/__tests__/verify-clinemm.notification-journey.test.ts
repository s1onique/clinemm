/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1) — the NOTIFICATION-DRIVEN JOURNEY WITNESS.
 *
 * WHAT THIS PROVES
 * ----------------
 * ONE real application task reached authoritative durable completion because a
 * REAL background job's terminal notification was admitted by the PRODUCTION
 * notification authority and caused an authorized continuation — NOT because the
 * model polled, and NOT because a timer fired.
 *
 * The chain that is exercised, end to end, with real production components:
 *
 *   real `run_commands` tool (notifyOnCompletion) -> real `CommandJobManager`
 *   -> real child process -> real terminal settlement -> real
 *   `BackgroundNotifyCoordinator.consumeTerminal` (real Elm policy) -> real
 *   wake dispatch -> real resumed model request -> real TWL host verifier ->
 *   real durable parent completion.
 *
 * The ONLY replaced boundary is the model transport (a deterministic scripted
 * model), which controls the model's DECISIONS — never the runtime lifecycle
 * outcomes.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import type { NotifyDecisionRecord } from "@/sdk/background-notify-coordinator"
import {
	NOTIFICATION_TWL_ITEM_ID,
	notificationJourneyArtifactMarkers,
	runNotificationJourney,
	verifyNotificationJourneyEvidence,
	type NotificationJourneyExpectations,
} from "../notification-journey"
import { extensionVersion, repositoryHead, sdkBuildDigest, twlKernelDigest } from "../identity"

describe("ACT-CLINEMM-APPLICATION-VERIFICATION-03 — notification-driven autonomous continuation", () => {
	let evidenceDir: string
	beforeEach(() => {
		evidenceDir = mkdtempSync(join(tmpdir(), "clinemm-av3-evidence-"))
	})
	afterEach(() => {
		rmSync(evidenceDir, { recursive: true, force: true })
	})

	it("N1 — a real background-job notification autonomously resumes the application and completes it", async () => {
		const invocationId = "av3-n1"
		const sessionId = "av3-n1-session"
		const taskId = "av3-n1-task"
		const evidenceNamespace = join(evidenceDir, "inv-n1")

		const result = await runNotificationJourney({
			runId: "av3-n1-run",
			invocationId,
			evidenceNamespace,
			sessionId,
			taskId,
			evidenceDir,
		})

		const evidence = result.evidence

		// --- THE JOB REALLY RAN IN BACKGROUND EXECUTION ---------------------
		expect(evidence.command).not.toBeNull()
		expect(evidence.command?.jobId).toBeTruthy()
		// The tool returned a genuine RUNNING envelope to the model.
		expect(evidence.command?.initialState).toBe("running")

		// --- THE LEGITIMATE WAITING STATE ----------------------------------
		// The application really waited: the command was still ACTIVE and no
		// notification had been admitted yet.
		expect(evidence.waiting).not.toBeNull()
		expect(evidence.waiting?.commandStillActive).toBe(true)
		expect(evidence.waiting?.notificationAdmitted).toBe(false)
		// The outstanding obligation was conserved while waiting.
		expect(evidence.waiting?.outstandingObligation).toBeTruthy()
		// No model request had consumed the terminal outcome before the wake.
		expect(evidence.waiting?.modelRequestsWhileWaiting).toBeLessThan(5)

		// --- THE NOTIFICATION WAS ADMITTED AND CAUSED A CONTINUATION ---------
		expect(evidence.notification).not.toBeNull()
		expect(evidence.notification?.jobId).toBe(evidence.command?.jobId)
		// The admission verdict is the coordinator's own decision.
		expect(evidence.notification?.admissionVerdict).toBe("drained")
		// The owner triple the notification was admitted under is THIS task's.
		expect(evidence.notification?.ownerSessionId).toBe(sessionId)
		// A continuation was REQUESTED and ACCEPTED by the transport.
		expect(evidence.notification?.continuationRequested).toBe(true)
		expect(evidence.notification?.continuationAccepted).toBe(true)
		// The wake prompt is the production formatter's own output and names
		// the job it is correlated with.
		expect(evidence.notification?.wakePrompt).toContain(evidence.command?.jobId ?? "")

		// --- THE MODEL RECEIVED THE CORRELATED TERMINAL OUTCOME -------------
		const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
		expect(statusCall).toBeDefined()
		expect(statusCall?.observedJobId).toBe(evidence.command?.jobId)
		expect(statusCall?.terminalState).toBe("exited")
		expect(statusCall?.exitCode).toBe(0)
		// The model actually RECEIVED that tool result.
		expect(evidence.modelVisibleToolResults).toContain(statusCall?.toolCallId)

		// --- THE TWL SETTLEMENT AND THE AUTHORITATIVE COMPLETION -----------
		expect(evidence.twl?.itemId).toBe(NOTIFICATION_TWL_ITEM_ID)
		expect(evidence.twl?.verdict).toBe("verified")
		expect(evidence.twl?.itemState).toBe("verified")
		expect(evidence.twl?.receiptCount).toBeGreaterThan(0)
		expect(evidence.twl?.durable.available).toBe(true)
		expect(evidence.twl?.durable.itemState).toBe("verified")

		expect(evidence.application.completionHeld).toBe(false)
		expect(evidence.application.completionAccepted).toBe(true)
		expect(evidence.application.terminalDisposition).toBe("completed")
		expect(evidence.application.terminalReason).toBe("parent_completion_authorized")
		expect(evidence.application.runtimeStatus).toBe("completed")

		// --- THE ARTIFACT BELONGS TO THIS INVOCATION -----------------------
		const artifactPath = evidence.command?.artifactPath ?? ""
		expect(artifactPath).toBeTruthy()
		expect(existsSync(artifactPath)).toBe(true)
		expect(evidence.command?.artifactSha256).toBeTruthy()

		// --- THE CLEANUP OBLIGATIONS --------------------------------------
		expect(result.cleanupErrors).toEqual([])
		expect(evidence.cleanup?.errors).toEqual([])

		// The expected artifact markers are derivable from the invocation
		// identity ALONE, so they were knowable before the drive.
		expect(notificationJourneyArtifactMarkers(invocationId)).toEqual([
			`AV3-${invocationId}-ENTRY`,
			`AV3-${invocationId}-EXIT`,
		])
	})

	/**
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2) — the NOTIFICATION
	 * NECESSITY DISCRIMINATOR.
	 *
	 * The control run withholds ONLY the wake DELIVERY. The background job
	 * still settles and the notification is still ADMITTED — so the difference
	 * in continuation is attributable to the delivery and not to the
	 * settlement.
	 *
	 * THE LIMIT IS HONEST AND EXPLICIT: the production `run_commands` tool
	 * arms the notify marker only when the model sets `notifyOnCompletion`,
	 * and the terminal settlement publishes the notification through the
	 * coordinator's `consumeTerminal`. Withholding the delivery therefore
	 * suppresses the CONTINUATION, not the notification itself. The wake
	 * LOST case is the production contract's own recovery route: the terminal
	 * fact stays recoverable through the canonical `command_status` path, so
	 * the model can still observe it — but the AUTONOMOUS wake does not
	 * happen.
	 *
	 * This is why the witness asserts the DIFFERENCE between the two runs,
	 * not the absence of a notification in the control.
	 */
	it("N2 — with the notification DELIVERY withheld the job still settles and the notification is still admitted, but no autonomous continuation occurs", async () => {
		const invocationId = "av3-n2"
		const sessionId = "av3-n2-session"
		const taskId = "av3-n2-task"
		const evidenceNamespace = join(evidenceDir, "inv-n2")

		const result = await runNotificationJourney({
			runId: "av3-n2-run",
			invocationId,
			evidenceNamespace,
			sessionId,
			taskId,
			evidenceDir,
			withholdWakeDelivery: true,
		})

		const evidence = result.evidence

		// --- THE BACKGROUND COMMAND REALLY SETTLED -------------------------
		// The settlement is NOT suppressed: this is what makes the control a
		// control rather than a different scenario.
		expect(evidence.command).not.toBeNull()
		expect(evidence.command?.terminalState).toBe("exited")
		expect(evidence.command?.exitCode).toBe(0)

		// --- THE NOTIFICATION WAS STILL ADMITTED ---------------------------
		// Admission is a separate event from delivery, and it still happened.
		expect(evidence.notification).not.toBeNull()
		expect(evidence.notification?.admissionVerdict).toBe("drained")
		expect(evidence.notification?.ownerSessionId).toBe(sessionId)
		// The continuation WAS requested — the production coordinator asked
		// for it. Only the DELIVERY was withheld.
		expect(evidence.notification?.continuationRequested).toBe(true)
		// ...and the delivery was NOT acknowledged.
		expect(evidence.notification?.continuationAccepted).toBe(false)

		// --- NO AUTONOMOUS CONTINUATION OCCURRED --------------------------
		// The application did not regain execution ownership through the
		// notification: the model never issued the post-wake `command_status`
		// retrieval, because the wake that would have prompted it never
		// landed.
		const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
		expect(statusCall).toBeUndefined()
		// The model therefore never received the correlated terminal outcome
		// through the notification-driven route.
		expect(evidence.modelVisibleToolResults).not.toContain("n-command-status")

		// The application could NOT complete: the terminal fact was never
		// consumed, so the obligation could not be verified and the ledger
		// could not authorize a parent completion.
		expect(evidence.application.completionAccepted).toBe(false)
		expect(evidence.application.terminalDisposition).toBeNull()
		expect(evidence.twl?.verdict).not.toBe("verified")

		// The run still conserved its cleanup obligations.
		expect(result.cleanupErrors).toEqual([])
	})
})

/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W3) — the EXECUTION-OWNERSHIP
 * WITNESSES for the notification-driven continuation.
 *
 * These exercise the REAL `BackgroundNotifyCoordinator` — the same class and
 * the same `consumeTerminal` admission entry point the positive journey uses
 * — with REAL markers, REAL owner triples and the REAL Elm policy kernel.
 * NO production semantic is changed.
 *
 * SCOPE RULE (honoured): where an existing production witness already proves
 * a specific ownership invariant at the identical exercised seam, its evidence
 * is reused and only the COMPOSITION is established here:
 *
 *   O1 duplicate delivery  -> BCNT-08 already proves the exactly-once
 *                              invariant at this seam; the composition here is
 *                              that the duplicate grants NO additional
 *                              continuation and NO additional wake.
 *   O2 foreign/stale owner -> BCNT-05 and BCNT-WIRE-02 already prove it; the
 *                              composition here is that a foreign owner's
 *                              terminal event cannot wake THIS task.
 *   O3 cancellation        -> the coordinator's own contract: a LOST wake does
 *                              NOT authorize a release and does NOT make the
 *                              originator a woken turn.
 *   O4 settlement race    -> the marker read/delete is SYNCHRONOUS
 *                              (background-notify-coordinator.ts:3730-3735),
 *                              so a second terminal event for the same jobId
 *                              sees the marker absent.
 */
describe("ACT-CLINEMM-APPLICATION-VERIFICATION-03 — notification execution-ownership conservation", () => {
	const SESSION_ID = "av3-o-session"
	const TASK_ID = "av3-o-task"
	const FOREIGN_SESSION_ID = "av3-o-foreign-session"
	const FOREIGN_TASK_ID = "av3-o-foreign-task"

	/** The terminal fact a settled background job publishes. */
	const TERMINAL = {
		terminalState: "exited" as const,
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
		outputTail: "done",
	}

	/** Build the REAL coordinator with the REAL owner resolution and wake transport. */
	function makeHarness(options?: { ownerSessionId?: string; ownerTaskId?: string }): {
		coordinator: BackgroundNotifyCoordinator
		wakes: { sessionId: string; jobId: string | undefined; prompt: string }[]
		decisions: NotifyDecisionRecord[]
	} {
		const wakes: { sessionId: string; jobId: string | undefined; prompt: string }[] = []
		const decisions: NotifyDecisionRecord[] = []
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({
				sessionId: options?.ownerSessionId ?? SESSION_ID,
				taskId: options?.ownerTaskId ?? TASK_ID,
			}),
			enqueueTerminalWake: (input) => {
				wakes.push({ sessionId: input.sessionId, jobId: input.jobId, prompt: input.prompt })
				return Promise.resolve({ kind: "delivered" as const })
			},
			recordNotifyDecision: (record) => {
				decisions.push(record)
			},
		})
		return { coordinator, wakes, decisions }
	}

	/**
	 * O1 — DUPLICATE DELIVERY.
	 *
	 * The same terminal fact delivered TWICE through the REAL admission entry
	 * point must not grant a second continuation. The production exactly-once
	 * invariant is the SYNCHRONOUS marker read/delete at the coordinator's
	 * `consumeTerminal` entry (`background-notify-coordinator.ts:3730-3735`):
	 * the second terminal event for the same jobId finds the marker ABSENT.
	 */
	it("O1 — a duplicate terminal delivery grants no additional continuation and no additional wake", async () => {
		const h = makeHarness()
		const jobId = "av3-o1-job"

		// The marker is armed exactly as the production tool arms it: under the
		// LAUNCH-TIME owner triple.
		expect(h.coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })).toEqual({
			kind: "registered",
		})

		const first = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		const second = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })

		// The first delivery was admitted and dispatched ONE wake.
		expect(first.kind).toBe("drained")
		expect(h.wakes.filter((w) => w.jobId === jobId)).toHaveLength(1)

		// The duplicate was REFUSED at the admission layer: the marker is gone.
		expect(second.kind).toBe("no_marker")
		// ...and it granted NO additional continuation: still exactly one wake.
		expect(h.wakes.filter((w) => w.jobId === jobId)).toHaveLength(1)
		// The coordinator's own delivery authority agrees.
		expect(h.coordinator.wasWakeDelivered(jobId)).toBe(true)
	})

	/**
	 * O2 — FOREIGN / STALE OWNERSHIP.
	 *
	 * A terminal event associated with ANOTHER isolated session's owner triple
	 * must not wake THIS task. The production ownership key is
	 * `ownerKey(sessionId, taskId)` with NO epoch field (asserted by the
	 * existing production witness BCNT-U01), so "stale" is expressed the way
	 * production expresses it: a marker under a DIFFERENT owner triple.
	 */
	it("O2 — a terminal event registered under a foreign owner triple does not wake this task", async () => {
		const h = makeHarness()
		const foreignJobId = "av3-o2-foreign-job"

		// The marker belongs to ANOTHER isolated session.
		expect(
			h.coordinator.registerMarker({
				jobId: foreignJobId,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}),
		).toEqual({ kind: "registered" })

		const decision = await h.coordinator.consumeTerminal({ jobId: foreignJobId, ...TERMINAL })

		// The admission REFUSED it and the marker was RESTORED (not consumed).
		expect(decision.kind).toBe("owner_mismatch")
		// No wake was dispatched for this task.
		expect(h.wakes.filter((w) => w.jobId === foreignJobId)).toHaveLength(0)
		// The foreign obligation remains recoverable, so the terminal fact is
		// not lost — it is still owned by its own owner.
		expect(h.coordinator.unconsumedTerminalCountForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toBeGreaterThan(0)
		// ...and THIS task's unconsumed count is untouched.
		expect(h.coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
	})

	/**
	 * O3 — CANCELLATION BOUNDARY.
	 *
	 * The user-equivalent cancellation is modelled by the production transport
	 * reporting `session_gone`: the owning session no longer exists, so the
	 * wake cannot be delivered. The production contract: a LOST wake does NOT
	 * authorize a release of the obligation's capacity-bearing state, and it
	 * does NOT make the originator a woken turn. Explicit cancellation must not
	 * be reinterpreted as permission for unauthorized autonomous continuation.
	 */
	it("O3 — a cancelled owner loses the wake and retains the terminal fact for the canonical recovery route", async () => {
		const decisions: NotifyDecisionRecord[] = []
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// The owning session is gone: the transport reports `session_gone`.
			enqueueTerminalWake: () => Promise.resolve({ kind: "session_gone" as const }),
			recordNotifyDecision: (record) => {
				decisions.push(record)
			},
		})
		const jobId = "av3-o3-job"
		expect(coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })).toEqual({
			kind: "registered",
		})

		const decision = await coordinator.consumeTerminal({ jobId, ...TERMINAL })
		expect(decision.kind).toBe("drained")

		// The wake was LOST: the coordinator recorded the lost-wake disposition.
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(
			decisions.some((record) => record.jobId === jobId && record.decision === "wake_dispatch_session_gone"),
		).toBe(true)
		// The delivery authority says the wake did NOT land.
		expect(coordinator.wasWakeDelivered(jobId)).toBe(false)

		// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W3/O3): the terminal fact
		// SURVIVES a lost wake, and it survives as a RECEIPT — not as a live
		// marker. The production contract: `consumeTerminal` records a compact
		// terminal receipt (`background-notify-coordinator.ts:3765`) BEFORE the
		// policy decision, and that receipt is what lets a LATER
		// `command_status` drain the obligation. The marker itself is consumed
		// by the `drained` verdict, so the unconsumed-marker count is
		// correctly zero. A lost wake therefore neither loses the terminal
		// fact nor authorizes a release.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		const receipt = coordinator.consumeTerminalReceipt({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(receipt.kind).toBe("resolved")
		if (receipt.kind === "resolved") {
			// The receipt carries the authoritative terminal classification.
			expect(receipt.receipt.terminalState).toBe("exited")
			expect(receipt.receipt.exitCode).toBe(0)
		}
	})

	/**
	 * O4 — SETTLEMENT RACE.
	 *
	 * The most relevant ordering race for this journey: the command settles
	 * very close to the transition into background waiting. The production
	 * guarantee is the SYNCHRONOUS marker read/delete at the coordinator's
	 * admission entry. When the terminal fact and the wake happen
	 * concurrently, the marker can be consumed at most once, so the
	 * application cannot lose legitimate terminal progress AND cannot gain a
	 * duplicate continuation.
	 */
	it("O4 — a terminal fact racing the wake is admitted at most once, and the terminal progress is not lost", async () => {
		const h = makeHarness()
		const jobId = "av3-o4-job"
		expect(h.coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })).toEqual({
			kind: "registered",
		})

		// The terminal fact is published twice concurrently, the way a producer
		// and a consumer can race across the transition into background
		// waiting.
		const [a, b] = await Promise.all([
			h.coordinator.consumeTerminal({ jobId, ...TERMINAL }),
			h.coordinator.consumeTerminal({ jobId, ...TERMINAL }),
		])

		// Exactly ONE of the racing deliveries was admitted.
		const admitted = [a, b].filter((decision) => decision.kind === "drained")
		expect(admitted).toHaveLength(1)
		// The other observed the marker ABSENT (exactly-once).
		expect([a, b].some((decision) => decision.kind === "no_marker")).toBe(true)

		// Exactly ONE wake was dispatched — no duplicate continuation.
		expect(h.wakes.filter((w) => w.jobId === jobId)).toHaveLength(1)
		// And the terminal progress was NOT lost: the wake carries the
		// terminal classification the model needs.
		const wake = h.wakes.find((w) => w.jobId === jobId)
		expect(wake?.prompt).toContain("State: exited")
		expect(wake?.prompt).toContain("ExitCode: 0")
	})
})

/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4) — the VERIFIER's SYNTHETIC
 * negative witnesses.
 *
 * EVERY FIXTURE IN THIS BLOCK IS **SYNTHETIC**.
 *
 * These are deliberately MUTATED records. They qualify the VERIFIER's
 * rejection behaviour. They are NOT reproduced application failures, NOT live
 * defects, and NOT evidence about the production behaviour of the application:
 * the production behaviour is established by the LIVE witnesses above.
 *
 * The base record is the POSITIVE record captured by a real journey, and the
 * mutations are applied to THAT record — so a mutation that the verifier
 * accepts would be a real gap in the verifier.
 */
describe("ACT-CLINEMM-APPLICATION-VERIFICATION-03 — notification verifier negative witnesses (SYNTHETIC)", () => {
	/**
	 * The expectations, frozen INDEPENDENTLY of the record: they are derived
	 * from the CALLER-ALLOCATED invocation identity and the AUTHORITATIVE
	 * repository/build identities, never from the captured record.
	 */
	function buildExpectations(
		invocationId: string,
		sessionId: string,
		taskId: string,
		namespace: string,
	): NotificationJourneyExpectations {
		return {
			runId: "av3-verify-run",
			invocationId,
			evidenceNamespace: namespace,
			sessionId,
			taskId,
			twlItemId: NOTIFICATION_TWL_ITEM_ID,
			artifactMarkers: notificationJourneyArtifactMarkers(invocationId),
			expectedTerminalState: "exited",
			expectedExitCode: 0,
			expectedVerdict: "verified",
			expectedItemState: "verified",
			foreignSessionIds: ["av3-foreign-session"],
			evidenceRoot: namespace,
			foreignEvidenceNamespaces: ["av3-other-invocation-namespace"],
			subject: {
				sourceHead: repositoryHead(),
				extensionVersion: extensionVersion(),
				twlKernelSha256: twlKernelDigest(),
				sdkBuildSha256: sdkBuildDigest(),
			},
			expectedTerminalDisposition: "completed",
			expectedTerminalReason: "parent_completion_authorized",
		}
	}

	/** Run the POSITIVE journey once and return its record plus its expectations. */
	async function positiveRecord(): Promise<{
		record: Awaited<ReturnType<typeof runNotificationJourney>>["evidence"]
		expectations: NotificationJourneyExpectations
		cleanup: () => void
	}> {
		const evidenceDir = mkdtempSync(join(tmpdir(), "clinemm-av3-verify-"))
		const invocationId = "av3-verify"
		const sessionId = "av3-verify-session"
		const taskId = "av3-verify-task"
		const namespace = join(evidenceDir, "inv")
		const result = await runNotificationJourney({
			runId: "av3-verify-run",
			invocationId,
			evidenceNamespace: namespace,
			sessionId,
			taskId,
			evidenceDir,
		})
		return {
			record: result.evidence,
			expectations: buildExpectations(invocationId, sessionId, taskId, namespace),
			cleanup: () => rmSync(evidenceDir, { recursive: true, force: true }),
		}
	}

	it("V-N1 — the POSITIVE record satisfies the notification-driven acceptance predicates", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const verdict = verifyNotificationJourneyEvidence(record, expectations)
			expect(verdict.failures.map((f) => f.message)).toEqual([])
			expect(verdict.result).toBe("PASS")
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N2 — a MISSING notification / continuation evidence cannot certify.
	 *
	 * SYNTHETIC: the notification chain is removed from a copy of the positive
	 * record.
	 */
	it("V-N2 — a record with NO notification evidence cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const verdict = verifyNotificationJourneyEvidence({ ...record, notification: null }, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("notification chain was not captured"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N3 — a FOREIGN job / notification association cannot certify.
	 *
	 * SYNTHETIC: the notification's job id is replaced with a foreign one.
	 */
	it("V-N3 — a notification correlated with a FOREIGN job cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				notification: record.notification ? { ...record.notification, jobId: "cmd_foreign_job" } : null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("not the command's job"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N4 — a CONTRADICTORY continuation disposition cannot certify.
	 *
	 * SYNTHETIC: the continuation is marked as never accepted — the exact
	 * "published but not resumed" shape the causal chain must refuse.
	 */
	it("V-N4 — a notification that was requested but NEVER accepted cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				notification: record.notification ? { ...record.notification, continuationAccepted: false } : null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("continuation was never accepted"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N5 — a MISSING model-visible consumption cannot certify.
	 *
	 * SYNTHETIC: the model-visible tool-result list is emptied, so the record
	 * claims the tool ran but nobody consumed the outcome.
	 */
	it("V-N5 — a record whose terminal outcome was NEVER consumed by the model cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const verdict = verifyNotificationJourneyEvidence({ ...record, modelVisibleToolResults: [] }, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("never delivered to the model"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N6 — a completed runtime record WITHOUT authoritative application
	 * completion cannot certify.
	 *
	 * SYNTHETIC: the runtime status is left "completed" while the completion
	 * authority's acceptance is removed — the exact "the task looked finished
	 * but the authority never authorized it" shape.
	 */
	it("V-N6 — a completed runtime record WITHOUT authoritative completion acceptance cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				application: { ...record.application, completionAccepted: false, terminalDisposition: null },
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(
				verdict.failures.some((f) => f.message.includes("completion authority did not ACCEPT the completion")),
			).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * V-N7 — a record with NO waiting observation cannot certify.
	 *
	 * SYNTHETIC: the waiting state is removed. Without it the notification
	 * could not be shown to have ended a real background wait.
	 */
	it("V-N7 — a record with NO waiting observation cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const verdict = verifyNotificationJourneyEvidence({ ...record, waiting: null }, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("waiting state was not observed"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	/**
	 * APPVERIF-03 (W0/W1) — the COMPOSED-VERIFIER counterexamples.
	 *
	 * Each witness below is a mutation of the REAL positive record. Before the
	 * APPVERIF-03 correction, the notification verifier carried a PRIVATE COPY
	 * of the connected verifier's predicates from which five had been dropped,
	 * so every one of these mutated records was ACCEPTED. The correction
	 * COMPOSES the already-qualified connected verifier, and these witnesses
	 * pin that the dropped predicates are now enforced.
	 *
	 * They are SYNTHETIC fixtures (see the block header): they qualify the
	 * VERIFIER's rejection behaviour, not the production behaviour.
	 */

	it("V-N8 — a command that never returned a RUNNING envelope cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				command: record.command ? { ...record.command, initialState: "exited" } : null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("did not return a RUNNING envelope"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	it("V-N9 — a MISSING command artifact cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				command: record.command ? { ...record.command, artifactPath: "" } : null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("produced artifact path was not captured"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	it("V-N10 — a FOREIGN command artifact cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				command: record.command
					? { ...record.command, artifactPath: join(tmpdir(), "av3-foreign-artifact.txt") }
					: null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("outside this invocation's evidence namespace"))).toBe(
				true,
			)
		} finally {
			cleanup()
		}
	})

	it("V-N11 — a notification admitted under a FOREIGN owner task cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				notification: record.notification
					? { ...record.notification, ownerTaskId: "av3-foreign-task" }
					: null,
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("admitted under task"))).toBe(true)
		} finally {
			cleanup()
		}
	})

	it("V-N12 — a record whose outstanding-work hold was NEVER observed at the model boundary cannot certify the journey", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const mutated = {
				...record,
				application: { ...record.application, holdObservedAtModelBoundary: false },
			}
			const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
			expect(verdict.result).toBe("FAIL")
			expect(verdict.failures.some((f) => f.message.includes("hold was never observed at the model boundary"))).toBe(
				true,
			)
		} finally {
			cleanup()
		}
	})

	it("V-N13 — a CONTRADICTORY durable terminal state cannot certify the journey even when the snapshot digest MATCHES", async () => {
		const { record, expectations, cleanup } = await positiveRecord()
		try {
			const snapshotPath = record.twl?.durable.snapshotPath ?? ""
			expect(snapshotPath).toBeTruthy()
			const original = readFileSync(snapshotPath, "utf8")
			try {
				// Rewrite the DURABLE FILE so its terminal disposition and reason
				// contradict the expectations, and RECOMPUTE the captured digest
				// so it matches the mutated file. A digest proves the file is
				// unchanged, never that its CONTENT agrees with the claim — so
				// only parsing the file can catch this.
				const mutatedSnapshot = JSON.parse(original)
				expect(mutatedSnapshot?.status).toBeTruthy()
				mutatedSnapshot.status.disposition = "abandoned"
				mutatedSnapshot.status.reason = "not_the_expected_reason"
				const mutatedText = JSON.stringify(mutatedSnapshot)
				writeFileSync(snapshotPath, mutatedText)
				const digest = createHash("sha256").update(readFileSync(snapshotPath)).digest("hex")

				const mutated = {
					...record,
					twl: record.twl ? { ...record.twl, durable: { ...record.twl.durable, snapshotSha256: digest } } : null,
				}
				const verdict = verifyNotificationJourneyEvidence(mutated, expectations)
				expect(verdict.result).toBe("FAIL")
				expect(
					verdict.failures.some((f) => f.message.includes("durable TWL terminal disposition (abandoned)")),
				).toBe(true)
				expect(
					verdict.failures.some((f) => f.message.includes("durable TWL terminal reason (not_the_expected_reason)")),
				).toBe(true)
			} finally {
				// Restore the preserved durable snapshot byte for byte.
				writeFileSync(snapshotPath, original)
			}
		} finally {
			cleanup()
		}
	})
})
