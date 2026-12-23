/**
 * ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01 — W1 F02
 * H1–H5 REAL PRODUCTION CORRESPONDENCE HARNESS.
 *
 * The oracle below is an INDEPENDENT re-derivation of the verified Dafny
 * model `espc02c1.bounded-observation-history.dfy` (Dedupe / TruncateTail /
 * MergeHist / ComparisonUnion / NovelIdentities / Advancing / Charged /
 * Productive / Inject). It is written from the MODEL text, never by calling
 * production to generate its own expectation. The observed tuple is the REAL
 * production seam (`foldExecutionRound`, `applyExecutionStagnationDecision`).
 *
 * Run: bun tools/formal-verification/verification/espc02c1.f02-correspondence.ts
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	type ExecutionRoundObservation,
	type ExecutionRoundProductivity,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationDecision,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	MAX_RETAINED_OBSERVATION_IDS,
} from "../../../sdk/packages/shared/src/agents/execution-stagnation";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const PROD_PATH = join(REPO, "sdk/packages/shared/src/agents/execution-stagnation.ts");
const MODEL_PATH = join(REPO, "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy");
const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");

// Discovery binding: the Dafny model is parameterised; the pairing pins the
// exact production constants discovered at entry.
const CAP = MAX_RETAINED_OBSERVATION_IDS;
const GRACE = MAX_RECONNAISSANCE_CONTINUATION_ROUNDS;

// ============================================================================
// INDEPENDENT MODEL ORACLE (from espc02c1.bounded-observation-history.dfy)
// ============================================================================
interface OState {
	readonly streak: number;
	readonly episodeCharges: number;
	readonly runCharges: number;
	readonly novel: number;
	readonly observationIds: readonly string[];
	readonly seenObservationIds: readonly string[];
}
const oracleInitial = (): OState => ({
	streak: 0,
	episodeCharges: 0,
	runCharges: 0,
	novel: 0,
	observationIds: [],
	seenObservationIds: [],
});
function dedupeAcc(s: readonly string[], present: Set<string>): string[] {
	if (s.length === 0) return [];
	if (present.has(s[0])) return dedupeAcc(s.slice(1), present);
	return [s[0], ...dedupeAcc(s.slice(1), new Set([...present, s[0]]))];
}
const dedupe = (s: readonly string[]) => dedupeAcc(s, new Set<string>());
const truncateTail = (s: readonly string[], cap: number) =>
	s.length <= cap ? [...s] : s.slice(s.length - cap);
function mergeHist(existing: readonly string[], incoming: readonly string[], cap: number): string[] {
	if (incoming.length === 0) return [...existing];
	return truncateTail(dedupe([...existing, ...incoming]), cap);
}
const comparisonUnion = (s: OState) =>
	new Set<string>([...s.seenObservationIds, ...s.observationIds]);
function novelIdentities(s: OState, incoming: readonly string[]): boolean {
	if (incoming.length === 0) return false;
	const union = comparisonUnion(s);
	return incoming.every((x) => !union.has(x));
}
const productiveKind = (p: string) => p === "edited" || p === "executed" || p === "awaiting";
function oracleFold(s: OState, productivity: string, incoming: readonly string[]): OState {
	const established = novelIdentities(s, incoming);
	if (productivity === "inspected" && established && s.novel < GRACE) {
		return {
			streak: s.streak,
			episodeCharges: s.episodeCharges,
			runCharges: s.runCharges,
			novel: s.novel + 1,
			observationIds: mergeHist(s.observationIds, incoming, CAP),
			seenObservationIds: mergeHist(s.seenObservationIds, incoming, CAP),
		};
	}
	if (productiveKind(productivity)) {
		return {
			streak: 0,
			episodeCharges: 0,
			runCharges: s.runCharges,
			novel: 0,
			observationIds: [],
			seenObservationIds: mergeHist(s.seenObservationIds, incoming, CAP),
		};
	}
	return {
		streak: s.streak + 1,
		episodeCharges: s.episodeCharges,
		runCharges: s.runCharges,
		novel: s.novel,
		observationIds: mergeHist(s.observationIds, incoming, CAP),
		seenObservationIds: mergeHist(s.seenObservationIds, incoming, CAP),
	};
}
const oracleInject = (s: OState): OState => ({
	streak: 0,
	episodeCharges: s.episodeCharges + 1,
	runCharges: s.runCharges + 1,
	novel: s.novel,
	observationIds: [],
	seenObservationIds: [...s.seenObservationIds],
});

// ============================================================================
// OBSERVED PRODUCTION SEAM (real shared fold / charge functions)
// ============================================================================
const fromProd = (a: ExecutionStagnationAccounting): OState => ({
	streak: a.unproductiveRounds,
	episodeCharges: a.instructionsInjected,
	runCharges: a.runInstructionsInjected,
	novel: a.noveltyAdvances,
	observationIds: [...a.observationIds],
	seenObservationIds: [...a.seenObservationIds],
});
const toProd = (s: OState): ExecutionStagnationAccounting => ({
	...createExecutionStagnationAccounting(),
	unproductiveRounds: s.streak,
	instructionsInjected: s.episodeCharges,
	runInstructionsInjected: s.runCharges,
	noveltyAdvances: s.novel,
	observationIds: s.observationIds,
	seenObservationIds: s.seenObservationIds,
});
const obs = (
	productivity: ExecutionRoundProductivity,
	observationIds?: readonly string[],
): ExecutionRoundObservation => ({
	productivity,
	toolNames: productivity === "inspected" ? ["read_files"] : ["apply_patch"],
	editAttempts: productivity === "edited" ? 1 : 0,
	successfulEdits: productivity === "edited" ? 1 : 0,
	observationIds,
});
const applyProd = (
	s: OState,
	productivity: ExecutionRoundProductivity,
	incoming?: readonly string[],
): OState => fromProd(foldExecutionRound(toProd(s), obs(productivity, incoming)));
const injectProd = (s: OState): OState => {
	const decision: ExecutionStagnationDecision = {
		kind: "inject",
		unproductiveRounds: s.streak,
		message: "espc02c1-correspondence",
		toolNames: [],
		editAttempts: 0,
	};
	return fromProd(applyExecutionStagnationDecision(toProd(s), decision));
};

// ============================================================================
// ROW PLUMBING
// ============================================================================
interface StepResult {
	readonly label: string;
	readonly kind: string;
	readonly expected: OState;
	readonly observed: OState;
	readonly match: boolean;
	readonly assertions: readonly { readonly name: string; readonly pass: boolean }[];
}
interface RowResult {
	readonly row: string;
	readonly description: string;
	readonly steps: readonly StepResult[];
	readonly match: boolean;
}
const eqState = (a: OState, b: OState) =>
	a.streak === b.streak &&
	a.episodeCharges === b.episodeCharges &&
	a.runCharges === b.runCharges &&
	a.novel === b.novel &&
	JSON.stringify(a.observationIds) === JSON.stringify(b.observationIds) &&
	JSON.stringify(a.seenObservationIds) === JSON.stringify(b.seenObservationIds);
const same = (a: readonly string[], b: readonly string[]) => JSON.stringify(a) === JSON.stringify(b);
function assertEqual(name: string, actual: unknown, expected: unknown): StepResult["assertions"][number] {
	return { name, pass: JSON.stringify(actual) === JSON.stringify(expected) };
}

type Step = (s: OState) => {
	expected: OState;
	observed: OState;
	kind: string;
	assertions?: StepResult["assertions"];
};
function runRow(
	row: string,
	description: string,
	steps: readonly { readonly label: string; readonly step: Step }[],
): RowResult {
	let cursor = oracleInitial();
	const results: StepResult[] = [];
	for (const { label, step } of steps) {
		const r = step(cursor);
		const match = eqState(r.expected, r.observed);
		results.push({
			label,
			kind: r.kind,
			expected: r.expected,
			observed: r.observed,
			match,
			assertions: [...(r.assertions ?? []), { name: "oracle_equals_production", pass: match }],
		});
		cursor = r.observed;
	}
	const match = results.every((r) => r.match && r.assertions.every((a) => a.pass));
	return { row, description, steps: results, match };
}
const foldStep =
	(
		label: string,
		productivity: ExecutionRoundProductivity,
		incoming?: readonly string[],
		kind = "",
		assertions?: (expected: OState, observed: OState) => StepResult["assertions"],
	): { label: string; step: Step } => ({
	label,
	step: (s) => {
		const expected = oracleFold(s, productivity, incoming ?? []);
		const observed = applyProd(s, productivity, incoming);
		return {
			expected,
			observed,
			kind: kind || (expected.novel > s.novel ? "advancing" : expected.streak > s.streak ? "charged" : "productive"),
			assertions: assertions?.(expected, observed) ?? [],
		};
	},
});
const ids = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

// ============================================================================
// ROWS H1–H5
// ============================================================================
const h1 = runRow(
	"H1",
	"Empty history, first valid observation and identical repeat; first-observation guard passes and consumes normal finite grace.",
	[
		foldStep("first-valid-observation", "inspected", ["obs-alpha"], "advancing", (e) => [
			assertEqual("first_observation_eligible", e.novel, 1),
			assertEqual("first_observation_no_debt", e.streak, 0),
			assertEqual("first_observation_buffers", [e.observationIds, e.seenObservationIds], [["obs-alpha"], ["obs-alpha"]]),
			assertEqual("finite_grace_not_exhausted", GRACE > e.novel, true),
		]),
		foldStep("identical-repeat", "inspected", ["obs-alpha"], "charged", (e) => [
			assertEqual("repeat_is_not_novel", e.novel, 1),
			assertEqual("repeat_consumes_debt", e.streak, 1),
			assertEqual("repeat_buffers_stable", [e.observationIds, e.seenObservationIds], [["obs-alpha"], ["obs-alpha"]]),
		]),
	],
);

const h2Base = ids(32, "h2-a");
const h2Tail = [...h2Base.slice(1), "h2-a-32"];
const h2 = runRow(
	"H2",
	"Fill exactly 32 distinct identities; add 33rd; exact identity/order of both retained buffers, eviction and retained duplicate.",
	[
		...h2Base.map((id) =>
			foldStep(`fill-${id}`, "inspected", [id], "advancing"),
		),
		foldStep("add-33rd-evicts-oldest", "inspected", ["h2-a-32"], "advancing", (e) => [
			assertEqual("capacity_32", e.observationIds.length, 32),
			assertEqual("obs_exact_order", e.observationIds, h2Tail),
			assertEqual("seen_exact_order", e.seenObservationIds, h2Tail),
			assertEqual("oldest_evicted", e.observationIds.includes("h2-a-0") || e.seenObservationIds.includes("h2-a-0"), false),
			assertEqual("newest_retained", e.observationIds[31], "h2-a-32"),
			assertEqual("novelty_advanced", e.novel, 33),
		]),
		foldStep("retained-duplicate-no-move", "inspected", ["h2-a-5"], "charged", (e) => [
			assertEqual("duplicate_not_novel", e.novel, 33),
			assertEqual("duplicate_consumes_debt", e.streak, 1),
			assertEqual("duplicate_does_not_move_obs", e.observationIds, h2Tail),
			assertEqual("duplicate_does_not_move_seen", e.seenObservationIds, h2Tail),
		]),
	],
);

const freshFoldStep =
	(
		label: string,
		productivity: ExecutionRoundProductivity,
		incoming: readonly string[],
		kind: string,
		assertions?: (expected: OState, observed: OState) => StepResult["assertions"],
	): { label: string; step: Step } => ({
		label,
		step: () => {
			const start = oracleInitial();
			const expected = oracleFold(start, productivity, incoming);
			const observed = applyProd(start, productivity, incoming);
			return { expected, observed, kind, assertions: assertions?.(expected, observed) ?? [] };
		},
	});

const h4New = ids(39, "h4-n");
const h4Tail = h4New.slice(7);
const h4Duplicate = [...h4New, "h4-fresh"];
const h4 = runRow(
	"H4",
	"Mixed known/new, duplicate/empty and permutation-sensitive batches; >32 incoming with known identity lost by premature tail truncation.",
	[
		foldStep("establish-known-identity", "inspected", ["h4-known"], "advancing"),
		foldStep(
			">32-incoming-known-at-head-blocks-novelty",
			"inspected",
			["h4-known", ...h4New],
			"charged",
			(e) => [
				assertEqual("full-input-known-blocks", e.novel, 1),
				assertEqual("batch-charged", e.streak, 1),
				assertEqual("obs-exact-most-recent-tail", e.observationIds, h4Tail),
				assertEqual("seen-exact-most-recent-tail", e.seenObservationIds, h4Tail),
				assertEqual("known-dropped-by-tail", e.observationIds.includes("h4-known"), false),
			],
		),
		foldStep("empty-incoming-preserves-buffers", "inspected", [], "charged", (e) => [
			assertEqual("empty-not-novel", e.novel, 1),
			assertEqual("empty-preserves-obs", e.observationIds, h4Tail),
			assertEqual("empty-preserves-seen", e.seenObservationIds, h4Tail),
			assertEqual("empty-charged", e.streak, 2),
		]),
		{
			label: "undefined-incoming-preserves-buffers",
			step: (s) => {
				const expected = oracleFold(s, "inspected", []);
				const observed = applyProd(s, "inspected", undefined);
				return {
					expected,
					observed,
					kind: "charged",
					assertions: [
						assertEqual("undefined-preserves-obs", observed.observationIds, h4Tail),
						assertEqual("undefined-preserves-seen", observed.seenObservationIds, h4Tail),
						assertEqual("undefined-not-novel", observed.novel, 1),
					],
				};
			},
		},
		foldStep(
			"mixed-duplicate-known-new",
			"inspected",
			["h4-n-38", ...h4Duplicate],
			"charged",
			(e) => [
				assertEqual("mixed-known-blocks", e.novel, 1),
				assertEqual("mixed-charged", e.streak, 4),
				assertEqual("mixed-obs-exact", e.observationIds, [...h4New.slice(15), ...h4New.slice(0, 7), "h4-fresh"]),
				assertEqual("mixed-seen-exact", e.seenObservationIds, [...h4New.slice(15), ...h4New.slice(0, 7), "h4-fresh"]),
				assertEqual("duplicate-deduped", e.observationIds.filter((x) => x === "h4-fresh").length, 1),
			],
		),
		freshFoldStep("permutation-a", "inspected", ["perm-0", "perm-1"], "advancing", (e) => [
			assertEqual("perm-a-order", e.observationIds, ["perm-0", "perm-1"]),
			assertEqual("perm-a-seen-order", e.seenObservationIds, ["perm-0", "perm-1"]),
		]),
		freshFoldStep("permutation-b", "inspected", ["perm-1", "perm-0"], "advancing", (e) => [
			assertEqual("perm-b-order", e.observationIds, ["perm-1", "perm-0"]),
			assertEqual("perm-b-differs-from-a", JSON.stringify(e.observationIds) !== JSON.stringify(["perm-0", "perm-1"]), true),
		]),
		freshFoldStep(
			"duplicate-batch-dedupes",
			"inspected",
			["q-0", "q-0", "q-1"],
			"advancing",
			(e) => [
				assertEqual("duplicates-still-established", e.novel, 1),
				assertEqual("duplicates-deduped-exact", e.observationIds, ["q-0", "q-1"]),
				assertEqual("duplicates-deduped-seen", e.seenObservationIds, ["q-0", "q-1"]),
			],
		),
	],
);

const h5Base = ids(32, "h5-a");
const h5 = runRow(
	"H5",
	"Productive reset and recovery-charge transition with nontrivial histories, then a later observation; exact buffer, debt and authority conservation.",
	[
		...h5Base.map((id) => foldStep(`fill-${id}`, "inspected", [id], "advancing")),
		foldStep("known-repeat-builds-debt", "inspected", ["h5-a-0"], "charged", (e) => [
			assertEqual("pre-productive-debt", e.streak, 1),
			assertEqual("pre-productive-buffers-stable", [e.observationIds, e.seenObservationIds], [h5Base, h5Base]),
		]),
		foldStep("productive-reset", "edited", ["h5-p"], "productive", (e) => [
			assertEqual("productive-obs-empty", e.observationIds, []),
			assertEqual("productive-seen-merged-tail", e.seenObservationIds, [...h5Base.slice(1), "h5-p"]),
			assertEqual("productive-streak-zero", e.streak, 0),
			assertEqual("productive-episode-zero", e.episodeCharges, 0),
			assertEqual("productive-novelty-zero", e.novel, 0),
		]),
		foldStep("charge-before-recovery", "inspected", ["h5-p"], "charged", (e) => [
			assertEqual("charge-obs", e.observationIds, ["h5-p"]),
			assertEqual("charge-seen-preserved", e.seenObservationIds, [...h5Base.slice(1), "h5-p"]),
			assertEqual("charge-debt", e.streak, 1),
			assertEqual("charge-novelty-conserved", e.novel, 0),
		]),
		{
			label: "recovery-charge-injection",
			step: (s) => {
				const expected = oracleInject(s);
				const observed = injectProd(s);
				return {
					expected,
					observed,
					kind: "recovery-charge",
					assertions: [
						assertEqual("inject-obs-empty", observed.observationIds, []),
						assertEqual("inject-seen-preserved", observed.seenObservationIds, [...h5Base.slice(1), "h5-p"]),
						assertEqual("inject-novelty-conserved", observed.novel, 0),
						assertEqual("inject-streak-zero", observed.streak, 0),
						assertEqual("inject-episode-charge", observed.episodeCharges, 1),
						assertEqual("inject-run-charge", observed.runCharges, 1),
					],
				};
			},
		},
		foldStep("later-observation-after-recovery", "inspected", ["h5-later"], "advancing", (e) => [
			assertEqual("later-observation-advances", e.novel, 1),
			assertEqual("later-obs-exact", e.observationIds, ["h5-later"]),
			assertEqual("later-seen-exact", e.seenObservationIds, [...h5Base.slice(2), "h5-p", "h5-later"]),
			assertEqual("later-streak-conserved", e.streak, 0),
			assertEqual("later-episode-charge-conserved", e.episodeCharges, 1),
			assertEqual("later-run-charge-conserved", e.runCharges, 1),
		]),
	],
);

const h3Base = ids(32, "h3-a");
const h3C = ids(31, "h3-c");
const h3 = runRow(
	"H3",
	"Reobserve evicted and retained identities; discriminate the second comparison buffer; novelty/debt/grace transitions.",
	[
		...h3Base.map((id) => foldStep(`fill-${id}`, "inspected", [id], "advancing")),
		foldStep("productive-resets-observation-buffer", "edited", [], "productive", (e) => [
			assertEqual("productive_obs_empty", e.observationIds, []),
			assertEqual("productive_preserves_seen", e.seenObservationIds, h3Base),
			assertEqual("productive_resets_debt", e.streak, 0),
			assertEqual("productive_resets_novelty", e.novel, 0),
		]),
		foldStep(
			"charged-batch-produces-second-buffer-only-identity",
			"inspected",
			["h3-a-0", ...h3C],
			"charged",
			(e) => [
				assertEqual("observed_second_buffer", e.observationIds, ["h3-a-0", ...h3C]),
				assertEqual("observed_seen_buffer", e.seenObservationIds, ["h3-a-31", ...h3C]),
				assertEqual("second_buffer_only_member", e.observationIds.includes("h3-a-0") && !e.seenObservationIds.includes("h3-a-0"), true),
				assertEqual("batch_known_blocks_novelty", e.novel, 0),
				assertEqual("batch_charged", e.streak, 1),
			],
		),
		foldStep(
			"reobserve-second-buffer-only-identity",
			"inspected",
			["h3-a-0"],
			"charged",
			(e) => [
				assertEqual("second_buffer_blocks_novelty", e.novel, 0),
				assertEqual("second_buffer_debt_advances", e.streak, 2),
				assertEqual("reobserve_obs", e.observationIds, ["h3-a-0", ...h3C]),
				assertEqual("reobserve_seen", e.seenObservationIds, [...h3C, "h3-a-0"]),
			],
		),
		foldStep(
			"reobserve-evicted-identity",
			"inspected",
			["h3-a-31"],
			"advancing",
			(e) => [
				assertEqual("evicted_identity_novel_relative_to_retained", e.novel, 1),
				assertEqual("evicted_reobserve_grace", e.novel < GRACE, true),
				assertEqual("evicted_reobserve_obs", e.observationIds, [...h3C, "h3-a-31"]),
				assertEqual("evicted_reobserve_seen", e.seenObservationIds, [...h3C.slice(1), "h3-a-0", "h3-a-31"]),
			],
		),
	],
);

// ============================================================================
// RECEIPT
// ============================================================================
const rows = [h1, h2, h3, h4, h5];
const allMatch = rows.every((r) => r.match);
const receipt = {
	act: "ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01",
	layer: "W1-F02",
	correspondence: "H1-H5",
	model: {
		path: "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy",
		sha256: sha256(readFileSync(MODEL_PATH)),
	},
	production: {
		path: "sdk/packages/shared/src/agents/execution-stagnation.ts",
		sha256: sha256(readFileSync(PROD_PATH)),
	},
	harness: {
		path: "tools/formal-verification/verification/espc02c1.f02-correspondence.ts",
		sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	},
	discoveryBinding: {
		MAX_RETAINED_OBSERVATION_IDS: CAP,
		MAX_RECONNAISSANCE_CONTINUATION_ROUNDS: GRACE,
		capMatchesModelParameter: CAP === 32,
	},
	evidenceLabel: "SYNTHETIC_REAL",
	oracle: "independent re-derivation of the verified Dafny model; not generated from production",
	rows,
	allMatch,
	mismatches: rows.filter((r) => !r.match).map((r) => r.row),
};

const outPath =
	process.argv[2] ??
	join(
		REPO,
		".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01/w1-f02-correspondence.json",
	);
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
const line = rows.map((r) => `${r.row}=${r.match ? "MATCH" : "MISMATCH"}`).join(" ");
console.log(`F02 correspondence: ${line} allMatch=${allMatch}`);
console.log(`receipt=${outPath}`);
console.log(`production_sha256=${receipt.production.sha256}`);
console.log(`model_sha256=${receipt.model.sha256}`);
process.exit(allMatch ? 0 : 1);

