/**
 * ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01
 *
 * W1 — REAL-SEAM CONSERVATION WITNESSES (R1–R8) for the incumbent historical
 * session-fork cut seam (sdk/packages/core/src/session/checkpoint-restore.ts).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. READ_ONLY_PROJECTION.
 * NOT LIVE. No session activation, no model/provider/command/tool invocation.
 * No non-actuating artifact publication exists in the incumbent fork: the seam
 * is a pure read-only projection, so publication/reentry (R6 publication) is
 * explicitly OUTSIDE SCOPE.
 */
import type * as LlmsProviders from "@cline/llms";
import { describe, expect, it } from "vitest";
import {
	createCheckpointRestorePlan,
	findCheckpointForRun,
	readSessionCheckpointHistory,
	trimMessagesBeforeUserRun,
	trimMessagesToCheckpoint,
} from "./checkpoint-restore";
import { createForkSessionMetadata } from "./fork-metadata";
import { getUserRunSpan } from "./user-run-messages";

type MWM = LlmsProviders.MessageWithMetadata;

function m(
	id: string,
	role: MWM["role"],
	content: string,
	metadata?: Record<string, unknown>,
): MWM {
	return { id, role, content, ...(metadata ? { metadata } : {}) };
}

/** A source history with earlier (m1..m3), selected (m4), and later (m5..m6)
 * records, unique ids, and a REPEATED-CONTENT occurrence (m1 vs m4 "alpha"). */
function source(): MWM[] {
	return [
		m("m1", "user", "alpha"),
		m("m2", "assistant", "beta", { correlationId: "call-1" }),
		m("m3", "tool", "gamma", { correlationId: "call-1" }),
		m("m4", "user", "alpha"), // repeated content, DIFFERENT occurrence
		m("m5", "assistant", "delta", { correlationId: "call-2" }),
		m("m6", "user", "epsilon"),
	];
}

const ids = (ms: MWM[]) => ms.map((x) => String(x.id));

describe("R1 — exact point (occurrence, not display index)", () => {
	it("resolves the selected user-run ordinal to the intended occurrence", () => {
		const s = source();
		// user runs: m1=run1, m4=run2, m6=run3
		expect(trimMessagesBeforeUserRun(s, 1).map(String)).toEqual([]);
		expect(ids(trimMessagesBeforeUserRun(s, 2))).toEqual(["m1", "m2", "m3"]);
		expect(ids(trimMessagesBeforeUserRun(s, 3))).toEqual(["m1", "m2", "m3", "m4", "m5"]);
	});

	it("distinguishes repeated-content occurrences by identity", () => {
		const s = source();
		const run2 = trimMessagesBeforeUserRun(s, 2);
		// The cut resolves m4 (run 2), not the earlier m1 that shares content.
		expect(run2.some((x) => x.id === "m1")).toBe(true);
		expect(run2.some((x) => x.id === "m4")).toBe(false);
		// Positive control: run 3 cut includes m4.
		expect(trimMessagesBeforeUserRun(s, 3).some((x) => x.id === "m4")).toBe(true);
	});
});

describe("R2 — exact ordered history conservation", () => {
	it("projects the exact source prefix field-by-field (no omit/add/reorder)", () => {
		const s = source();
		const prefix = trimMessagesBeforeUserRun(s, 2);
		expect(prefix).toEqual(s.slice(0, 3));
		expect(prefix.length).toBe(3);
		primitiveElementwise(prefix, s);
		// occurrence identity conserved (not content-equality aliasing)
		expect(ids(prefix)).toEqual(["m1", "m2", "m3"]);
	});

	it("conserves roles, content and correlation identities of the prefix", () => {
		const s = source();
		const prefix = trimMessagesBeforeUserRun(s, 2);
		expect(prefix.map((x) => x.role)).toEqual(["user", "assistant", "tool"]);
		expect(prefix.map((x) => x.content)).toEqual(["alpha", "beta", "gamma"]);
		expect(prefix.map((x) => (x.metadata as { correlationId?: string })?.correlationId)).toEqual([
			undefined,
			"call-1",
			"call-1",
		]);
	});
});

