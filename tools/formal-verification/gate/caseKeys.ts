/**
 * ACT-CLINEMM-VTK-03-C2 (W1.4) — INDEPENDENTLY CONSTRUCTED FINITE CASE IDENTITIES.
 *
 * These key sets are derived from the FROZEN DOMAIN DEFINITIONS ONLY. They are
 * deliberately NOT read from either execution stream and NOT derived from the
 * harness or the production driver: a substitution that keeps the row count and
 * the output agreement identical in BOTH streams is detectable only because the
 * expected identities are constructed here, independently.
 *
 * The identities are the exact strings both streams already print for the input
 * half of a row, so the frozen domain — not an implementation — is the source of
 * truth:
 *
 *   Budget       2 * 6 * 6 * 7 = 504   (enabled, grace, recovery, credits)
 *   Classifier   2^5           =  32   (five Boolean facts)
 *   Decision     2 * 5 * 2 * 2 =  40   (enabled, classification, exhausted, grace)
 *   Composition  2^5 * 2*2*2   = 256   (classifier facts + decision facts)
 *
 * Dafny prints a `bool` as `false`/`true` and JavaScript's template
 * interpolation prints the same, so the identity strings agree by construction
 * and the comparison is over IDENTITIES, never over row counts.
 */

/** The frozen finite domains, exactly as the committed harnesses enumerate them. */
export const BUDGET_ENABLES: readonly boolean[] = [false, true]
export const BUDGET_GRACES: readonly number[] = [-2, -1, 0, 1, 2, 3]
export const BUDGET_RECOVERIES: readonly number[] = [-2, -1, 0, 1, 2, 3]
export const BUDGET_CREDITS: readonly number[] = [-2, -1, 0, 1, 2, 3, 4]

/** The closed classification algebra of `TWLProgressClassification`. */
export const CLASSIFICATIONS: readonly string[] = [
	"observation_recorded",
	"no_observation_recorded",
	"observation_unknown",
	"owned_wait",
	"external_blocker",
]

export const BOOLS: readonly boolean[] = [false, true]

/** Budget: the FLAT `enabled,grace,recovery,credits,budget` row's input half. */
export function budgetCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const enabled of BUDGET_ENABLES)
		for (const grace of BUDGET_GRACES)
			for (const recovery of BUDGET_RECOVERIES)
				for (const credit of BUDGET_CREDITS) keys.push(`${enabled},${grace},${recovery},${credit}`)
	return keys
}

/** Classifier: the `#CLASSIFY` row's input half (five Boolean facts). */
export function classifierCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const ownedWait of BOOLS)
		for (const externalBlocker of BOOLS)
			for (const coverageUnknown of BOOLS)
				for (const creditsFinite of BOOLS)
					for (const creditsPositive of BOOLS)
						keys.push(`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive}`)
	return keys
}

/** Decision: the `#DECISION` row's input half. */
export function decisionCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const policyEnabled of BOOLS)
		for (const classification of CLASSIFICATIONS)
			for (const budgetExhausted of BOOLS)
				for (const withinGrace of BOOLS)
					keys.push(`${policyEnabled},${classification},${budgetExhausted},${withinGrace}`)
	return keys
}

/** Composition: the `#COMPOSE` row's input half. */
export function compositionCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const ownedWait of BOOLS)
		for (const externalBlocker of BOOLS)
			for (const coverageUnknown of BOOLS)
				for (const creditsFinite of BOOLS)
					for (const creditsPositive of BOOLS)
						for (const policyEnabled of BOOLS)
							for (const budgetExhausted of BOOLS)
								for (const withinGrace of BOOLS)
									keys.push(
										`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive},${policyEnabled},${budgetExhausted},${withinGrace}`,
									)
	return keys
}

