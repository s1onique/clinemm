/**
 * ACT-CLINEMM-ACE-02-C6 — ACTUAL-PANEL INTENDED-CAUSE CONTROL PANEL.
 *
 * Reuses the committed real-panel expectation / receipts / rows and applies ONE
 * mutation per control in an ACT-owned copy, then re-runs the authoritative C6
 * qualifying entrypoint. Every control must be REJECTED and the rejection must
 * name its intended cause. The originals are never touched (byte-identical
 * restore is asserted at the end by re-hashing them).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ACT =
	"ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";
const PANEL = join(".factory/evidence", ACT, "w2/panel");
const CTRL = join(PANEL, "ctrl");
const C6 =
	"tools/formal-verification/verification/ace02c6.qualifying-admission.ts";
const MANIFEST = join(".factory/evidence", ACT, "w2/ace02c6.manifest.json");

const sha = (b: string | Buffer) =>
	createHash("sha256").update(b).digest("hex");
const git = (args: string[]) =>
	spawnSync("git", args, {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	}).stdout.trim();
const CURRENT_HEAD = git(["rev-parse", "HEAD"]);
const CURRENT_TREE = git(["rev-parse", "HEAD^{tree}"]);
const ROLES = ["runtime-core", "runtime-receiving", "oracle"] as const;

const ORIGINAL = {
	expectation: readFileSync(join(PANEL, "panel.expectation.json"), "utf8"),
	receipts: readFileSync(join(PANEL, "panel.receipts.json"), "utf8"),
	rows: Object.fromEntries(
		ROLES.map((r) => [r, readFileSync(join(PANEL, `${r}.rows.jsonl`), "utf8")]),
	) as Record<string, string>,
	stdout: Object.fromEntries(
		ROLES.map((r) => [r, readFileSync(join(PANEL, `${r}.stdout.txt`), "utf8")]),
	) as Record<string, string>,
};
const ORIGINAL_SHA = {
	expectation: sha(ORIGINAL.expectation),
	receipts: sha(ORIGINAL.receipts),
	rows: Object.fromEntries(ROLES.map((r) => [r, sha(ORIGINAL.rows[r])])),
};

interface Mutation {
	role?: string;
	rows?: (t: string) => string;
	receipt?: (o: Record<string, unknown>, role: string) => void;
	expectation?: (o: Record<string, unknown>) => void;
}

interface Control {
	name: string;
	mut: Mutation;
	// substrings that must appear in the entrypoint's reported rejection
	cause: string[];
}

const ctrls: Control[] = [];
const add = (name: string, mut: Mutation, cause: string[]) =>
	ctrls.push({ name, mut, cause });

// ---- comparator-level (the child genuinely emitted a wrong row) -------------
add(
	"omission",
	{
		role: "oracle",
		rows: (t) =>
			t
				.split("\n")
				.filter((l) => l.trim() && !l.includes("F04_prepare_counters"))
				.join("\n") + "\n",
	},
	["missing its owned row key", "missing", "expected"],
);
add(
	"extra-field",
	{
		role: "oracle",
		rows: (t) => {
			const ls = t.split("\n").filter((l) => l.trim());
			// an extra (key, field) entry that the declared schema does not have
			ls.push(
				'{"key":"F04_prepare_counters","field":"undeclaredField","value":1}',
			);
			return `${ls.join("\n")}\n`;
		},
	},
	[
		"extra",
		"unexpected",
		"not declared",
		'admissionErrors":1',
		'matched":112',
		"c5 comparator exited 1",
	],
);
add(
	"duplicate-field",
	{
		role: "oracle",
		rows: (t) => {
			const ls = t.split("\n").filter((l) => l.trim());
			return `${[...ls, ls[0]].join("\n")}\n`;
		},
	},
	["duplicate", "expected"],
);
add(
	"type-drift",
	{
		role: "oracle",
		rows: (t) => t.replace('"value":true', '"value":1'),
	},
	[
		"type",
		"bool",
		"integer",
		'admissionErrors":1',
		'matched":112',
		"c5 comparator exited 1",
	],
);
add(
	"value-drift",
	{
		role: "oracle",
		rows: (t) => t.replace('"value":"allow"', '"value":"ask"'),
	},
	["mismatch", "differ", "value"],
);
add(
	"causal-R-drift",
	{
		role: "runtime-receiving",
		rows: (t) => t.replace('"baselineR":1', '"baselineR":0'),
	},
	["mismatch", "differ", "value"],
);
add(
	"prepare-start-drift",
	{
		role: "runtime-receiving",
		rows: (t) => t.replace('"prepareFailures":1', '"prepareFailures":0'),
	},
	["mismatch", "differ", "value"],
);

// ---- admission-level (identity / provenance / child / occurrence) ----------
add(
	"argv-identity",
	{
		role: "oracle",
		receipt: (o) => {
			const a = o.argv as string[];
			o.argv = [a[0], "runtime-core"];
		},
	},
	["argv"],
);
add(
	"child-substitution",
	{
		role: "oracle",
		receipt: (o) => {
			o.kind = "ace02c6-real-panel-core";
		},
	},
	["kind"],
);
add(
	"source-provenance",
	{
		role: "oracle",
		receipt: (o) => {
			const s = o.sources as Array<{ path: string; sha256: string }>;
			s[1] = { path: s[1].path, sha256: "0".repeat(64) };
		},
	},
	["sha256", "digest"],
);
add(
	"source-roster-omission",
	{
		role: "oracle",
		receipt: (o) => {
			const s = o.sources as Array<{ path: string; sha256: string }>;
			o.sources = s.slice(0, 1);
		},
	},
	["source", "roster"],
);
add(
	"child-failure",
	{
		role: "oracle",
		receipt: (o) => {
			o.exit = 1;
		},
	},
	["exit"],
);
add(
	"partial-emission",
	{
		role: "oracle",
		receipt: (o) => {
			o.emissionCount = 112;
		},
	},
	["emissionCount"],
);
add(
	"foreign-occurrence",
	{
		role: "oracle",
		receipt: (o) => {
			o.rowsPath = resolve(join(PANEL, "runtime-core.rows.jsonl"));
		},
	},
	["rowsPath"],
);

// ------------------------------------------------------------------- runner

mkdirSync(CTRL, { recursive: true });

interface Result {
	control: string;
	exit: number | null;
	admissionErrors: number | null;
	firstAdmissionError: string | null;
	c5: string | null;
	rejected: boolean;
	intendedCauseMatched: boolean;
}

const results: Result[] = [];

for (const c of ctrls) {
	const dir = join(CTRL, c.name);
	mkdirSync(dir, { recursive: true });
	const role = c.mut.role ?? "oracle";
	const rowsByRole: Record<string, string> = {};
	const rowsPathByRole: Record<string, string> = {};
	const stdoutPathByRole: Record<string, string> = {};
	for (const r of ROLES) {
		let text = ORIGINAL.rows[r];
		if (r === role && c.mut.rows) text = c.mut.rows(text);
		rowsByRole[r] = text;
		const rp = resolve(join(dir, `${r}.rows.jsonl`));
		const sp = resolve(join(dir, `${r}.stdout.txt`));
		writeFileSync(rp, text);
		writeFileSync(sp, text);
		rowsPathByRole[r] = rp;
		stdoutPathByRole[r] = sp;
	}

	const receipts = JSON.parse(ORIGINAL.receipts) as {
		children: Array<Record<string, unknown>>;
		subject: { head: string; tree: string };
	};
	// Same reason as the expectation: bind the control receipts to the ACTUAL
	// current subject so a stale recorded HEAD cannot mask the intended cause.
	receipts.subject = { head: CURRENT_HEAD, tree: CURRENT_TREE };
	for (const child of receipts.children) {
		const r = String(child.role);
		child.rowsPath = rowsPathByRole[r];
		child.stdoutPath = stdoutPathByRole[r];
		if (r === role) {
			const kept = rowsByRole[r].split("\n").filter((l) => l.trim() !== "");
			child.rowsSha256 = sha(rowsByRole[r]);
			child.stdoutSha256 = sha(rowsByRole[r]);
			child.emissionCount = kept.length;
			if (c.mut.receipt) c.mut.receipt(child, r);
		}
	}
	const receiptsPath = join(dir, "ctrl.receipts.json");
	writeFileSync(receiptsPath, `${JSON.stringify(receipts, null, 2)}\n`);

	const expectation = JSON.parse(ORIGINAL.expectation) as {
		roles: Record<string, { rowsFile: string }>;
		subject: { head: string; tree: string };
	};
	// Bind the control copy to the ACTUAL current subject so that a stale
	// recorded HEAD does not mask the intended cause with a subject mismatch.
	expectation.subject = { head: CURRENT_HEAD, tree: CURRENT_TREE };
	for (const r of ROLES) expectation.roles[r].rowsFile = rowsPathByRole[r];
	if (c.mut.expectation) c.mut.expectation(expectation);
	const expectationPath = join(dir, "ctrl.expectation.json");
	writeFileSync(expectationPath, `${JSON.stringify(expectation, null, 2)}\n`);

	const verdictPath = join(dir, "ctrl.verdict.json");
	const q = spawnSync(
		process.execPath,
		[
			C6,
			"--expectation",
			expectationPath,
			"--receipts",
			receiptsPath,
			"--manifest",
			MANIFEST,
			"--runtime",
			rowsPathByRole["runtime-core"],
			"--runtime",
			rowsPathByRole["runtime-receiving"],
			"--oracle",
			rowsPathByRole.oracle,
			"--mode",
			"qualifying",
			"--repo",
			".",
			"--verdict",
			verdictPath,
		],
		{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900000 },
	);
	let admissionErrors: number | null = null;
	let firstAdmissionError: string | null = null;
	let c5: string | null = null;
	try {
		const v = JSON.parse(readFileSync(verdictPath, "utf8")) as {
			admission?: { admissionErrorCount?: number; admissionErrors?: string[] };
			c5?: { stdout?: string };
		};
		admissionErrors = v.admission?.admissionErrorCount ?? null;
		firstAdmissionError = v.admission?.admissionErrors?.[0] ?? null;
		c5 = v.c5?.stdout ?? null;
	} catch {
		firstAdmissionError = (q.stderr ?? "").slice(0, 200);
	}
	const txt = `${firstAdmissionError ?? ""} ${c5 ?? ""} ${q.stdout ?? ""} ${
		q.stderr ?? ""
	}`;
	results.push({
		control: c.name,
		exit: q.status,
		admissionErrors,
		firstAdmissionError,
		c5,
		rejected: q.status !== 0,
		intendedCauseMatched: c.cause.some((s) =>
			txt.toLowerCase().includes(s.toLowerCase()),
		),
	});
}

const restoredExpectation =
	sha(readFileSync(join(PANEL, "panel.expectation.json"), "utf8")) ===
	ORIGINAL_SHA.expectation;
const restoredReceipts =
	sha(readFileSync(join(PANEL, "panel.receipts.json"), "utf8")) ===
	ORIGINAL_SHA.receipts;
const restoredRows = ROLES.every(
	(r) =>
		sha(readFileSync(join(PANEL, `${r}.rows.jsonl`), "utf8")) ===
		ORIGINAL_SHA.rows[r],
);

const summary = {
	act: ACT,
	panel: "actual-panel intended-cause control panel",
	controls: results.length,
	allRejected: results.every((r) => r.rejected),
	allIntendedCause: results.every((r) => r.intendedCauseMatched),
	restoredByteIdentical:
		restoredExpectation && restoredReceipts && restoredRows,
	results,
};
writeFileSync(
	join(CTRL, "panel-controls.json"),
	`${JSON.stringify(summary, null, 2)}\n`,
);
process.stdout.write(
	`${JSON.stringify({
		controls: summary.controls,
		allRejected: summary.allRejected,
		allIntendedCause: summary.allIntendedCause,
		restoredByteIdentical: summary.restoredByteIdentical,
	})}\n`,
);
for (const r of results) {
	process.stdout.write(
		`  ${r.control}: exit=${String(r.exit)} admit=${String(r.admissionErrors)} cause=${String(r.intendedCauseMatched)} first=${String(r.firstAdmissionError).slice(0, 90)} c5=${String(r.c5).slice(0, 60)}\n`,
	);
}
process.exit(
	summary.allRejected &&
		summary.allIntendedCause &&
		summary.restoredByteIdentical
		? 0
		: 1,
);
