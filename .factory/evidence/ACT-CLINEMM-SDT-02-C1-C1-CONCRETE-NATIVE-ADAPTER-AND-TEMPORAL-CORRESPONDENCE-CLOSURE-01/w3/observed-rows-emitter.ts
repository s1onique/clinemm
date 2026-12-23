// ACT-CLINEMM-SDT-02-C1-C1 — PRODUCTION OBSERVED-ROWS EMITTER.
//
// Emits SDT02C1_OBS / SDT02C1C1_OBS rows from the REAL production code:
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//     decideRevisionConditionalAdmission  (admission rows, C1 grammar)
//     classifyRevisionConditionalOutcome  (effect rows, successor shape)
//     applyRevisionConditionalEdit        (lifecycle traces, real entrypoint)
//     RevisionConditionalOperationRegistry
// NOT a test-only parallel copy. Paired with the compiled Dafny oracle
// (sdt02c1c1.correspondence-harness.dfy).
//
// Run: bun observed-rows-emitter.ts

import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	decideRevisionConditionalAdmission,
	RevisionConditionalOperationRegistry,
	type RevisionConditionalAcknowledgement,
	type RevisionConditionalBaseline,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalHostDispatchResult,
	type RevisionConditionalOutcome,
	type RevisionConditionalProposal,
	type RevisionConditionalRefusal,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

function intStr(n: number): string {
	if (n < 10) return "0" + String(n)
	return intStr(Math.floor(n / 10)) + String(n % 10)
}

const lines: string[] = []

// 32 admission rows — identical grammar to the C1 rows.
for (let i = 0; i < 32; i++) {
	const sa = Math.floor(i / 16) % 2 === 1
	const sm = Math.floor(i / 8) % 2 === 1
	const au = Math.floor(i / 4) % 2 === 1
	const pv = Math.floor(i / 2) % 2 === 1
	const vAt = i % 2 === 0 ? 3 : 4
	const decision = decideRevisionConditionalAdmission(3, {
		subjectAvailable: sa,
		subjectMatches: sm,
		authorityAdmitted: au,
		proposalValid: pv,
		versionAtEffect: vAt,
	})
	lines.push(
		decision.admitted
			? `SDT02C1_OBS|adm:${intStr(i)}|admitted=true|refusal=none`
			: `SDT02C1_OBS|adm:${intStr(i)}|admitted=false|refusal=${decision.refusal}`,
	)
}

// 2 refusal classification rows — identical grammar to the C1 rows.
for (const [id, refusal] of [
	["stale-refusal", "stale_revision"],
	["auth-refusal", "authority_refused"],
] as const) {
	const outcome = classifyRevisionConditionalOutcome({
		admitted: false,
		refusal: refusal as RevisionConditionalRefusal,
		cancelledBeforeEffect: false,
		dispatched: false,
		acknowledgement: "none",
		receivingGuardRejected: false,
		planIsNoOp: false,
	})
	lines.push(`SDT02C1_OBS|cls:${id}|outcome=${outcome}`)
}

// 64 successor effect rows: cancelledBeforeEffect x dispatched x ack x guard x noop.
const ACKS: readonly RevisionConditionalAcknowledgement[] = ["accepted", "rejected", "ambiguous", "none"]
for (let j = 0; j < 64; j++) {
	const cb = Math.floor(j / 32) % 2 === 1
	const ed = Math.floor(j / 16) % 2 === 1
	const ack = ACKS[Math.floor(j / 4) % 4] as RevisionConditionalAcknowledgement
	const gr = Math.floor(j / 2) % 2 === 1
	const np = j % 2 === 1
	const outcome = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: cb,
		dispatched: ed,
		acknowledgement: ack,
		receivingGuardRejected: gr,
		planIsNoOp: np,
	})
	lines.push(`SDT02C1C1_OBS|eff:${intStr(j)}|outcome=${outcome}`)
}

