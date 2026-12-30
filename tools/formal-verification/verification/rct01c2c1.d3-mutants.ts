// ACT-CLINEMM-RCT-01-C2-C1-C5 — W3 D3-SPECIFIC PAIRED SEMANTIC MUTANTS.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Only the TWO D3 fault pairs run
// here — no other extraction mutant family is requalified by this ACT.
//
//   D3-M1  "decision despite correct subset"
//     model      : RebudgetNext STOPS at the first infeasible priority candidate
//                  (scratch copy of the actual model; real mutant function).
//                  Killed at the NAMED feasible-continuation witness.
//     executable : ACTUAL TypeScript selector SOURCE mutant on a scratch copy —
//                  `else break` instead of continuing on an infeasible candidate.
//                  Killed through the exact D3-FIRST compiled-decision compare.
//
//   D3-M2  "restoration"
//     model      : existing RebudgetNext fault — walk the UNFILTERED original
//                  priority instead of the previous emission. Killed at the
//                  NAMED non-restoration obligation.
//     executable : RECEIVING-INPUT mutation (NOT a production-source mutation,
//                  and NOT counted as a production-source kill): the ORIGINAL
//                  window is fed to the real production rebudget call under the
//                  relaxed cap, and the restored ordinal(s) are ACTUALLY observed.
//
// TIGHTENED VERDICT LOGIC: a nonzero exit alone is INVALID. A model mutant is
// KILLED only when a real `dafny verify` run reports the mapped NAMED
// obligation; an executable mutant is KILLED only when the selected witness
// fails for its mapped SEMANTIC reason (never an import error, never zero tests).
//
// Usage: bun rct01c2c1.d3-mutants.ts [--receipt <out.json>]
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	type TwlEvolutionTimelineWindow,
} from "../../../apps/vscode/src/sdk/task-work-ledger/evolution-timeline"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")
const MODEL = join(HERE, "rct01c2c1.affected-references.dfy")
const CONTRACT = join(HERE, "tdp02c1.evolution-timeline-contract.dfy")
const WITNESS = join(HERE, "rct01c2c1.d3-decision-witness.dfy")
const PRODUCTION = join(REPO, "apps", "vscode", "src", "sdk", "task-work-ledger", "evolution-timeline.ts")
const SCRATCH = join(REPO, ".factory", "tmp", "rct01c2c1-d3")
const DAFNY =
	process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}
function asWindow(r: ReturnType<typeof applyEvolutionTimelineBudget>): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error("expected an available window")
	return r
}
function d3BaseWindow(): TwlEvolutionTimelineWindow {
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "wbd",
		beforeRevision: 0,
		afterRevision: 1,
		family: "propose_breakdown",
		affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
	})
	rec.recordCommitted({ reconciled: false, transitionId: "wdec", beforeRevision: 1, afterRevision: 2, family: "decompose_item" })
	rec.recordCommitted({ reconciled: false, transitionId: "wrr", beforeRevision: 2, afterRevision: 3, family: "record_round" })
	return asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
}
const D3_FIRST_CAP = 1200 // frozen separating cap (D3-FIRST)
const D3_RELAXED_CAP = 1500 // frozen relaxed cap (D3-RELAXED)
const D3_FIRST_EXPECTED = "2"
const D3_RELAXED_EXPECTED = "2"

interface MutantResult {
	readonly id: string
	readonly pair: "D3-M1" | "D3-M2"
	readonly kind: "model" | "ts-source" | "receiving-input"
	readonly intent: string
	readonly mutationSite: string
	readonly preimageSha256: string
	readonly mutantSha256: string
	readonly mappedObligation: string
	readonly targetWitness: string
	readonly command: string
	readonly exitStatus: number | null
	readonly diagnostics: string
	readonly valid: boolean
	readonly killed: boolean
	readonly detail: string
}
function runDafnyVerify(file: string): { status: number | null; text: string; errorCount: number; ran: boolean } {
	const run = spawnSync(DAFNY, ["verify", "--verification-time-limit", "180", file], { encoding: "utf8" })
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) error/.exec(text)
	return {
		status: run.status,
		text,
		errorCount: m ? Number(m[2]) : -1,
		ran: m !== null && !/parse errors detected/.test(text),
	}
}

