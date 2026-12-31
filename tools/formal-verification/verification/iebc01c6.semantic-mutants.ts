// ACT-CLINEMM-IEBC-01-C6 W3/M — SEMANTIC MUTANT CAMPAIGN (M01..M07 + M06a/b/c).
//
// Convention reused from the incumbent model-layer runners
// (vtk08c6.model-mutants.ts / vtk09c1.model-mutants.ts): every variant is
// derived from the CANONICAL model by ONE minimal textual edit, written into an
// ISOLATED scratch tree (never the tracked tree), verified with the same
// `dafny verify` the qualification uses, and reported with its real exit code
// and diagnostics. A variant the verifier still proves is a SURVIVOR.
//
// The canonical C6 model INCLUDES the C3 model by relative path, so each
// scratch tree mirrors the repository layout and the include resolves
// identically. Canonical bytes are never written to.
//
// KILL CLASSIFICATION (strict): a variant is KILLED only when
//   1. `dafny verify` exits non-zero,
//   2. it produced at least one `Error:` line,
//   3. NO parse / resolution / type error is present (so a syntax or
//      import defect can never be scored as a semantic kill), and
//   4. the diagnostics name the DESIGNATED property text of that mutant.
// Timeouts, empty output and unrelated failures are NEVER kills.
//
// Usage: bun tools/formal-verification/verification/iebc01c6.semantic-mutants.ts
//        IEBC01C6_MUTANTS_OUT=<path> writes the receipt lines to a file.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

const ROOT = resolve(import.meta.dir, "../../..")
const REL_C6 = "tools/formal-verification/verification/iebc01c6.exact-subject.model.dfy"
const REL_C3 =
	".factory/evidence/ACT-CLINEMM-IEBC-01-C3-EXACT-BUDGET-AUTHORITY-AND-FORMAL-QUALIFICATION-CLOSURE-01/w4/iebc01c3.model.dfy"
const MODEL = join(ROOT, REL_C6)
const C3_MODEL = join(ROOT, REL_C3)
const VERIFY_ARGS = ["verify"]

/** Optional per-mutant raw verify-log directory (ACT-owned evidence root). */
const LOG_DIR = process.env.IEBC01C6_MUTANTS_LOG_DIR ?? ""

/** Which file the edit targets. */
type Target = "c6" | "c3"

interface MutantSpec {
	readonly id: string
	readonly defect: string
	readonly target: Target
	readonly from: string
	readonly to: string
	/** Designated property text that must appear in the failure diagnostics. */
	readonly expected: string
}

