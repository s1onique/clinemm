/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01 — W2.
 *
 * EXTRACTED parent M1–M6 DESIGNATED PROOF-MUTANT CAMPAIGN.
 *
 * Provenance: the six mutant identities, their intended obligations and their
 * exact single-edit mutations are carried over unchanged from the frozen parent
 * runner `.factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts`
 * (ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01, W3). The frozen evidence
 * root is never written: the output destination is an explicit argument.
 *
 * Each mutant is applied to an ISOLATED temporary COPY of the model. A mutant
 * counts only when the pinned Dafny exits with the pinned VERIFICATION-ERROR
 * status AND the incumbent verifier-diagnostic classifier
 * (`vtk_rid.mutation-classifier.ts`) binds a genuine semantic proof-obligation
 * failure to the intended declaration — never a parse/type error, timeout,
 * resource exhaustion, spawn failure or inconsistent summary.
 *
 * Run: bun <this file> <explicit-output.json>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	applyUniqueEdit,
	classifyVerifierRun,
	declarationStarts,
	parseSummary,
} from "./vtk_rid.mutation-classifier";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL_REL = "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy";
const ORIGINAL_RUNNER_REL =
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts";
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");

export interface ParentMutantSpec {
	readonly id: string;
	readonly intendedObligation: string;
	readonly from: string;
	readonly to: string;
	readonly expectFailingLemma: readonly string[];
}

