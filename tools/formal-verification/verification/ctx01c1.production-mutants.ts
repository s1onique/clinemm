// ACT-CLINEMM-CTX-01-C1 — PRODUCTION SEMANTIC MUTATION CAMPAIGN.
//
// Each variant mutates ONE decision in the REAL production source, runs the
// REAL production test suites that own the corresponding clause, and then
// RESTORES the file byte-exactly (sha256 verified after every restore).
//
//   DETECTED  — the production suite FAILED on the mutant.
//   SURVIVED  — the production suite still PASSED (a real residual).
//
// The baseline suites are run FIRST and must pass: no mutation evidence is
// admissible otherwise. No variant is kept: the working tree is restored after
// each one and the baseline is re-verified at the end.
//
//   ~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.production-mutants.ts <out.json>
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const BUN = process.env.HOME + "/.bun/bin/bun";

const REPORT = "apps/vscode/src/sdk/context-accounting-report.ts";
const COORD = "apps/vscode/src/sdk/sdk-session-event-coordinator.ts";
const ROW = "apps/vscode/webview-ui/src/components/chat/CompletionOutputRow.tsx";
const ADAPTER = "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts";

interface Suite {
	readonly cwd: string;
	readonly files: readonly string[];
}
const VS_ACCOUNTING: Suite = {
	cwd: "apps/vscode",
	files: [
		"src/sdk/__tests__/context-accounting-c1-conservation.test.ts",
		"src/sdk/__tests__/context-accounting-report.test.ts",
		"src/sdk/__tests__/context-accounting-task-footer.integration.test.ts",
	],
};
const VS_BRIDGE: Suite = {
	cwd: "apps/vscode",
	files: ["src/sdk/__tests__/context-accounting-c1-bridge.test.ts"],
};
const CORE_BRIDGE: Suite = {
	cwd: "sdk/packages/core",
	files: ["src/runtime/orchestration/runtime-event-adapter.ctx01-c1-bridge.test.ts"],
};
const WEB_FOOTER: Suite = {
	cwd: "apps/vscode/webview-ui",
	files: ["src/components/chat/contextAccountingFooter.c1.test.tsx"],
};

interface Edit {
	readonly old: string;
	readonly new: string;
}

interface ProductionMutant {
	readonly id: string;
	readonly file: string;
	readonly target: string;
	readonly clause: string;
	readonly edits: readonly Edit[];
	readonly suites: readonly Suite[];
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex");
}

function runSuite(suite: Suite): { status: number | null; tail: string } {
	const run = spawnSync(BUN, ["run", "--cwd", suite.cwd, "vitest", "run", ...suite.files], {
		encoding: "utf8",
		timeout: 300_000,
	});
	const combined = `${run.stdout || ""}${run.stderr || ""}`;
	const lines = combined.trim().split("\n");
	return { status: run.status, tail: lines.slice(-6).join(" | ").slice(0, 300) };
}