const MUTANTS: readonly MutantSpec[] = [
	// ---------------- M01 — policy default / classification / derived budget ----
	{
		id: "M01a",
		defect: "the new default falls back to 2 MiB instead of the landed 8 MiB",
		target: "c6",
		from: "const DefaultMib: int := 8",
		to: "const DefaultMib: int := 2",
		expected: "ResolvedMib(Absent) == 8",
	},
	{
		id: "M01b",
		defect: "invalid leading-zero token '08' is classified as canonical operator environment",
		target: "c6",
		from:
			"  function IsCanonicalDomain(raw: seq<char>): bool {\n    IsCanonicalDigits(raw) && |raw| == 1 && '2' <= raw[0] <= '8'\n  }",
		to:
			"  function IsCanonicalDomain(raw: seq<char>): bool {\n    |raw| > 0 && (if |raw| == 1 then '2' <= raw[0] <= '8' else raw[0] == '0' && '2' <= raw[1] <= '8')\n  }",
		// MEASURED: Dafny reports this lemma's FIRST failing ensures (the numeric
		// discrimination clause) rather than the classification clause; both
		// belong to LeadingZeroInvalidVersusValidEight, the designated property.
		expected: "ResolvedMib(Present(['0', '8'])) == ResolvedMib(Present(['8']))",
	},
	{
		id: "M01c",
		defect: "an explicit canonical operator value is ignored and the default is used instead",
		target: "c6",
		from: "      if IsCanonicalDomain(raw) then raw[0] as int - '0' as int else DefaultMib",
		to: "      DefaultMib",
		expected: "ResolvedMib(Present(['0' + m as char])) == m",
	},
	{
		id: "M01d",
		defect: "the derived export bound is widened to the wrong multiple of P",
		target: "c3",
		from: "m * MiB * 4, RetainedCount, OperatorEnvironment",
		to: "m * MiB * 2, RetainedCount, OperatorEnvironment",
		expected: "exportMemberBytes == 4 * (m * MiB)",
	},
	// ---------------- M02 — exact final representation / loss metadata ---------
	{
		id: "M02",
		defect: "the loss metadata growth is ignored when costing the final document",
		target: "c3",
		from: "  function Cost(d: Doc): int {\n    if d.lossFlag then d.contentBytes else d.contentBytes + 1\n  }",
		to: "  function Cost(d: Doc): int {\n    d.contentBytes\n  }",
		expected: "Cost(Doc(contentBytes, false)) > budget",
	},
	// ---------------- M03 — reserved priority / poisoning ----------------------
	{
		id: "M03",
		defect: "the critical capsule tier is ranked last, inverting the declared priority",
		target: "c6",
		from: "    case CriticalCapsule => 0",
		to: "    case CriticalCapsule => 6",
		expected: "TierRank(CriticalCapsule) < TierRank(CausalMinima)",
	},
	{
		id: "M03b",
		defect: "an oversized earlier candidate aborts the pass and poisons later feasible ones",
		target: "c3",
		from: "    else Greedy(cands, budget, i + 1, used)",
		to: "    else []",
		expected: "Greedy(cands, budget, i, used) == Greedy(cands, budget, i + 1, used)",
	},
	// ---------------- M04 — trim / loss conservation ---------------------------
	{
		id: "M04",
		defect: "trim drops PROTECTED records instead of conserving them",
		target: "c3",
		from:
			"    else if records[0] in protected then [records[0]] + DropOldest(records[1..], protected, n)\n    else DropOldest(records[1..], protected, n - 1)",
		to: "    else DropOldest(records[1..], protected, n - 1)",
		expected: "in protected && x in records ==> x in DropOldest",
	},
	// ---------------- M05 — scope / history / provenance authority -------------
	{
		id: "M05",
		defect: "index reconciliation retrofits the current policy into the sealed history",
		target: "c6",
		from: "  function ReconcileIndex(s: SealedOriginal, currentMib: int): SealedOriginal {\n    s\n  }",
		to:
			"  function ReconcileIndex(s: SealedOriginal, currentMib: int): SealedOriginal {\n    SealedOriginal(CapturedMib(currentMib), s.bytes, s.hash)\n  }",
		// MEASURED: the reported failing ensures of the same
		// ReconciliationNeverRetrofitsHistory lemma.
		expected: "ReconcileIndex(s, currentMib) == s",
	},
	{
		// C7 W1 RENEWAL: the C6 anchor (a false refusal branch) no longer exists.
		// The corrected negative in this direction: legacy UNKNOWN provenance is
		// INCORRECTLY REFUSED solely because the captured history is absent.
		id: "M05b",
		defect: "legacy UNKNOWN provenance is incorrectly refused solely because it is absent",
		target: "c6",
		from: "    ExportAuthority(p, ExportBoundFor(currentMib))",
		to:
			"    match p\n    case CapturedMib(_) => ExportAuthority(p, ExportBoundFor(currentMib))\n    case LegacyUnknown => ExportAuthority(p, 0)",
		expected: "AuthorityFor(LegacyUnknown, currentMib).currentBound == ExportBoundFor(currentMib)",
	},
	{
		// C7 W1 addition: the CAPTURED value overrides the CURRENT policy as the
		// export bound (the opposite direction — history conferring authority).
		id: "M05c",
		defect: "captured provenance overrides the CURRENT policy as the export bound",
		target: "c6",
		from: "    ExportAuthority(p, ExportBoundFor(currentMib))",
		to:
			"    match p\n    case CapturedMib(m) => ExportAuthority(p, ExportBoundFor(m))\n    case LegacyUnknown => ExportAuthority(p, ExportBoundFor(currentMib))",
		expected: "AuthorityFor(CapturedMib(capturedMib), currentMib).currentBound == ExportBoundFor(currentMib)",
	},
	{
		// C7 W1 addition: the CURRENT bound is OMITTED from the authority.
		id: "M05d",
		defect: "the CURRENT export bound is omitted from the export authority",
		target: "c6",
		from: "    ExportAuthority(p, ExportBoundFor(currentMib))",
		to: "    ExportAuthority(p, 0)",
		expected: "AuthorityFor(CapturedMib(capturedMib), currentMib).currentBound == ExportBoundFor(currentMib)",
	},
	// ---------------- M06a — P0-1 cached/stale MEASURED accepted ---------------
	{
		id: "M06a",
		defect: "P0-1: the recorded stale index bytes are accepted instead of the freshly measured bytes",
		target: "c6",
		from: "    else if p.revision < e.indexRevision then Unverifiable\n    else Verified(p.bytes)",
		to: "    else if p.revision < e.indexRevision then Unverifiable\n    else Verified(e.indexBytes)",
		expected: "Verify(e, p) == Verified(p.bytes)",
	},
	// ---------------- M06b — P0-2 missing/wrong identity accepted --------------
	{
		id: "M06b",
		defect: "P0-2: a MISSING primary document is accepted as a verified zero measurement",
		target: "c6",
		from: "    if !p.present then Unverifiable",
		to: "    if !p.present then Verified(0)",
		expected: "Verify(e, p) == Unverifiable",
	},
	// ---------------- M06c — P0-3 unknown inventory forgets itself -------------
	{
		id: "M06c",
		defect: "P0-3: an ordinary write launders an UNKNOWN inventory into a known one",
		target: "c6",
		from:
			"    StoreState(s.entries + [arriving], s.primaries + [arrivingPrimary], s.inventoryKnown, s.evictionSucceeded)",
		to: "    StoreState(s.entries + [arriving], s.primaries + [arrivingPrimary], true, s.evictionSucceeded)",
		expected: "!Persist(s, arriving, p).inventoryKnown",
	},
	// ---------------- M06 additional — inherited count/aggregate selection -----
	{
		id: "M06d",
		defect: "the retained-COUNT bound is dropped from the durable retention",
		target: "c3",
		from: "    if |es| > count then Retain(es[1..], aggregate, count)",
		to: "    if false then Retain(es[1..], aggregate, count)",
		expected: "|Retain(es, aggregate, count)| <= count",
	},
	// ---------------- M07 — export E bound and archive completeness ------------
	{
		id: "M07",
		defect: "an export one byte OVER E is accepted",
		target: "c6",
		from: "      if total <= exportBound then C6ExportAccepted(total) else C6ExportRefused(\"over bound\", total)",
		to: "      if total <= exportBound + 1 then C6ExportAccepted(total) else C6ExportRefused(\"over bound\", total)",
		expected: "ExportC6Decide(ArchiveComplete(members, manifestBytes), exportBound).C6ExportRefused?",
	},
	{
		id: "M07b",
		defect: "an incomplete/partial archive is accepted as a complete export",
		target: "c6",
		from: "    case ArchiveIncomplete => C6ExportRefused(\"incomplete archive\", 0)",
		to: "    case ArchiveIncomplete => C6ExportAccepted(0)",
		expected: "!ExportC6Decide(state, exportBound).C6ExportAccepted?",
	},
	{
		id: "M07c",
		defect: "the manifest member is omitted from the export byte total",
		target: "c6",
		from: "      var total := SumInts(members) + manifestBytes;",
		to: "      var total := SumInts(members);",
		// MEASURED: the reported failing ensures of the same
		// AcceptedTotalIncludesManifest lemma (the manifest-inclusive total).
		expected: "exportBound).totalBytes ==",
	},
]

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/** Markers that identify a PARSE / RESOLUTION / TYPE defect — never a kill. */
const NON_SEMANTIC_MARKERS = [
	"parse errors",
	"resolution/type errors",
	"type errors detected",
	"Error: this symbol not expected",
]

