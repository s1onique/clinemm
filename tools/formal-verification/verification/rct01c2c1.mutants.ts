// ACT-CLINEMM-RCT-01-C2-C1-C3 — W4 PAIRED MUTANT CAMPAIGN (bounded, D1/D2/D3).
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// Real mutations are applied to SCRATCH COPIES of the exact model source and
// the exact production module. Nothing in the authoritative tree is mutated.
// A model mutant is KILLED when `dafny verify` reports at least one error; a
// production mutant is KILLED when its executed witness (the same D1/D2
// separating observation the model rows assert) diverges.
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")
const MODEL = join(HERE, "rct01c2c1.affected-references.dfy")
const CONTRACT = join(HERE, "tdp02c1.evolution-timeline-contract.dfy")
const PRODUCTION = join(REPO, "apps", "vscode", "src", "sdk", "task-work-ledger", "evolution-timeline.ts")
const SCRATCH = join(REPO, ".factory", "tmp", "rct01c2c1-w4")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

function existsSync(p: string): boolean {
	try {
		readFileSync(p)
		return true
	} catch {
		return false
	}
}

interface TextMutation {
	readonly id: string
	readonly family: string
	readonly intent: string
	readonly find: string
	readonly replace: string
}

const MODEL_MUTANTS: readonly TextMutation[] = [
	{
		id: "M-X5-normalize-dedup",
		family: "M-X5",
		intent: "remove dedupe from the composed normalization",
		find: "  function Normalize(raw: seq<Id>): seq<Id> { SortAsc(Dedupe(raw)) }",
		replace: "  function Normalize(raw: seq<Id>): seq<Id> { SortAsc(raw) }",
	},
	{
		id: "M-X5-cap-omission-miscount",
		family: "M-X5",
		intent: "drop the omitted accounting of a non-admitted identity",
		find: "    else\n      var r := AdmitIds(ordered[1..], cap);\n      (r.0, [ordered[0]] + r.1)",
		replace: "    else\n      var r := AdmitIds(ordered[1..], cap);\n      (r.0, r.1)",
	},
	{
		id: "M-X2-wrong-predecessor",
		family: "M-X2",
		intent: "select the candidate endpoint as predecessor instead of prior durable",
		find: "  function SelectedBefore(kind: AuthorityKind, f: ProvenanceFacts): Option<Endpoint> {\n    if kind == NotApplicableKind then None else f.priorDurable\n  }",
		replace: "  function SelectedBefore(kind: AuthorityKind, f: ProvenanceFacts): Option<Endpoint> {\n    if kind == NotApplicableKind then None else Some(f.candidateEndpoint)\n  }",
	},
	{
		id: "M-X6-ignore-summary-equality",
		family: "M-X6",
		intent: "treat any re-delivery as duplicate (ignore changed keys/status/count)",
		find: "    if seen.None? then AcceptedFresh(incoming)\n    else if seen.value == incoming then RetainedDuplicate(seen.value)\n    else RetainedConflict(seen.value)",
		replace: "    if seen.None? then AcceptedFresh(incoming)\n    else RetainedDuplicate(seen.value)",
	},
	{
		id: "M-X6-conflict-overwrites",
		family: "M-X6",
		intent: "a conflicting delivery overwrites the retained summary",
		find: "    else RetainedConflict(seen.value)",
		replace: "    else RetainedConflict(incoming)",
	},
	{
		id: "M-X6-rebudget-restores-omitted",
		family: "M-X6",
		intent: "rebudget reselects from the original population instead of previous emission",
		find: "  function RebudgetNext(\n    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>\n  ): seq<nat> {\n    R05A.RebudgetSelection(admissible, priority, prevEmitted)\n  }",
		replace: "  function RebudgetNext(\n    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>\n  ): seq<nat> {\n    R05A.WalkByAdmissible(admissible, priority, [])\n  }",
	},
]