function primitiveElementwise(prefix: MWM[], s: MWM[]): void {
	for (let i = 0; i < prefix.length; i += 1) {
		expect(prefix[i]).toBe(s[i]);
	}
}

describe("R3 — boundary and refusal (no silent substitution)", () => {
	it("refuses a missing/out-of-range point (never substitutes latest history)", () => {
		const s = source();
		expect(() => trimMessagesBeforeUserRun(s, 99)).toThrow(
			/Could not find user message for run 99/,
		);
	});

	it("refuses non-positive and folded/ambiguous points", () => {
		const s = source();
		expect(() => trimMessagesBeforeUserRun(s, 0)).toThrow(/folded/);
		const compact = [
			m("c1", "user", "compacted", { kind: "compaction", userRunSpan: 3 }),
		];
		expect(() => trimMessagesBeforeUserRun(compact, 3)).toThrow(/folded/);
		expect(() => trimMessagesToCheckpoint(compact, 2)).toThrow(
			/folded into a compacted message spanning runs 1-3/,
		);
	});

	it("supports first/last/full boundaries under the incumbent convention", () => {
		const s = source();
		expect(trimMessagesBeforeUserRun(s, 1)).toEqual([]); // run-1 cut is empty
		expect(trimMessagesToCheckpoint(s, 3)).toEqual(s); // inclusive through last run = full
	});
});

describe("R4 — fact / correlation / reference isolation", () => {
	it("conserves tool-use/result correlation of the supported prefix", () => {
		const s = source();
		const prefix = trimMessagesBeforeUserRun(s, 2); // includes m2(use call-1), m3(result call-1)
		const corr = prefix
			.map((x) => (x.metadata as { correlationId?: string })?.correlationId)
			.filter((x): x is string => typeof x === "string");
		expect(corr).toEqual(["call-1", "call-1"]);
		expect(prefix.some((x) => x.id === "m2")).toBe(true);
		expect(prefix.some((x) => x.id === "m3")).toBe(true);
	});

	it("handles an incomplete correlation truthfully (no fabricated result)", () => {
		// call-2 has a use (m5) but no result anywhere in the source.
		const s = source();
		const prefix = trimMessagesBeforeUserRun(s, 3); // includes m5, not m6
		const uses = prefix.filter(
			(x) => (x.metadata as { correlationId?: string })?.correlationId === "call-2",
		);
		const results = s.filter(
			(x) =>
				x.role === "tool" &&
				(x.metadata as { correlationId?: string })?.correlationId === "call-2",
		);
		expect(uses.length).toBe(1);
		expect(results.length).toBe(0);
		expect(prefix.length).toBe(s.slice(0, 5).length);
	});

	it("performs zero producer/agent invocations — pure projection", () => {
		const s = source();
		const before = JSON.stringify(s);
		const a = trimMessagesBeforeUserRun(s, 2);
		const b = trimMessagesBeforeUserRun(s, 2);
		expect(a).toEqual(b);
		expect(JSON.stringify(s)).toBe(before); // no mutation / side effect
	});
});

describe("R5 — parent (source) conservation", () => {
	it("preserves source bytes before/after projection and refusal", () => {
		const s = source();
		const digest = (ms: MWM[]) => JSON.stringify(ms);
		const before = digest(s);
		trimMessagesBeforeUserRun(s, 2);
		trimMessagesToCheckpoint(s, 3);
		expect(() => trimMessagesBeforeUserRun(s, 0)).toThrow();
		expect(() => trimMessagesBeforeUserRun(s, 99)).toThrow();
		expect(digest(s)).toBe(before);
		expect(ids(s)).toEqual(["m1", "m2", "m3", "m4", "m5", "m6"]);
	});

	it("preserves the source identity in the fork lineage", () => {
		const md = createForkSessionMetadata({
			metadata: { title: "keep" },
			forkedFromSessionId: "source-session",
			forkedAt: "2026-01-01T00:00:00.000Z",
			source: "desktop",
			beforeRunCount: 2,
		});
		expect(md).toMatchObject({
			title: "keep",
			fork: {
				forkedFromSessionId: "source-session",
				forkedAt: "2026-01-01T00:00:00.000Z",
				source: "desktop",
				beforeRunCount: 2,
			},
		});
	});
});

