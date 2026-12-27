// ACT-CLINEMM-RCT-01-C1-C1-C1-C1-R05A-FINAL-EXECUTABLE-QUALIFICATION-01
// W1b — PAIRED PRODUCTION SEMANTIC MUTANTS.
//
// Each variant applies ONE semantic fault to an ISOLATED SCRATCH COPY of the
// exact committed production blob
//   apps/vscode/src/sdk/task-work-ledger/evolution-timeline.ts
// (the live checkout file is NEVER modified), imports the scratch copy as the
// ACTUAL receiving module, and evaluates the CONTRACT INVARIANTS over a swept
// byte-budget domain. The oracle is the contract predicate, never a production
// output constant: a variant is KILLED when ANY budget yields an outcome that
// violates the invariant the fault is supposed to break.
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const PRODUCTION = fileURLToPath(
	new URL("../../../apps/vscode/src/sdk/task-work-ledger/evolution-timeline.ts", import.meta.url),
)
const SOURCE = readFileSync(PRODUCTION, "utf8")
const SOURCE_SHA = createHash("sha256").update(SOURCE, "utf8").digest("hex")

const ORIGIN_TOKENS = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
] as const
const PRIORITY_TOKENS = ["priority_retention_applied", "priority_anchors_not_retained"] as const
const REFUSAL_CLASSES = new Set([
	"refused",
	"commit_unresolved",
	"reconciliation_not_applied",
	"reconciliation_unresolved",
	"not_persisted",
])
const TERMINAL_FAMILIES = new Set(["evaluate_completion", "cancel"])

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = any

interface Proj {
	readonly available: boolean
	readonly events: ReadonlyArray<{ ordinal: number; eventClass: string; family: string }>
	readonly retained: number
	readonly emittedEvents: number
	readonly omittedForExport: number
	readonly reasons: readonly string[]
	readonly originTokens: readonly string[]
	readonly priorityTokens: readonly string[]
	readonly emittedHistory: string
	readonly taskHistory: string
}

function project(result: Mod): Proj {
	if (result?.available !== true) {
		return {
			available: false,
			events: [],
			retained: 0,
			emittedEvents: 0,
			omittedForExport: 0,
			reasons: [],
			originTokens: [],
			priorityTokens: [],
			emittedHistory: "",
			taskHistory: "",
		}
	}
	const reasons: readonly string[] = result.coverage.reasons
	return {
		available: true,
		events: result.events,
		retained: result.counts.retained,
		emittedEvents: result.counts.emittedEvents,
		omittedForExport: result.counts.omittedForExport,
		reasons,
		originTokens: ORIGIN_TOKENS.filter((t) => reasons.includes(t)),
		priorityTokens: PRIORITY_TOKENS.filter((t) => reasons.includes(t)),
		emittedHistory: result.coverage.emittedHistory,
		taskHistory: result.coverage.taskHistory,
	}
}

function recorder(mod: Mod, budget = 128 * 1024) {
	return mod.createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: budget })
}
function committed(r: Mod, tr: string, before: number, after: number, family: string, refs?: string[]) {
	r.recordCommitted({
		reconciled: false,
		transitionId: tr,
		beforeRevision: before,
		afterRevision: after,
		family,
		...(refs ? { affectedRefs: refs } : {}),
	})
}

interface Variant {
	readonly id: string
	readonly fault: string
	readonly edits: ReadonlyArray<readonly [string, string]>
	readonly invariant: string
	readonly check: (mod: Mod, cap: number) => string | null
}

const CAPS: readonly number[] = (() => {
	const caps: number[] = []
	for (let c = 0; c <= 2600; c += 1) caps.push(c)
	return caps
})()

const ORIGIN_PREFIX = ["origin_known_original", "origin_earliest_retained"]