// Line-based production mutations (tabs/indentation independent): each anchor
// MUST match exactly one line in the exact production source.
interface LineMutation {
	readonly id: string
	readonly family: string
	readonly intent: string
	readonly apply: (lines: string[]) => string[] | { error: string }
}
function uniqueLineIndex(lines: readonly string[], anchor: string): number {
	const hits: number[] = []
	for (let i = 0; i < lines.length; i += 1) if (lines[i]!.trim() === anchor.trim()) hits.push(i)
	if (hits.length !== 1) return -1 - hits.length
	return hits[0]!
}
function insertAfter(lines: readonly string[], anchor: string, newLine: string): string[] | { error: string } {
	const i = uniqueLineIndex(lines, anchor)
	if (i < 0) return { error: `anchor not unique (${-i - 1}): ${anchor}` }
	const out = lines.slice()
	out.splice(i + 1, 0, newLine)
	return out
}
function replaceLine(lines: readonly string[], anchor: string, newLine: string): string[] | { error: string } {
	const i = uniqueLineIndex(lines, anchor)
	if (i < 0) return { error: `anchor not unique (${-i - 1}): ${anchor}` }
	const out = lines.slice()
	out[i] = newLine
	return out
}

const PRODUCTION_MUTANTS: readonly LineMutation[] = [
	{
		id: "P-X5-no-dedupe",
		family: "M-X5",
		intent: "remove dedupe from partitionAffectedRefs",
		apply: (lines) => {
			const i = uniqueLineIndex(lines, "if (seen.has(key)) continue")
			if (i < 0) return { error: `dedupe anchor not unique (${-i - 1})` }
			const out = lines.slice()
			out.splice(i, 1)
			return out
		},
	},
	{
		id: "P-X5-omission-miscount",
		family: "M-X5",
		intent: "do not count an unjoinable identity as omitted",
		apply: (lines) => {
			const i = uniqueLineIndex(lines, "if (raw.length === 0 || raw.length > TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS) {")
			if (i < 0) return { error: `unjoinable anchor not unique (${-i - 1})` }
			if ((lines[i + 1] ?? "").trim() !== "omitted += 1") return { error: "unjoinable omitted line not found" }
			const out = lines.slice()
			out.splice(i + 1, 1)
			return out
		},
	},
	{
		id: "P-X6-ignore-changed-keys",
		family: "M-X6",
		intent: "ignore changed admitted keys / omitted count on redelivery",
		apply: (lines) => {
			const i = uniqueLineIndex(lines, "seen.affectedStatus !== affectedStatus ||")
			if (i < 0) return { error: `status anchor not unique (${-i - 1})` }
			if ((lines[i - 1] ?? "").trim() !== "if (") return { error: "if-open not found before status anchor" }
			// consume through the closing ") {"
			let j = i
			while (j < lines.length && lines[j]!.trim() !== ") {") j += 1
			if (j >= lines.length) return { error: "condition close not found" }
			const indent = (lines[i - 1]!.match(/^\t*/) ?? [""])[0]!
			const out = lines.slice()
			out.splice(i - 1, j - (i - 1) + 1, `${indent}if (false) {`)
			return out
		},
	},
	{
		id: "P-X6-hidden-identity-conflicts",
		family: "M-X6",
		intent: "retain a full-population fingerprint in SCRATCH only: a hidden identity difference becomes a conflict (deliberately wrong summary comparator)",
		apply: (lines) => {
			const a = insertAfter(lines, "const committedAliases = new Map<string, string>()", "\tconst rawFingerprint = new Map<string, string>()")
			if (!Array.isArray(a)) return a
			const boundedLine = "const bounded = affectedStatus === \"known\" ? aliasAffectedRefs(rec.affectedRefs) : { aliases: [], omitted: 0, keys: [] }"
			const b = replaceLine(
				a,
				boundedLine,
				`\t\t${boundedLine}\n\t\tif (transitionId !== null && !rawFingerprint.has(transitionId)) rawFingerprint.set(transitionId, JSON.stringify(rec.affectedRefs ?? []))`,
			)
			if (!Array.isArray(b)) return b
			const c = b.flatMap((l) => l.split("\n"))
			const i = uniqueLineIndex(c, "duplicates += 1")
			if (i < 0) return { error: `duplicates anchor not unique (${-i - 1})` }
			const indent = (c[i]!.match(/^\t*/) ?? [""])[0]!
			const guard =
				`${indent}if (rawFingerprint.get(transitionId) !== JSON.stringify(rec.affectedRefs ?? [])) {` +
				` conflict = true; conflicts += 1; addReason("conflicting_committed_identity"); return }`
			const out = c.slice()
			out.splice(i, 0, guard)
			return out
		},
	},
]