describe("R6 — reconstruction (read-only projection; publication reentry OUTSIDE SCOPE)", () => {
	it("repeated read/interpretation conserves the accepted meaning", () => {
		const s = source();
		const runs = [1, 2, 3].map(() => ids(trimMessagesBeforeUserRun(s, 2)));
		expect(runs[0]).toEqual(["m1", "m2", "m3"]);
		expect(runs[1]).toEqual(runs[0]);
		expect(runs[2]).toEqual(runs[0]);
	});

	it("conserves the checkpoint-selection meaning across repeated reads", () => {
		const session = {
			sessionId: "s",
			source: "cli",
			status: "running",
			startedAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
			interactive: true,
			provider: "mock",
			model: "mock",
			cwd: "/tmp/project",
			workspaceRoot: "/tmp/project",
			enableTools: true,
			enableSpawn: true,
			enableTeams: true,
			isSubagent: false,
			metadata: {
				checkpoint: {
					latest: { ref: "cccc", createdAt: 3, runCount: 3 },
					history: [
						{ ref: "aaaa", createdAt: 1, runCount: 1 },
						{ ref: "cccc", createdAt: 3, runCount: 3 },
					],
				},
			},
		};
		const history = readSessionCheckpointHistory(session);
		expect(findCheckpointForRun(history, 2)?.ref).toBe("aaaa");
		const planA = createCheckpointRestorePlan({
			session,
			messages: source(),
			checkpointRunCount: 2,
		});
		const planB = createCheckpointRestorePlan({
			session,
			messages: source(),
			checkpointRunCount: 2,
		});
		expect(planA.checkpoint.ref).toBe(planB.checkpoint.ref);
		expect(ids(planA.messages ?? [])).toEqual(ids(planB.messages ?? []));
	});
});

describe("R7 — authority noninterference", () => {
	it("the cut seam returns only records (no grant/authority field)", () => {
		const prefix = trimMessagesBeforeUserRun(source(), 2);
		for (const x of prefix) {
			expect("authority" in (x as object)).toBe(false);
			expect("grant" in (x as object)).toBe(false);
			expect("permissions" in (x as object)).toBe(false);
		}
	});

	it("fork lineage metadata carries identity/point only, no execution grant", () => {
		const md = createForkSessionMetadata({
			metadata: {},
			forkedFromSessionId: "s",
			forkedAt: "t",
			source: "desktop",
			beforeRunCount: 2,
		});
		expect(Object.keys(md)).toEqual(["fork"]);
		expect(Object.keys((md as { fork: object }).fork).sort()).toEqual(
			["beforeRunCount", "forkedAt", "forkedFromSessionId", "source"].sort(),
		);
	});
});

describe("R8 — compatibility (legacy vs unsupported; ordinary reading conserved)", () => {
	it("accepts absent metadata and conserves legacy checkpoint history", () => {
		expect(
			createForkSessionMetadata({
				metadata: null,
				forkedFromSessionId: "s",
				forkedAt: "t",
				source: "desktop",
			}),
		).toEqual({ fork: { forkedFromSessionId: "s", forkedAt: "t", source: "desktop" } });
	});

	it("ignores unsupported checkpoint entries but conserves valid ones", () => {
		const history = readSessionCheckpointHistory({
			metadata: {
				checkpoint: {
					history: [
						{ ref: "good", createdAt: 1, runCount: 1 },
						{ ref: "", createdAt: 2, runCount: 2 }, // unsupported: empty ref
						{ ref: "bad", createdAt: 3, runCount: 0 }, // unsupported: runCount<1
					],
				},
			},
		});
		expect(history.map((h) => h.ref)).toEqual(["good"]);
	});

	it("getUserRunSpan conserves user-run enumeration for ordinary records", () => {
		const s = source();
		expect(s.map((x) => getUserRunSpan(x))).toEqual([1, 0, 0, 1, 0, 1]);
	});
});
