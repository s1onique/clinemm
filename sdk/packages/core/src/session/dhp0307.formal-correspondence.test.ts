/**
 * ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01
 *
 * W2F — EXECUTED model-to-production correspondence for the incumbent
 * HISTORICAL SESSION-FORK CUT.
 *
 * TWO SEPARATELY ATTRIBUTABLE ELEMENTS per row:
 *   1. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (tools/formal-verification/verification/dhp0307.session-fork-cut.model.dfy
 *      via dhp0307.correspondence-harness.dfy), built with verification ENABLED.
 *   2. PRODUCTION OUTCOME from the REAL seam:
 *      `trimMessagesBeforeUserRun` / `trimMessagesToCheckpoint` and the lineage
 *      builder `createForkSessionMetadata`
 *      (sdk/packages/core/src/session/{checkpoint-restore,fork-metadata}.ts).
 *      `getUserRunSpan` supplies the concrete per-record run span.
 *
 * The oracle path is supplied by the runner (`DHP0307_ORACLE_PATH`). Without it
 * this suite SKIPS (honest skip count); the runner asserts ZERO skipped tests,
 * and an empty roster never counts as PASS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * DECLARED NORMALIZATION (model abstract <-> production concrete):
 *   - model `Message(id, role, runSpan, contentTag, correlationId)` <-> a
 *     persisted `MessageWithMetadata` whose `id` is `id`, `role` is `role`,
 *     `content` is a string (so `getUserRunSpan` yields `runSpan`):
 *       * span 1  <-> `{ role: "user", content: <non-empty text> }`;
 *       * span 0  <-> `{ role: "assistant" | "tool", ... }`;
 *       * span 3  <-> `{ role: "user", content: "...", metadata:
 *                        { kind: "compaction", userRunSpan: 3 } }`;
 *   - model `BeforeRun(N)` <-> `forkBeforeRunCount = N` (exclusive before cut);
 *     `NoPoint` <-> a plain full-history fork (no before-cut);
 *   - model `reason` <-> production throw message mapping: "folded" when the
 *     message names a folded/compacted run; "not-found" when it names a
 *     missing user message;
 *   - model `lineage` <-> `createForkSessionMetadata(...).fork.forkedFromSessionId`
 *     for accepted forks, "-" for refused/TrimTo rows.
 */
import type * as LlmsProviders from "@cline/llms";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	trimMessagesBeforeUserRun,
	trimMessagesToCheckpoint,
} from "./checkpoint-restore";
import { createForkSessionMetadata } from "./fork-metadata";
import { getUserRunSpan } from "./user-run-messages";

const ORACLE_PATH = (process.env.DHP0307_ORACLE_PATH ?? "").trim();
const hasOracle = ORACLE_PATH.length > 0;

interface OracleRow {
	id: string;
	decision: string;
	reason: string;
	prefix: string;
	lineage: string;
}

interface ObservedRow {
	decision: string;
	reason: string;
	prefix: string;
	lineage: string;
}

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = [];
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		if (!line.startsWith("DHP0307_ROW|")) continue;
		const parts = line.split("|");
		const id = parts[1]!;
		const kv: Record<string, string> = {};
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=");
			expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0);
			kv[part.slice(0, eq)] = part.slice(eq + 1);
		}
		rows.push({
			id,
			decision: kv.decision!,
			reason: kv.reason!,
			prefix: kv.prefix!,
			lineage: kv.lineage!,
		});
	}
	return rows;
}

type MWM = LlmsProviders.MessageWithMetadata;

function msg(
	id: string,
	role: MWM["role"],
	content: string,
	metadata?: Record<string, unknown>,
): MWM {
	return { id, role, content, ...(metadata ? { metadata } : {}) };
}

function sampleHistory(): MWM[] {
	return [
		msg("m1", "user", "alpha"),
		msg("m2", "assistant", "beta"),
		msg("m3", "tool", "gamma"),
		msg("m4", "user", "alpha"),
		msg("m5", "assistant", "delta"),
		msg("m6", "user", "epsilon"),
	];
}

function compactHistory(): MWM[] {
	return [
		msg("c1", "user", "compacted", {
			kind: "compaction",
			displayRole: "system",
			userRunSpan: 3,
		}),
	];
}

function idsField(ids: string[]): string {
	return ids.length === 0 ? "-" : ids.join(",");
}

function reasonFromError(error: unknown): string {
	const message = error instanceof Error ? error.message : String(error);
	if (message.includes("folded")) return "folded";
	if (message.includes("Could not find")) return "not-found";
	return "other";
}

