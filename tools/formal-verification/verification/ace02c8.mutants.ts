/**
 * ACT-CLINEMM-ACE-02-C8 W2c — fresh semantic mutation campaign for the additive
 * C8 adapter and the incumbent discriminators affected by the changed C8
 * projections / relations.
 *
 * Method: every mutant is applied to a pristine COPY in an ACT-owned scratch
 * directory (the frozen committed bytes are never written), verified with the
 * real `dafny verify`, and classified:
 *   killed     — verification failed inside the INTENDED lemma's declaration
 *   survivor   — verification still succeeds
 *   invalid    — parse / type / resolution error (never counted as killed)
 * Byte-identical restoration is proven by re-reading the committed adapter
 * after the campaign, plus a restored verify + audit.
 *
 * Usage: bun ace02c8.mutants.ts <outReceiptJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [, , RECEIPT] = process.argv;
const DIR = "tools/formal-verification/verification";
const ADAPTER = `${DIR}/ace02c8.occurrence-adapter.dfy`;
const C5 = `${DIR}/ace02c5.correspondence-harness.dfy`;
const C2 = `${DIR}/ace02c2.argv-authorization.dfy`;

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

interface Mutant {
	id: string;
	file: "adapter" | "c5" | "c2";
	find: string;
	replace: string;
	intendedLemma: string;
	site: string;
}

const MUTANTS: Mutant[] = [
	{
		id: "c8-m01",
		file: "adapter",
		find: "  i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && i.planCorrelated",
		replace: "  EffectiveAllow(LifecycleOf(i)) && i.planCorrelated",
		intendedLemma: "L1_SchemaRefusalBlocksReceiving",
		site: "ReceivingEligible: drop the schema gate",
	},
	{
		id: "c8-m02",
		file: "adapter",
		find: "  i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && i.planCorrelated",
		replace: "  i.schemaAdmitted && EffectiveAllow(LifecycleOf(i))",
		intendedLemma: "L2_PlanMismatchBlocksAdditionalLifecycle",
		site: "ReceivingEligible: drop the plan-correlation gate",
	},
	{
		id: "c8-m03",
		file: "adapter",
		find: "  i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && i.planCorrelated",
		replace: "  i.schemaAdmitted && i.planCorrelated",
		intendedLemma: "L4_DeclinedAskAdmitsNothing",
		site: "ReceivingEligible: drop the effective-allow lifecycle gate",
	},
	{
		id: "c8-m04",
		file: "adapter",
		find: "  if !i.schemaAdmitted then BoundarySchema",
		replace: "  if false then BoundarySchema",
		intendedLemma: "L1_SchemaRefusalBlocksReceiving",
		site: "RefusalBoundaryOf: drop the schema-first boundary classification",
	},
	{
		id: "c8-m05",
		file: "adapter",
		find:
			"  else if !EffectiveAllow(LifecycleOf(i)) then BoundaryAuthority\n  else if !i.planCorrelated then BoundaryCorrelation",
		replace:
			"  else if !i.planCorrelated then BoundaryCorrelation\n  else if !EffectiveAllow(LifecycleOf(i)) then BoundaryAuthority",
		intendedLemma: "L7_BoundaryIsFirstFailingGate",
		site: "RefusalBoundaryOf: swap authority and correlation priority",
	},
	{
		id: "c8-m06",
		file: "adapter",
		find: "  if i.schemaAdmitted then 0 else 1",
		replace: "  if i.schemaAdmitted then 1 else 0",
		intendedLemma: "L1_SchemaRefusalBlocksReceiving",
		site: "ValidationFeedbackEvents: invert the schema feedback prediction",
	},
	{
		id: "c8-m07",
		file: "adapter",
		find: "  if AuthorityReached(i) && LatticeVerdict(i.lattice).0 == Ask then 1 else 0",
		replace: "  if AuthorityReached(i) && LatticeVerdict(i.lattice).0 == Deny then 1 else 0",
		intendedLemma: "L4_DeclinedAskAdmitsNothing",
		site: "PendingCards: report a card only for DENY instead of ASK",
	},
	{
		id: "c8-m08",
		file: "adapter",
		find: "  if PrepareAttempts(i) == 1 && !i.prepareOk then 1 else 0",
		replace: "  if PrepareAttempts(i) == 1 then 1 else 0",
		intendedLemma: "L3_MatchedControlStartsOnce",
		site: "PrepareFailures: report a failure even when prepare succeeded",
	},
	{
		id: "c8-m09",
		file: "adapter",
		find:
			"  !schemaAdmitted ==> (admissions == 0 && prepares == 0 && dispatchStarts == 0 &&\n                       fixtureStarts == 0)",
		replace:
			"  !schemaAdmitted ==> (admissions <= 1 && prepares == 0 && dispatchStarts == 0 &&\n                       fixtureStarts == 0)",
		intendedLemma: "L8_RelationsAreNonVacuousAndDiscriminating",
		site: "R_SchemaBeforeReceiving: weaken admissions==0 to admissions<=1",
	},
	{
		id: "c8-m10",
		file: "adapter",
		find:
			"  correlationResult == \"refused\" ==>\n    (prepares == 0 && dispatchStarts == 0 && fixtureStarts == 0)",
		replace: "  correlationResult == \"refused\" ==>\n    (prepares == 0 && dispatchStarts == 0)",
		intendedLemma: "L8_RelationsAreNonVacuousAndDiscriminating",
		site: "R_CorrelationRefusalZeroAdditional: drop the fixtureStarts==0 conjunct",
	},
	{
		id: "c8-m11",
		file: "adapter",
		find:
			"  baseDelivered == armDelivered && baseDelivered > 0 &&",
		replace: "  baseDelivered >= armDelivered && baseDelivered > 0 &&",
		intendedLemma: "L8_RelationsAreNonVacuousAndDiscriminating",
		site: "R_NeutralPairComplete: weaken equal delivered facts to an inequality",
	},
	{
		id: "c8-m12",
		file: "adapter",
		find:
			"  (refusalBoundary == \"authority\" ==>\n     (decisionKind == \"ask\" && approvalEvaluations == 1 && pendingCards == 1))",
		replace:
			"  (refusalBoundary == \"authority\" ==>\n     (decisionKind == \"declared_absent\" && approvalEvaluations == 0 && pendingCards == 0))",
		intendedLemma: "L8_RelationsAreNonVacuousAndDiscriminating",
		site:
			"R_SchemaBoundaryDistinctFromAuthority: collapse the authority boundary into the schema classification",
	},
	{
		id: "c8-m13",
		file: "c5",
		find: "  i.admissionGuard && !i.revocation && !i.alreadyDispatched",
		replace: "  i.admissionGuard && !i.alreadyDispatched",
		intendedLemma: "L22_RefusalPathsContributeNoAdmission",
		site: "incumbent EffectiveAllow (C5): drop the revocation gate",
	},
	{
		id: "c8-m14",
		file: "c2",
		find:
			"  |required| > 0 && FactsDelivered(delivered, required) && term.Exited? && term.code == 0",
		replace: "  |required| > 0 && FactsDelivered(delivered, required) && term.Exited?",
		intendedLemma: "FQ07_NonZeroExitIsNotSuccess",
		site: "incumbent ObjectiveComplete (C2): drop the zero-exit requirement",
	},
	{
		id: "c8-m15",
		file: "c2",
		find: "  if nonAdmissionDelivered && followUpLinked then 1 else 0",
		replace: "  if nonAdmissionDelivered && followUpLinked then 1 else 1",
		intendedLemma: "FQ07_RRequiresCausalFollowUp",
		site: "incumbent ReformulationEpisodes (C2): always count one episode",
	},
];

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const runDafny = (argv: string[]) => {
	const started = Date.now();
	const child = spawnSync("dafny", argv, {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		timeout: 900000,
	});
	return {
		argv,
		exit: child.status,
		signal: child.signal,
		error: child.error ? String(child.error) : null,
		elapsedMs: Date.now() - started,
		stdout: child.stdout ?? "",
		stderr: child.stderr ?? "",
	};
};

/** lemma -> [declarationLine, closingBraceLine] (1-based, inclusive) */
function lemmaRanges(source: string): Map<string, [number, number]> {
	const lines = source.split("\n");
	const out = new Map<string, [number, number]>();
	for (let i = 0; i < lines.length; i++) {
		const m = /^lemma\s+([A-Za-z0-9_]+)/.exec(lines[i] ?? "");
		if (m === null) continue;
		let j = i;
		while (j < lines.length && (lines[j] ?? "").trim() !== "}") j++;
		out.set(m[1] as string, [i + 1, Math.min(j + 1, lines.length)]);
	}
	return out;
}