const variants: Variant[] = [
	{
		id: "M-A1",
		fault: "initialize / restore_snapshot becomes a substantive decomposition family",
		edits: [
			[
				'const SUBSTANTIVE_DECOMPOSITION_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([\n\t"propose_breakdown",',
				'const SUBSTANTIVE_DECOMPOSITION_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([\n\t"initialize",\n\t"restore_snapshot",\n\t"propose_breakdown",',
			],
		],
		invariant: "a committed chain with NO substantive decomposition never claims known/earliest original",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "a1", 0, 1, "initialize")
			committed(r, "a2", 1, 2, "record_round")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.originTokens.some((t) => ORIGIN_PREFIX.includes(t)))
				return `cap=${cap} origin=${out.originTokens.join("|")} for an initialize/record_round-only chain`
			return null
		},
	},
	{
		id: "M-A2a",
		fault: "origin accepted from observedStart==0, ignoring a non-contiguous prefix",
		edits: [
			[
				"\t\tlet prefixThroughOriginal = false\n\t\tif (firstSubstantiveIndex >= 0 && evicted === 0 && !restoredBaseline && !conflict && !observerFailed) {",
				"\t\tlet prefixThroughOriginal = firstSubstantiveIndex >= 0 && committed.length > 0 && committed[0]!.beforeRevision === 0\n\t\tif (false) {",
			],
		],
		invariant: "a non-contiguous prefix never certifies origin_known_original (R1)",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "g1", 0, 1, "initialize")
			committed(r, "g2", 2, 3, "decompose_item")
			const w = r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.originTokens.includes("origin_known_original"))
				return `cap=${cap} origin=origin_known_original across a 1->2 revision gap`
			return null
		},
	},
	{
		id: "M-A2b",
		fault: "a later-only emission is promoted to origin_known_original",
		edits: [
			[
				'\t\tcase "origin_known_original":\n\t\t\toriginToken = originalKept ? "origin_known_original" : "origin_omitted_for_export"',
				'\t\tcase "origin_known_original":\n\t\t\toriginToken = "origin_known_original"',
			],
		],
		invariant: "when the SPECIFIC original decomposition is omitted, known_original is never claimed (R3)",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "r3a", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "r3b", 1, 2, "decompose_item")
			committed(r, "r3c", 2, 3, "record_round")
			const w = r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			const originalKept = out.events.some((e) => e.ordinal === 1)
			if (!originalKept && out.originTokens.includes("origin_known_original"))
				return `cap=${cap} origin=origin_known_original while original ordinal 1 is omitted (emitted=${out.events.map((e) => e.ordinal).join(",") || "none"})`
			return null
		},
	},
	{
		id: "M-A3",
		fault: "refusal/recovery anchor class collapsed into the committed-terminal class",
		edits: [
			[
				"\t// 2. Latest refusal / unresolved / recovery-class observation.\n\tlet latestRefusal = -1",
				"\tlet latestTerminalPeek = -1\n\tfor (let i = events.length - 1; i >= 0; i -= 1) {\n\t\tif (isAuthoritativeTerminalTransition(events[i]!)) {\n\t\t\tlatestTerminalPeek = i\n\t\t\tbreak\n\t\t}\n\t}\n\t// 2. Latest refusal / unresolved / recovery-class observation.\n\tlet latestRefusal = -1",
			],
			[
				'\ttake(latestRefusal, "latest_refusal_recovery")',
				'\tif (latestRefusal > latestTerminalPeek) take(latestRefusal, "latest_refusal_recovery")',
			],
		],
		invariant: "a distinct refusal/recovery anchor class is never dropped in favour of the terminal class",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "c0", 0, 1, "record_round")
			r.recordNonCommitted({ eventClass: "refused", family: "other", beforeRevision: 1, afterRevision: 1 })
			committed(r, "c2", 1, 2, "evaluate_completion")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.events.length === 1 && out.omittedForExport > 0) {
				const only = out.events[0]!
				if (!REFUSAL_CLASSES.has(only.eventClass))
					return `cap=${cap} the single retained event is ${only.eventClass}/${only.family}: the higher-priority refusal/recovery anchor was dropped`
			}
			return null
		},
	},
	{
		id: "M-A4",
		fault: "terminal-intent family alone admits a non-advancing/noncommitted attempt",
		edits: [
			[
				"\treturn (\n\t\tisCommittedClass(e.eventClass) &&\n\t\tTERMINAL_INTENT_FAMILIES.has(e.family) &&\n\t\te.beforeRevision !== null &&\n\t\te.afterRevision !== null &&\n\t\te.afterRevision === e.beforeRevision + 1\n\t)",
				"\treturn TERMINAL_INTENT_FAMILIES.has(e.family)",
			],
		],
		invariant: "a non-advancing terminal-family attempt carries no terminal authority",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "t1", 1, 1, "evaluate_completion")
			committed(r, "t2", 1, 2, "record_round")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.events.length === 1 && out.events[0]!.ordinal === 1 && TERMINAL_FAMILIES.has(out.events[0]!.family))
				return `cap=${cap} the non-advancing evaluate_completion (ordinal 1) was preferred over the later ordinary event`
			return null
		},
	},
	{
		id: "M-A5",
		fault: "the feasible walk stops at the first infeasible anchor",
		edits: [
			[
				"\tfor (const idx of priority) {\n\t\tconst tentative = [...chosen, idx]\n\t\tif (exactUtf8ByteLength(candidateFor(tentative)) <= budget) chosen.push(idx)\n\t}",
				"\tfor (const idx of priority) {\n\t\tconst tentative = [...chosen, idx]\n\t\tif (exactUtf8ByteLength(candidateFor(tentative)) <= budget) chosen.push(idx)\n\t\telse break\n\t}",
			],
		],
		invariant: "an infeasible anchor never suppresses affordable lower-priority evidence",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "m1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "m2", 1, 2, "record_round")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			// The smallest truthful single-event envelope for the ordinary event is far
			// below any cap that admits the anchor; a prefix-stop walk emits nothing at
			// every cap between the minimum envelope and the anchor envelope.
			if (out.events.length === 0 && out.omittedForExport > 0 && cap >= 900)
				return `cap=${cap} emitted NO event although the small ordinary-event envelope fits`
			return null
		},
	},
	{
		id: "M-A6a",
		fault: "required origin metadata excluded from the emitted candidate (metadata-free fallback)",
		edits: [["\treasons.push(originToken)\n\treturn { ...candidate, coverage:", "\treturn { ...candidate, coverage:"]],
		invariant: "every emitted window carries exactly ONE required origin status token",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "mc1", 0, 1, "propose_breakdown")
			committed(r, "mc2", 1, 2, "record_round")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.originTokens.length !== 1)
				return `cap=${cap} origin tokens=${out.originTokens.join("|") || "NONE"}`
			return null
		},
	},
	{
		id: "M-A6b",
		fault: "stale prior priority-outcome metadata carried across a rebudget",
		edits: [
			[
				'\t\tif (r === "priority_retention_applied" || r === "priority_anchors_not_retained") continue\n',
				"",
			],
		],
		invariant: "at most ONE current priority-outcome token; exactly one when anything is omitted (R4)",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "p1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "p2", 1, 2, "decompose_item")
			committed(r, "p3", 2, 3, "record_round")
			const base = r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
			const first = mod.applyEvolutionTimelineBudget(base, 1500)
			const out = project(mod.applyEvolutionTimelineBudget(first, cap))
			if (!out.available) return null
			if (out.priorityTokens.length > 1)
				return `cap=${cap} priority tokens=${out.priorityTokens.join("|")}`
			if (out.omittedForExport > 0 && out.priorityTokens.length !== 1)
				return `cap=${cap} omitted=${out.omittedForExport} priority tokens=${out.priorityTokens.join("|") || "NONE"}`
			return null
		},
	},
	{
		id: "M-A7a",
		fault: "emitted count corrupted relative to the emitted events",
		edits: [
			[
				"\t\t\temittedEvents: events.length,\n\t\t\tomittedForExport: omitted,",
				"\t\t\temittedEvents: events.length + 1,\n\t\t\tomittedForExport: omitted,",
			],
		],
		invariant: "conservation: retained = emittedEvents + omittedForExport with emittedEvents = |events|",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "cc1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "cc2", 1, 2, "record_round")
			const w = r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.emittedEvents !== out.events.length)
				return `cap=${cap} emittedEvents=${out.emittedEvents} events=${out.events.length}`
			if (out.retained !== out.emittedEvents + out.omittedForExport)
				return `cap=${cap} retained=${out.retained} emitted=${out.emittedEvents} omitted=${out.omittedForExport}`
			return null
		},
	},
	{
		id: "M-A7b",
		fault: "a partial/truncated emission is presented as complete history",
		edits: [
			[
				'\tconst downgrade = (h: TwlEvolutionTaskHistory): TwlEvolutionTaskHistory => (truncated && h === "complete" ? "partial" : h)',
				"\tconst downgrade = (h: TwlEvolutionTaskHistory): TwlEvolutionTaskHistory => h",
			],
		],
		invariant: "a truncated emitted record never presents complete emitted/task history",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "tc1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "tc2", 1, 2, "record_round")
			committed(r, "tc3", 2, 3, "record_round")
			const w = r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
			const out = project(mod.applyEvolutionTimelineBudget(w, cap))
			if (!out.available) return null
			if (out.omittedForExport > 0 && out.reasons.includes("emitted_history_truncated")) {
				if (out.emittedHistory === "complete" || out.taskHistory === "complete")
					return `cap=${cap} omitted=${out.omittedForExport} emittedHistory=${out.emittedHistory} taskHistory=${out.taskHistory}`
			}
			return null
		},
	},
	{
		id: "M-A8",
		fault: "rebudget drops the previously-charged omission (restoration accounting)",
		edits: [["\tconst alreadyOmitted = Math.max(0, preExportRetained - total)", "\tconst alreadyOmitted = 0"]],
		invariant: "a rebudget never reduces cumulative omission and never restores a dropped event",
		check: (mod, cap) => {
			const r = recorder(mod)
			committed(r, "q1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
			committed(r, "q2", 1, 2, "decompose_item")
			committed(r, "q3", 2, 3, "record_round")
			const base = r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
			const first = mod.applyEvolutionTimelineBudget(base, 1500)
			if (first.available !== true) return null
			const priorOmitted = first.counts.omittedForExport
			const out = project(mod.applyEvolutionTimelineBudget(first, cap))
			if (!out.available) return null
			if (out.omittedForExport < priorOmitted)
				return `cap=${cap} cumulative omission fell ${priorOmitted} -> ${out.omittedForExport} (restoration)`
			if (out.retained !== out.emittedEvents + out.omittedForExport)
				return `cap=${cap} rebudget conservation broken: retained=${out.retained} emitted=${out.emittedEvents} omitted=${out.omittedForExport}`
			return null
		},
	},
]

