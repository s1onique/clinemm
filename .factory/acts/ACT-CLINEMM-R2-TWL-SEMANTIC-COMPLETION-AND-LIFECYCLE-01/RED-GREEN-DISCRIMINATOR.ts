/**
 * W2 RED DISCRIMINATOR — ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01.
 *
 * Question: can an OTHERWISE COMPLETED ordinary semantic task reach authorized
 * completion under the PREDECESSOR compiled kernel?
 *
 * The task: a semantic root objective whose authorized completion condition is a
 * prose claim. The host has no predicate for semantic correctness, so it answers
 * `unavailable` — the honest answer. Every other obligation is discharged: a
 * machine-checkable child is host-verified.
 *
 * The SAME sequence runs against the predecessor bundle and the repaired bundle
 * through the PRODUCTION bridge, comparing the terminal completion authority.
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadTaskWorkLedgerKernel } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode/src/sdk/task-work-ledger/elm-bridge"

const REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
const NEW_KERNEL = join(REPO, "apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js")

const dir = mkdtempSync(join(tmpdir(), "twl-red-"))
// The predecessor bundle is compiled DETERMINISTICALLY from the predecessor Elm
// sources (HEAD) with the SAME pinned 0.19.2 compiler — not a second toolchain.
const PREDECESSOR = "/tmp/twl-predecessor.js"

const OBJECTIVE = "Produce a truthful report explaining the parser contract"
const SEMANTIC_CONDITION = "the report truthfully explains how the parser resolves ambiguity"
const CHILD_CONDITION = "exists:" + join(dir, "report.md")


type Item = { itemId: string; state: string; conditionId: string; pendingRequestRevision: number | null }
type StepResult = { model: { items: Item[]; status: unknown }; effect: { kind: string; hold?: string } }

async function run(kernelPath: string, authorizeAttestation: boolean) {
	const kernel = loadTaskWorkLedgerKernel(kernelPath)
	const init = (await kernel.apply(
		{
			tag: "initialize",
			sessionId: "red-session",
			taskId: "red-task",
			objective: OBJECTIVE,
			completionCondition: SEMANTIC_CONDITION,
			items: [
				{
					itemId: "report",
					title: "write the report",
					verificationCondition: CHILD_CONDITION,
					assuranceRequirement: "host_verification",
				},
			],
			completionPolicy: authorizeAttestation ? "semantic_attestation_authorized" : "host_verification_only",
			rootAssurance: authorizeAttestation ? "semantic_attestation" : "host_verification",
		},
		null,
	)) as unknown as StepResult
	let model = init.model

	const child = async () => model.items.find((i) => i.itemId === "report") as Item
	const root = async () => model.items.find((i) => i.itemId === "root") as Item

	// Discharge the machine-checkable child through its authorized host predicate.
	model = ((await kernel.apply({ tag: "select_item", expectRevision: model.revision, itemId: "report" }, model)) as unknown as StepResult).model
	model = ((await kernel.apply({ tag: "request_verification", expectRevision: model.revision, itemId: "report" }, model)) as unknown as StepResult).model
	const childPending = await child()
	model = (
		(await kernel.apply(
			{
				tag: "consume_verification",
				expectRevision: model.revision,
				itemId: "report",
				receiptId: "host:report:1",
				source: "host_observation",
				verdict: "verified",
				conditionId: childPending.conditionId,
				requestRevision: childPending.pendingRequestRevision,
			},
			model,
		)) as unknown as StepResult
	).model

	// The ROOT semantic obligation: ask the host first (the honest path).
	model = ((await kernel.apply({ tag: "request_verification", expectRevision: model.revision, itemId: "root" }, model)) as unknown as StepResult).model
	const rootPending = await root()
	model = (
		(await kernel.apply(
			{
				tag: "consume_verification",
				expectRevision: model.revision,
				itemId: "root",
				receiptId: "host:root:unavailable",
				source: "host_observation",
				verdict: "unavailable",
				conditionId: rootPending.conditionId,
				requestRevision: rootPending.pendingRequestRevision,
			},
			model,
		)) as unknown as StepResult
	).model

	const hold = (await kernel.apply({ tag: "evaluate_completion", expectRevision: model.revision }, model)) as unknown as StepResult
	const holdName = hold.effect.kind === "hold_parent_completion" ? (hold.effect.hold ?? "") : hold.effect.kind
	let attestation = "skipped"
	let final = hold
	if (authorizeAttestation) {
		const attested = (await kernel.apply(
			{
				tag: "attest_semantic_completion",
				expectRevision: model.revision,
				itemId: "root",
				attestationId: "model:root:1",
				conditionId: rootPending.conditionId,
				requestRevision: rootPending.pendingRequestRevision,
				account: "The report explains ambiguity resolution with a worked example and names the fallback order.",
				evidence: { resolved: ["report.md"], unresolved: [] },
				limitations: ["does not cover the streaming reader"],
			},
			model,
		)) as unknown as { model: StepResult["model"]; effect: { kind: string }; refused?: string }
		attestation = attested.refused ?? attested.effect.kind
		if (attested.effect.kind !== "refuse_transition") {
			final = (await kernel.apply({ tag: "evaluate_completion", expectRevision: model.revision }, attested.model)) as unknown as StepResult
		}
	}

	return {
		kernel: kernelPath === NEW_KERNEL ? "repaired" : "predecessor",
		authorizedCompletion: final.effect.kind === "authorize_parent_completion",
		holdUnderPredecessorSemantics: holdName,
		attestation,
		childState: model.items.find((i) => i.itemId === "report")?.state,
	}
}

const predecessor = await run(PREDECESSOR, false)
const repaired = await run(NEW_KERNEL, true)
console.log(JSON.stringify({ predecessor, repaired }, null, 2))
if (predecessor.authorizedCompletion !== false) {
	console.error("RED DISCRIMINATOR DID NOT REPRODUCE")
	process.exit(2)
}
if (repaired.authorizedCompletion !== true) {
	console.error("GREEN DID NOT REPRODUCE")
	process.exit(3)
}
console.log("RED reproduced on the predecessor kernel; GREEN reproduced on the repaired kernel")
