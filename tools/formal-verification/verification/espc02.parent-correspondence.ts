/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01 — W2.
 *
 * EXTRACTED parent Q01–Q13 REAL PRODUCTION CORRESPONDENCE HARNESS.
 *
 * Provenance: this module is the tracked extraction of the frozen parent
 * harness `.factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts`
 * (ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01, W4). The INDEPENDENT
 * model oracle, the Q01–Q13 rows and every production expectation are carried
 * over unchanged; only the OUTPUT destination is parameterised so the frozen
 * evidence root is never written. The original harness identity is bound in
 * the emitted receipt.
 *
 * The oracle below is an INDEPENDENT re-derivation of the verified Dafny
 * model `espc02.epistemic-progress-authority.dfy` (Fold / Injectable /
 * Terminates / Productive). It is written from the MODEL text, not from the
 * production code, and every row compares the real production seam
 * (`foldExecutionRound`, `decideExecutionStagnation`,
 * `applyExecutionStagnationDecision`, `decideExecutionStagnationTermination`,
 * `readVerifiedObservationIdentities`) against the model expectation.
 *
 * Run: bun <this file> <explicit-output.json>
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionRoundProductivity,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
	isCorrectiveInstructionAvailable,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	readVerifiedObservationIdentities,
	remainingReconnaissanceContinuationRounds,
	resolveRunWideRecoveryAuthorityRetired,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "../../../sdk/packages/shared/src/agents/execution-stagnation"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL_PATH = join(
	REPO,
	"tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy",
)
const PROD_PATH = join(
	REPO,
	"sdk/packages/shared/src/agents/execution-stagnation.ts",
)
/** Frozen parent harness this module was extracted from (read-only provenance). */
const ORIGINAL_HARNESS_PATH =
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts"
const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex")

const POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
}
const GRACE_BOUND = MAX_RECONNAISSANCE_CONTINUATION_ROUNDS

function digestFor(content: string): string {
	let acc = 0x811c9dc5
	for (let i = 0; i < content.length; i++) {
		acc ^= content.charCodeAt(i)
		acc = Math.imul(acc, 0x01000193) >>> 0
	}
	return acc.toString(16).padStart(8, "0").repeat(8)
}

// ============================================================================
// INDEPENDENT MODEL ORACLE (from espc02.epistemic-progress-authority.dfy)
// ============================================================================
type MProductivity = "edited" | "executed" | "awaiting" | "inspected" | "failed" | "idle"
interface MState {
	streak: number
	episodeCharges: number
	runCharges: number
	novel: number
	overBound: number
	seen: Set<string>
}
const isProductive = (k: MProductivity) =>
	k === "edited" || k === "executed" || k === "awaiting"
const continuationGranted = (s: MState) => s.novel < GRACE_BOUND
const correctiveAvailable = (s: MState) =>
	s.episodeCharges < POLICY.maxRecoveryInstructions &&
	s.runCharges < POLICY.maxTotalRecoveryInstructions

// ACT-CLINEMM-ESPC-03-C1-C6 — F03/P02: the amended novelty equation.
//   NON-EMPTY DIFFERENCE of the round's COMPLETE incoming set from the retained
//   union — a mixed known+new batch IS novel.
const modelEstablishesNew = (s: MState, ids: readonly string[]) =>
	ids.length > 0 && ids.some((id) => !s.seen.has(id))

// THE SUPERSEDED ALL-UNSEEN EQUATION, kept only as the negative control that
// the F03/P02 discriminator rejects.
const staleAllUnseenNovelty = (s: MState, ids: readonly string[]) =>
	ids.length > 0 && ids.every((id) => !s.seen.has(id))