/**
 * ACT-CLINEMM-VTK-04 — the HOST EXECUTION-POLICY finite domain of
 * `evaluateEditAutoApproval`, constructed from the frozen domain definition ONLY.
 *
 *   editFiles          2   (Boolean auto-approval toggle)
 *   editFilesExternally 2  (Boolean external-workspace authority)
 *   classification     3   (inside | outside | unavailable)
 *                       = 12 admissible inputs
 *
 * This is NOT read from either execution stream: a substitution applied
 * identically to both streams keeps the row count and the output agreement
 * intact and is detectable only because these identities are built here,
 * independently, from the closed type declarations.
 *
 * The identity strings are exactly what both streams print for the input half
 * of a row (`<editFiles>,<editFilesExternally>,<classification>`): Dafny prints a
 * `bool` as `false`/`true` and JavaScript's template interpolation prints the
 * same, so the comparison is over IDENTITIES, never over row counts.
 */
export const EDIT_TARGET_CLASSIFICATIONS: readonly string[] = ["inside", "outside", "unavailable"]

export function editorAutoApprovalCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const editFiles of BOOLS)
		for (const editFilesExternally of BOOLS)
			for (const classification of EDIT_TARGET_CLASSIFICATIONS)
				keys.push(`${editFiles},${editFilesExternally},${classification}`)
	return keys
}

// ============================================================================
// ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01
// Q04 / Q05 INDEPENDENT EXPECTED IDENTITIES AND OUTPUTS.
//
// Derived ONLY from the FROZEN contract:
//   - vtk07 frozen postconditions (aggregate relation)
//   - vtk04 frozen postconditions (decision relation + exact reasons)
//   - the composition's own restricted algebra (Join = max on I < O < U)
// NEVER read from either execution stream and NEVER derived from a candidate.
// ============================================================================

export type Vtk07Class = "inside" | "outside" | "unavailable"

/** The 7 frozen representative Q04 sequences. */
export const VTK07_Q04_SEQUENCES: readonly (readonly Vtk07Class[])[] = [
	["inside"],
	["outside"],
	["unavailable"],
	["inside", "outside"],
	["inside", "unavailable"],
	["outside", "unavailable"],
	["inside", "outside", "unavailable"],
]

/** The 8 frozen Q05 populations: EMPTY + 3 single + 3 mixed + the triple. */
export const VTK07_Q05_POPULATIONS: readonly (readonly Vtk07Class[])[] = [
	[],
	["inside"],
	["outside"],
	["unavailable"],
	["inside", "outside"],
	["inside", "unavailable"],
	["outside", "unavailable"],
	["inside", "outside", "unavailable"],
]

function vtk07SeqKey(cs: readonly Vtk07Class[]): string {
	return cs.length === 0 ? "EMPTY" : cs.join(",")
}

/** Frozen aggregation relation (vtk07 contract). */
function vtk07Aggregate(cs: readonly Vtk07Class[]): Vtk07Class {
	if (cs.length === 0) return "unavailable"
	if (cs.includes("unavailable")) return "unavailable"
	if (cs.includes("outside")) return "outside"
	return "inside"
}

/** The composition algebra (C1 T05): join = max on I < O < U. */
function vtk07Join(a: Vtk07Class, b: Vtk07Class): Vtk07Class {
	if (a === "unavailable" || b === "unavailable") return "unavailable"
	if (a === "outside" || b === "outside") return "outside"
	return "inside"
}

/** The composition algebra (C1 T05): severity rank. */
function vtk07Rank(c: Vtk07Class): number {
	return c === "unavailable" ? 2 : c === "outside" ? 1 : 0
}

const VTK07_ASK_UNAVAILABLE = "editor: target classification unavailable (fail closed)"
const VTK07_ASK_TOGGLE_OFF = "editor: editFiles toggle is off"
const VTK07_ASK_OUTSIDE = "editor: target is outside the workspace and editFilesExternally is off"