/** The FROZEN roster — declared BEFORE execution. */
const MUTANTS: readonly ProductionMutant[] = [
	{
		id: "M01",
		file: REPORT,
		target: "admit: a repeat delivery is never recognised (charged as a NEW occurrence)",
		clause: "F02 / Q04 / Q13 / Q14",
		edits: [
			{
				old: "\t\tconst existing = this.occurrences.get(key)",
				new: "\t\tconst existing = undefined as OccurrenceRecord | undefined",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M02",
		file: REPORT,
		target: "scope key: incarnation dropped, subjects of one session JOIN",
		clause: "F01 / Q16",
		edits: [
			{
				old: "\treturn incarnation.length === 0 ? session : `${session}::${incarnation}`",
				new: "\treturn session",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M03",
		file: REPORT,
		target: "admit: distinct occurrences collapse onto ONE identity (payload dedupe)",
		clause: "F02 / Q13",
		edits: [
			{
				old: "\t\tthis.occurrences.set(key, record)",
				new: '\t\tthis.occurrences.set("collapsed", record)',
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M04",
		file: REPORT,
		target: "merge: a DENIAL falls back to the aggregate expenditure as occupancy",
		clause: "F03 / Q12 / Q17",
		edits: [
			{
				old: "\t\t\tif (record.occupancy === undefined && record.occupancyDenied === undefined) {\n\t\t\t\trecord.occupancyDenied = true",
				new: "\t\t\tif (record.occupancy === undefined && record.occupancyDenied === undefined) {\n\t\t\t\trecord.occupancyDenied = true\n\t\t\t\trecord.occupancy = record.reportedInputTotal",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M05",
		file: REPORT,
		target: "project: an UNAVAILABLE compaction metric is published as a measured zero",
		clause: "F03 / F08 / Q05 / Q20",
		edits: [
			{
				old: '\t\t\t\tcommittedCount: compactionCoverage === "available" ? this.compactionIds.size : null,',
				new: '\t\t\t\tcommittedCount: compactionCoverage === "available" ? this.compactionIds.size : 0,',
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M06",
		file: REPORT,
		target: "project: lost evidence (overflow/eviction/contested) no longer invalidates exactness",
		clause: "F04 / Q06 / Q15",
		edits: [
			{
				old: "\t\tconst lostEvidence = this.overflow > 0 || this.lostPriorEvidence || contested",
				new: "\t\tconst lostEvidence = false",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M07",
		file: REPORT,
		target: "project: the FINAL capacity is taken from the final OCCUPANCY (wrong association)",
		clause: "F05 / Q01 / Q18",
		edits: [
			{
				old: "\t\t\t\tfinalCapacity: finalRecord?.capacity ?? null,",
				new: "\t\t\t\tfinalCapacity: finalRecord?.occupancy ?? null,",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M08",
		file: REPORT,
		target: "cut: the terminal gate does not freeze/retire — a re-cut recomputes over late intake",
		clause: "F06 / Q02 / Q21",
		edits: [
			{
				old: "\t\tconst snapshot = accumulator.freeze()\n\t\tregistry.delete(scopeKey)\n\t\tboundedSetMap(terminalSnapshots, scopeKey, snapshot, MAX_TERMINAL_SNAPSHOTS)\n\t\tboundedAddToSet(retiredScopes, scopeKey, MAX_RETIRED_SCOPES)\n\t\treturn reportFromSnapshot(snapshot, scopeKey)",
				new: "\t\tconst snapshot = accumulator.projectNow()\n\t\treturn reportFromSnapshot(snapshot, scopeKey)",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M09",
		file: REPORT,
		target: "occupancyPercentage: wrong rounding (CEILED instead of FLOORED)",
		clause: "F08 / Q19",
		edits: [
			{
				old: "\treturn whole * 100 + Math.floor((remainder * 100) / boundedCapacity)",
				new: "\treturn whole * 100 + Math.ceil((remainder * 100) / boundedCapacity)",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M10",
		file: COORD,
		target: "publication: the host report is MERGED INTO the model-authored completion text",
		clause: "F06 / Q21 / Q22 (production byte-conservation twin)",
		edits: [
			{
				old: "\t\t\tpromoted.contextAccountingReport = cutHostContextAccountingReportForSession(scope, taskId)",
				new: "\t\t\tpromoted.contextAccountingReport = cutHostContextAccountingReportForSession(scope, taskId)\n\t\t\tpromoted.text = `${promoted.text}\\n\\n${promoted.contextAccountingReport.markdown}`",
			},
		],
		suites: [VS_BRIDGE],
	},
	{
		id: "M11",
		file: REPORT,
		target: "compaction: coverage claimed with no committed identity, and a notice counted as a commit",
		clause: "F07 / Q11 / Q20",
		edits: [
			{
				old: '\t\tconst compactionCoverage: "available" | "partial" | "unavailable" =\n\t\t\t!this.compactionObserved\n\t\t\t\t? "unavailable"\n\t\t\t\t: this.unidentifiedCompactionNotices > 0 || this.compactionIdOverflow > 0\n\t\t\t\t\t? "unavailable"\n\t\t\t\t\t: "available"',
				new: '\t\tconst compactionCoverage: "available" | "partial" | "unavailable" = "available"',
			},
			{
				old: "\t\t\tthis.unidentifiedCompactionNotices += 1",
				new: "\t\t\tthis.unidentifiedCompactionNotices += 1\n\t\t\tthis.compactionIds.add(`notice-${this.unidentifiedCompactionNotices}`)",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M12",
		file: REPORT,
		target: "projectNow: the preterminal resolver FREEZES the accumulator",
		clause: "F06 / Q03",
		edits: [
			{
				old: "\tprojectNow(): ClineContextAccountingSnapshot {\n\t\tif (this.frozenSnapshot !== undefined) return this.frozenSnapshot\n\t\treturn this.project()\n\t}",
				new: "\tprojectNow(): ClineContextAccountingSnapshot {\n\t\tif (this.frozenSnapshot !== undefined) return this.frozenSnapshot\n\t\treturn this.freeze()\n\t}",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M13",
		file: REPORT,
		target: "admit: LAWFUL same-occurrence stage enrichment is DROPPED",
		clause: "F02 / F04 / Q04 / Q14",
		edits: [{ old: "\t\t\tthis.merge(existing, observation)\n\t\t\treturn", new: "\t\t\treturn" }],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "M14",
		file: REPORT,
		target: "admission: an EVICTED/RELEASED subject is not remembered, so it re-admits as a fresh complete subject",
		clause: "F01 / F04 / F06 / Q02 / Q06 / Q15 / Q16",
		edits: [
			{
				old: "\t\tif (lostScopes.has(scopeKey)) {\n\t\t\taccumulator.noteLostPriorEvidence()\n\t\t\tlostScopes.delete(scopeKey)\n\t\t}",
				new: "",
			},
		],
		suites: [VS_ACCOUNTING],
	},
	{
		id: "P-M01",
		file: ADAPTER,
		target: "integration control: the request-bound occupancy is NOT transported at the real SDK bridge",
		clause: "R08 / Q08",
		edits: [
			{
				old: "\t\t\t\t...(next.requestOccupancy !== undefined\n\t\t\t\t\t? { requestOccupancy: next.requestOccupancy }\n\t\t\t\t\t: {}),\n",
				new: "",
			},
		],
		suites: [CORE_BRIDGE, VS_BRIDGE],
	},
	{
		id: "P-M02",
		file: COORD,
		target: "integration control: the occurrence key is RE-MINTED per delivery (delivery ordinal, not request identity)",
		clause: "R09 / Q13",
		edits: [
			{
				old: "occurrenceKey: occurrenceId ?? `${eventSessionId}#unidentified#${this.nextUnidentifiedContextDelivery()}`,",
				new: "occurrenceKey: `${eventSessionId}#delivery#${this.nextUnidentifiedContextDelivery()}`,",
			},
		],
		suites: [VS_BRIDGE],
	},
	{
		id: "P-M03",
		file: ROW,
		target: "integration control: the actual CTX renderer is REMOVED from the completion row",
		clause: "R07 / Q21",
		edits: [
			{
				old: '\t\t\t\t{contextAccountingReport?.markdown ? (\n\t\t\t\t\t<pre\n\t\t\t\t\t\tclassName="px-2 pb-2 text-[11px] leading-[1.35] text-foreground/60 whitespace-pre overflow-x-auto font-mono"\n\t\t\t\t\t\tdata-testid="context-accounting-footer">\n\t\t\t\t\t\t{contextAccountingReport.markdown}\n\t\t\t\t\t</pre>\n\t\t\t\t) : null}\n',
				new: "",
			},
		],
		suites: [WEB_FOOTER],
	},
	{
		id: "P-M04",
		file: COORD,
		target: "integration control: the report is published for the WRONG subject/owner (not the published row's own subject)",
		clause: "R10 / Q21",
		edits: [
			{
				old: "\t\t\tpromoted.contextAccountingReport = cutHostContextAccountingReportForSession(scope, taskId)",
				new: '\t\t\tpromoted.contextAccountingReport = cutHostContextAccountingReportForSession(scope, "wrong-owner-incarnation")',
			},
		],
		suites: [VS_BRIDGE],
	},
];

interface MutantRow {
	readonly id: string;
	readonly file: string;
	readonly target: string;
	readonly clause: string;
	readonly beforeSha256: string;
	readonly mutatedSha256: string;
	readonly restoredSha256: string;
	readonly outcome: "DETECTED" | "SURVIVED" | "ANCHOR_ERROR";
	readonly details: readonly string[];
}

function main(): number {
	const outPath = process.argv[2];
	const baselineSuites: Record<string, number | null> = {};
	for (const suite of [VS_ACCOUNTING, VS_BRIDGE, CORE_BRIDGE, WEB_FOOTER]) {
		const result = runSuite(suite);
		baselineSuites[suite.cwd] = result.status;
		console.log(`baseline ${suite.cwd}: exit ${result.status}`);
		if (result.status !== 0) {
			console.error(`BASELINE RED for ${suite.cwd} — no mutation evidence is admissible`);
			console.error(result.tail);
			return 1;
		}
	}
	const rows: MutantRow[] = [];
	const originals = new Map<string, string>();
	for (const mutant of MUTANTS) {
		const path = mutant.file;
		if (!originals.has(path)) originals.set(path, readFileSync(path, "utf8"));
		const before = originals.get(path)!;
		let mutated = before;
		let anchorError: string | null = null;
		for (const edit of mutant.edits) {
			const at = mutated.indexOf(edit.old);
			if (at < 0) {
				anchorError = `anchor missing in ${path}`;
				break;
			}
			if (mutated.indexOf(edit.old, at + 1) >= 0) {
				anchorError = `anchor ambiguous in ${path}`;
				break;
			}
			mutated = mutated.slice(0, at) + edit.new + mutated.slice(at + edit.old.length);
		}
		if (anchorError === null && mutated === before) anchorError = "mutation is a no-op";
		if (anchorError !== null) {
			rows.push({
				id: mutant.id,
				file: mutant.file,
				target: mutant.target,
				clause: mutant.clause,
				beforeSha256: sha256(before),
				mutatedSha256: "",
				restoredSha256: sha256(readFileSync(path, "utf8")),
				outcome: "ANCHOR_ERROR",
				details: [anchorError],
			});
			console.log(`${mutant.id}: ANCHOR_ERROR (${anchorError})`);
			continue;
		}
		writeFileSync(path, mutated);
		const details: string[] = [];
		let detected = false;
		try {
			for (const suite of mutant.suites) {
				const result = runSuite(suite);
				details.push(`${suite.cwd}: exit ${result.status}`);
				if (result.status !== 0) detected = true;
			}
		} finally {
			writeFileSync(path, before);
			const restored = readFileSync(path, "utf8");
			if (restored !== before) throw new Error(`${mutant.id}: RESTORE FAILED for ${path}`);
		}
		rows.push({
			id: mutant.id,
			file: mutant.file,
			target: mutant.target,
			clause: mutant.clause,
			beforeSha256: sha256(before),
			mutatedSha256: sha256(mutated),
			restoredSha256: sha256(readFileSync(path, "utf8")),
			outcome: detected ? "DETECTED" : "SURVIVED",
			details,
		});
		console.log(`${mutant.id}: ${detected ? "DETECTED" : "SURVIVED"} (${details.join("; ")})`);
	}
	const post = runSuite(VS_ACCOUNTING);
	const detectedCount = rows.filter((r) => r.outcome === "DETECTED").length;
	const summary = {
		baselineExit: baselineSuites,
		postRestoreAccountingExit: post.status,
		total: rows.length,
		detected: detectedCount,
		rows,
	};
	const text = JSON.stringify(summary, null, 2);
	if (outPath) writeFileSync(outPath, `${text}\n`);
	console.log(`PRODUCTION MUTANTS: ${detectedCount}/${rows.length} detected; post-restore exit ${post.status}`);
	return detectedCount === rows.length && post.status === 0 ? 0 : 2;
}

if (import.meta.main) {
	process.exitCode = main();
}