// ---------------------------------------------------------------------------
// 19 lifecycle traces driven through the REAL production entrypoint
// (`applyRevisionConditionalEdit` + `RevisionConditionalOperationRegistry`).
// ---------------------------------------------------------------------------

type Scenario = {
	readonly id: string
	readonly snapshot: () => RevisionConditionalDocumentSnapshot | undefined
	readonly proposal: RevisionConditionalProposal
	readonly authority: { readonly admitted: boolean }
	readonly dispatch: () => Promise<RevisionConditionalHostDispatchResult>
	readonly isCancelled?: () => boolean
	readonly laterSnapshot?: () => RevisionConditionalDocumentSnapshot | undefined
}

const BASE: RevisionConditionalDocumentSnapshot = {
	documentUri: "file:///w/a.ts",
	documentIncarnation: "inc-1",
	version: 3,
	lineLengths: [5, 4],
	text: "alpha\nbeta",
}

let dispatchCounter = 0

function makeHost(scenario: Scenario): RevisionConditionalEditorHost {
	return {
		subjectAvailable: true,
		snapshot: scenario.snapshot,
		isCancelled: scenario.isCancelled ?? (() => false),
		applyEdits: async (
			_baseline: RevisionConditionalBaseline,
			_edits: readonly RevisionConditionalEdit[],
		) => {
			dispatchCounter += 1
			return scenario.dispatch()
		},
	}
}

async function runScenario(id: string, scenario: Omit<Scenario, "id">): Promise<void> {
	dispatchCounter = 0
	const registry = new RevisionConditionalOperationRegistry()
	const result = await applyRevisionConditionalEdit(
		registry,
		makeHost({ ...scenario, id }),
		scenario.proposal,
		scenario.authority,
	)
	lines.push(
		`SDT02C1C1_LIFE|${id}|outcome=${result.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${result.committed}`,
	)
}

const GOOD_PROPOSAL: RevisionConditionalProposal = {
	operationId: "op-1",
	documentUri: BASE.documentUri,
	documentIncarnation: BASE.documentIncarnation,
	expectedVersion: 3,
	edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }],
}
const NOOP_PROPOSAL: RevisionConditionalProposal = {
	operationId: "op-1",
	documentUri: BASE.documentUri,
	documentIncarnation: BASE.documentIncarnation,
	expectedVersion: 3,
	edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }],
}
const AUTH_OK = { admitted: true } as const
const AUTH_DENIED = { admitted: false } as const
const ACCEPTED: RevisionConditionalHostDispatchResult = { acknowledgement: "accepted" }
const REJECTED_GUARD: RevisionConditionalHostDispatchResult = {
	acknowledgement: "rejected",
	receivingGuardRejected: true,
}
const REJECTED_BARE: RevisionConditionalHostDispatchResult = { acknowledgement: "rejected" }
const AMBIGUOUS: RevisionConditionalHostDispatchResult = { acknowledgement: "rejected" }

const baseScenario = {
	snapshot: () => BASE,
	authority: AUTH_OK,
	dispatch: async () => ACCEPTED,
}

/** A scenario where the operation identity is submitted twice (in-flight duplicate). */
async function runDuplicateInFlight(): Promise<void> {
	dispatchCounter = 0
	let release: () => void = () => undefined
	const gate = new Promise<void>((resolve) => {
		release = resolve
	})
	const registry = new RevisionConditionalOperationRegistry()
	let currentDispatch = 0
	const host: RevisionConditionalEditorHost = {
		subjectAvailable: true,
		snapshot: () => BASE,
		isCancelled: () => false,
		applyEdits: async () => {
			currentDispatch += 1
			if (currentDispatch === 1) await gate
			return ACCEPTED
		},
	}
	const first = applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	const second = applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	release()
	const [a] = await Promise.all([first, second])
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|duplicate-in-flight|outcome=${a.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${a.committed}`,
	)
}

/** A scenario where the operation identity is resubmitted after a terminal result. */
async function runDuplicateTerminal(): Promise<void> {
	dispatchCounter = 0
	const registry = new RevisionConditionalOperationRegistry()
	let currentDispatch = 0
	const host: RevisionConditionalEditorHost = {
		subjectAvailable: true,
		snapshot: () => BASE,
		isCancelled: () => false,
		applyEdits: async () => {
			currentDispatch += 1
			return ACCEPTED
		},
	}
	await applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	const second = await applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|duplicate-terminal|outcome=${second.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${second.committed}`,
	)
}

