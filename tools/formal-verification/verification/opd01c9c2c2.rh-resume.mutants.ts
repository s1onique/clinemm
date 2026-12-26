/**
 * ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01 --
 * AFFECTED ACTUAL DAFNY TRANSITION MUTANTS (qualification-only).
 *
 * Each mutant is a SINGLE semantic edit to a COPY of the qualification model
 * (`opd01c9c2c2.rh-resume.dfy`) in a scratch tree; the repository bytes are
 * never modified. Every mutant is exercised on the NAMED proof (the harness
 * lemmas compiled from the same source) and must fail with an INTENDED
 * SEMANTIC verification rejection -- NOT a syntax/parse error. The unmutated
 * baseline is re-verified afterwards.
 *
 * Mutants (the four named in the ACT):
 *   M1 BIND_WITHOUT_ACTIVATION     : the bind itself performs the supersession
 *   M2 ACCEPT_DISPLACED_TERMINAL   : a displaced/foreign terminal is applied as
 *                                    if it were the owner's
 *   M3 WRONG_B_TERMINAL_ATTRIBUTION: the successor terminal is attributed to
 *                                    the predecessor occurrence
 *   M4 DUPLICATED_EFFECTIVE_SETTLEMENT : one terminal settles twice
 *
 * Usage: bun .../opd01c9c2c2.rh-resume.mutants.ts <scratch-dir> <out-summary.json>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [scratchArg, outPath] = process.argv.slice(2);
if (!scratchArg || !outPath) {
	console.error(
		"usage: bun opd01c9c2c2.rh-resume.mutants.ts <scratch-dir> <out-summary.json>",
	);
	process.exit(2);
}
const SCRATCH = resolve(scratchArg);
mkdirSync(SCRATCH, { recursive: true });

const REPO = resolve(import.meta.dir, "../../..");
const VER = join(REPO, "tools/formal-verification/verification");
const HARNESS = "opd01c9c2c2.rh-resume.harness.dfy";
const MODEL = "opd01c9c2c2.rh-resume.dfy";
const sha256 = (p: string) =>
	createHash("sha256").update(readFileSync(p)).digest("hex");

/** Transitive include closure (loaded duplicate-free) of the harness. */
function closure(): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	const add = (f: string) => {
		if (seen.has(f)) return;
		seen.add(f);
		out.push(f);
	};
	add(HARNESS);
	for (let i = 0; i < out.length; i += 1) {
		const text = readFileSync(join(VER, out[i]!), "utf8");
		for (const m of text.matchAll(/^include "([^"]+)"/gm)) add(m[1]!);
	}
	return out;
}
const CLOSURE = closure();

interface Mutant {
	readonly name: string;
	readonly from: string;
	readonly to: string;
	/** The lemma whose postcondition must be the reported failure. */
	readonly expectedLemma: string;
}

const MUTANTS: Mutant[] = [
	{
		name: "M1-BIND_WITHOUT_ACTIVATION",
		// The bind secretly supersedes first: an activationless bind still binds.
		from: "var c2 := if cur && o.registered then ComposedBind5(o.comp, cur, r) else o.comp;",
		to: "var c2 := if cur && o.registered then ComposedBind5(ComposedHook(o.comp, true), cur, r) else o.comp;",
		expectedLemma: "RH_ExactGenerationEffectsAndNoOwnerBeforeStart",
	},
	{
		name: "M2-ACCEPT_DISPLACED_TERMINAL",
		// A displaced / foreign terminal is applied as if it were the owner's.
		from: "var c2 := if cur && o.registered then ComposedTerminal5(o.comp, cur, r) else o.comp;",
		to: "var c2 := if cur && o.registered then ComposedTerminal5(o.comp, cur, (if o.comp.base.owner.YesRun? then o.comp.base.owner.r else r)) else o.comp;",
		expectedLemma: "RH_DisplacedAndStaleTerminalCannotApply",
	},
	{
		name: "M3-WRONG_B_TERMINAL_ATTRIBUTION",
		// The successor's terminal is attributed to the predecessor occurrence.
		from: "M10.AppliedObs10(r, true, true)",
		to: "M10.AppliedObs10((if r == 2 then 1 else r), true, true)",
		expectedLemma: "RH_AuthoritativeResumableCauseOccurrenceMultiplicity",
	},
	{
		name: "M4-DUPLICATED_EFFECTIVE_SETTLEMENT",
		// One terminal settles twice.
		from:
			"      var settled := c2.effectiveCount > o.comp.effectiveCount;\n" +
			"      RhObs(c2, o.registered, o.armed, o.dispatch, o.refused, o.admits,",
		to:
			"      var settled := c2.effectiveCount > o.comp.effectiveCount;\n" +
			"      var c3 := C4.Comp(c2.base, c2.truthful,\n" +
			"        c2.effectiveCount + (if settled then 1 else 0));\n" +
			"      RhObs(c3, o.registered, o.armed, o.dispatch, o.refused, o.admits,",
		expectedLemma: "RH_AuthoritativeResumableCauseOccurrenceMultiplicity",
	},
];