export const ESPC02_PARENT_MUTANTS: readonly ParentMutantSpec[] = [
	{
		id: "M1-admit-unsupported-evidence",
		intendedObligation: "F01 authority safety — unauthenticated/foreign evidence must not grant credit",
		expectFailingLemma: ["F01_AuthoritySafety", "F01_NoCreditWithoutEvidence"],
		from: "predicate Admissible(r: RawObservation) {\n  r.producerAuthenticated && r.scopeBound && r.outcomePositive && r.identities != {}\n}",
		to: "predicate Admissible(r: RawObservation) {\n  r.scopeBound && r.outcomePositive && r.identities != {}\n}",
	},
	{
		id: "M2-duplicate-buys-credit",
		intendedObligation: "F01/F02 — a duplicate observation must not buy additional novelty credit",
		expectFailingLemma: ["F01_NoCreditWithoutEvidence"],
		// ACT-CLINEMM-ESPC-03-C1-C6: the anchor is the CURRENT (amended)
		// EstablishesNewEvidence text — the NON-EMPTY-DIFFERENCE form. Dropping
		// the difference condition makes a duplicate buy credit.
		from: "predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r) && (r.identities - s.seen) != {}\n}",
		to: "predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r)\n}",
	},
	{
		id: "M3-unlimited-grace",
		intendedObligation: "F04 — never grant grace beyond the finite graceBound",
		expectFailingLemma: ["F04_SingleStepBounds"],
		from: "predicate ContinuationGranted(s: State, p: Policy) {\n  s.novel < p.graceBound\n}",
		to: "predicate ContinuationGranted(s: State, p: Policy) {\n  true\n}",
	},
	{
		id: "M4-terminal-below-threshold-or-with-authority",
		intendedObligation: "F08 — termination requires threshold AND exhaustion of corrective authority",
		expectFailingLemma: ["F08_TerminationRequiresThresholdAndExhaustion"],
		from: "predicate Terminates(s: State, k: RoundKind, p: Policy) {\n  p.enabled && !ProductiveKind(k) && s.streak >= p.threshold && !CorrectiveAvailable(s, p)\n}",
		to: "predicate Terminates(s: State, k: RoundKind, p: Policy) {\n  p.enabled && !ProductiveKind(k) && !CorrectiveAvailable(s, p)\n}",
	},
	{
		id: "M5-erase-admitted-evidence",
		intendedObligation: "F02 — an admitted observation's identities must be conserved into seen history",
		expectFailingLemma: ["F02_ObservationConservation"],
		// ACT-CLINEMM-ESPC-03-C1-C6: the anchor is the CURRENT (amended)
		// Advancing text — the EPSC-03-C1 streak/reset and over-bound discharge
		// are conserved; the mutation only DROPS the admitted identities.
		from: "function Advancing(s: State, r: RawObservation): State {\n  State(0, s.episodeCharges, s.runCharges, s.novel + 1,\n        s.seen + r.identities, 0, s.terminated)\n}",
		to: "function Advancing(s: State, r: RawObservation): State {\n  State(0, s.episodeCharges, s.runCharges, s.novel + 1,\n        s.seen, 0, s.terminated)\n}",
	},
	{
		id: "M6-empty-history-guard-restored",
		intendedObligation: "F05b — the ESPC-02 causal discriminator: the first observation of a run must not be charged",
		expectFailingLemma: ["F05b_FirstObservationAdmitted"],
		// ACT-CLINEMM-ESPC-03-C1-C6: anchor is the CURRENT novelty text; the
		// mutation re-imposes the predecessor EMPTY-HISTORY guard.
		from: "predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r) && (r.identities - s.seen) != {}\n}",
		to: "predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  |s.seen| > 0 && Admissible(r) && (r.identities - s.seen) != {}\n}",
	},
	// ========================================================================
	// ACT-CLINEMM-ESPC-03-C1-C6 — THE TWO CONCRETE MODEL REGRESSIONS
	//
	// Each restores the SUPERSEDED equation that the F01/F02 executable REDs
	// established as wrong, and must be REJECTED by a NAMED lemma.
	// ========================================================================
	{
		id: "MF01-independent-cause-removed",
		intendedObligation:
			"F01/P05/P07 — the independent reconnaissance-continuation authority terminates below the ordinary streak threshold under its own distinct typed cause; removing it makes the applied decision disagree with the incumbent",
		expectFailingLemma: ["P05_IndependentReconnaissanceTerminatesBelowThreshold"],
		// restore the SUPERSEDED behaviour: the independent branch never fires,
		// so a below-threshold over-bound inspection continues instead of
		// reporting ReconnaissanceContinuationExhausted.
		//
		// ACT-CLINEMM-ESPC-03-C1-C11 — DRIVER-ONLY anchor repair: the C10 model
		// amendment added `ModeAppliedTerminal`, which duplicates the bare
		// `if s.overBound >= p.threshold && !actionable` / ReconnaissanceContinuation
		// block. The bare anchor is therefore ambiguous (occurrences=2). The
		// intended obligation `P05_IndependentReconnaissanceTerminatesBelowThreshold`
		// is stated over the LEGACY `AppliedTerminal`, whose trailing guard is
		// `CorrectiveAvailable(s, p)` (distinct from the migrated
		// `ModeCorrectiveAvailable(s, p, mode)`). Widening the anchor with that
		// unique trailing context restores a single unique edit (occurrences=1)
		// while MUTATING ONLY the intended independent-branch guard. The model is
		// frozen; no model byte changes and no expectation is relaxed.
		from: "    if s.overBound >= p.threshold && !actionable then\n      ReconnaissanceContinuationExhausted\n    else\n      NoTermination\n  else if reachable then NoTermination\n  else if CorrectiveAvailable(s, p) then NoTermination",
		to: "    if false then\n      ReconnaissanceContinuationExhausted\n    else\n      NoTermination\n  else if reachable then NoTermination\n  else if CorrectiveAvailable(s, p) then NoTermination",
	},
	{
		id: "MF02-inject-preserves-overbound",
		intendedObligation:
			"F02/P03/P06 — an AUTHORIZED INJECTION discharges the independent over-bound continuation run while conserving the entitlement",
		expectFailingLemma: ["F04_InjectionSingleStep"],
		// restore the SUPERSEDED equation: Inject preserves overBound.
		from: "function Inject(s: State): State {\n  State(0, s.episodeCharges + 1, s.runCharges + 1, s.novel, s.seen, 0, s.terminated)\n}",
		to: "function Inject(s: State): State {\n  State(0, s.episodeCharges + 1, s.runCharges + 1, s.novel, s.seen, s.overBound, s.terminated)\n}",
	},
	// ========================================================================
	// ACT-CLINEMM-ESPC-03-C1-C10 — THE P06 EFFECTIVE-AUTHORITY REGRESSIONS
	//
	// Each restores the SUPERSEDED equation that the C10 discriminator
	// established as wrong, and must be REJECTED by a NAMED lemma.
	// ========================================================================
	{
		id: "MG01-migrated-authority-as-legacy-minauthority",
		intendedObligation:
			"P06 — the effectiv recovery authority of the MIGRATED mode is the finite EPISODE headroom; modelling it as the exhausted legacy MinAuthority must fail the named effective-authority / inhabited-premise obligations",
		expectFailingLemma: [
			"P06_ModeInjectionChargesEffectiveAuthority",
			"P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses",
		],
		// restore the SUPERSEDED treatment: the MIGRATED branch reuses the
		// legacy MinAuthority (which is exhausted at the run ceiling).
		from: "function EffectiveAuthority(s: State, p: Policy, mode: RecoveryMode): nat {\n  if mode == LegacyMode then\n    MinNat(NatSub(p.episodeAllowance, s.episodeCharges), NatSub(p.runCeiling, s.runCharges))\n  else\n    NatSub(p.episodeAllowance, s.episodeCharges)\n}",
		to: "function EffectiveAuthority(s: State, p: Policy, mode: RecoveryMode): nat {\n  if mode == LegacyMode then\n    MinNat(NatSub(p.episodeAllowance, s.episodeCharges), NatSub(p.runCeiling, s.runCharges))\n  else\n    MinNat(NatSub(p.episodeAllowance, s.episodeCharges), NatSub(p.runCeiling, s.runCharges))\n}",
	},
	{
		id: "MG02-migrated-admission-excludes-actual-charge",
		intendedObligation:
			"P06 — the MIGRATED admission uses the finite EPISODE allowance only; re-imposing the legacy run ceiling on it makes the actual charged injected premise UNINHABITED and must fail the named inhabited-premise witness",
		expectFailingLemma: ["P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses"],
		from: "predicate ModeCorrectiveAvailable(s: State, p: Policy, mode: RecoveryMode) {\n  if mode == LegacyMode then\n    s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling\n  else\n    s.episodeCharges < p.episodeAllowance\n}",
		to: "predicate ModeCorrectiveAvailable(s: State, p: Policy, mode: RecoveryMode) {\n  if mode == LegacyMode then\n    s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling\n  else\n    s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling\n}",
	},
	{
		id: "MG03-exhausted-advance-resets-overbound",
		intendedObligation:
			"P06 — an EXHAUSTED-ENTITLEMENT novelty advance INCREMENTS the independent over-bound continuation counter; resetting it must fail the named finite-bound / independent-cap obligations",
		expectFailingLemma: ["P06_PotentialDecreases", "P06_AlternatingMixedTrajectoryReachesIndependentCap"],
		// restore the SUPERSEDED treatment: an exhausted novel advance
		// resets the independent over-bound run instead of advancing it.
		from: "function ExhaustedAdvance(s: State, r: RawObservation): State {\n  State(0, s.episodeCharges, s.runCharges, s.novel,\n        s.seen + r.identities, s.overBound + 1, s.terminated)\n}",
		to: "function ExhaustedAdvance(s: State, r: RawObservation): State {\n  State(0, s.episodeCharges, s.runCharges, s.novel,\n        s.seen + r.identities, 0, s.terminated)\n}",
	},
];