interface VariantResult {
	readonly id: string
	readonly family: string
	readonly intent: string
	readonly kind: "model" | "production"
	readonly killed: boolean
	readonly detail: string
}

function killModelMutation(m: TextMutation, modelText: string): VariantResult {
	const count = modelText.split(m.find).length - 1
	if (count !== 1) {
		return { id: m.id, family: m.family, intent: m.intent, kind: "model", killed: false, detail: `mutation site count=${count} (not 1)` }
	}
	const dir = join(SCRATCH, m.id)
	mkdirSync(dir, { recursive: true })
	const mutated = modelText.replace(m.find, m.replace)
	const file = join(dir, "rct01c2c1.affected-references.dfy")
	writeFileSync(file, mutated)
	copyFileSync(CONTRACT, join(dir, "tdp02c1.evolution-timeline-contract.dfy"))
	const run = spawnSync(DAFNY, ["verify", "--verification-time-limit", "180", file], { encoding: "utf8" })
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const match = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(text)
	const errors = match ? Number(match[2]) : -1
	const killed = run.status !== 0 || (match !== null && errors > 0)
	return {
		id: m.id,
		family: m.family,
		intent: m.intent,
		kind: "model",
		killed,
		detail: `${match ? match[0] : text.trim().split("\n").pop()}`,
	}
}

// ------------------------------------------------------- production witnesses
interface ProductionModule {
	readonly createTwlEvolutionTimelineRecorder: (input: { sessionId: string; taskId: string }) => {
		recordCommitted: (input: {
			reconciled: boolean
			transitionId: string | null
			beforeRevision: number | null
			afterRevision: number | null
			family: string
			affectedRefs?: readonly string[]
			affectedStatus?: string
		}) => void
		freeze: (cut: { snapshotRevision: number | null; snapshotOrigin: "live" }) => {
			available: boolean
			events?: ReadonlyArray<{ affectedRefs: readonly string[]; affectedRefsOmitted: number }>
			counts?: { duplicates: number; conflicts: number }
		}
	}
}

// The D1/D2 separating witness the VERIFIED model rows assert.
function d1Witness(mod: ProductionModule): { duplicateEmitted: number; blankOmitted: number } {
	const rec = mod.createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "t1",
		beforeRevision: 0,
		afterRevision: 1,
		family: "select_item",
		affectedRefs: ["a", "a"],
		affectedStatus: "known",
	})
	const w = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
	const e = w.events?.[0]
	const duplicateEmitted = e?.affectedRefs.length ?? -1

	const rec2 = mod.createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec2.recordCommitted({
		reconciled: false,
		transitionId: "t2",
		beforeRevision: 0,
		afterRevision: 1,
		family: "select_item",
		affectedRefs: ["", "a"],
		affectedStatus: "known",
	})
	const w2 = rec2.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
	const blankOmitted = w2.events?.[0]?.affectedRefsOmitted ?? -1
	return { duplicateEmitted, blankOmitted }
}
function d2Witness(mod: ProductionModule): { hiddenVerdict: string; changedKeyVerdict: string } {
	const mk = (): ReturnType<ProductionModule["createTwlEvolutionTimelineRecorder"]> =>
		mod.createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	const verdict = (w: ReturnType<ReturnType<ProductionModule["createTwlEvolutionTimelineRecorder"]>["freeze"]>): string => {
		const d = w.counts?.duplicates ?? 0
		const c = w.counts?.conflicts ?? 0
		return c === 1 ? "conflict" : d === 1 ? "duplicate" : "fresh"
	}
	const recA = mk()
	const base = { reconciled: false, transitionId: "t", beforeRevision: 0, afterRevision: 1, family: "decompose_item"} as const
	recA.recordCommitted({ ...base, affectedRefs: ["a", "b", "c", "d", "e", "f", "g", "h", "z1"], affectedStatus: "known" })
	recA.recordCommitted({ ...base, affectedRefs: ["a", "b", "c", "d", "e", "f", "g", "h", "z2"], affectedStatus: "known" })
	const hiddenVerdict = verdict(recA.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))

	const recB = mk()
	recB.recordCommitted({ ...base, affectedRefs: ["a", "b"], affectedStatus: "known" })
	recB.recordCommitted({ ...base, affectedRefs: ["a", "c"], affectedStatus: "known" })
	const changedKeyVerdict = verdict(recB.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	return { hiddenVerdict, changedKeyVerdict }
}