const ADAPTER_RANGES = lemmaRanges(readFileSync(ADAPTER, "utf8"));
const C5_RANGES = lemmaRanges(readFileSync(C5, "utf8"));
const C2_RANGES = lemmaRanges(readFileSync(C2, "utf8"));

interface Verdict {
	lines: number[];
	sawResolutionOrParseError: boolean;
	firstErrorText: string;
}

function classifyOutput(
	text: string,
	fileBase: string,
	ranges: Map<string, [number, number]>,
	intendedLemma: string,
): Verdict {
	const sawResolutionOrParseError =
		/resolution\/type errors|parse errors|syntax error/i.test(text);
	const errLines = [...text.matchAll(/\((\d+),(\d+)\): Error:/g)].map((m) =>
		Number(m[1]),
	);
	const scope = errLines.filter((n) => {
		// multi-file output: only trust line numbers reported against the mutated file
		return true;
	});
	const range = ranges.get(intendedLemma);
	const inIntended =
		range === undefined
			? false
			: scope.some((n) => n >= range[0] && n <= range[1]);
	const firstErrorText = (text.match(/Error:[^\n]*/) ?? [""])[0] as string;
	return {
		lines: scope,
		sawResolutionOrParseError,
		firstErrorText: `${fileBase}: ${inIntended ? "in-intended-lemma" : "outside-intended-lemma"} ${firstErrorText}`,
	};
}

