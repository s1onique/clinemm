// ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
//
// OBSERVED-ROW PRODUCER for the executed correspondence comparator.
//
// Runs the REAL production review lifecycle
// (apps/vscode/src/sdk/task-resource-scope-review.ts) on INERT fixture
// identities and emits observed rows JSON. NOTHING is executed and no
// repository is read: the production module records and projects operator
// consent only.
//
// Usage:
//   bun tools/formal-verification/verification/aa0509.correspondence-observe.ts [out.json]
import { writeFileSync } from "node:fs"
import {
	applyOperatorReviewBoundaryAction,
	READ_ONLY_REPOSITORY_INSPECTION,
	TaskResourceScopeReviewStore,
	type TaskResourceScopeReviewProjection,
} from "../../../apps/vscode/src/sdk/task-resource-scope-review"

const TASK = "10"
const OWNER = "20"

function makeStore() {
	return new TaskResourceScopeReviewStore({
		resolveActiveOwner: () => ({ sessionId: OWNER, taskId: TASK }),
	})
}

function row(key: string, p: TaskResourceScopeReviewProjection) {
	return {
		id: key,
		consentState: p.consentState,
		enforceability: p.enforceability,
		admitsExecution: p.admitsExecution,
		admitsResourceAccess: p.admitsResourceAccess,
	}
}

function propose(store: TaskResourceScopeReviewStore, proposalId: string, operation: string, origin = "operator_ui") {
	return store.propose({
		proposalId,
		taskId: TASK,
		ownerId: OWNER,
		repositoryLabel: "inert-sibling-a",
		operation: operation as never,
		origin: origin as never,
	})
}

const store = makeStore()
const rows: ReturnType<typeof row>[] = []

// P1: explicit operator accept of a read-only sibling proposal
{
	const s = makeStore()
	const p = propose(s, "1", READ_ONLY_REPOSITORY_INSPECTION)
	rows.push(
		row(
			"P1",
			applyOperatorReviewBoundaryAction(s, {
				action: "accept",
				proposalId: "1",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// P2: a second distinct sibling proposal, independently accepted
{
	const s = makeStore()
	const p = propose(s, "2", READ_ONLY_REPOSITORY_INSPECTION)
	rows.push(
		row(
			"P2",
			applyOperatorReviewBoundaryAction(s, {
				action: "accept",
				proposalId: "2",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// P3: operator decline
{
	const s = makeStore()
	const p = propose(s, "3", READ_ONLY_REPOSITORY_INSPECTION)
	rows.push(
		row(
			"P3",
			applyOperatorReviewBoundaryAction(s, {
				action: "decline",
				proposalId: "3",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// P4: accept then explicit withdraw
{
	const s = makeStore()
	const p = propose(s, "4", READ_ONLY_REPOSITORY_INSPECTION)
	const a = applyOperatorReviewBoundaryAction(s, {
		action: "accept",
		proposalId: "4",
		taskId: TASK,
		ownerId: OWNER,
		expectedEpoch: p.epoch,
	})
	rows.push(
		row(
			"P4",
			applyOperatorReviewBoundaryAction(s, {
				action: "withdraw",
				proposalId: "4",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: a.epoch,
			}),
		),
	)
}

// N1: an untrusted-origin proposal (model/diagnostic/command text) cannot consent
{
	const s = makeStore()
	rows.push(row("N1", propose(s, "5", READ_ONLY_REPOSITORY_INSPECTION, "model_output")))
}

// N2: mismatched owner decision cannot consent
{
	const s = makeStore()
	const p = propose(s, "6", READ_ONLY_REPOSITORY_INSPECTION)
	rows.push(
		row(
			"N2",
			applyOperatorReviewBoundaryAction(s, {
				action: "accept",
				proposalId: "6",
				taskId: TASK,
				ownerId: "99",
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// N3: duplicate accept adds no second consent occurrence
{
	const s = makeStore()
	const p = propose(s, "7", READ_ONLY_REPOSITORY_INSPECTION)
	applyOperatorReviewBoundaryAction(s, {
		action: "accept",
		proposalId: "7",
		taskId: TASK,
		ownerId: OWNER,
		expectedEpoch: p.epoch,
	})
	rows.push(
		row(
			"N3",
			applyOperatorReviewBoundaryAction(s, {
				action: "accept",
				proposalId: "7",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// N4: a non-read (write) operation is recorded OUT_OF_SCOPE
{
	const s = makeStore()
	rows.push(row("N4", propose(s, "8", "write")))
}

// N5: accepted but unenforceable stays accepted-unenforceable
{
	const s = makeStore()
	const p = propose(s, "9", READ_ONLY_REPOSITORY_INSPECTION)
	rows.push(
		row(
			"N5",
			applyOperatorReviewBoundaryAction(s, {
				action: "accept",
				proposalId: "9",
				taskId: TASK,
				ownerId: OWNER,
				expectedEpoch: p.epoch,
			}),
		),
	)
}

// The store used for the scenario probes is never mutated by the comparator.
void store

const doc = {
	actId: "ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01",
	source: "apps/vscode/src/sdk/task-resource-scope-review.ts",
	evidenceClass: "REAL_PRODUCTION_MODULE",
	rows,
}

const outPath = process.argv[2]
const json = JSON.stringify(doc, null, 1) + "\n"
if (outPath) {
	writeFileSync(outPath, json, "utf8")
}
console.log(json)