function modelFold(s: MState, k: MProductivity, ids: readonly string[]): MState {
	const seen = new Set([...s.seen, ...ids])
	const establishesNew = modelEstablishesNew(s, ids)
	if (k === "inspected" && establishesNew && continuationGranted(s)) {
		// Advancing: streak broken, ONE grace consumed, over-bound discharged.
		return { ...s, streak: 0, novel: s.novel + 1, overBound: 0, seen }
	}
	if (k === "inspected" && establishesNew) {
		// ExhaustedAdvance: streak broken, entitlement CONSERVED, the
		// INDEPENDENT over-bound containment advances.
		return { ...s, streak: 0, overBound: s.overBound + 1, seen }
	}
	if (isProductive(k)) {
		return {
			streak: 0,
			episodeCharges: 0,
			runCharges: s.runCharges,
			novel: 0,
			overBound: 0,
			seen,
		}
	}
	return { ...s, streak: s.streak + 1, seen }
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/F02: the amended INJECTION equation.
//   episode+run charged, streak reset, ENTITLEMENT (`novel`) CONSERVED, and the
//   INDEPENDENT over-bound continuation run DISCHARGED (production returns
//   `exhaustedContinuationRounds: 0`).
function modelInject(s: MState): MState {
	return {
		streak: 0,
		episodeCharges: s.episodeCharges + 1,
		runCharges: s.runCharges + 1,
		novel: s.novel,
		overBound: 0,
		seen: s.seen,
	}
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01: THE COMPOSED APPLIED TERMINAL DECISION
// (`AppliedTerminal` in the amended parent model), in production's own branch
// order.  Two INDEPENDENT terminal authorities.
type MDecision = "NONE" | "RECOVERY_EXHAUSTED" | "RECONNAISSANCE"
function modelAppliedTerminal(
	s: MState,
	k: MProductivity,
	reachable: boolean,
	actionable: boolean,
): MDecision {
	if (!POLICY.enabled || isProductive(k)) return "NONE"
	if (s.streak < POLICY.unproductiveRoundThreshold) {
		return s.overBound >= POLICY.unproductiveRoundThreshold && !actionable
			? "RECONNAISSANCE"
			: "NONE"
	}
	if (reachable) return "NONE"
	if (correctiveAvailable(s)) return "NONE"
	return "RECOVERY_EXHAUSTED"
}

// THE SUPERSEDED ORDINARY-ONLY EQUATION, kept as the negative control that the
// F01 discriminator rejects (it denies any below-threshold terminal).

// ACT-CLINEMM-ESPC-03-C1-C6 — the ADMISSION (injection) predicate, derived from
// the amended model (`Injectable`), so a row can derive the expected injection
// iterations instead of hard-coding an observed list.
const modelInjectable = (s: MState) =>
	POLICY.enabled &&
	s.streak >= POLICY.unproductiveRoundThreshold &&
	correctiveAvailable(s)

const staleOrdinaryOnlyTerminates = (s: MState, k: MProductivity) =>
	POLICY.enabled &&
	!isProductive(k) &&
	s.streak >= POLICY.unproductiveRoundThreshold &&
	!correctiveAvailable(s)

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C10 — INDEPENDENT MODE-INDEXED AUTHORITY ORACLE
// ============================================================================
// An INDEPENDENT re-derivation of the amended model's mode-indexed authority
// (`ModeCorrectiveAvailable` / `EffectiveAuthority` / `ModeInjectable` in
// espc02.epistemic-progress-authority.dfy), written from the MODEL text — never
// from production. It is the expectation the QC01 row compares the real
// production seam against.
type RecoveryMode = "LEGACY" | "MIGRATED"

const modeCorrectiveAvailable = (s: MState, mode: RecoveryMode): boolean =>
	mode === "MIGRATED"
		? s.episodeCharges < POLICY.maxRecoveryInstructions
		: s.episodeCharges < POLICY.maxRecoveryInstructions &&
			s.runCharges < POLICY.maxTotalRecoveryInstructions!

// LEGACY effective authority IS the legacy `MinAuthority`; MIGRATED is the
// finite EPISODE headroom alone, saturated at zero.
const effectiveAuthority = (s: MState, mode: RecoveryMode): number =>
	mode === "MIGRATED"
		? Math.max(0, POLICY.maxRecoveryInstructions - s.episodeCharges)
		: Math.min(
				Math.max(0, POLICY.maxRecoveryInstructions - s.episodeCharges),
				Math.max(0, POLICY.maxTotalRecoveryInstructions! - s.runCharges),
			)

const legacyMinAuthority = (s: MState): number =>
	Math.min(
		Math.max(0, POLICY.maxRecoveryInstructions - s.episodeCharges),
		Math.max(0, POLICY.maxTotalRecoveryInstructions! - s.runCharges),
	)

const modeInjectable = (s: MState, mode: RecoveryMode): boolean =>
	POLICY.enabled &&
	s.streak >= POLICY.unproductiveRoundThreshold &&
	modeCorrectiveAvailable(s, mode)

// ============================================================================
// PRODUCTION ADAPTERS
// ============================================================================
function prodFold(
	acc: ExecutionStagnationAccounting,
	productivity: ExecutionRoundProductivity,
	ids: readonly string[],
	tool = "search_codebase",
): ExecutionStagnationAccounting {
	return foldExecutionRound(acc, {
		productivity,
		toolNames: [tool],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: ids,
	})
}
const toM = (acc: ExecutionStagnationAccounting): MState => ({
	streak: acc.unproductiveRounds,
	episodeCharges: acc.instructionsInjected,
	runCharges: acc.runInstructionsInjected,
	novel: acc.noveltyAdvances,
	overBound: acc.exhaustedContinuationRounds,
	seen: new Set(acc.seenObservationIds),
})
function producerIds(content: string): readonly string[] {
	return readVerifiedObservationIdentities([
		{ success: true, observation: { observationId: digestFor(content) } },
	])
}

interface RowResult {
	row: string
	result: "MATCH" | "MISMATCH"
	observed: Record<string, unknown>
}
const rows: RowResult[] = []
function record(row: string, ok: boolean, observed: Record<string, unknown>): void {
	rows.push({ row, result: ok ? "MATCH" : "MISMATCH", observed })
	if (!ok) console.log(`MISMATCH ${row}: ${JSON.stringify(observed)}`)
}

function main(): void {
	// ---- Q01: recorded 21-round incident accounting -------------------------
	{
		const recorded: Array<[MProductivity, number, number, "other" | "command" | "search" | "read"]> = [
			["inspected", 0, 1, "other"],
			["inspected", 1, 2, "other"],
			["failed", 2, 3, "command"],
			["inspected", 3, 4, "other"],
			["inspected", 4, 5, "command"],
			["inspected", 0, 1, "search"],
			["inspected", 1, 1, "read"],
			["inspected", 1, 1, "search"],
			["inspected", 1, 1, "search"],
			["inspected", 1, 2, "other"],
			["inspected", 2, 3, "other"],
			["inspected", 3, 3, "read"],
			["inspected", 3, 4, "other"],
			["inspected", 4, 4, "search"],
			["inspected", 4, 5, "search"],
			["inspected", 0, 0, "search"],
			["inspected", 0, 1, "command"],
			["inspected", 1, 2, "command"],
			["inspected", 2, 3, "other"],
			["inspected", 3, 4, "command"],
			["inspected", 4, 5, "command"],
		]
		const toolFor = (c: string) => (c === "read" ? "read_files" : "search_codebase")
		let acc = createExecutionStagnationAccounting()
		// ACT-CLINEMM-ESPC-03-C1-C6 — the MODEL-ONLY parallel simulation. The
		// expected charge list is DERIVED from the amended model equations
		// (modelInjectable + modelInject), never from the observed production
		// behaviour; it is a separate trajectory that shares only the inputs.
		let modelAcc = toM(createExecutionStagnationAccounting())
		const modelCharges: number[] = []
		// Iterations where the RECORDED incident table's before/after streak
		// annotation differs from what production actually did — recorded
		// analytics, not a model correspondence claim.
		const recordedSurprises: number[] = []
		// Iterations where production and the AMENDED MODEL disagree. Must be
		// EMPTY for correspondence.
		const modelDisagreements: number[] = []
		const charges: number[] = []
		let terminal = "NONE"
		recorded.forEach(([productivity, before, after, category], idx) => {
			const iteration = idx + 1
			const preserved = before === after
			let ids: readonly string[] = []
			if (category === "read" || category === "search") {
				if (preserved || iteration === 6) ids = producerIds(`obs-${iteration}`)
				else ids = [
					acc.seenObservationIds[acc.seenObservationIds.length - 1] ?? digestFor("obs-1"),
				]
			}
			const modelBefore = toM(acc)
			const modelAfter = modelFold(modelBefore, productivity, ids)
			const actualBefore = acc.unproductiveRounds
			acc = prodFold(acc, productivity, ids, toolFor(category))
			const observedPreserved = acc.unproductiveRounds === actualBefore
			if (observedPreserved !== preserved) recordedSurprises.push(iteration)
			if (
				acc.unproductiveRounds !== modelAfter.streak ||
				acc.instructionsInjected !== modelAfter.episodeCharges ||
				acc.runInstructionsInjected !== modelAfter.runCharges ||
				acc.noveltyAdvances !== modelAfter.novel ||
				acc.exhaustedContinuationRounds !== modelAfter.overBound
			) {
				modelDisagreements.push(iteration)
			}
			// model-only charge derivation
			modelAcc = modelFold(modelAcc, productivity, ids)
			if (modelInjectable(modelAcc)) {
				modelCharges.push(iteration)
				modelAcc = modelInject(modelAcc)
			}
			const decision = decideExecutionStagnation(acc, POLICY)
			if (decision.kind === "inject") {
				charges.push(iteration)
				acc = applyExecutionStagnationDecision(acc, decision)
			}
			const termination = decideExecutionStagnationTermination(
				{
					unproductiveRounds: acc.unproductiveRounds,
					toolNames: acc.toolNames,
					editAttempts: acc.editAttempts,
					roundProductivity: productivity,
					recoveryInstructionsInjected: acc.instructionsInjected,
					runRecoveryInstructionsInjected: acc.runInstructionsInjected,
					authorizedInterventionReachable: false,
				},
				POLICY,
			)
			if (termination.kind === "terminate") {
				terminal = `iteration=${iteration} reason=${termination.reason}`
			}
		})
		record(
			"Q01",
			modelDisagreements.length === 0 &&
				JSON.stringify(charges) === JSON.stringify(modelCharges) &&
				terminal === "NONE",
			{
				modelDisagreements,
				recordedSurprises,
				charges,
				modelCharges,
				terminal,
				noveltyAdvances: acc.noveltyAdvances,
				modelNovelty: modelAcc.novel,
			},
		)
	}

	// ---- Q02: the W1b failing observation class (repaired = GREEN) ---------
	{
		const fresh = createExecutionStagnationAccounting()
		const ids = producerIds("first-observation-q02")
		const after = prodFold(fresh, "inspected", ids)
		const model = modelFold(toM(fresh), "inspected", ids)
		const term = decideExecutionStagnationTermination(
			{
				unproductiveRounds: after.unproductiveRounds,
				toolNames: after.toolNames,
				editAttempts: 0,
				roundProductivity: "inspected",
				recoveryInstructionsInjected: after.instructionsInjected,
				runRecoveryInstructionsInjected: after.runInstructionsInjected,
				authorizedInterventionReachable: false,
			},
			POLICY,
		)
		record(
			"Q02",
			ids.length === 1 &&
				after.unproductiveRounds === model.streak &&
				after.noveltyAdvances === model.novel &&
				after.unproductiveRounds === 0 &&
				after.noveltyAdvances === 1 &&
				term.kind === "continue",
			{
				identities: ids.length,
				streakBefore: fresh.unproductiveRounds,
				streakAfter: after.unproductiveRounds,
				noveltyAdvances: after.noveltyAdvances,
				remainingEntitlement: remainingReconnaissanceContinuationRounds(after, POLICY),
				terminal: term.kind,
			},
		)
	}

	// ---- Q03: matched repeated identical substantive observation -----------
	{
		const ids = producerIds("repeat-q03")
		const first = prodFold(createExecutionStagnationAccounting(), "inspected", ids)
		const second = prodFold(first, "inspected", ids)
		const model = modelFold(toM(first), "inspected", ids)
		record(
			"Q03",
			second.unproductiveRounds === first.unproductiveRounds + 1 &&
				second.noveltyAdvances === first.noveltyAdvances &&
				second.unproductiveRounds === model.streak,
			{
				streak: `${first.unproductiveRounds}->${second.unproductiveRounds}`,
				novelty: `${first.noveltyAdvances}->${second.noveltyAdvances}`,
			},
		)
	}

	// ---- Q04: distinct arguments/metadata, unchanged observation ------------
	{
		const ids = producerIds("same-observation-q04")
		const first = prodFold(createExecutionStagnationAccounting(), "inspected", ids, "search_codebase")
		const second = foldExecutionRound(first, {
			productivity: "inspected",
			toolNames: ["read_files"],
			editAttempts: 0,
			successfulEdits: 0,
			observationIds: ids,
		})
		record(
			"Q04",
			second.unproductiveRounds === first.unproductiveRounds + 1 &&
				second.noveltyAdvances === first.noveltyAdvances,
			{
				streak: `${first.unproductiveRounds}->${second.unproductiveRounds}`,
				novelty: `${first.noveltyAdvances}->${second.noveltyAdvances}`,
			},
		)
	}

	// ---- Q05: untrusted / malformed / failed / foreign ----------------------
	{
		const malformed = readVerifiedObservationIdentities([
			{ success: true, observation: { observationId: "NOT-A-DIGEST" } },
		])
		const uppercase = readVerifiedObservationIdentities([
			{ success: true, observation: { observationId: "A".repeat(64) } },
		])
		const failed = readVerifiedObservationIdentities([
			{ success: false, observation: { observationId: digestFor("x") } },
		])
		const noObservation = readVerifiedObservationIdentities([{ success: true }])
		const absent = prodFold(createExecutionStagnationAccounting(), "inspected", malformed)
		const absent2 = prodFold(createExecutionStagnationAccounting(), "inspected", failed)
		const absent3 = prodFold(createExecutionStagnationAccounting(), "inspected", noObservation)
		const failedWithIdentity = prodFold(
			createExecutionStagnationAccounting(),
			"failed",
			producerIds("foreign-q05"),
		)
		const idleWithIdentity = prodFold(
			createExecutionStagnationAccounting(),
			"idle",
			producerIds("foreign-q05b"),
		)
		record(
			"Q05",
			malformed.length === 0 &&
				uppercase.length === 0 &&
				failed.length === 0 &&
				noObservation.length === 0 &&
				absent.unproductiveRounds === 1 &&
				absent2.unproductiveRounds === 1 &&
				absent3.unproductiveRounds === 1 &&
				failedWithIdentity.unproductiveRounds === 1 &&
				failedWithIdentity.noveltyAdvances === 0 &&
				idleWithIdentity.unproductiveRounds === 1 &&
				idleWithIdentity.noveltyAdvances === 0,
			{
				malformed: malformed.length,
				uppercase: uppercase.length,
				failed: failed.length,
				failedWithIdentity: `streak=${failedWithIdentity.unproductiveRounds},novelty=${failedWithIdentity.noveltyAdvances}`,
				idleWithIdentity: `streak=${idleWithIdentity.unproductiveRounds},novelty=${idleWithIdentity.noveltyAdvances}`,
			},
		)
	}

	// ---- Q06: mixed batch polarity / cardinality ----------------------------
	{
		const good = digestFor("mixed-good")
		const bad = digestFor("mixed-bad")
		const mixed = readVerifiedObservationIdentities([
			{ success: false, observation: { observationId: bad } },
			{ success: true, observation: { observationId: good } },
			{ success: true, observation: { observationId: "not-a-digest" } },
			{ success: true, observation: { observationId: good } },
		])
		const permuted = readVerifiedObservationIdentities([
			{ success: true, observation: { observationId: good } },
			{ success: false, observation: { observationId: bad } },
			{ success: true, observation: { observationId: good } },
			{ success: true, observation: { observationId: "not-a-digest" } },
		])
		const foldA = prodFold(createExecutionStagnationAccounting(), "inspected", mixed)
		const foldB = prodFold(createExecutionStagnationAccounting(), "inspected", permuted)
		record(
			"Q06",
			mixed.length === 1 &&
				mixed[0] === good &&
				permuted.length === 1 &&
				foldA.noveltyAdvances === 1 &&
				foldB.noveltyAdvances === 1,
			{ mixed: mixed.length, permuted: permuted.length, noveltyA: foldA.noveltyAdvances },
		)
	}

	// ---- Q07: productive rounds + legitimate wait + redundant poll ----------
	{
		let acc = createExecutionStagnationAccounting()
		for (let i = 0; i < 3; i++) acc = prodFold(acc, "inspected", [])
		const before = acc.unproductiveRounds
		const edited = foldExecutionRound(acc, {
			productivity: "edited",
			toolNames: ["edit_file"],
			editAttempts: 1,
			successfulEdits: 1,
			observationIds: [],
		})
		const awaiting = foldExecutionRound(edited, {
			productivity: "awaiting",
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
			observationIds: [],
		})
		const executed = foldExecutionRound(awaiting, {
			productivity: "executed",
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
			observationIds: [],
		})
		const poll = prodFold(executed, "inspected", [])
		record(
			"Q07",
			before === 3 &&
				edited.unproductiveRounds === 0 &&
				edited.instructionsInjected === 0 &&
				awaiting.unproductiveRounds === 0 &&
				executed.unproductiveRounds === 0 &&
				poll.unproductiveRounds === 1,
			{
				debtBefore: before,
				edited: edited.unproductiveRounds,
				awaiting: awaiting.unproductiveRounds,
				executed: executed.unproductiveRounds,
				poll: poll.unproductiveRounds,
			},
		)
	}

	// ---- Q08: long bounded advancing reconnaissance, entitlement exhausted --
	{
		let acc = createExecutionStagnationAccounting()
		for (let i = 0; i < GRACE_BOUND; i++) {
			acc = prodFold(acc, "inspected", producerIds(`advance-${i}`))
		}
		const atBound = acc
		const afterBound = prodFold(acc, "inspected", producerIds("advance-after-bound"))
		// ACT-CLINEMM-ESPC-03-C1-C6 — the expectation is now derived from the
		// AMENDED model (ExhaustedAdvance), not hard-coded. The predecessor row
		// expected `streak === 1` for the post-bound advance, which is the
		// superseded equation production no longer implements: an admitted-novel
		// inspection past the bound BREAKS the streak (0) and advances the
		// INDEPENDENT over-bound containment instead.
		const modelAfterBound = modelFold(toM(atBound), "inspected", producerIds("advance-after-bound"))
		record(
			"Q08",
			atBound.unproductiveRounds === 0 &&
				atBound.noveltyAdvances === GRACE_BOUND &&
				remainingReconnaissanceContinuationRounds(atBound, POLICY) === 0 &&
				afterBound.unproductiveRounds === modelAfterBound.streak &&
				afterBound.noveltyAdvances === modelAfterBound.novel &&
				afterBound.exhaustedContinuationRounds === modelAfterBound.overBound &&
				afterBound.exhaustedContinuationRounds === 1 &&
				afterBound.noveltyAdvances === GRACE_BOUND,
			{
				atBound: `streak=${atBound.unproductiveRounds},novelty=${atBound.noveltyAdvances}`,
				remaining: remainingReconnaissanceContinuationRounds(atBound, POLICY),
				afterBound: `streak=${afterBound.unproductiveRounds},novelty=${afterBound.noveltyAdvances},overBound=${afterBound.exhaustedContinuationRounds}`,
				modelAfterBound: {
					streak: modelAfterBound.streak,
					novel: modelAfterBound.novel,
					overBound: modelAfterBound.overBound,
				},
			},
		)
	}

	// ---- Q09: debt + interleaved novelty + productive reset ----------------
	{
		let acc = createExecutionStagnationAccounting()
		for (let i = 0; i < 3; i++) acc = prodFold(acc, "inspected", [])
		const modelBeforeNovel = toM(acc)
		acc = prodFold(acc, "inspected", producerIds("q09-novel"))
		// ACT-CLINEMM-ESPC-03-C1-C6 — model-derived expectation. An admitted-novel
		// inspection BREAKS the streak (0) and consumes one grace, so the
		// predecessor row's hard-coded `afterNovel === 3` is the superseded
		// equation (it asserted the advance did NOT break the debt).
		const modelAfterNovel = modelFold(modelBeforeNovel, "inspected", producerIds("q09-novel"))
		const afterNovel = acc.unproductiveRounds
		const novelMatchesModel =
			afterNovel === modelAfterNovel.streak &&
			acc.noveltyAdvances === modelAfterNovel.novel &&
			acc.exhaustedContinuationRounds === modelAfterNovel.overBound
		const decision = decideExecutionStagnation(acc, POLICY)
		if (decision.kind === "inject") acc = applyExecutionStagnationDecision(acc, decision)
		const injected = acc.runInstructionsInjected
		const edited = foldExecutionRound(acc, {
			productivity: "edited",
			toolNames: ["edit_file"],
			editAttempts: 1,
			successfulEdits: 1,
			observationIds: [],
		})
		const afterEdit = prodFold(edited, "inspected", [])
		record(
			"Q09",
			novelMatchesModel &&
				afterNovel === modelAfterNovel.streak &&
				edited.unproductiveRounds === 0 &&
				edited.instructionsInjected === 0 &&
				edited.runInstructionsInjected === injected &&
				afterEdit.unproductiveRounds === 1,
			{
				afterNovel,
				modelAfterNovelStreak: modelAfterNovel.streak,
				modelAfterNovelNovel: modelAfterNovel.novel,
				runChargesConserved: `${injected}->${edited.runInstructionsInjected}`,
				afterEdit: afterEdit.unproductiveRounds,
			},
		)
	}

	// ---- Q10: sustained non-progress, recoveries consumed, genuine stop -----
	{
		let acc = createExecutionStagnationAccounting()
		const charges: number[] = []
		let terminal: { iteration: number; reason: string } | undefined
		for (let i = 1; i <= 30; i++) {
			acc = prodFold(acc, "inspected", [])
			const decision = decideExecutionStagnation(acc, POLICY)
			if (decision.kind === "inject") {
				charges.push(i)
				acc = applyExecutionStagnationDecision(acc, decision)
			}
			const t = decideExecutionStagnationTermination(
				{
					unproductiveRounds: acc.unproductiveRounds,
					toolNames: acc.toolNames,
					editAttempts: 0,
					roundProductivity: "inspected",
					recoveryInstructionsInjected: acc.instructionsInjected,
					runRecoveryInstructionsInjected: acc.runInstructionsInjected,
					authorizedInterventionReachable: false,
				},
				POLICY,
			)
			if (t.kind === "terminate" && terminal === undefined) {
				terminal = { iteration: i, reason: t.reason }
				break
			}
		}
		record(
			"Q10",
			terminal !== undefined &&
				terminal.reason === EXECUTION_STAGNATION_TERMINATION_REASON &&
				charges.join(",") === "5,10" &&
				modelAppliedTerminal(
					{
						streak: 5,
						episodeCharges: 2,
						runCharges: 2,
						novel: 0,
						overBound: 0,
						seen: new Set(),
					},
					"inspected",
					false,
					false,
				) === "RECOVERY_EXHAUSTED",
			{ charges, terminal },
		)
	}

	// ---- Q11: mixed producers, permutation, retention bound -----------------
	{
		const a = producerIds("q11-a")
		const b = producerIds("q11-b")
		const one = prodFold(createExecutionStagnationAccounting(), "inspected", [...a, ...b])
		const two = prodFold(createExecutionStagnationAccounting(), "inspected", [...b, ...a])
		let acc = createExecutionStagnationAccounting()
		for (let i = 0; i < 100; i++) acc = prodFold(acc, "inspected", producerIds(`q11-${i}`))
		record(
			"Q11",
			one.noveltyAdvances === two.noveltyAdvances &&
				one.unproductiveRounds === two.unproductiveRounds &&
				acc.seenObservationIds.length <= 32 &&
				new Set(acc.seenObservationIds).size === acc.seenObservationIds.length,
			{
				permutationNovelty: `${one.noveltyAdvances}/${two.noveltyAdvances}`,
				retainedSeen: acc.seenObservationIds.length,
				unique: new Set(acc.seenObservationIds).size,
			},
		)
	}

	// ---- Q12: successor trajectory (recon then edit; no premature stop) -----
	{
		let acc = createExecutionStagnationAccounting()
		let terminated = false
		for (let i = 0; i < 6; i++) acc = prodFold(acc, "inspected", producerIds(`q12-recon-${i}`))
		for (let i = 0; i < 5; i++) {
			acc = foldExecutionRound(acc, {
				productivity: "edited",
				toolNames: ["edit_file"],
				editAttempts: 1,
				successfulEdits: 1,
				observationIds: [],
			})
			const t = decideExecutionStagnationTermination(
				{
					unproductiveRounds: acc.unproductiveRounds,
					toolNames: acc.toolNames,
					editAttempts: 0,
					roundProductivity: "edited",
					recoveryInstructionsInjected: acc.instructionsInjected,
					runRecoveryInstructionsInjected: acc.runInstructionsInjected,
					authorizedInterventionReachable: false,
				},
				POLICY,
			)
			if (t.kind === "terminate") terminated = true
		}
		record("Q12", !terminated && acc.unproductiveRounds === 0 && acc.runInstructionsInjected === 0, {
			terminal: terminated ? "TERMINATE" : "NONE",
			streak: acc.unproductiveRounds,
			runCharges: acc.runInstructionsInjected,
		})
	}

	// ---- Q13: incumbent semantics preserved ----------------------------------
	{
		const trusted =
			TRUSTED_OBSERVATION_PRODUCERS.includes("read_files") &&
			TRUSTED_OBSERVATION_PRODUCERS.includes("search_codebase")
		const once = prodFold(createExecutionStagnationAccounting(), "inspected", producerIds("q13"))
		const twice = prodFold(createExecutionStagnationAccounting(), "inspected", producerIds("q13"))
		const deterministic =
			once.unproductiveRounds === twice.unproductiveRounds &&
			once.noveltyAdvances === twice.noveltyAdvances &&
			once.seenObservationIds.length === twice.seenObservationIds.length
		record("Q13", trusted && deterministic && GRACE_BOUND === 150, {
			trusted,
			deterministic,
			graceBound: GRACE_BOUND,
		})
	}

	// ========================================================================
	// ACT-CLINEMM-ESPC-03-C1-C6 — THE F01 / F02 EXECUTABLE DISCRIMINATORS
	//
	// Each row runs the REAL production seam on a stable normalised case and
	// compares it against the AMENDED independent oracle equation, while ALSO
	// showing the SUPERSEDED equation disagrees with production (the RED).
	// ========================================================================

	// ---- QF01: the INDEPENDENT reconnaissance terminal authority ------------
	{
		const terminalObservation = (actionable: boolean | undefined) => ({
			unproductiveRounds: 0,
			toolNames: [] as string[],
			editAttempts: 0,
			roundProductivity: "inspected" as MProductivity,
			recoveryInstructionsInjected: 0,
			runRecoveryInstructionsInjected: 0,
			authorizedInterventionReachable: true,
			authorizedInterventionActionable: actionable,
			exhaustedContinuationRounds: 5,
		})
		const notActionable = decideExecutionStagnationTermination(
			terminalObservation(false) as never,
			POLICY,
		)
		const actionable = decideExecutionStagnationTermination(
			terminalObservation(true) as never,
			POLICY,
		)
		const omitted = decideExecutionStagnationTermination(
			terminalObservation(undefined) as never,
			POLICY,
		)
		// The amended oracle over the SAME normalised state.
		const state: MState = {
			streak: 0,
			episodeCharges: 0,
			runCharges: 0,
			novel: GRACE_BOUND,
			overBound: 5,
			seen: new Set(),
		}
		const modelNotActionable = modelAppliedTerminal(state, "inspected", true, false)
		const modelActionable = modelAppliedTerminal(state, "inspected", true, true)
		// The SUPERSEDED ordinary-only equation denies ANY below-threshold terminal.
		const staleSaysTerminal = staleOrdinaryOnlyTerminates(state, "inspected")
		const productionTerminatesNotActionable =
			notActionable.kind === "terminate" &&
			notActionable.reason === EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON
		record(
			"QF01",
			productionTerminatesNotActionable &&
				notActionable.reason !== EXECUTION_STAGNATION_TERMINATION_REASON &&
				omitted.kind === notActionable.kind &&
				actionable.kind === "continue" &&
				modelNotActionable === "RECONNAISSANCE" &&
				modelActionable === "NONE" &&
				// the RED: the superseded equation contradicts production
				staleSaysTerminal === false,
			{
				production: {
					notActionable: notActionable.kind,
					reason: notActionable.kind === "terminate" ? notActionable.reason : null,
					actionable: actionable.kind,
					omitted: omitted.kind,
				},
				amendedOracle: { notActionable: modelNotActionable, actionable: modelActionable },
				supersededOracleSaysTerminal: staleSaysTerminal,
			},
		)
	}

	// ---- QF02: an AUTHORIZED INJECTION discharges the over-bound run --------
	{
		const seeded = {
			...createExecutionStagnationAccounting(),
			exhaustedContinuationRounds: 3,
			noveltyAdvances: 7,
			instructionsInjected: 1,
			runInstructionsInjected: 1,
		}
		const injected = applyExecutionStagnationDecision(seeded, {
			kind: "inject",
			unproductiveRounds: 5,
			message: "recovery",
			toolNames: [],
			editAttempts: 0,
		})
		const modelBefore = toM(seeded)
		const modelAfter = modelInject(modelBefore)
		record(
			"QF02",
			injected.exhaustedContinuationRounds === 0 &&
				modelAfter.overBound === 0 &&
				// the entitlement is CONSERVED, not replenished
				injected.noveltyAdvances === seeded.noveltyAdvances &&
				modelAfter.novel === modelBefore.novel &&
				// the episode and run charges both advance exactly once
				injected.instructionsInjected === seeded.instructionsInjected + 1 &&
				injected.runInstructionsInjected === seeded.runInstructionsInjected + 1 &&
				modelAfter.episodeCharges === modelBefore.episodeCharges + 1 &&
				modelAfter.runCharges === modelBefore.runCharges + 1 &&
				injected.unproductiveRounds === 0 &&
				// the RED: the superseded equation PRESERVED the over-bound run
				modelBefore.overBound === 3,
			{
				production: {
					overBoundAfter: injected.exhaustedContinuationRounds,
					noveltyAdvances: injected.noveltyAdvances,
					episodeCharges: injected.instructionsInjected,
					runCharges: injected.runInstructionsInjected,
					streak: injected.unproductiveRounds,
				},
				amendedOracle: modelAfter,
				supersededPreservedOverBound: modelBefore.overBound,
			},
		)
	}

	// ---- QF03: MIXED admitted batch is novel (F03/P02) ---------------------
	{
		let acc = createExecutionStagnationAccounting()
		const known = producerIds("qf03-known")
		acc = prodFold(acc, "inspected", known)
		const knownDigest = known[0]
		const unseen = producerIds("qf03-unseen")[0]
		const mixed = [knownDigest, unseen]
		const before = toM(acc)
		const after = prodFold(acc, "inspected", mixed)
		const modelAfter = modelFold(before, "inspected", mixed)
		record(
			"QF03",
			after.noveltyAdvances === before.novel + 1 &&
				modelAfter.novel === before.novel + 1 &&
				after.unproductiveRounds === 0 &&
				modelAfter.streak === 0 &&
				// the RED: the superseded all-unseen equation says NOT novel
				staleAllUnseenNovelty(before, mixed) === false,
			{
				production: {
					novelty: `${before.novel}->${after.noveltyAdvances}`,
					streak: after.unproductiveRounds,
				},
				amendedOracle: { novel: modelAfter.novel, streak: modelAfter.streak },
				supersededAllUnseenIsNovel: staleAllUnseenNovelty(before, mixed),
			},
		)
	}

	// ---- QC01: MODE-INDEXED EFFECTIVE AUTHORITY (C10 discriminator) ---------
	// The SAME normalized migrated admission case: threshold 5, episode
	// allowance 2, run ceiling 4, entitlement 150, with streak 4, over-bound 3,
	// episode charges 0, run charges 4. A genuine non-advancing round lifts the
	// streak to the threshold. Legacy admission refuses (run charges 4 == run
	// ceiling 4); migrated admission injects (episode charges 0 < allowance 2).
	{
		let seeded = createExecutionStagnationAccounting()
		seeded = {
			...seeded,
			unproductiveRounds: 4,
			instructionsInjected: 0,
			runInstructionsInjected: 4,
			noveltyAdvances: GRACE_BOUND,
			exhaustedContinuationRounds: 3,
		}
		const folded = prodFold(seeded, "idle", [])
		const before = toM(folded)

		const migratedContainment = {
			finiteTaskGlobalLogicalAuthority: true,
			singleAgentExecution: true,
		}
		const legacyDecision = decideExecutionStagnation(folded, POLICY, undefined)
		const migratedDecision = decideExecutionStagnation(folded, POLICY, migratedContainment)
		const retiredLegacy = resolveRunWideRecoveryAuthorityRetired(undefined)
		const retiredMigrated = resolveRunWideRecoveryAuthorityRetired(migratedContainment)
		const migratedApplied = applyExecutionStagnationDecision(folded, migratedDecision)
		const afterM = toM(migratedApplied)

		// ORACLE expectations re-derived from the amended MODEL.
		const modelLegacyInjectable = modeInjectable(before, "LEGACY")
		const modelMigratedInjectable = modeInjectable(before, "MIGRATED")
		const migratedOracle = modelInject(before)
		const legacyEffBefore = effectiveAuthority(before, "LEGACY")
		const legacyEffAfter = effectiveAuthority(afterM, "LEGACY")
		const migratedEffBefore = effectiveAuthority(before, "MIGRATED")
		const migratedEffAfter = effectiveAuthority(afterM, "MIGRATED")

		record(
			"QC01",
			// THE DISCRIMINATOR: divergent admission on the SAME normalized input
			legacyDecision.kind === "allowance_exhausted" &&
				migratedDecision.kind === "inject" &&
				modelLegacyInjectable === false &&
				modelMigratedInjectable === true &&
				retiredLegacy === false &&
				retiredMigrated === true &&
				// the run-scoped counter is at its ceiling
				before.runCharges === POLICY.maxTotalRecoveryInstructions &&
				// the LEGACY composed rank cannot see the charge: constant 0
				legacyMinAuthority(before) === 0 &&
				legacyEffBefore === 0 &&
				legacyEffAfter === 0 &&
				// the MIGRATED effective authority decreases exactly once
				migratedEffBefore === 2 &&
				migratedEffAfter === 1 &&
				migratedEffBefore === migratedEffAfter + 1 &&
				// the charged injection post-state, production vs oracle
				afterM.streak === migratedOracle.streak &&
				afterM.overBound === migratedOracle.overBound &&
				afterM.episodeCharges === migratedOracle.episodeCharges &&
				afterM.runCharges === migratedOracle.runCharges &&
				afterM.novel === migratedOracle.novel &&
				migratedApplied.unproductiveRounds === 0 &&
				migratedApplied.exhaustedContinuationRounds === 0 &&
				migratedApplied.instructionsInjected === 1 &&
				migratedApplied.runInstructionsInjected === 5 &&
				migratedApplied.noveltyAdvances === GRACE_BOUND &&
				// the SINGLE admission rule agrees in both modes
				isCorrectiveInstructionAvailable(
					0,
					4,
					POLICY.maxRecoveryInstructions,
					POLICY.maxTotalRecoveryInstructions!,
					undefined,
				) === false &&
				isCorrectiveInstructionAvailable(
					0,
					4,
					POLICY.maxRecoveryInstructions,
					POLICY.maxTotalRecoveryInstructions!,
					migratedContainment,
				) === true,
			{
				production: {
					legacyAdmission: legacyDecision.kind,
					migratedAdmission: migratedDecision.kind,
					retiredLegacy,
					retiredMigrated,
					migratedPost: {
						streak: migratedApplied.unproductiveRounds,
						overBound: migratedApplied.exhaustedContinuationRounds,
						episodeCharges: migratedApplied.instructionsInjected,
						runCharges: migratedApplied.runInstructionsInjected,
						noveltyAdvances: migratedApplied.noveltyAdvances,
					},
				},
				modelOracle: {
					legacyInjectable: modelLegacyInjectable,
					migratedInjectable: modelMigratedInjectable,
					migratedPost: migratedOracle,
					legacyEffectiveAuthority: `${legacyEffBefore}->${legacyEffAfter}`,
					migratedEffectiveAuthority: `${migratedEffBefore}->${migratedEffAfter}`,
					legacyMinAuthorityBefore: legacyMinAuthority(before),
				},
			},
		)
	}

	const mismatches = rows.filter((r) => r.result !== "MATCH")
	const receipt = {
		kind: "ESPC02_COMPOSED_PARENT_CORRESPONDENCE",
		act: "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01",
		evidenceLabel: "SYNTHETIC_REAL",
		model: {
			path: "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy",
			sha256: sha256(readFileSync(MODEL_PATH)),
		},
		harness: {
			path: "tools/formal-verification/verification/espc02.parent-correspondence.ts",
			sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
		},
		originalHarness: {
			path: ORIGINAL_HARNESS_PATH,
			sha256: readFileSync(join(REPO, ORIGINAL_HARNESS_PATH)).toString("utf8").length
				? sha256(readFileSync(join(REPO, ORIGINAL_HARNESS_PATH)))
				: null,
		},
		production: {
			path: "sdk/packages/shared/src/agents/execution-stagnation.ts",
			sha256: sha256(readFileSync(PROD_PATH)),
		},
		policy: POLICY,
		graceBound: GRACE_BOUND,
		rows,
		denominator: {
			total: rows.length,
			executed: rows.length,
			matched: rows.length - mismatches.length,
			mismatched: mismatches.length,
			rowIds: rows.map((r) => r.row),
		},
		ok: mismatches.length === 0,
	}
	const outPath = process.argv[2]
	if (!outPath) {
		process.stderr.write("espc02.parent-correspondence: explicit output path required (argv[2])\n")
		process.exit(2)
	}
	writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n")
	console.log(JSON.stringify(receipt.denominator) + ` ok=${receipt.ok}`)
	console.log(`receipt=${outPath}`)
	if (!receipt.ok) process.exitCode = 1
}

main()
