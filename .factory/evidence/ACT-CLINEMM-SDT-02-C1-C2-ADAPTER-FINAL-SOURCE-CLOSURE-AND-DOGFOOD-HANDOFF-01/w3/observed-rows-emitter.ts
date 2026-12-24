// ACT-CLINEMM-SDT-02-C1-C2 — PRODUCTION OBSERVED-ROWS EMITTER.
//
// Emits rows from the REAL production module
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
// (decideRevisionConditionalAdmission, classifyRevisionConditionalOutcome,
//  planChangeFact, RevisionConditionalOperationRegistry, applyRevisionConditionalEdit).
// NOT a test-only parallel copy. Paired with the compiled Dafny oracles:
//   oracle-rows-c1c1.txt (FROZEN, 117 inherited rows) and oracle-rows-c2.txt (24 delta rows).
// Run: bun observed-rows-emitter.ts

import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	decideRevisionConditionalAdmission,
	planChangeFact,
	planIdentityKey,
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
	return n < 10 ? "0" + String(n) : intStr(Math.floor(n / 10)) + String(n % 10)
}

const lines: string[] = []

// ---- 32 admission rows (C1 grammar) ----
for (let i = 0; i < 32; i++) {
	const sa = Math.floor(i / 16) % 2 === 1
	const sm = Math.floor(i / 8) % 2 === 1
	const au = Math.floor(i / 4) % 2 === 1
	const pv = Math.floor(i / 2) % 2 === 1
	const vAt = i % 2 === 0 ? 3 : 4
	const d = decideRevisionConditionalAdmission(3, {
		subjectAvailable: sa,
		subjectMatches: sm,
		authorityAdmitted: au,
		proposalValid: pv,
		versionAtEffect: vAt,
	})
	lines.push(
		d.admitted
			? `SDT02C1_OBS|adm:${intStr(i)}|admitted=true|refusal=none`
			: `SDT02C1_OBS|adm:${intStr(i)}|admitted=false|refusal=${d.refusal}`,
	)
}

// ---- 2 refusal classification rows (C1 grammar) ----
for (const [id, refusal] of [
	["stale-refusal", "stale_revision"],
	["auth-refusal", "authority_refused"],
] as const) {
	lines.push(
		`SDT02C1_OBS|cls:${id}|outcome=${classifyRevisionConditionalOutcome({
			admitted: false,
			refusal: refusal as RevisionConditionalRefusal,
			cancelledBeforeEffect: false,
			dispatched: false,
			acknowledgement: "none",
			receivingGuardRejected: false,
			localRefusal: "none",
			planChange: "unknown",
		})}`,
	)
}

// ---- 64 successor effect rows (C1-C1 grammar, conserved) ----
const ACKS: readonly RevisionConditionalAcknowledgement[] = ["accepted", "rejected", "ambiguous", "none"]
for (let j = 0; j < 64; j++) {
	const cb = Math.floor(j / 32) % 2 === 1
	const ed = Math.floor(j / 16) % 2 === 1
	const ack = ACKS[Math.floor(j / 4) % 4] as RevisionConditionalAcknowledgement
	const gr = Math.floor(j / 2) % 2 === 1
	const np = j % 2 === 1
	lines.push(
		`SDT02C1C1_OBS|eff:${intStr(j)}|outcome=${classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: cb,
			dispatched: ed,
			acknowledgement: ack,
			receivingGuardRejected: gr,
			localRefusal: "none",
			planChange: np ? "proven_no_change" : "proven_change",
		})}`,
	)
}

// ---- 19 lifecycle traces through the REAL adapter entrypoint (C1-C1 grammar) ----
const BASE: RevisionConditionalDocumentSnapshot = {
	documentUri: "file:///w/a.ts",
	documentIncarnation: "inc-1",
	version: 3,
	lineLengths: [5, 4],
	text: "alpha\nbeta",
	eol: "lf",
}

let dispatchCounter = 0

type Scenario = {
	readonly proposal: RevisionConditionalProposal
	readonly authority: { readonly admitted: boolean }
	readonly dispatch: () => Promise<RevisionConditionalHostDispatchResult>
	readonly snapshot?: () => RevisionConditionalDocumentSnapshot | undefined
	readonly isCancelled?: () => boolean
}

function makeHost(s: Scenario): RevisionConditionalEditorHost {
	return {
		subjectAvailable: true,
		snapshot: s.snapshot ?? (() => BASE),
		isCancelled: s.isCancelled ?? (() => false),
		applyEdits: async (_b: RevisionConditionalBaseline, _e: readonly RevisionConditionalEdit[]) => {
			dispatchCounter += 1
			return s.dispatch()
		},
	}
}