interface VerifyResult {
	readonly exitCode: number
	readonly output: string
	readonly errorLines: readonly string[]
}

function verify(file: string): VerifyResult {
	let exitCode = 0
	let output = ""
	try {
		output = execFileSync("dafny", [...VERIFY_ARGS, file], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 600_000,
		})
	} catch (error) {
		const e = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = typeof e.status === "number" ? e.status : 1
		output = `${e.stdout ?? ""}${e.stderr ?? ""}`
	}
	return {
		exitCode,
		output,
		errorLines: output.split("\n").filter((line) => line.includes("Error:")),
	}
}

/**
 * Write one isolated scratch tree mirroring the repository include layout.
 *
 * NOTE (measured, not assumed): `dafny verify` on the C6 file does NOT
 * re-verify the INCLUDED C3 module's own lemmas — a real run on the C6 file
 * reported 52 verified / 0 errors while the mutated C3 file verified ALONE
 * reported 41 verified / 1 error at its designated postcondition. A mutant is
 * therefore verified against the file that CARRIES the designated property:
 * C3-targeted variants against the C3 model, C6-targeted variants against the
 * C6 model (whose include resolves to the unmutated C3 copy in its own tree).
 */
function buildTree(baseDir: string, c6Text: string, c3Text: string): { c6: string; c3: string } {
	const c6Path = join(baseDir, REL_C6)
	const c3Path = join(baseDir, REL_C3)
	mkdirSync(dirname(c6Path), { recursive: true })
	mkdirSync(dirname(c3Path), { recursive: true })
	writeFileSync(c6Path, c6Text, "utf8")
	writeFileSync(c3Path, c3Text, "utf8")
	return { c6: c6Path, c3: c3Path }
}

