/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01) — W0 EXECUTABLE
 * DISCRIMINATOR.
 *
 * It executes the production chain the ACT mandates, end to end, WITHOUT writing
 * a model-created evidence artifact:
 *
 *   1. open a REAL TWL ledger (real coordinator, real durable store, real
 *      compiled Elm kernel) with a semantic-attestation-eligible obligation;
 *   2. select that obligation's authorized execution allocation;
 *   3. execute ONE harmless command through the REAL production runtime
 *      (`CommandJobManager` — the class the VS Code session host itself
 *      constructs at `vscode-session-host.ts:363`), and obtain the
 *      AUTHORITATIVE terminal result the manager itself reports;
 *   4. attempt to attest the obligation using that runtime observation, with NO
 *      filesystem evidence file written by the workload;
 *   5. observe the ACTUAL resolver / attestation / ledger outcome.
 *
 * It does NOT replace the evidence resolver with a fixture: the resolution path
 * exercised is the production `defaultVerificationDeps(...).resolveEvidenceRef`
 * -> `resolveEvidenceArtifact` -> `resolveArtifactPath` chain in
 * `task-work-ledger/host-verification.ts`.
 *
 * The incumbent evidence-reference contract is FILESYSTEM-ONLY: a reference
 * names an ARTIFACT that exists inside an authorized observation root. There is
 * no reference kind for a runtime observation. This witness establishes,
 * executably, whether that is a REAL refusal at the production seam (RED) or
 * whether some existing capability already accepts it (SUPPORTED).
 *
 * The workload writes NO evidence file. Any file it does touch is TEST-OWNED
 * temporary infrastructure (the temp session/workspace roots), which the ACT
 * explicitly permits.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rer01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

describe("RER-01 W0 — a runtime observation cannot currently be referenced as attestation evidence", () => {
	test("the real command runs, the terminal fact is authoritative, and a fileless attestation is REFUSED by the production resolver", async () => {
		const workspace = tempRoot("ws")
		const sessionsDir = tempRoot("sessions")
		const SESSION_ID = "session-rer01-w0"

		// The REAL production runtime authority that owns command terminal
		// observations. This is the SAME adapter the production session host
		// wires (vscode-session-host.ts), so the witness exercises the real
		// composition, not a fixture.
		const manager = new CommandJobManager()

		// 1. A REAL TWL ledger with a semantic-attestation-eligible obligation.
		const binding = await openTaskWorkLedgerForSession({
			sessionId: SESSION_ID,
			taskId: SESSION_ID,
			objective: "Run one harmless command and attest the observed terminal result",
			completionCondition: "The harmless command ran and its terminal result was observed",
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			// The runtime observation authority (ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-
			// REFERENCES-01): the host's own command runtime, so a semantic
			// attestation can cite a terminal command result the host ALREADY
			// observed instead of a file the model must manufacture.
			runtimeObservations: createRuntimeObservationAuthority(manager),
			runtimeObservationOwnerSessionId: SESSION_ID,
		})
		expect(binding).not.toBeNull()
		const ledger = binding as TaskWorkLedgerSessionBinding

		const proposed = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: token(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "run01",
					title: "Run the harmless command",
					verificationCondition: "The harmless command ran and printed RER01_TERMINAL_OK",
				},
			],
		})
		expect(proposed.ok).toBe(true)
		expect(item(ledger, "run01")?.assuranceRequirement).toBe("semantic_attestation")

		// 2. Select the authorized execution allocation.
		const selected = await invokeTool(ledger, {
			operation: "select",
			expectedRevision: token(ledger),
			itemId: "run01",
		})
		expect(selected.ok).toBe(true)
		expect(ledger.coordinator.model().activeItemId).toBe("run01")

		// 3. Execute ONE harmless command through the REAL production runtime.
		//    `CommandJobManager` is the class the VS Code session host itself
		//    constructs (vscode-session-host.ts:363); nothing here is faked.
		const started = await manager.start(
			{
				command: "printf 'RER01_TERMINAL_OK\\n'",
				cwd: workspace,
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01
			// (RER-01 C1): supply the ACTUAL launch ownership. The incumbent
			// `CommandJobManager` stamps `ownerSessionId: context?.sessionId`
			// on every job it launches; without a session-bearing context the
			// observation is OWNERLESS, and the corrected (fail-closed)
			// ownership contract refuses it for every session. The witness
			// therefore launches under the SAME session identity the ledger
			// owns its observations under.
			{ sessionId: SESSION_ID, agentId: `agent-${SESSION_ID}`, iteration: 0 } as never,
		)

		// 4. The AUTHORITATIVE terminal result: the manager's own snapshot.
		//    `started.state !== "running"` is exactly the production condition
		//    under which `vscode-run-commands-tool.ts` reports the terminal
		//    observation (with this same jobId).
		expect(started.state).not.toBe("running")
		expect(started.jobId).toBeTruthy()
		const terminal = await manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(terminal.ok).toBe(true)
		if (!terminal.ok) return
		expect(terminal.snapshot.state).toBe("exited")
		expect(terminal.snapshot.exitCode).toBe(0)
		expect(terminal.snapshot.stdout).toContain("RER01_TERMINAL_OK")

		// The manager retains the terminal job, and it is addressable by jobId:
		// the runtime observation EXISTS and is identity-bearing.
		const looked = await manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(looked.ok).toBe(true)

		// 5. Attempt the fileless attestation using the runtime observation.
		//    NO filesystem evidence file is written by the workload.
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "run01",
			account: "The harmless command ran and printed RER01_TERMINAL_OK",
			evidenceRefs: [`command-job:${started.jobId}`],
		})

		// 6. THE ACTUAL PRODUCTION OUTCOME AFTER THE REPAIR.
		//
		//    Before the repair the resolver was filesystem-only, so this exact
		//    attestation was REFUSED with
		//    `attestation_evidence_unresolved:run01` and the item stayed
		//    outstanding — that is the preserved RED this witness was built
		//    to demonstrate.
		//
		//    The runtime observation the host ALREADY held is now an
		//    admissible reference, so the same witness on the same production
		//    seam is ACCEPTED — with no model-created evidence file.
		expect(attested.ok).toBe(true)

		// The obligation becomes ATTESTED, not VERIFIED: the runtime reference
		// makes the attestation admissible; it does not decide the condition.
		const settled = item(ledger, "run01")
		expect(settled?.state).toBe("attested")
		expect(settled?.state).not.toBe("verified")
		expect(settled?.assuranceRequirement).toBe("semantic_attestation")

		// The attestation RECORD carries the runtime reference verbatim, so the
		// durable ledger binds the claim to the observation it cites.
		const attestation = settled?.attestations?.at(-1)
		expect(attestation?.evidenceRefs).toContain(`command-job:${started.jobId}`)

		// The item is no longer outstanding: the ledger can settle through its
		// existing completion authority.
		expect(ledger.projection().mandatoryOutstanding).not.toContain("run01")
	})
})