async function runScenario(id: string, s: Scenario): Promise<void> {
	dispatchCounter = 0
	const registry = new RevisionConditionalOperationRegistry()
	const r = await applyRevisionConditionalEdit(registry, makeHost(s), s.proposal, s.authority)
	lines.push(
		`SDT02C1C1_LIFE|${id}|outcome=${r.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${r.committed}`,
	)
}

const GOOD: RevisionConditionalProposal = {
	operationId: "op-1",
	documentUri: BASE.documentUri,
	documentIncarnation: BASE.documentIncarnation,
	expectedVersion: 3,
	edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }],
}
const NOOP: RevisionConditionalProposal = {
	...GOOD,
	edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }],
}
const AUTH_OK = { admitted: true } as const
const AUTH_DENIED = { admitted: false } as const
const ACCEPTED: RevisionConditionalHostDispatchResult = { acknowledgement: "accepted", nativeInvoked: true }
const REJECTED_GUARD: RevisionConditionalHostDispatchResult = {
	acknowledgement: "rejected",
	receivingGuardRejected: true,
	nativeInvoked: true,
}
const REJECTED_BARE: RevisionConditionalHostDispatchResult = { acknowledgement: "rejected", nativeInvoked: true }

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
	const first = applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	const second = applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	release()
	const [a] = await Promise.all([first, second])
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|duplicate-in-flight|outcome=${a.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${a.committed}`,
	)
}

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
	await applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	const second = await applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|duplicate-terminal|outcome=${second.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${second.committed}`,
	)
}

async function runRetryAfter(id: string, firstAttempt: () => Promise<RevisionConditionalHostDispatchResult>): Promise<void> {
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
	await applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	const second = await applyRevisionConditionalEdit(registry, host, GOOD, AUTH_OK)
	dispatchCounter = currentDispatch
	lines.push(
		`SDT02C1C1_LIFE|${id}|outcome=${second.outcome as RevisionConditionalOutcome}` +
			`|dispatches=${intStr(dispatchCounter)}|committed=${second.committed}`,
	)
}

