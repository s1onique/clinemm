/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W5) — the dogfood CHILD process.
 *
 * It performs ONE phase of the controlled ENOSPC dogfood against the REAL
 * production persistence path:
 *
 *   - `healthy`  — a healthy task with committed, durably persisted work;
 *   - `failure`  — the SAME ledger, with the storage fault present (the
 *                   parent launches this phase under a REAL kernel
 *                   `ulimit -f` bound, so the production store's write
 *                   genuinely fails at the fs seam);
 *   - `recovery` — the SAME durable sidecar, with the bound REMOVED, so the
 *                   host's own bounded recovery reconciles the authoritative
 *                   state and re-drives the interrupted ledger mutation.
 *
 * The phase is chosen by the `TWLPR01_PHASE` environment variable; the
 * durable directory is `TWLPR01_SESSIONS`. It prints ONE machine-readable
 * report line prefixed with `TWLPR01_REPORT `.
 */

import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const phase = (process.env.TWLPR01_PHASE ?? "healthy") as "healthy" | "failure" | "recovery"
const sessionsDir = process.env.TWLPR01_SESSIONS
const workspace = process.env.TWLPR01_WORKSPACE

if (!sessionsDir || !workspace) {
	throw new Error("TWLPR01_SESSIONS and TWLPR01_WORKSPACE are required")
}

const store = new SidecarTWLSnapshotStore(sessionsDir)
const ledger = await TaskWorkLedgerCoordinator.open({
	sessionId: "pr01-dogfood-session",
	taskId: "pr01-dogfood-task",
	objective: "survive a bounded-volume storage failure and finish the work",
	completionCondition: null,
	roundLimit: 8,
	items: [],
	kernelPath: resolveTaskWorkLedgerKernelPath(),
	store,
	verificationDeps: defaultVerificationDeps([workspace]),
})

let outcomeKind = "none"
let cause: string | null = null
let completionGateKind = "not_evaluated"

/**
 * A RESTORED ledger is SUSPENDED by the kernel, so it has no active item
 * and a round charge would be refused. Resumption is an explicit transition.
 */
async function resumeAndSelect(): Promise<string> {
	if (ledger.model().suspended) {
		const resumed = await ledger.resume()
		if (resumed.kind !== "committed") return resumed.kind
	}
	const selected = await ledger.selectItem("root")
	return selected.kind
}

if (phase === "healthy") {
	// A healthy task with committed, durably persisted work.
	const outcome = await ledger.selectItem("root")
	outcomeKind = outcome.kind
} else if (phase === "failure") {
	// The ledger is RESTORED from the durable sidecar the healthy phase
	// left behind, so the SAME committed work is in force. It is resumed
	// and the item re-selected so the round charge has an owner.
	const prepared = await resumeAndSelect()
	if (prepared !== "committed") {
		outcomeKind = prepared
	}
	// The storage fault is present in THIS process (the parent launched it
	// under a real kernel file-size bound). The production store's write
	// genuinely fails at the fs seam.
	const outcome = await ledger.recordRound("root", "dogfood-round-1")
	outcomeKind = outcome.kind
	if (outcome.kind === "commit_failed") cause = outcome.cause
	// The CONTAINMENT: while the durable state is ambiguous, further
	// mutation is refused. This is the same phase, so the SAME live
	// coordinator holds the latch.
	const refused = await ledger.recordRound("root", "dogfood-round-2")
	if (refused.kind === "commit_failed" && cause === null) cause = refused.cause
} else {
	// The storage fault is REMOVED. The SAME durable sidecar is re-opened
	// and the host's own bounded, single-flight recovery reconciles the
	// authoritative state and re-drives the interrupted ledger mutation.
	const prepared = await resumeAndSelect()
	if (prepared === "committed") {
		const outcome = await ledger.recordRound("root", "dogfood-round-3")
		outcomeKind = outcome.kind
		if (outcome.kind === "commit_failed") cause = outcome.cause
	} else {
		outcomeKind = prepared
	}
	// The completion gate is PRESERVED: with the outstanding work still
	// owed, it does NOT authorize completion.
	const gate = await ledger.evaluateCompletion()
	completionGateKind = gate.kind
}

const status = ledger.recoveryStatus()
const durable = store.read("pr01-dogfood-session")
const report = {
	phase,
	outcomeKind,
	ambiguous: status.ambiguous,
	classifiedOutcome: status.outcome,
	cause: status.cause ?? cause,
	operation: status.operation,
	revision: ledger.model().revision,
	durableRevision: durable?.revision ?? null,
	durableSessionId: durable?.sessionId ?? null,
	durableTaskId: durable?.taskId ?? null,
	completionGateKind,
}

console.log(`TWLPR01_REPORT ${JSON.stringify(report)}`)
ledger.dispose()
