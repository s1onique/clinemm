/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- gate-owned C13 OBSERVER ROW ROSTER.
 *
 * The versioned oracle (opd01c9c1c13.harness.dfy) emits ONLY the ten corrected
 * C11 rows, so the C13 observer rows (F1/F3/F4/F5/F6/P1 + the VCC-03I
 * completion-barrier rows + the F6 marker-survival row) cannot be bound to it.
 * This module is the binding surface those rows are bound THROUGH: it reads the
 * ACTUALLY EXECUTED evidence logs, and fails closed when a required marker is
 * absent, is not valid JSON, or DIVERGES between two runs of this subject.
 *
 * Qualification-only; no production surface, no new dependency.
 *
 * Usage: bun tools/formal-verification/verification/opd01c9c1c13.observer-roster.ts <evidence-dir>
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The observer markers this ACT requires, one per executed real-seam batch. */
const REQUIRED_MARKERS = [
	"OPD01C9C1C13_ROSTER",
	"OPD01C9C1C13_MISMATCHES",
	"OPD01C9C1C13_PRE_POST",
	"OPD01C9C1C13_ORACLE_IDENTITY",
	"OPD01C9C1C13_ORACLE_PROBLEMS",
	"OPD01C9C1C13_CONSERVATION_PROBLEMS",
	"OPD01C9C1C13_F1_ACTIVATION",
	"OPD01C9C1C13_F1_STEER",
	"OPD01C9C1C13_F1_FRESH_INITTASK",
	"OPD01C9C1C13_F1_ROSTER",
	"OPD01C9C1C13_F3_REJECTION",
	"OPD01C9C1C13_F4_ROSTER",
	"OPD01C9C1C13_F5_CHAIN",
	"OPD01C9C1C13_F6_BRANCH_ORDER",
	"OPD01C9C1C13_F6_COMPLETION_BARRIER",
	"OPD01C9C1C13_F6_SURVIVED",
	"OPD01C9C1C13_SURVIVED_ROSTER",
	"OPD01C9C1C13_W3BC_ROSTER",
	"OPD01C9C1C13_P1_MULTIPLICITY",
] as const;

/** The marker values that MUST be an empty list for this subject to be GREEN. */
const MUST_BE_EMPTY = [
	"OPD01C9C1C13_MISMATCHES",
	"OPD01C9C1C13_ORACLE_PROBLEMS",
	"OPD01C9C1C13_CONSERVATION_PROBLEMS",
] as const;

/**
 * Shape signature of an observed payload: the invariant across independent runs
 * of this subject. Run-specific IDENTITIES may differ; the shape may not.
 */
function signature(value: unknown): string {
	if (Array.isArray(value)) {
		const shapes = [...new Set(value.map((item) => signature(item)))].sort();
		return `[${shapes.join(",")}]`;
	}
	if (value === null) return "null";
	if (typeof value === "object") {
		const keys = Object.keys(value as Record<string, unknown>).sort();
		return `{${keys.map((k) => `${k}:${signature((value as Record<string, unknown>)[k])}`).join(",")}}`;
	}
	return typeof value;
}

const evidenceDir = process.argv[2];
/** Optional explicit log selection: bind ONE declared final execution set
 *  rather than every historical snapshot in the directory. */
const logSelection = process.argv.slice(3);
if (!evidenceDir) {
	console.error(
		"usage: bun opd01c9c1c13.observer-roster.ts <evidence-dir> [log ...]",
	);
	process.exit(2);
}

/** marker -> every observed payload, with the log it came from. */
const observed = new Map<string, Array<{ value: string; log: string }>>();
for (const log of readdirSync(evidenceDir).sort()) {
	if (!log.endsWith(".log")) continue;
	if (logSelection.length > 0 && !logSelection.includes(log)) continue;
	for (const line of readFileSync(join(evidenceDir, log), "utf8").split("\n")) {
		const trimmed = line.trim();
		const match = /^(OPD01C9C1C13_[A-Z0-9_]+)=(.*)$/.exec(trimmed);
		if (!match) continue;
		const [, marker, value] = match;
		const list = observed.get(marker) ?? [];
		list.push({ value, log });
		observed.set(marker, list);
	}
}

const missing: string[] = [];
const malformed: string[] = [];
const divergent: string[] = [];
const notEmpty: string[] = [];
const rows: Record<string, unknown> = {};

for (const marker of REQUIRED_MARKERS) {
	const hits = observed.get(marker);
	if (!hits || hits.length === 0) {
		missing.push(marker);
		continue;
	}
	// fail closed on payloads that do not parse, or whose SHAPE disagrees
	// between independent executions of this subject. Observed payloads carry
	// run-specific identities (seq, session id, occurrence), so byte equality
	// across runs is NOT the invariant; a stable payload SHAPE is.
	const signatures = new Set<string>();
	const parsedValues: unknown[] = [];
	for (const hit of hits) {
		let parsedHit: unknown;
		try {
			parsedHit = JSON.parse(hit.value);
		} catch {
			malformed.push(marker);
			parsedValues.length = 0;
			break;
		}
		parsedValues.push(parsedHit);
		signatures.add(signature(parsedHit));
	}
	if (parsedValues.length === 0) continue;
	if (signatures.size !== 1) {
		divergent.push(
			`${marker} (${signatures.size} distinct shapes: ${[...signatures].join(" | ")} across ${hits.map((h) => h.log).join(", ")})`,
		);
		continue;
	}
	const parsed = parsedValues[0];
	rows[marker] = parsed;
	if ((MUST_BE_EMPTY as readonly string[]).includes(marker)) {
		if (!Array.isArray(parsed) || parsed.length !== 0) notEmpty.push(marker);
	}
}

const problems = { missing, malformed, divergent, notEmpty };
const green =
	missing.length === 0 &&
	malformed.length === 0 &&
	divergent.length === 0 &&
	notEmpty.length === 0;
const roster = {
	required: REQUIRED_MARKERS.length,
	executed: REQUIRED_MARKERS.length - missing.length,
	compared:
		REQUIRED_MARKERS.length -
		missing.length -
		divergent.length -
		malformed.length,
	passed: green ? REQUIRED_MARKERS.length - missing.length : 0,
	problems,
	rows,
};
const out = join(evidenceDir, "c13-w2-observer-roster.json");
writeFileSync(out, `${JSON.stringify(roster, null, 2)}\n`);
console.log(
	`OPD01C9C1C13_OBSERVER_ROSTER=${JSON.stringify({
		required: roster.required,
		executed: roster.executed,
		compared: roster.compared,
		passed: roster.passed,
		problems,
	})}`,
);
process.exit(green ? 0 : 1);