/** Frozen composite decision relation (vtk04 over the vtk07 aggregate). */
function vtk07DecisionName(editFiles: boolean, editFilesExternally: boolean, cs: readonly Vtk07Class[]): string {
	const aggregate = vtk07Aggregate(cs)
	if (aggregate === "unavailable") return `ask:${VTK07_ASK_UNAVAILABLE}`
	if (!editFiles) return `ask:${VTK07_ASK_TOGGLE_OFF}`
	if (aggregate === "inside") return "allow"
	if (editFilesExternally) return "allow"
	return `ask:${VTK07_ASK_OUTSIDE}`
}

export interface Vtk07CompositionSection {
	readonly label: string
	readonly cases: number
	/** key -> INDEPENDENT expected output. */
	readonly expected: ReadonlyMap<string, string>
}

function vtk07Section(label: string, entries: ReadonlyArray<readonly [string, string]>): Vtk07CompositionSection {
	const map = new Map<string, string>()
	for (const [k, v] of entries) map.set(k, v)
	if (map.size !== entries.length) throw new Error(`duplicate expected key in frozen section ${label}`)
	return { label, cases: entries.length, expected: map }
}

/** Q04 metamorphic law + Q05 policy roster with INDEPENDENT expected outputs. */
export function vtk07CompositionCampaign(): readonly Vtk07CompositionSection[] {
	const sections: Vtk07CompositionSection[] = []

	// ---- Q04 concat (both nonempty): agg(a ++ b)
	const concatNonEmpty: Array<readonly [string, string]> = []
	for (const a of VTK07_Q04_SEQUENCES)
		for (const b of VTK07_Q04_SEQUENCES)
			concatNonEmpty.push([
				`CONCAT_NONEMPTY:${vtk07SeqKey(a)};${vtk07SeqKey(b)}`,
				vtk07Aggregate([...a, ...b]),
			])
	sections.push(vtk07Section("#Q04_CONCAT_NONEMPTY", concatNonEmpty))

	// ---- Q04 concat (empty left / empty right / both empty)
	const concatEmpty: Array<readonly [string, string]> = []
	for (const b of VTK07_Q04_SEQUENCES)
		concatEmpty.push([`CONCAT_EMPTY_LEFT:${vtk07SeqKey(b)}`, vtk07Aggregate(b)])
	for (const a of VTK07_Q04_SEQUENCES)
		concatEmpty.push([`CONCAT_EMPTY_RIGHT:${vtk07SeqKey(a)}`, vtk07Aggregate(a)])
	concatEmpty.push(["CONCAT_EMPTY_BOTH", vtk07Aggregate([])])
	sections.push(vtk07Section("#Q04_CONCAT_EMPTY", concatEmpty))

	// ---- Q04 permutation: reverse of every sequence of length >= 2
	const permutation: Array<readonly [string, string]> = []
	for (const s of VTK07_Q04_SEQUENCES.slice(3))
		permutation.push([`PERMUTATION:${vtk07SeqKey(s)}`, vtk07Aggregate([...s].reverse())])
	sections.push(vtk07Section("#Q04_PERMUTATION", permutation))

	// ---- Q04 insertion of an EXISTING class (first element, prepended)
	const insert: Array<readonly [string, string]> = []
	for (const s of VTK07_Q04_SEQUENCES) {
		const c = s[0]!
		insert.push([`INSERT_EXISTING:${vtk07SeqKey(s)};${c}`, vtk07Aggregate([c, ...s])])
	}
	sections.push(vtk07Section("#Q04_INSERT_EXISTING", insert))

	// ---- Q04 duplication / repeat
	const repeat: Array<readonly [string, string]> = []
	for (const s of VTK07_Q04_SEQUENCES)
		repeat.push([`REPEAT:${vtk07SeqKey(s)}`, vtk07Aggregate([...s, ...s])])
	sections.push(vtk07Section("#Q04_REPEAT", repeat))

	// ---- Q04 append to a NONEMPTY sequence
	const append: Array<readonly [string, string]> = []
	for (const s of VTK07_Q04_SEQUENCES)
		for (const c of ["inside", "outside", "unavailable"] as const)
			append.push([`APPEND_NONEMPTY:${vtk07SeqKey(s)};${c}`, vtk07Aggregate([...s, c])])
	sections.push(vtk07Section("#Q04_APPEND_NONEMPTY", append))

	// ---- Q04 greater replacement
	const replacements: ReadonlyArray<{
		base: readonly Vtk07Class[]
		index: number
		replacement: Vtk07Class
	}> = [
		{ base: ["inside"], index: 0, replacement: "outside" },
		{ base: ["inside"], index: 0, replacement: "unavailable" },
		{ base: ["outside"], index: 0, replacement: "unavailable" },
		{ base: ["inside", "outside"], index: 0, replacement: "outside" },
		{ base: ["inside", "outside"], index: 0, replacement: "unavailable" },
		{ base: ["inside", "outside", "unavailable"], index: 1, replacement: "unavailable" },
	]
	const replace: Array<readonly [string, string]> = []
	for (const rc of replacements) {
		// The frozen precondition: the replacement is STRICTLY GREATER in rank.
		if (!(vtk07Rank(rc.replacement) > vtk07Rank(rc.base[rc.index]!))) {
			throw new Error("frozen replace roster violates Rank(replacement) > Rank(base[index])")
		}
		const replaced = [...rc.base]
		replaced[rc.index] = rc.replacement
		replace.push([
			`REPLACE_GREATER:${vtk07SeqKey(rc.base)}@${rc.index}->${rc.replacement}`,
			vtk07Aggregate(replaced),
		])
	}
	sections.push(vtk07Section("#Q04_REPLACE_GREATER", replace))

	// ---- Q04 FALSE mathematical laws (negative examples, not production bugs).
	// The independent oracle evaluates the CLAIMS from the frozen relations; the
	// expected truth value is "false" for every row here, which witnesses that
	// the two UNRESTRICTED claims are false.
	const falseLaws: Array<readonly [string, string]> = []
	for (const s of [VTK07_Q04_SEQUENCES[0]!, VTK07_Q04_SEQUENCES[1]!, VTK07_Q04_SEQUENCES[3]!]) {
		const holds = vtk07Aggregate(s) === vtk07Join(vtk07Aggregate([]), vtk07Aggregate(s))
		falseLaws.push([`FALSE_EMPTY_IDENTITY:${vtk07SeqKey(s)}`, holds ? "true" : "false"])
	}
	for (const c of ["inside", "outside"] as const) {
		const holds = vtk07Rank(vtk07Aggregate([c])) >= vtk07Rank(vtk07Aggregate([]))
		falseLaws.push([`FALSE_EMPTY_MONOTONICITY:${c}`, holds ? "true" : "false"])
	}
	if (!falseLaws.every(([, v]) => v === "false")) {
		throw new Error("frozen FALSE-law roster no longer witnesses falsity")
	}
	sections.push(vtk07Section("#Q04_FALSE_LAWS", falseLaws))

	// ---- Q05 policy-tuple differential: 4 settings x 8 populations = 32 rows
	const policy: Array<readonly [string, string]> = []
	for (const editFiles of [false, true])
		for (const editFilesExternally of [false, true])
			for (const pop of VTK07_Q05_POPULATIONS)
				policy.push([
					`${editFiles},${editFilesExternally},${vtk07SeqKey(pop)}`,
					vtk07DecisionName(editFiles, editFilesExternally, pop),
				])
	sections.push(vtk07Section("#Q05_POLICY", policy))

	return sections
}