// ------------------------------------------------------------- model mutations
interface ModelMutation {
	readonly id: string
	readonly pair: "D3-M1" | "D3-M2"
	readonly intent: string
	readonly find: string
	readonly replace: string
	readonly mutationSite: string
	readonly mappedObligation: string
	readonly targetWitness: string
	readonly marker: string
}
const MODEL_MUTANTS: readonly ModelMutation[] = [
	{
		id: "D3-M1-model-prefix-stop",
		pair: "D3-M1",
		intent: "stop the rebudget walk at the FIRST infeasible priority candidate instead of skipping and continuing",
		find: "  function RebudgetNext(\n    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>\n  ): seq<nat> {\n    R05A.RebudgetSelection(admissible, priority, prevEmitted)\n  }",
		replace:
			"  function RebudgetNext(\n    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>\n  ): seq<nat> {\n    R05A.MutantPrefixStopByAdmissible(admissible, R05A.FilterIn(priority, prevEmitted), [])\n  }",
		mutationSite: "rct01c2c1.affected-references.dfy :: function RebudgetNext body",
		mappedObligation:
			"rct01c2c1.d3-decision-witness.dfy :: lemma D3FeasibleContinuationWitness (named feasible-continuation witness)",
		targetWitness: "D3FeasibleContinuationWitness",
		marker: "ensures RebudgetNext(AdmitNoFirst, [1, 2], [1, 2]) == [2]",
	},
	{
		id: "D3-M2-model-rebudget-unfiltered",
		pair: "D3-M2",
		intent: "walk the UNFILTERED original priority instead of restricting to the previous emission",
		find: "    R05A.RebudgetSelection(admissible, priority, prevEmitted)\n  }",
		replace: "    R05A.WalkByAdmissible(admissible, priority, [])\n  }",
		mutationSite: "rct01c2c1.affected-references.dfy :: function RebudgetNext body",
		mappedObligation:
			"rct01c2c1.d3-decision-witness.dfy :: lemma D3NoRestorationAfterOmission (named non-restoration obligation)",
		targetWitness: "D3NoRestorationAfterOmission",
		marker: "ensures RebudgetNext(AdmitAll, [1, 2, 3], [1, 2]) == [1, 2]",
	},
]
function killModelMutant(m: ModelMutation, modelText: string, contractText: string, witnessText: string): MutantResult {
	const dir = join(SCRATCH, m.id)
	mkdirSync(dir, { recursive: true })
	const count = modelText.split(m.find).length - 1
	if (count !== 1) {
		return {
			id: m.id,
			pair: m.pair,
			kind: "model",
			intent: m.intent,
			mutationSite: m.mutationSite,
			preimageSha256: sha256(modelText),
			mutantSha256: "-",
			mappedObligation: m.mappedObligation,
			targetWitness: m.targetWitness,
			command: "-",
			exitStatus: null,
			diagnostics: "",
			valid: false,
			killed: false,
			detail: `mutation site count=${count} (must be 1)`,
		}
	}
	const mutant = modelText.replace(m.find, m.replace)
	writeFileSync(join(dir, "rct01c2c1.affected-references.dfy"), mutant)
	writeFileSync(join(dir, "tdp02c1.evolution-timeline-contract.dfy"), contractText)
	const witnessFile = join(dir, "rct01c2c1.d3-decision-witness.dfy")
	writeFileSync(witnessFile, witnessText)
	const res = runDafnyVerify(witnessFile)
	// Tightened verdict logic: INVALID unless a REAL verification run rejected
	// the mapped NAMED obligation.
	const mappedRejected = res.text.includes(m.marker)
	const valid = res.ran && res.errorCount > 0 && mappedRejected
	return {
		id: m.id,
		pair: m.pair,
		kind: "model",
		intent: m.intent,
		mutationSite: m.mutationSite,
		preimageSha256: sha256(modelText),
		mutantSha256: sha256(mutant),
		mappedObligation: m.mappedObligation,
		targetWitness: m.targetWitness,
		command: `${DAFNY} verify --verification-time-limit 180 ${witnessFile}`,
		exitStatus: res.status,
		diagnostics: res.text.trim().split("\n").slice(0, 12).join(" | "),
		valid,
		killed: valid,
		detail: valid
			? `rejected at ${m.targetWitness}: errorCount=${res.errorCount}, mapped postcondition present`
			: `INVALID: ran=${res.ran} errorCount=${res.errorCount} mappedPresent=${mappedRejected}`,
	}
}