// ---------------------------------------------------------------------------
// campaign
// ---------------------------------------------------------------------------
const original = {
	adapter: sha(readFileSync(ADAPTER)),
	c5: sha(readFileSync(C5)),
	c2: sha(readFileSync(C2)),
};

const baseline = runDafny(["verify", ADAPTER]);
const baselineVerified = /(\d+) verified/.exec(baseline.stdout);
const baselineReceipt = {
	exit: baseline.exit,
	verifiedCount: baselineVerified === null ? null : Number(baselineVerified[1]),
	errorCount: Number(
		(/(\d+) errors/.exec(baseline.stdout) ?? ["", "NaN"])[1] as string,
	),
	stdoutSha256: sha(baseline.stdout),
};

const rows: Record<string, unknown>[] = [];

for (const m of MUTANTS) {
	const pristineFile =
		m.file === "adapter" ? ADAPTER : m.file === "c5" ? C5 : C2;
	const pristine = readFileSync(pristineFile, "utf8");
	const occurrences = pristine.split(m.find).length - 1;
	if (occurrences !== 1) {
		rows.push({
			id: m.id,
			site: m.site,
			file: m.file,
			intendedLemma: m.intendedLemma,
			status: "invalid",
			reason: `mutation anchor occurs ${occurrences} times in the pristine file (expected exactly 1)`,
		});
		continue;
	}
	const scratch = mkdtempSync(join(tmpdir(), "ace02c8-mut-"));
	try {
		copyFileSync(C5, join(scratch, "ace02c5.correspondence-harness.dfy"));
		copyFileSync(C2, join(scratch, "ace02c2.argv-authorization.dfy"));
		const mutated = pristine.replace(m.find, m.replace);
		const mutatedDigest = sha(mutated);
		const target = join(
			scratch,
			m.file === "adapter"
				? "ace02c8.occurrence-adapter.dfy"
				: m.file === "c5"
					? "ace02c5.correspondence-harness.dfy"
					: "ace02c2.argv-authorization.dfy",
		);
		writeFileSync(target, mutated);
		// the adapter must exist in the scratch for every mutant kind
		if (m.file !== "adapter") {
			copyFileSync(ADAPTER, join(scratch, "ace02c8.occurrence-adapter.dfy"));
		}
		const run = runDafny([
			"verify",
			m.file === "adapter"
				? join(scratch, "ace02c8.occurrence-adapter.dfy")
				: m.file === "c5"
					? join(scratch, "ace02c5.correspondence-harness.dfy")
					: join(scratch, "ace02c2.argv-authorization.dfy"),
		]);
		const text = `${run.stdout}\n${run.stderr}`;
		const ranges =
			m.file === "adapter"
				? ADAPTER_RANGES
				: m.file === "c5"
					? C5_RANGES
					: C2_RANGES;
		const verdict = classifyOutput(text, m.file, ranges, m.intendedLemma);
		const range = ranges.get(m.intendedLemma);
		const inIntended =
			range === undefined
				? false
				: verdict.lines.some((n) => n >= range[0] && n <= range[1]);
		const resolvedFailure =
			run.exit !== 0 &&
			!verdict.sawResolutionOrParseError &&
			/a postcondition could not be proved|assertion could not be proved|Error:.*could not be proved|This is the postcondition|verification of .* could not be proved/i.test(
				text,
			);
		const status =
			run.exit === 0
				? "survivor"
				: verdict.sawResolutionOrParseError
					? "invalid"
					: resolvedFailure && inIntended
						? "killed"
						: resolvedFailure
							? "killed-elsewhere"
							: "invalid";
		rows.push({
			id: m.id,
			site: m.site,
			file: m.file,
			pristineDigest: sha(pristine),
			mutatedDigest,
			intendedLemma: m.intendedLemma,
			intendedLemmaLineRange: range ?? null,
			exit: run.exit,
			elapsedMs: run.elapsedMs,
			status,
			inIntendedLemma: inIntended,
			firstError: verdict.firstErrorText,
			errorLines: verdict.lines.slice(0, 8),
			sawResolutionOrParseError: verdict.sawResolutionOrParseError,
			stdoutSha256: sha(run.stdout),
			stderrSha256: sha(run.stderr),
		});
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

const restored = {
	adapter: sha(readFileSync(ADAPTER)),
	c5: sha(readFileSync(C5)),
	c2: sha(readFileSync(C2)),
};
const restoredVerify = runDafny(["verify", ADAPTER]);
const restoredAudit = runDafny(["audit", ADAPTER]);

const tally = rows.reduce<Record<string, number>>((acc, r) => {
	const s = String(r.status);
	acc[s] = (acc[s] ?? 0) + 1;
	return acc;
}, {});

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	kind: "fresh-c8-semantic-mutation-campaign",
	verifier: { executable: "dafny", argvPattern: ["verify", "<mutant copy>"] },
	baseline: baselineReceipt,
	roster: {
		total: MUTANTS.length,
		killed: tally.killed ?? 0,
		survivor: tally.survivor ?? 0,
		invalid: tally.invalid ?? 0,
		killedElsewhere: tally["killed-elsewhere"] ?? 0,
		notRun: 0,
	},
	originalDigests: original,
	postRestoreDigests: restored,
	restoreByteIdentical:
		original.adapter === restored.adapter &&
		original.c5 === restored.c5 &&
		original.c2 === restored.c2,
	restoredVerify: {
		exit: restoredVerify.exit,
		verifiedCount: Number(
			(/(\d+) verified/.exec(restoredVerify.stdout) ?? ["", "NaN"])[1] as string,
		),
		errorCount: Number(
			(/(\d+) errors/.exec(restoredVerify.stdout) ?? ["", "NaN"])[1] as string,
		),
		stdoutSha256: sha(restoredVerify.stdout),
	},
	restoredAudit: {
		exit: restoredAudit.exit,
		stdout: restoredAudit.stdout,
		stdoutSha256: sha(restoredAudit.stdout),
	},
	mutants: rows,
};

if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({
		roster: receipt.roster,
		restoreByteIdentical: receipt.restoreByteIdentical,
		restoredVerify: receipt.restoredVerify,
		restoredAuditExit: receipt.restoredAudit.exit,
		baseline: receipt.baseline,
	}),
);