/** Total frozen Q04+Q05 executable-composition population. */
export function vtk07CompositionCampaignCases(): number {
	return vtk07CompositionCampaign().reduce((n, s) => n + s.cases, 0)
}


/**
 * ACT-CLINEMM-VTK-07 — the MULTI-TARGET AGGREGATION correspondence rosters,
 * constructed from the FROZEN ROSTER DEFINITION ONLY.
 *
 * The domain is the finite sequences over the three classification facts
 * {inside, outside, unavailable}. Three populations are frozen:
 *
 *   #PAIRS_TRIPLES  all sequences of length 2 and 3          = 9 + 27 = 36
 *   #EXHAUSTIVE     all sequences of length 0 through 8      = 9,841
 *   #LONG           deterministic long roster: 6 lengths x 9 patterns = 54
 *
 * The long roster enumerates one sequence per (length, pattern):
 *   0 homogeneous inside, 1 homogeneous outside, 2 homogeneous unavailable,
 *   3 mixed inside/outside alternation, 4 unavailable first,
 *   5 unavailable middle, 6 unavailable last, 7 repeated [inside, outside,
 *   unavailable] block, 8 fixed-seed permutation of the repeated block.
 *
 * These identities are NOT read from either execution stream and NOT derived
 * from the harness or the production driver: a substitution applied identically
 * to both streams keeps the row count and the output agreement intact and is
 * detectable only because the expected identities are built here, independently.
 */