export interface ParentMutantRow {
	readonly id: string;
	readonly intendedObligation: string;
	readonly from: string;
	readonly to: string;
	readonly originalSha256: string;
	readonly mutatedSha256: string;
	readonly expectedFailingLemmas: readonly string[];
	readonly dafnyExit: number | null;
	readonly summary: string | null;
	readonly semanticFailures: readonly string[];
	readonly classifications: readonly { readonly expected: string; readonly verdict: string; readonly reason: string }[];
	readonly failedAsIntended: boolean;
	readonly reason: string;
}

export interface ParentMutantReport {
	readonly act: string;
	readonly runner: { readonly path: string; readonly sha256: string };
	readonly originalRunner: { readonly path: string; readonly sha256: string };
	readonly model: { readonly path: string; readonly sha256: string };
	readonly dafny: { readonly path: string; readonly version: string | null };
	readonly mutants: readonly ParentMutantRow[];
	readonly denominator: {
		readonly total: number;
		readonly failedAsIntended: number;
		readonly ids: readonly string[];
	};
	readonly allFailedAsIntended: boolean;
}

function versionOf(dafny: string): { version: string | null; path: string } {
	const run = spawnSync(dafny, ["--version"], { encoding: "utf8", timeout: 30_000 });
	return { version: `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n")[0] ?? null, path: dafny };
}

export function runParentMutants(repoRoot: string, dafny: string): ParentMutantReport {
	const modelPath = join(repoRoot, MODEL_REL);
	const source = readFileSync(modelPath, "utf8");
	const modelSha = sha256(source);
	const rows: ParentMutantRow[] = [];
	for (const mutant of ESPC02_PARENT_MUTANTS) {
		const decls = declarationStarts(source);
		const mutated = applyUniqueEdit(source, mutant.from, mutant.to);
		const dir = mkdtempSync(join(tmpdir(), `espc02-parent-mut-${mutant.id}-`));
		try {
			const mutatedPath = join(dir, `${mutant.id}.dfy`);
			writeFileSync(mutatedPath, mutated);
			const run = spawnSync(dafny, ["verify", "--verification-time-limit", "120", mutatedPath], {
				encoding: "utf8",
				timeout: 600_000,
			});
			const out = `${run.stdout ?? ""}${run.stderr ?? ""}`;
			const summary = parseSummary(out) ?? null;
			const mutatedDecls = declarationStarts(mutated);
			const classifications: { expected: string; verdict: string; reason: string }[] = [];
			let matchedExpected: string | null = null;
			for (const expected of mutant.expectFailingLemma) {
				const classification = classifyVerifierRun(
					{
						status: run.status,
						signal: run.signal,
						spawnFailed: (run.error as NodeJS.ErrnoException | undefined) !== undefined,
						timedOut: false,
						out,
						mutatedFile: mutatedPath,
					},
					expected,
					mutatedDecls.length > 0 ? mutatedDecls : decls,
				);
				classifications.push({
					expected,
					verdict: classification.verdict,
					reason: classification.reason,
				});
				if (classification.verdict === "EXPECTED_SEMANTIC_REJECTION") {
					matchedExpected = expected;
					break;
				}
			}
			const semanticFailures = classifications
				.filter((entry) => entry.verdict === "EXPECTED_SEMANTIC_REJECTION")
				.map((entry) => entry.expected);
			const failedAsIntended = matchedExpected !== null;
			rows.push({
				id: mutant.id,
				intendedObligation: mutant.intendedObligation,
				from: mutant.from,
				to: mutant.to,
				originalSha256: modelSha,
				mutatedSha256: sha256(mutated),
				expectedFailingLemmas: [...mutant.expectFailingLemma],
				dafnyExit: run.status,
				summary: summary === null ? null : `verified=${summary.verified} errors=${summary.errors}`,
				semanticFailures,
				classifications,
				failedAsIntended,
				reason: matchedExpected !== null
					? `semantic failure at expected '${matchedExpected}'`
					: `no expected semantic rejection: ${classifications.map((c) => `${c.expected}:${c.verdict}`).join(",")}`,
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}
	const dafnyInfo = versionOf(dafny);
	return {
		act: "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01",
		runner: {
			path: "tools/formal-verification/verification/espc02.parent-mutants.ts",
			sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
		},
		originalRunner: {
			path: ORIGINAL_RUNNER_REL,
			sha256: sha256(readFileSync(join(repoRoot, ORIGINAL_RUNNER_REL))),
		},
		model: { path: MODEL_REL, sha256: modelSha },
		dafny: { path: dafnyInfo.path, version: dafnyInfo.version },
		mutants: rows,
		denominator: {
			total: rows.length,
			failedAsIntended: rows.filter((row) => row.failedAsIntended).length,
			ids: rows.map((row) => row.id),
		},
		allFailedAsIntended: rows.every((row) => row.failedAsIntended),
	};
}

if (import.meta.main) {
	const outPath = process.argv[2];
	if (!outPath) {
		process.stderr.write("espc02.parent-mutants: explicit output path required (argv[2])\n");
		process.exit(2);
	}
	const report = runParentMutants(REPO, DAFNY);
	writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
	for (const row of report.mutants) {
		console.log(`${row.id}: exit=${String(row.dafnyExit)} failedAsIntended=${row.failedAsIntended} (${row.reason})`);
	}
	console.log(`denominator=${JSON.stringify(report.denominator)}`);
	console.log(`receipt=${outPath}`);
	process.exit(report.allFailedAsIntended ? 0 : 1);
}