// ------------------------------------------------- executable TS source mutant
interface ProductionModule {
	readonly applyEvolutionTimelineBudget: (
		window: TwlEvolutionTimelineWindow,
		byteBudget: number,
	) => ReturnType<typeof applyEvolutionTimelineBudget>
}
function decisionOf(r: ReturnType<typeof applyEvolutionTimelineBudget>): string {
	if (r.available !== true) return "UNAVAILABLE"
	return r.events.length === 0 ? "-" : r.events.map((e) => e.ordinal).join(",")
}
function omittedOf(r: ReturnType<typeof applyEvolutionTimelineBudget>): number {
	return r.available === true ? r.counts.omittedForExport : -1
}
/** M1 executable: REAL TS semantic SOURCE mutation on a SCRATCH COPY. */
function killTsSourceMutant(prodText: string, base: TwlEvolutionTimelineWindow): Promise<MutantResult> {
	const anchor = "if (exactUtf8ByteLength(candidateFor(tentative)) <= budget) chosen.push(idx)"
	const lines = prodText.split("\n")
	const hits: number[] = []
	for (let i = 0; i < lines.length; i += 1) if (lines[i]!.trim() === anchor) hits.push(i)
	const mutationSite = "evolution-timeline.ts :: applyEvolutionTimelineBudget feasibility walk (break instead of continue)"
	if (hits.length !== 1) {
		return Promise.resolve({
			id: "D3-M1-ts-source-break-on-infeasible",
			pair: "D3-M1" as const,
			kind: "ts-source" as const,
			intent: "break out of the priority walk at the FIRST infeasible candidate instead of continuing to affordable lower-priority evidence",
			mutationSite,
			preimageSha256: sha256(prodText),
			mutantSha256: "-",
			mappedObligation: "D3-FIRST exact compiled-decision comparison (frozen expected emitted=2)",
			targetWitness: "D3-FIRST",
			command: "-",
			exitStatus: null,
			diagnostics: "",
			valid: false,
			killed: false,
			detail: `anchor count=${hits.length} (must be 1)`,
		})
	}
	const indent = (lines[hits[0]!]!.match(/^\t*/) ?? [""])[0]!
	const out = lines.slice()
	out.splice(hits[0]! + 1, 0, `${indent}else break`)
	const mutantText = out.join("\n")
	const dir = join(SCRATCH, "D3-M1-ts-source-break-on-infeasible")
	mkdirSync(dir, { recursive: true })
	const file = join(dir, "evolution-timeline.mutant.ts")
	writeFileSync(file, mutantText)
	return import(`${pathToFileURL(file).href}?v=${Date.now()}`).then((mod: ProductionModule) => {
		const observed = decisionOf(mod.applyEvolutionTimelineBudget(base, D3_FIRST_CAP))
		// KILLED only for the mapped SEMANTIC reason: the selected D3-FIRST
		// witness decision diverges from the frozen compiled-model decision.
		const killed = observed !== D3_FIRST_EXPECTED
		const observedOrdinals = observed === "-" || observed === "UNAVAILABLE" ? [] : observed.split(",").map((s) => Number(s))
		const relation = incumbentRelationFieldsLocally(base.events.map((e) => e.ordinal), observedOrdinals)
		return {
			id: "D3-M1-ts-source-break-on-infeasible",
			pair: "D3-M1" as const,
			kind: "ts-source" as const,
			intent: "break out of the priority walk at the FIRST infeasible candidate instead of continuing to affordable lower-priority evidence",
			mutationSite,
			preimageSha256: sha256(prodText),
			mutantSha256: sha256(mutantText),
			mappedObligation: "D3-FIRST exact compiled-decision comparison (frozen expected emitted=2)",
			targetWitness: "D3-FIRST",
			command: `applyEvolutionTimelineBudget(<W0>, ${D3_FIRST_CAP}) on the scratch mutant module`,
			exitStatus: 0,
			diagnostics: `observed emitted=${observed} (expected ${D3_FIRST_EXPECTED}); subset-compatible=${relation}`,
			valid: killed,
			killed,
			detail: killed
				? `decided [${observed}] instead of [${D3_FIRST_EXPECTED}] — wrong but subset-compatible result`
				: "witness unchanged (NOT killed)",
		}
	})
}
function incumbentRelationFieldsLocally(universe: readonly number[], next: readonly number[]): string {
	const U = new Set(universe)
	const P = new Set(universe)
	const N = new Set(next)
	const subset = next.every((x) => P.has(x))
	const notRestored = universe.every((x) => P.has(x) || !N.has(x))
	const omittedOf = (emitted: Set<number>): number => [...U].filter((x) => !emitted.has(x)).length
	const countNonIncreasing = N.size <= P.size
	const omittedNonDecreasing = omittedOf(P) <= omittedOf(N)
	const conservation = N.size + omittedOf(N) === U.size
	return [subset, notRestored, countNonIncreasing, omittedNonDecreasing, conservation].every(Boolean) ? "true" : "false"
}