export const VTK07_CLASSIFICATIONS: readonly string[] = ["inside", "outside", "unavailable"]

/** `EMPTY` is the canonical identity of the empty sequence; it is NOT `inside`. */
export function vtk07SeqKey(cs: readonly string[]): string {
	return cs.length === 0 ? "EMPTY" : cs.join(",")
}

function vtk07AllSeqs(length: number): string[] {
	const out: string[] = []
	const digits = new Array<number>(length).fill(0)
	const total = 3 ** length
	for (let idx = 0; idx < total; idx += 1) {
		let rest = idx
		for (let i = length - 1; i >= 0; i -= 1) {
			digits[i] = rest % 3
			rest = Math.floor(rest / 3)
		}
		out.push(vtk07SeqKey(digits.map((d) => VTK07_CLASSIFICATIONS[d]!)))
	}
	return out
}

export function vtk07PairsTriplesCaseKeys(): readonly string[] {
	return [...vtk07AllSeqs(2), ...vtk07AllSeqs(3)]
}

export function vtk07ExhaustiveCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (let n = 0; n <= 8; n += 1) keys.push(...vtk07AllSeqs(n))
	return keys
}

export const VTK07_LONG_LENGTHS: readonly number[] = [9, 16, 64, 256, 1024, 4096]
export const VTK07_LONG_KINDS = 9

export function vtk07LongCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const L of VTK07_LONG_LENGTHS) {
		for (let kind = 0; kind < VTK07_LONG_KINDS; kind += 1) keys.push(`L${L}-K${kind}`)
	}
	return keys
}

/**
 * ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — the CONTAINMENT-AUTHORITY finite
 * domain, constructed from the frozen domain definition ONLY.
 *
 *   pgid recording       2   (`recorded` at 4242 | `absent` = the `pgid_unset`
 *                             verdict, where no process identity is recordable)
 *   recovery evidence    3   (names no pgid (-1) | the recorded 4242 | a
 *                             different 4243)
 *   observation settled  2   (outstanding | settled)
 *                         = 12 admissible cases
 *
 * `-1` is the evidence's NAMED PGID as an int, exactly as
 * `EvidencePgid`/`EvidenceOf` in the committed model print it: two claims of the
 * same class (matching vs stale) must not share a case key.
 *
 * This is NOT read from either execution stream: substituting one case identity
 * identically in both streams keeps the row count and the output agreement
 * intact and is detectable only because these identities are built here,
 * independently, from the closed domain.
 */
export const VTK05_PGID_RECORDINGS: readonly string[] = ["recorded", "absent"]
/** The named PGIDs the recovery evidence can carry (`-1` = names none). */
export const VTK05_EVIDENCE_PGIDS: readonly number[] = [-1, 4242, 4243]