function summaryOf(output: string): string {
	const hits = output.split("\n").filter((line) => line.includes("verified") || line.includes("findings"))
	return (hits.at(-1) ?? "").trim()
}

function main(): number {
	const canonicalC6 = readFileSync(MODEL, "utf8")
	const canonicalC3 = readFileSync(C3_MODEL, "utf8")
	const beforeC6 = sha256(canonicalC6)
	const beforeC3 = sha256(canonicalC3)
	const lines: string[] = [
		"IEBC01C6_MUTANTS_LAYER=MODEL",
		`IEBC01C6_MODEL=${REL_C6}`,
		`IEBC01C6_MODEL_SHA256=${beforeC6}`,
		`IEBC01C6_C3_MODEL=${REL_C3}`,
		`IEBC01C6_C3_MODEL_SHA256=${beforeC3}`,
		`IEBC01C6_MUTANT_COUNT=${MUTANTS.length}`,
		`IEBC01C6_MUTANT_IDS=${MUTANTS.map((m) => m.id).join(",")}`,
	]
	let failed = false
	let killedCount = 0
	const survivors: string[] = []
	const work = mkdtempSync(join(tmpdir(), "iebc01c6-mutants-"))
	try {
		const baseTree = buildTree(join(work, "baseline"), canonicalC6, canonicalC3)
		const base = verify(baseTree.c6)
		const baseC3 = verify(baseTree.c3)
		lines.push(`IEBC01C6_BASELINE_C3_EXIT=${baseC3.exitCode}`)
		lines.push(`IEBC01C6_BASELINE_C3_SUMMARY=${summaryOf(baseC3.output)}`)
		if (baseC3.exitCode !== 0) failed = true
		lines.push(`IEBC01C6_BASELINE_EXIT=${base.exitCode}`)
		lines.push(`IEBC01C6_BASELINE_SUMMARY=${summaryOf(base.output)}`)
		lines.push(`IEBC01C6_BASELINE_VERDICT=${base.exitCode === 0 ? "PASS" : "FAIL"}`)
		if (base.exitCode !== 0) failed = true

		for (const spec of MUTANTS) {
			const sourceText = spec.target === "c6" ? canonicalC6 : canonicalC3
			const anchorCount = sourceText.split(spec.from).length - 1
			if (anchorCount !== 1) {
				lines.push(`IEBC01C6_${spec.id}_DEFECT=${spec.defect}`)
				lines.push(`IEBC01C6_${spec.id}_RESULT=PATCH_ANCHOR_ERROR(count=${anchorCount})`)
				failed = true
				survivors.push(`${spec.id}:ANCHOR`)
				continue
			}
			const mutated = sourceText.replace(spec.from, spec.to)
			const c6Text = spec.target === "c6" ? mutated : canonicalC6
			const c3Text = spec.target === "c3" ? mutated : canonicalC3
			const tree = buildTree(join(work, spec.id.toLowerCase()), c6Text, c3Text)
			const target = spec.target === "c3" ? tree.c3 : tree.c6
			const result = verify(target)
			if (LOG_DIR.length > 0) {
				mkdirSync(LOG_DIR, { recursive: true })
				writeFileSync(join(LOG_DIR, `${spec.id}.verify.log`), `${result.output}\n`, "utf8")
			}
			const nonSemantic = NON_SEMANTIC_MARKERS.some((marker) => result.output.includes(marker))
			const namesProperty = result.output.includes(spec.expected)
			const killed = result.exitCode !== 0 && result.errorLines.length > 0 && !nonSemantic && namesProperty
			if (killed) killedCount += 1
			else {
				failed = true
				survivors.push(spec.id)
			}
			lines.push(`IEBC01C6_${spec.id}_TARGET=${spec.target.toUpperCase()}`)
			lines.push(`IEBC01C6_${spec.id}_DEFECT=${spec.defect}`)
			lines.push(`IEBC01C6_${spec.id}_MUTANT_SHA256=${sha256(spec.target === "c6" ? c6Text : c3Text)}`)
			lines.push(`IEBC01C6_${spec.id}_EXPECTED_PROPERTY=${spec.expected}`)
			lines.push(`IEBC01C6_${spec.id}_EXIT=${result.exitCode}`)
			lines.push(`IEBC01C6_${spec.id}_ERROR_COUNT=${result.errorLines.length}`)
			lines.push(`IEBC01C6_${spec.id}_NON_SEMANTIC=${nonSemantic ? "YES" : "NO"}`)
			lines.push(`IEBC01C6_${spec.id}_NAMES_PROPERTY=${namesProperty ? "YES" : "NO"}`)
			lines.push(`IEBC01C6_${spec.id}_RESULT=${killed ? "KILLED" : "SURVIVED"}`)
			for (const errorLine of result.errorLines.slice(0, 6)) {
				lines.push(`IEBC01C6_${spec.id}_DIAGNOSTIC=${errorLine.trim()}`)
			}
		}

		const restoredTree = buildTree(join(work, "restored"), canonicalC6, canonicalC3)
		const restored = verify(restoredTree.c6)
		const restoredC3 = verify(restoredTree.c3)
		lines.push(`IEBC01C6_RESTORED_C3_EXIT=${restoredC3.exitCode}`)
		lines.push(`IEBC01C6_RESTORED_C3_SUMMARY=${summaryOf(restoredC3.output)}`)
		if (restoredC3.exitCode !== 0) failed = true
		lines.push(`IEBC01C6_RESTORED_EXIT=${restored.exitCode}`)
		lines.push(`IEBC01C6_RESTORED_SUMMARY=${summaryOf(restored.output)}`)
		lines.push(`IEBC01C6_RESTORED_VERDICT=${restored.exitCode === 0 ? "PASS" : "FAIL"}`)
		if (restored.exitCode !== 0) failed = true

		const afterC6 = sha256(readFileSync(MODEL, "utf8"))
		const afterC3 = sha256(readFileSync(C3_MODEL, "utf8"))
		const unchanged = afterC6 === beforeC6 && afterC3 === beforeC3
		lines.push(`IEBC01C6_CANONICAL_UNCHANGED=${unchanged ? "YES" : "NO"}`)
		if (!unchanged) failed = true
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
	lines.push(`IEBC01C6_KILLED_COUNT=${killedCount}/${MUTANTS.length}`)
	lines.push(`IEBC01C6_SURVIVORS=${survivors.length === 0 ? "NONE" : survivors.join(",")}`)
	lines.push(`IEBC01C6_CAMPAIGN_VERDICT=${failed ? "FAIL" : "PASS"}`)
	const text = `${lines.join("\n")}\n`
	const outPath = process.env.IEBC01C6_MUTANTS_OUT ?? ""
	if (outPath.length > 0) writeFileSync(outPath, text, "utf8")
	process.stdout.write(text)
	return failed ? 1 : 0
}

process.exit(main())