/**
 * M2 executable counterpart — RECEIVING-INPUT mutation, explicitly NOT a
 * production-source mutation: the pure selector has no history store, so the
 * mutated CALL is given the ORIGINAL window instead of the previous emission.
 * The real production rebudget call is actually executed and the restored
 * ordinal(s) are observed.
 */
function killReceivingInputMutant(
	base: TwlEvolutionTimelineWindow,
	previousEmission: TwlEvolutionTimelineWindow,
): { readonly result: MutantResult; readonly previousOmitted: number; readonly previousOrdinals: readonly number[] } {
	const prevOrdinals = previousEmission.events.map((e) => e.ordinal)
	const previousOmitted = previousEmission.counts.omittedForExport
	const correct = applyEvolutionTimelineBudget(previousEmission, D3_RELAXED_CAP)
	const mutated = applyEvolutionTimelineBudget(base, D3_RELAXED_CAP)
	const correctedDecision = decisionOf(correct)
	const mutatedDecision = decisionOf(mutated)
	const restored = (mutated.available === true ? mutated.events.map((e) => e.ordinal) : []).filter(
		(o) => !prevOrdinals.includes(o),
	)
	const mutatedOmitted = omittedOf(mutated)
	// KILLED only when the ACTUALLY EXECUTED mutated call restores an omitted
	// ordinal AND diverges from the frozen D3-RELAXED decision / cumulative
	// omission — never merely because the input digest differs.
	const killed =
		restored.length > 0 &&
		mutatedDecision !== D3_RELAXED_EXPECTED &&
		correctedDecision === D3_RELAXED_EXPECTED &&
		mutatedOmitted < previousOmitted
	return {
		previousOmitted,
		previousOrdinals: prevOrdinals,
		result: {
			id: "D3-M2-receiving-input-original-window",
			pair: "D3-M2",
			kind: "receiving-input",
			intent:
				"feed the ORIGINAL window instead of the previous emitted window into the actual production rebudget call under the relaxed cap",
			mutationSite:
				"receiving input of applyEvolutionTimelineBudget previous-emission call (window argument), NOT production source",
			preimageSha256: sha256(JSON.stringify(base)),
			mutantSha256: sha256(JSON.stringify(previousEmission)),
			mappedObligation:
				"D3-RELAXED exact compiled-decision comparison + cumulative omission + no-restoration checks",
			targetWitness: "D3-RELAXED",
			command: `applyEvolutionTimelineBudget(<W0>, ${D3_RELAXED_CAP}) instead of applyEvolutionTimelineBudget(<previous emission>, ${D3_RELAXED_CAP})`,
			exitStatus: 0,
			diagnostics: `previousEmission=[${prevOrdinals.join(",")}] omitted=${previousOmitted}; correct emitted=[${correctedDecision}] omitted=${omittedOf(correct)}; mutated emitted=[${mutatedDecision}] omitted=${mutatedOmitted}; restored=[${restored.join(",")}]`,
			valid: killed,
			killed,
			detail: killed
				? `restored ordinal(s) [${restored.join(",")}], decision [${mutatedDecision}] != [${D3_RELAXED_EXPECTED}], cumulative omission ${mutatedOmitted} < ${previousOmitted}`
				: `NOT killed: restored=[${restored.join(",")}] correct=[${correctedDecision}] mutated=[${mutatedDecision}] omitted ${mutatedOmitted} vs ${previousOmitted}`,
		},
	}
}