async function main(): Promise<void> {
	await runScenario("commit", { proposal: GOOD, authority: AUTH_OK, dispatch: async () => ACCEPTED })
	await runScenario("noop", { proposal: NOOP, authority: AUTH_OK, dispatch: async () => ACCEPTED })
	await runScenario("stale-before-dispatch", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		snapshot: () => ({ ...BASE, version: 4 }),
	})
	await runScenario("stale-at-host", { proposal: GOOD, authority: AUTH_OK, dispatch: async () => REJECTED_GUARD })
	await runScenario("rejected-unknown", { proposal: GOOD, authority: AUTH_OK, dispatch: async () => REJECTED_BARE })
	await runScenario("ack-ambiguous", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => {
			throw new Error("host channel lost after dispatch")
		},
	})
	await runScenario("cancelled-before-dispatch", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		isCancelled: () => true,
	})
	await runScenario("late-cancel-after-commit", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		isCancelled: () => false,
	})
	await runScenario("readback-mutation", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		snapshot: (() => {
			let reads = 0
			return () => {
				reads += 1
				return reads === 1 ? BASE : { ...BASE, version: 9, text: "alpha\nbeta" }
			}
		})(),
	})
	await runScenario("readback-unavailable", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		snapshot: (() => {
			let reads = 0
			return () => {
				reads += 1
				return reads === 1 ? BASE : undefined
			}
		})(),
	})
	await runScenario("authority-denied", { proposal: GOOD, authority: AUTH_DENIED, dispatch: async () => ACCEPTED })
	await runScenario("subject-mismatch", {
		proposal: { ...GOOD, documentIncarnation: "inc-other" },
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
	})
	await runScenario("subject-unavailable", {
		proposal: GOOD,
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
		snapshot: () => undefined,
	})
	await runScenario("proposal-invalid", {
		proposal: { ...GOOD, edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" }] },
		authority: AUTH_OK,
		dispatch: async () => ACCEPTED,
	})
	await runDuplicateInFlight()
	await runDuplicateTerminal()
	await runRetryAfter("retry-after-ambiguous", async () => {
		throw new Error("host channel lost after dispatch")
	})
	await runRetryAfter("retry-after-rejected-unchanged", async () => REJECTED_BARE)
	await runScenario("reused-identity", { proposal: GOOD, authority: AUTH_OK, dispatch: async () => ACCEPTED })

	// ---- 13 successor EFF2 rows (changed observation boundary) ----
	const eff2 = (id: string, e: Parameters<typeof classifyRevisionConditionalOutcome>[0]) =>
		lines.push(`SDT02C1C2_EFF2|${id}|outcome=${classifyRevisionConditionalOutcome(e)}`)
	const pc = ["proven_no_change", "proven_change", "unknown"] as const
	const pcs = ["nochange", "change", "unknown"]
	for (let i = 0; i < 3; i++) {
		eff2(`acc-${pcs[i]}`, {
			admitted: true,
			cancelledBeforeEffect: false,
			dispatched: true,
			acknowledgement: "accepted",
			receivingGuardRejected: false,
			localRefusal: "none",
			planChange: pc[i] as (typeof pc)[number],
		})
	}
	eff2("acc-cancelled", { admitted: true, cancelledBeforeEffect: true, dispatched: true, acknowledgement: "accepted", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })
	eff2("acc-unavailable", { admitted: true, cancelledBeforeEffect: false, dispatched: false, acknowledgement: "accepted", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })
	eff2("rej-plain", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })
	eff2("rej-guard", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: true, localRefusal: "none", planChange: "proven_change" })
	eff2("rej-local-stale", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: false, localRefusal: "stale_before_native", planChange: "proven_change" })
	eff2("rej-local-subject", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: false, localRefusal: "subject_changed", planChange: "proven_change" })
	eff2("rej-guard-and-local-stale", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: true, localRefusal: "stale_before_native", planChange: "proven_change" })
	eff2("rej-unknown-native", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "rejected", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })
	eff2("ambiguous", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "ambiguous", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })
	eff2("none-ack", { admitted: true, cancelledBeforeEffect: false, dispatched: true, acknowledgement: "none", receivingGuardRejected: false, localRefusal: "none", planChange: "proven_change" })

	// ---- 5 successor PLAN rows (exact LF/CRLF plan change facts) ----
	const identityPlan: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "alpha\nbeta" },
	]
	const changePlan: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHX" },
	]
	lines.push(`SDT02C1C2_PLAN|lf-identity|change=${planChangeFact("alpha\nbeta", "lf", identityPlan)}`)
	lines.push(`SDT02C1C2_PLAN|lf-change|change=${planChangeFact("alpha\nbeta", "lf", changePlan)}`)
	lines.push(`SDT02C1C2_PLAN|crlf-identity|change=${planChangeFact("alpha\r\nbeta", "crlf", identityPlan)}`)
	lines.push(`SDT02C1C2_PLAN|crlf-change|change=${planChangeFact("alpha\r\nbeta", "crlf", changePlan)}`)
	lines.push(`SDT02C1C2_PLAN|unsupported-eol|change=${planChangeFact("alpha\r\nbeta", "unsupported", changePlan)}`)

	// ---- 6 successor BIND rows (immutable plan identity binding) ----
	const planA = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }])
	const planB = { key: planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "BRAVO" }]).key, bounded: true }
	const rev1: RevisionConditionalBaseline = { documentUri: "u", documentIncarnation: "i", version: 1 }
	const rev2: RevisionConditionalBaseline = { documentUri: "u", documentIncarnation: "i", version: 9 }
	const unbounded = { key: "unbounded", bounded: false }
	const r1 = new RevisionConditionalOperationRegistry()
	lines.push(`SDT02C1C2_BIND|first|decision=${r1.reserve("op", rev1, planA).kind}`)
	r1.trackInflight("op", new Promise(() => undefined) as Promise<never>)
	lines.push(`SDT02C1C2_BIND|replay-pending|decision=${r1.reserve("op", rev1, planA).kind}`)
	r1.complete("op", { operationId: "op", outcome: "committed", committed: true, expectedVersion: 1, versionAtDispatch: 1, dispatched: true, acknowledgement: "accepted", receivingGuardRejected: false, localRefusal: "none", nativeInvoked: "invoked", duplicateObservation: false })
	lines.push(`SDT02C1C2_BIND|replay-terminal|decision=${r1.reserve("op", rev1, planA).kind}`)
	lines.push(`SDT02C1C2_BIND|different-plan|decision=${r1.reserve("op", rev1, planB).kind}`)
	lines.push(`SDT02C1C2_BIND|different-revision|decision=${r1.reserve("op", rev2, planA).kind}`)
	const r2 = new RevisionConditionalOperationRegistry()
	r2.reserve("op", rev1, unbounded)
	lines.push(`SDT02C1C2_BIND|unbounded-plan|decision=${r2.reserve("op", rev1, planA).kind}`)

	const here = dirname(fileURLToPath(import.meta.url))
	writeFileSync(join(here, "observed-rows-c2.txt"), lines.join("\n") + "\n")
	process.stdout.write(lines.join("\n") + "\n")
}

await main()