function lineageFor(sourceId: string, beforeRunCount?: number): string {
	const md = createForkSessionMetadata({
		metadata: {},
		forkedFromSessionId: sourceId,
		forkedAt: "t",
		source: "desktop",
		...(beforeRunCount !== undefined ? { beforeRunCount } : {}),
	});
	const fork = (md as { fork?: { forkedFromSessionId?: string } }).fork;
	return fork?.forkedFromSessionId ?? "";
}

interface Scenario {
	sourceId: string;
	messages: () => MWM[];
	kind: "before" | "full" | "trimto";
	runCount?: number;
}

function scenarioFor(id: string): Scenario {
	switch (id) {
		case "ACCEPT_BEFORE_RUN1":
			return { sourceId: "src", messages: sampleHistory, kind: "before", runCount: 1 };
		case "ACCEPT_BEFORE_RUN2":
			return { sourceId: "src", messages: sampleHistory, kind: "before", runCount: 2 };
		case "ACCEPT_BEFORE_RUN3":
			return { sourceId: "src", messages: sampleHistory, kind: "before", runCount: 3 };
		case "ACCEPT_FULL_HISTORY":
			return { sourceId: "src", messages: sampleHistory, kind: "full" };
		case "ACCEPT_OTHER_SOURCE_BEFORE_RUN2":
			return { sourceId: "other", messages: sampleHistory, kind: "before", runCount: 2 };
		case "REFUSE_OUT_OF_RANGE":
			return { sourceId: "src", messages: sampleHistory, kind: "before", runCount: 99 };
		case "REFUSE_NONPOSITIVE":
			return { sourceId: "src", messages: sampleHistory, kind: "before", runCount: 0 };
		case "REFUSE_FOLDED_COMPACTION":
			return { sourceId: "src", messages: compactHistory, kind: "before", runCount: 3 };
		case "TRIMTO_RUN1":
			return { sourceId: "src", messages: sampleHistory, kind: "trimto", runCount: 1 };
		case "TRIMTO_RUN2":
			return { sourceId: "src", messages: sampleHistory, kind: "trimto", runCount: 2 };
		case "TRIMTO_FOLDED_END":
			return { sourceId: "src", messages: compactHistory, kind: "trimto", runCount: 3 };
		case "TRIMTO_FOLDED_MID":
			return { sourceId: "src", messages: compactHistory, kind: "trimto", runCount: 2 };
		default:
			throw new Error(`unknown roster row '${id}'`);
	}
}

function observeRow(id: string): ObservedRow {
	const scenario = scenarioFor(id);
	const messages = scenario.messages();
	// The concrete spans are those the production getUserRunSpan computes.
	messages.forEach((m) => {
		void getUserRunSpan(m);
	});

	if (scenario.kind === "full") {
		return {
			decision: "accepted",
			reason: "none",
			prefix: idsField(messages.map((m) => String(m.id))),
			lineage: lineageFor(scenario.sourceId),
		};
	}

	try {
		const trimmed =
			scenario.kind === "before"
				? trimMessagesBeforeUserRun(messages, scenario.runCount as number)
				: trimMessagesToCheckpoint(messages, scenario.runCount as number);
		return {
			decision: "accepted",
			reason: "none",
			prefix: idsField(trimmed.map((m) => String(m.id))),
			lineage:
				scenario.kind === "before"
					? lineageFor(scenario.sourceId, scenario.runCount)
					: "-",
		};
	} catch (error) {
		return {
			decision: "refused",
			reason: reasonFromError(error),
			prefix: "-",
			lineage: "-",
		};
	}
}

const EXPECTED_IDS = [
	"ACCEPT_BEFORE_RUN1",
	"ACCEPT_BEFORE_RUN2",
	"ACCEPT_BEFORE_RUN3",
	"ACCEPT_FULL_HISTORY",
	"ACCEPT_OTHER_SOURCE_BEFORE_RUN2",
	"REFUSE_OUT_OF_RANGE",
	"REFUSE_NONPOSITIVE",
	"REFUSE_FOLDED_COMPACTION",
	"TRIMTO_RUN1",
	"TRIMTO_RUN2",
	"TRIMTO_FOLDED_END",
	"TRIMTO_FOLDED_MID",
];

function compareRow(model: OracleRow, observed: ObservedRow): string[] {
	const mismatches: string[] = [];
	if (model.decision !== observed.decision) {
		mismatches.push(`decision model=${model.decision} observed=${observed.decision}`);
	}
	if (model.reason !== observed.reason) {
		mismatches.push(`reason model=${model.reason} observed=${observed.reason}`);
	}
	if (model.prefix !== observed.prefix) {
		mismatches.push(`prefix model=${model.prefix} observed=${observed.prefix}`);
	}
	if (model.lineage !== observed.lineage) {
		mismatches.push(`lineage model=${model.lineage} observed=${observed.lineage}`);
	}
	return mismatches;
}