/** Copy the closure into a mutant tree, apply one edit to the model copy. */
function prepareTree(dir: string, mutant: Mutant | undefined): string {
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(dir, { recursive: true });
	for (const f of CLOSURE) cpSync(join(VER, f), join(dir, f));
	if (mutant) {
		const modelPath = join(dir, MODEL);
		const text = readFileSync(modelPath, "utf8");
		const first = text.indexOf(mutant.from);
		if (first < 0) throw new Error(`mutant anchor not found: ${mutant.name}`);
		const second = text.indexOf(mutant.from, first + mutant.from.length);
		if (second >= 0)
			throw new Error(`mutant anchor ambiguous: ${mutant.name}`);
		writeFileSync(
			modelPath,
			text.slice(0, first) + mutant.to + text.slice(first + mutant.from.length),
		);
	}
	return join(dir, HARNESS);
}

function verify(harnessPath: string, logPath: string): {
	exit: number;
	output: string;
} {
	const nixScript = [
		`cd '${REPO}'`,
		`dafny verify '${harnessPath}' > '${logPath}' 2>&1`,
		`echo $? > '${logPath}.exit'`,
	].join(" ; ");
	spawnSync(
		"nix",
		["develop", `path:${REPO}/tools/formal-verification`, "--command", "bash", "-c", nixScript],
		{
			encoding: "utf8",
			env: {
				...process.env,
				XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? "/tmp/c2c2-cache",
				XDG_STATE_HOME: process.env.XDG_STATE_HOME ?? "/tmp/c2c2-state",
			},
		},
	);
	const output = readFileSync(logPath, "utf8");
	const exit = Number(readFileSync(`${logPath}.exit`, "utf8").trim());
	return { exit, output };
}

// --- unmutated baseline on the SAME scratch path (must verify clean) --------
const baselineDir = join(SCRATCH, "baseline");
const baselineHarness = prepareTree(baselineDir, undefined);
const baseline = verify(baselineHarness, join(baselineDir, "verify.log"));
const baselineClean =
	baseline.exit === 0 && !/Error:/.test(baseline.output);

interface MutantResult {
	name: string;
	expectedLemma: string;
	exit: number;
	syntaxError: boolean;
	semanticRejection: boolean;
	failingLemmas: string[];
	lemmaReported: boolean;
	ok: boolean;
	outputTail: string;
}

// Lemma spans in the harness (Dafny reports line numbers, never lemma names).
const harnessText = readFileSync(join(VER, HARNESS), "utf8");
const lemmaStarts: Array<{ name: string; line: number }> = [];
harnessText.split("\n").forEach((text, index) => {
	const m = /^\s*lemma\s+(\w+)\s*\(/.exec(text);
	if (m) lemmaStarts.push({ name: m[1]!, line: index + 1 });
});
const lemmaOfLine = (line: number): string | undefined => {
	let owner: string | undefined;
	for (const l of lemmaStarts) {
		if (l.line <= line) owner = l.name;
		else break;
	}
	return owner;
};

const results: MutantResult[] = [];
for (const mutant of MUTANTS) {
	const dir = join(SCRATCH, mutant.name);
	const harness = prepareTree(dir, mutant);
	const run = verify(harness, join(dir, "verify.log"));
	const syntaxError =
		/parse errors detected|resolution\/type errors|Error: this symbol not expected|Error: member '.*' does not exist/.test(
			run.output,
		);
	const semanticRejection =
		!syntaxError &&
		/Error: (a postcondition could not be proved|a precondition|assertion)/.test(
			run.output,
		);
	// Map every reported postcondition location to the lemma that owns it.
	const relatedLines = [
		...run.output.matchAll(/\.dfy\((\d+),\d+\): Related location/g),
	].map((m) => Number(m[1]));
	const failingLemmas = [
		...new Set(
			relatedLines
				.map(lemmaOfLine)
				.filter((n): n is string => n !== undefined),
		),
	];
	const lemmaReported = failingLemmas.includes(mutant.expectedLemma);
	const ok =
		run.exit !== 0 && semanticRejection && lemmaReported && !syntaxError;
	results.push({
		name: mutant.name,
		expectedLemma: mutant.expectedLemma,
		exit: run.exit,
		syntaxError,
		semanticRejection,
		failingLemmas,
		lemmaReported,
		ok,
		outputTail: run.output.trim().slice(-600),
	});
}

// --- restore: repository bytes must be EXACTLY unchanged -------------------
const repoModelSha = sha256(join(VER, MODEL));
const repoHarnessSha = sha256(join(VER, HARNESS));

const failed = results.filter((r) => !r.ok);
const summary = {
	actId:
		"ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01",
	mutantsTotal: results.length,
	mutantsRejected: results.length - failed.length,
	allRejected: failed.length === 0,
	baselineClean,
	baselineExit: baseline.exit,
	baselineOutputTail: baseline.output.trim().slice(-300),
	repositoryBytesUnchanged: {
		modelSha256: repoModelSha,
		harnessSha256: repoHarnessSha,
	},
	closure: CLOSURE,
	results,
};
writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`);
console.log(
	`OPD01C9C2C2_RH_MUTANTS=${JSON.stringify({
		total: summary.mutantsTotal,
		rejected: summary.mutantsRejected,
		allRejected: summary.allRejected,
		baselineClean,
		failed: failed.map((r) => r.name),
	})}`,
);
for (const r of results) {
	console.log(
		`  ${r.ok ? "OK  " : "FAIL"} ${r.name}: exit ${r.exit} syntaxError=${r.syntaxError} semantic=${r.semanticRejection} lemma=${r.lemmaReported} (${r.expectedLemma})`,
	);
}
process.exit(summary.allRejected && baselineClean ? 0 : 1);