function killProductionMutation(m: LineMutation, prodText: string): Promise<VariantResult> {
	const lines = prodText.split("\n")
	const mutated = m.apply(lines)
	if (!Array.isArray(mutated)) {
		return Promise.resolve({ id: m.id, family: m.family, intent: m.intent, kind: "production", killed: false, detail: `mutation failed: ${mutated.error}` })
	}
	const dir = join(SCRATCH, m.id)
	mkdirSync(dir, { recursive: true })
	const file = join(dir, "evolution-timeline.mutant.ts")
	writeFileSync(file, mutated.join("\n"))
	return import(pathToFileURL(file).href + `?v=${Date.now()}`).then((mod: ProductionModule) => {
		const d1 = d1Witness(mod)
		const d2 = d2Witness(mod)
		// The verified model rows: duplicate->1 emitted; blank->1 omitted;
		// hidden-identity->duplicate; changed-key->conflict.
		const divergences: string[] = []
		if (d1.duplicateEmitted !== 1) divergences.push(`duplicateEmitted=${d1.duplicateEmitted}!=1`)
		if (d1.blankOmitted !== 1) divergences.push(`blankOmitted=${d1.blankOmitted}!=1`)
		if (d2.hiddenVerdict !== "duplicate") divergences.push(`hiddenVerdict=${d2.hiddenVerdict}!=duplicate`)
		if (d2.changedKeyVerdict !== "conflict") divergences.push(`changedKeyVerdict=${d2.changedKeyVerdict}!=conflict`)
		const killed = divergences.length > 0
		return {
			id: m.id,
			family: m.family,
			intent: m.intent,
			kind: "production" as const,
			killed,
			detail: killed ? `diverged: ${divergences.join("; ")}` : "witness unchanged (NOT killed)",
		}
	})
}

async function main(): Promise<void> {
	const receiptIdx = process.argv.indexOf("--receipt")
	const receiptPath = receiptIdx >= 0 ? process.argv[receiptIdx + 1] : undefined
	const modelText = readFileSync(MODEL, "utf8")
	const prodText = readFileSync(PRODUCTION, "utf8")
	rmSync(SCRATCH, { recursive: true, force: true })
	mkdirSync(SCRATCH, { recursive: true })

	const results: VariantResult[] = []
	for (const m of MODEL_MUTANTS) results.push(killModelMutation(m, modelText))
	for (const m of PRODUCTION_MUTANTS) results.push(await killProductionMutation(m, prodText))

	const modelKills = results.filter((r) => r.kind === "model")
	const prodKills = results.filter((r) => r.kind === "production")
	const summary = {
		campaign: "rct01c2c1.mutants.ts",
		modelMutants: { total: modelKills.length, killed: modelKills.filter((r) => r.killed).length },
		productionMutants: { total: prodKills.length, killed: prodKills.filter((r) => r.killed).length },
		allKilled: results.every((r) => r.killed),
		results,
	}
	console.log(JSON.stringify(summary, null, 2))
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(summary, null, 2)}\n`)
	rmSync(SCRATCH, { recursive: true, force: true })
	if (!summary.allKilled) process.exit(1)
}
void main()