export function vtk05CorrespondenceCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const recording of VTK05_PGID_RECORDINGS)
		for (const evidencePgid of VTK05_EVIDENCE_PGIDS)
			for (const settle of BOOLS) keys.push(`${recording},${evidencePgid},${settle}`)
	return keys
}

/**
 * ACT-CLINEMM-VTK-06-C2 — the LOCAL RECEIPT CONSUMPTION finite domains,
 * constructed from the frozen domain definition ONLY.
 *
 * The pre-observation receipt gate enumerates, for each of the two assurance
 * requirements, every equality partition of the receipt identity facts and of
 * the authorized-definition facts, both capability facts, the outcome, the
 * resolved refusal reason, and source presence:
 *
 *   assuranceOk 2 x receiptCapable 2 x schemeOk 2 x producerOk 2 x taskOk 2
 *   x sessionOk 2 x workspaceOk 2 x checkOk 2 x digestOk 2 x checkCapable 2
 *   x outcomeOk 2 x refusalReason 2 x sourcePresent 2 x postSourcePresent 2
 *   = 2^14 = 16384 admissible cases
 *
 * The post-observation gate enumerates the live-observation facts:
 *
 *   sourceAvailable 2 x unsupportedIndexState 2 x unreadable 2
 *   x unsupportedPaths 2 x digestMatch 2 x currentHead 2 = 2^6 = 64 cases
 *
 * These are NOT read from either execution stream: substituting one case
 * identity identically in both streams keeps the row count and the output
 * agreement intact and is detectable only because these identities are built
 * here, independently, from the closed domain.
 */
export const VTK06_REFUSAL_REASONS: readonly string[] = ["outcome_not_pass", "oracle_not_authorized"]
export const VTK06_HEADS: readonly string[] = ["head-1", "head-2"]

export function vtk06ReceiptGateCaseKeys(): readonly string[] {
	const keys: string[] = []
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
												for (const refusal of VTK06_REFUSAL_REASONS)
													for (const sourcePresent of BOOLS)
														for (const postSourcePresent of BOOLS)
															keys.push(
																`${assuranceOk},${receiptCapable},${schemeOk},${producerOk},${taskOk},${sessionOk},${workspaceOk},${checkOk},${digestOk},${checkCapable},${outcomeOk},${refusal},${sourcePresent},${postSourcePresent}`,
															)
	return keys
}

export function vtk06ObservedSubjectCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const sourceAvailable of BOOLS)
		for (const unsupportedIndexStatePresent of BOOLS)
			for (const unreadableRelevantPathsPresent of BOOLS)
				for (const unsupportedRelevantPathsPresent of BOOLS)
					for (const digestOk of BOOLS)
						for (const head of VTK06_HEADS)
							keys.push(
								`${sourceAvailable},${unsupportedIndexStatePresent},${unreadableRelevantPathsPresent},${unsupportedRelevantPathsPresent},${digestOk},${head}`,
							)
	return keys
}


/**
 * ACT-CLINEMM-VTK-BWA-02-C2 — the STRUCTURED JOIN finite decision domain,
 * constructed from the frozen domain definition ONLY.
 *
 *   mode          2  (yield | join)
 *   notify        2  (explicit detached invocation flag)
 *   startRunning  2  (start.state === "running" at the join seam)
 *   awaitOutcome  4  (ok | unknown_job | await_interrupted | await_bound_exceeded)
 *                  = 32 admissible cases
 */
export const BWA02_MODES: readonly string[] = ["yield", "join"]
export const BWA02_AWAIT_OUTCOMES: readonly string[] = [
	"ok",
	"unknown_job",
	"await_interrupted",
	"await_bound_exceeded",
]

export function bwa02CorrespondenceCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const mode of BWA02_MODES)
		for (const notify of BOOLS)
			for (const startRunning of BOOLS)
				for (const awaitOutcome of BWA02_AWAIT_OUTCOMES) keys.push(`${mode},${notify},${startRunning},${awaitOutcome}`)
	return keys
}