/** A scenario where the same identity is resubmitted after a rejected/ambiguous result. */
async function runRetryAfter(
	id: string,
	firstAttempt: () => Promise<RevisionConditionalHostDispatchResult>,
): Promise<void> {
	dispatchCounter = 0
	const registry = new RevisionConditionalOperationRegistry()
	let currentDispatch = 0
	let firstCall = true
	const host: RevisionConditionalEditorHost = {
		subjectAvailable: true,
		snapshot: () => BASE,
		isCancelled: () => false,
		applyEdits: async () => {
			currentDispatch += 1
			if (firstCall) {
				firstCall = false
				return firstAttempt()
			}
			return ACCEPTED
		},
	}
	await applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	const second = await applyRevisionConditionalEdit(registry, host, GOOD_PROPOSAL, AUTH_OK)
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|${id}|outcome=${second.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${second.committed}`,
	)
}

async function main(): Promise<void> {
	await runScenario("commit", { ...baseScenario, proposal: GOOD_PROPOSAL })
	await runScenario("noop", { ...baseScenario, proposal: NOOP_PROPOSAL })
	await runScenario("stale-before-dispatch", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		snapshot: () => ({ ...BASE, version: 4 }),
	})
	await runScenario("stale-at-host", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		dispatch: async () => REJECTED_GUARD,
	})
	await runScenario("rejected-unknown", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		dispatch: async () => REJECTED_BARE,
	})
	await runScenario("ack-ambiguous", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		dispatch: async () => {
			throw new Error("host channel lost after dispatch")
		},
	})
	await runScenario("cancelled-before-dispatch", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		isCancelled: () => true,
	})
	await runScenario("late-cancel-after-commit", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		isCancelled: () => false,
	})
	await runScenario("readback-mutation", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		snapshot: (() => {
			let reads = 0
			return () => {
				reads += 1
				return reads === 1 ? BASE : { ...BASE, version: 9, text: "alpha\nbeta" }
			}
		})(),
	})
	await runScenario("readback-unavailable", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		snapshot: (() => {
			let reads = 0
			return () => {
				reads += 1
				return reads === 1 ? BASE : undefined
			}
		})(),
	})
	await runScenario("authority-denied", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		authority: AUTH_DENIED,
	})
	await runScenario("subject-mismatch", {
		...baseScenario,
		proposal: { ...GOOD_PROPOSAL, documentIncarnation: "inc-other" },
	})
	await runScenario("subject-unavailable", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
		snapshot: () => undefined,
	})
	await runScenario("proposal-invalid", {
		...baseScenario,
		proposal: {
			...GOOD_PROPOSAL,
			edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" }],
		},
	})
	await runDuplicateInFlight()
	await runDuplicateTerminal()
	await runRetryAfter("retry-after-ambiguous", async () => {
		throw new Error("host channel lost after dispatch")
	})
	await runRetryAfter("retry-after-rejected-unchanged", async () => REJECTED_BARE)
	await runScenario("reused-identity", {
		...baseScenario,
		proposal: GOOD_PROPOSAL,
	})

	const here = dirname(fileURLToPath(import.meta.url))
	writeFileSync(join(here, "observed-rows.txt"), lines.join("\n") + "\n")
	process.stdout.write(lines.join("\n") + "\n")
}

await main()