const scratch = mkdtempSync(join(tmpdir(), "rct01-r05a-prod-mut-"))
let killed = 0
try {
	for (const variant of variants) {
		let mutated = SOURCE
		let applied = true
		for (const [from, to] of variant.edits) {
			if (!mutated.includes(from)) applied = false
			mutated = mutated.replace(from, to)
		}
		if (!applied || mutated === SOURCE) {
			console.log(`R05A_PROD_MUT|${variant.id}|fault=${variant.fault}|status=SITE_MISSING|killed=NO`)
			continue
		}
		const dir = join(scratch, variant.id)
		const file = join(dir, "evolution-timeline.ts")
		mkdirSync(dir, { recursive: true })
		writeFileSync(file, mutated, "utf8")
		const mutantSha = createHash("sha256").update(mutated, "utf8").digest("hex")
		const mod: Mod = await import(pathToFileURL(file).href)
		let violation: string | null = null
		for (const cap of CAPS) {
			const result = variant.check(mod, cap)
			if (result !== null) {
				violation = result
				break
			}
		}
		if (violation === null) {
			console.log(
				`R05A_PROD_MUT|${variant.id}|fault=${variant.fault}|mutantSha256=${mutantSha}|killed=NO|invariant=${variant.invariant}`,
			)
		} else {
			killed += 1
			console.log(
				`R05A_PROD_MUT|${variant.id}|fault=${variant.fault}|mutantSha256=${mutantSha}|killed=YES|invariant=${variant.invariant}|violation=${violation}`,
			)
		}
	}
} finally {
	rmSync(scratch, { recursive: true, force: true })
}

const after = createHash("sha256").update(readFileSync(PRODUCTION, "utf8"), "utf8").digest("hex")
console.log(
	`R05A_PROD_MUT|summary|productionSha256Before=${SOURCE_SHA}|productionSha256After=${after}|variants=${variants.length}|kills=${killed}`,
)
if (after !== SOURCE_SHA) {
	console.log("R05A_PROD_MUT|restore|status=MISMATCH")
	process.exit(1)
}
process.exit(killed === variants.length ? 0 : 1)