async function main(): Promise<void> {
	const receiptPath = optArg("receipt")
	const modelText = readFileSync(MODEL, "utf8")
	const contractText = readFileSync(CONTRACT, "utf8")
	const witnessText = readFileSync(WITNESS, "utf8")
	const prodText = readFileSync(PRODUCTION, "utf8")
	rmSync(SCRATCH, { recursive: true, force: true })
	mkdirSync(SCRATCH, { recursive: true })

	const base = d3BaseWindow()

	// ---- BASELINE GREEN before any mutation --------------------------------
	const baselineVerify = runDafnyVerify(WITNESS)
	const baselineFirst = decisionOf(applyEvolutionTimelineBudget(base, D3_FIRST_CAP))
	const previousEmission = asWindow(applyEvolutionTimelineBudget(base, D3_FIRST_CAP))
	const baselineRelaxed = decisionOf(applyEvolutionTimelineBudget(previousEmission, D3_RELAXED_CAP))
	const baseline = {
		verifyErrorCount: baselineVerify.errorCount,
		verifyRan: baselineVerify.ran,
		green:
			baselineVerify.ran &&
			baselineVerify.errorCount === 0 &&
			baselineFirst === D3_FIRST_EXPECTED &&
			baselineRelaxed === D3_RELAXED_EXPECTED,
		d3FirstDecision: baselineFirst,
		d3RelaxedDecision: baselineRelaxed,
	}

	// ---- W3: the two mandatory D3 fault pairs ------------------------------
	const results: MutantResult[] = []
	for (const m of MODEL_MUTANTS) results.push(killModelMutant(m, modelText, contractText, witnessText))
	results.push(await killTsSourceMutant(prodText, base))
	const m2 = killReceivingInputMutant(base, previousEmission)
	results.push(m2.result)

	// ---- RESTORATION: clean scratch + re-GREEN ----------------------------
	rmSync(SCRATCH, { recursive: true, force: true })
	const restoredVerify = runDafnyVerify(WITNESS)
	const restoredFirst = decisionOf(applyEvolutionTimelineBudget(d3BaseWindow(), D3_FIRST_CAP))
	const restoredProductionSha = sha256(readFileSync(PRODUCTION, "utf8"))
	const restoration = {
		scratchRemoved: !existsSync(SCRATCH),
		productionUnchanged: restoredProductionSha === sha256(prodText),
		verifyErrorCount: restoredVerify.errorCount,
		d3FirstDecision: restoredFirst,
		green: restoredVerify.ran && restoredVerify.errorCount === 0 && restoredFirst === D3_FIRST_EXPECTED,
	}

	const pairs = ["D3-M1", "D3-M2"] as const
	const pairSummary = pairs.map((p) => {
		const mine = results.filter((r) => r.pair === p)
		return {
			pair: p,
			mutants: mine.map((r) => ({ id: r.id, kind: r.kind, valid: r.valid, killed: r.killed })),
			allKilled: mine.length === 2 && mine.every((r) => r.valid && r.killed),
		}
	})
	const allKilled = pairSummary.every((p) => p.allKilled)
	const ok = baseline.green && allKilled && restoration.green && restoration.scratchRemoved && restoration.productionUnchanged

	const summary = {
		act: "ACT-CLINEMM-RCT-01-C2-C1-C5-D3-COMPILED-DECISION-CORRESPONDENCE-01",
		campaign: "rct01c2c1.d3-mutants.ts",
		productionDelta: "NONE",
		scope: "D3 fault pairs only (D3-M1, D3-M2); no other extraction mutant family requalified",
		dafnyVersion: (spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout ?? "").trim(),
		modelSha256: sha256(modelText),
		witnessSha256: sha256(witnessText),
		productionSha256: sha256(prodText),
		runnerSha256: sha256(readFileSync(fileURLToPath(import.meta.url), "utf8")),
		baseline,
		results,
		pairSummary,
		allKilled,
		restoration,
		m2ReceivingInput: { previousOmitted: m2.previousOmitted, previousOrdinals: m2.previousOrdinals },
		ok,
	}
	console.log(JSON.stringify(summary, null, 2))
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(summary, null, 2)}\n`)
	if (!ok) process.exit(1)
}

void main()