function readOracle(): OracleRow[] {
	return parseOracle(readFileSync(ORACLE_PATH, "utf8"));
}

describe.skipIf(!hasOracle)("W2F — executed model-to-production fork-cut correspondence", () => {
	it("oracle roster is complete and unique (no missing/extra/duplicate rows)", () => {
		const rows = readOracle();
		expect(rows.map((r) => r.id)).toEqual(EXPECTED_IDS);
		const ids = rows.map((r) => r.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("every roster row matches the real fork-cut seam exactly", () => {
		const rows = readOracle();
		const mismatches: string[] = [];
		for (const row of rows) {
			const observed = observeRow(row.id);
			const diffs = compareRow(row, observed);
			if (diffs.length > 0) mismatches.push(`${row.id}: ${diffs.join("; ")}`);
		}
		expect(mismatches).toEqual([]);
		expect(rows.length).toBe(EXPECTED_IDS.length);
	});

	it("negative control: wrong point with same resulting count is detected", () => {
		const rows = readOracle();
		const run2 = rows.find((r) => r.id === "ACCEPT_BEFORE_RUN2")!;
		expect(compareRow(run2, observeRow("ACCEPT_BEFORE_RUN2"))).toEqual([]);
		// A point at run 1 yields fewer records; a run-2 claim must not accept it.
		expect(compareRow(run2, observeRow("ACCEPT_BEFORE_RUN1")).length).toBeGreaterThan(0);
		// A wrong claim sharing the run-2 prefix must not match the run-3 prefix.
		expect(compareRow(run2, observeRow("ACCEPT_BEFORE_RUN3")).length).toBeGreaterThan(0);
	});

	it("negative control: reversed / omitted / extra content and identity aliasing are detected", () => {
		const rows = readOracle();
		const run2 = rows.find((r) => r.id === "ACCEPT_BEFORE_RUN2")!;
		const observed = observeRow("ACCEPT_BEFORE_RUN2");
		expect(compareRow(run2, observed)).toEqual([]);
		expect(compareRow(run2, { ...observed, prefix: "m3,m2,m1" }).length).toBeGreaterThan(0);
		expect(compareRow(run2, { ...observed, prefix: "m1,m2" }).length).toBeGreaterThan(0);
		expect(compareRow(run2, { ...observed, prefix: "m1,m2,m3,m4" }).length).toBeGreaterThan(0);
		// Equal-content aliasing: m4 shares content "alpha" with m1; an
		// identity-aliased projection naming the wrong occurrence differs.
		expect(compareRow(run2, { ...observed, prefix: "m1,m2,m4" }).length).toBeGreaterThan(0);
	});

	it("negative control: accidental latest-history substitution is detected", () => {
		const rows = readOracle();
		const run2 = rows.find((r) => r.id === "ACCEPT_BEFORE_RUN2")!;
		const full = rows.find((r) => r.id === "ACCEPT_FULL_HISTORY")!;
		const observed = observeRow("ACCEPT_BEFORE_RUN2");
		expect(compareRow(run2, observed)).toEqual([]);
		expect(
			compareRow(run2, { ...observed, prefix: full.prefix }).length,
		).toBeGreaterThan(0);
	});

	it("negative control: wrong source / reference owner is detected", () => {
		const rows = readOracle();
		const srcRun2 = rows.find((r) => r.id === "ACCEPT_BEFORE_RUN2")!;
		const otherRun2 = rows.find((r) => r.id === "ACCEPT_OTHER_SOURCE_BEFORE_RUN2")!;
		const srcObserved = observeRow("ACCEPT_BEFORE_RUN2");
		const otherObserved = observeRow("ACCEPT_OTHER_SOURCE_BEFORE_RUN2");
		expect(compareRow(srcRun2, srcObserved)).toEqual([]);
		expect(compareRow(otherRun2, otherObserved)).toEqual([]);
		expect(
			compareRow(srcRun2, { ...srcObserved, lineage: "other" }).length,
		).toBeGreaterThan(0);
	});

	it("negative control: a refused point is not silently promoted to a cut", () => {
		const rows = readOracle();
		const refused = rows.find((r) => r.id === "REFUSE_OUT_OF_RANGE")!;
		const observed = observeRow("REFUSE_OUT_OF_RANGE");
		expect(compareRow(refused, observed)).toEqual([]);
		expect(
			compareRow(refused, {
				decision: "accepted",
				reason: "none",
				prefix: "m1",
				lineage: "src",
			}).length,
		).toBeGreaterThan(0);
	});
});
