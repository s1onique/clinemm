/**
 * ACT-CLINEMM-ACE-02-C6 — REAL-PANEL QUALIFYING CORRESPONDENCE RUNNER.
 *
 * Spawns the C6 real-panel child for the three declared roles, builds the
 * `ace02c6.expectation/1` spec and the `ace02c6.receipts/1` receipts from the
 * ACTUAL child runs (measured emission counts, real stdout/stderr/rows digests,
 * fresh per-child invocation identities), then runs the AUTHORITATIVE C6
 * qualifying entrypoint (ace02c6.qualifying-admission.ts) over the frozen
 * declared manifest.
 *
 * The declared key ownership is a DECLARED PARTITION of the 24 declared keys:
 * runtime-core owns the 14 core keys, runtime-receiving owns the 10 receiving
 * keys, the oracle owns all 24. It is declared here, not derived from the rows.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ACT =
	"ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";
const EVID = join(".factory/evidence", ACT, "w2");
const OUT = join(EVID, "panel");
mkdirSync(OUT, { recursive: true });

const CHILD = "tools/formal-verification/verification/ace02c6.panel-child.ts";
const C5 =
	"tools/formal-verification/verification/ace02c5.strict-comparator.ts";
const C6 =
	"tools/formal-verification/verification/ace02c6.qualifying-admission.ts";
const SELF =
	"tools/formal-verification/verification/ace02c6.panel-qualification.ts";
const CORE_WITNESS =
	"sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts";
const RECV_WITNESS =
	"apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts";
const HARNESS =
	"tools/formal-verification/verification/ace02c5.correspondence-harness.dfy";
const C2INCLUDE =
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy";
const MANIFEST = join(EVID, "ace02c6.manifest.json");

const sha = (b: string | Buffer) =>
	createHash("sha256").update(b).digest("hex");
const git = (args: string[]) =>
	spawnSync("git", args, {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	}).stdout.trim();

const HEAD = git(["rev-parse", "HEAD"]);
const TREE = git(["rev-parse", "HEAD^{tree}"]);
if (HEAD === "" || TREE === "") {
	process.stderr.write("cannot resolve git subject\n");
	process.exit(1);
}

// The declared key ownership is a DECLARED PARTITION of the manifest keys by
// the manifest's declared `family` field — NOT derived from the emitted rows:
// the core families belong to runtime-core, the receiving families to
// runtime-receiving, and the compiled oracle owns every declared key.
const manifestBytes = readFileSync(MANIFEST, "utf8");
const manifest = JSON.parse(manifestBytes) as {
	rows: Array<{ key: string; family: string }>;
};
const CORE_FAMILIES = [
	"P01",
	"P02",
	"P03",
	"P04",
	"N01",
	"N02",
	"N03",
	"N04",
	"N10",
	"N02/Q2",
];
const RECV_FAMILIES = [
	"Q3/P01",
	"N05",
	"N06/Q3",
	"N07",
	"N08",
	"N09",
	"F01",
	"F02",
	"F03",
	"F04",
];
const CORE_KEYS = manifest.rows
	.filter((r) => CORE_FAMILIES.includes(r.family))
	.map((r) => r.key);
const RECV_KEYS = manifest.rows
	.filter((r) => RECV_FAMILIES.includes(r.family))
	.map((r) => r.key);
const ORACLE_KEYS = manifest.rows.map((r) => r.key);
if (
	CORE_KEYS.length !== 14 ||
	RECV_KEYS.length !== 10 ||
	ORACLE_KEYS.length !== 24
) {
	process.stderr.write(
		`declared partition drift: core=${CORE_KEYS.length} receiving=${RECV_KEYS.length} oracle=${ORACLE_KEYS.length}\n`,
	);
	process.exit(1);
}

const src = (p: string) => ({ path: p, sha256: sha(readFileSync(p)) });

interface RoleSpec {
	kind: string;
	route: string;
	sources: Array<{ path: string; sha256: string }>;
	ownsKeys: string[];
	rowsFile: string;
}

const ROLES: Record<string, RoleSpec> = {
	"runtime-core": {
		kind: "ace02c6-real-panel-core",
		route: "bun <C6 real-panel child: incumbent C4 core panel witness>",
		sources: [src(CHILD), src(CORE_WITNESS)],
		ownsKeys: CORE_KEYS,
		rowsFile: resolve(join(OUT, "runtime-core.rows.jsonl")),
	},
	"runtime-receiving": {
		kind: "ace02c6-real-panel-receiving",
		route: "bun <C6 real-panel child: incumbent C4 receiving panel witness>",
		sources: [src(CHILD), src(RECV_WITNESS)],
		ownsKeys: RECV_KEYS,
		rowsFile: resolve(join(OUT, "runtime-receiving.rows.jsonl")),
	},
	oracle: {
		kind: "ace02c6-compiled-dafny-oracle",
		route: "bun <C6 real-panel child: dafny run --target:py harness>",
		sources: [src(CHILD), src(HARNESS), src(C2INCLUDE)],
		ownsKeys: ORACLE_KEYS,
		rowsFile: resolve(join(OUT, "oracle.rows.jsonl")),
	},
};

const children: Array<Record<string, unknown>> = [];
for (const role of ["runtime-core", "runtime-receiving", "oracle"]) {
	const started = Date.now();
	const r = spawnSync(process.execPath, [CHILD, role], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		timeout: 900000,
	});
	const stdout = r.stdout ?? "";
	const stderr = r.stderr ?? "";
	const kept = stdout.split("\n").filter((l) => l.trim() !== "");
	const rows = kept.length === 0 ? "" : `${kept.join("\n")}\n`;
	const base = join(OUT, role);
	writeFileSync(`${base}.stdout.txt`, stdout);
	writeFileSync(`${base}.stderr.txt`, stderr);
	writeFileSync(`${base}.rows.jsonl`, rows);
	children.push({
		kind: ROLES[role].kind,
		role,
		qualification: "qualifying",
		executable: process.execPath,
		argv: [CHILD, role],
		route: ROLES[role].route,
		runId: `ace02c6-real-panel-run:${process.pid}:${started}`,
		invocationId: `${role}:${process.pid}:${started}:${Math.random()
			.toString(36)
			.slice(2, 10)}`,
		exit: r.status,
		signal: r.signal ?? null,
		error: r.error ? String(r.error) : null,
		timedOut: false,
		elapsedMs: Date.now() - started,
		emissionCount: kept.length,
		rowsPath: `${base}.rows.jsonl`,
		stdoutPath: `${base}.stdout.txt`,
		stderrPath: `${base}.stderr.txt`,
		transportDecode: "bun-jsonl-stdout",
		rowsSha256: sha(rows),
		stdoutSha256: sha(stdout),
		stderrSha256: sha(stderr),
		sources: ROLES[role].sources,
	});
}

const expectation = {
	act: ACT,
	schemaVersion: "ace02c6.expectation/1",
	mode: "qualifying",
	qualification:
		"REAL PANEL — frozen declared manifest over the incumbent C4 real-seam witnesses and the compiled Dafny oracle",
	subject: { head: HEAD, tree: TREE },
	manifest: { path: MANIFEST, sha256: sha(manifestBytes) },
	checker: { path: C5, sha256: sha(readFileSync(C5)) },
	c6Admission: { path: C6, sha256: sha(readFileSync(C6)) },
	runner: { path: SELF, sha256: sha(readFileSync(SELF)) },
	roles: Object.fromEntries(
		Object.entries(ROLES).map(([role, v]) => [
			role,
			{
				kind: v.kind,
				executable: process.execPath,
				argv: [CHILD, role],
				route: v.route,
				sources: v.sources,
				ownsKeys: v.ownsKeys,
				rowsFile: v.rowsFile,
			},
		]),
	),
};
const expectationPath = join(OUT, "panel.expectation.json");
writeFileSync(expectationPath, `${JSON.stringify(expectation, null, 2)}\n`);

const receiptsPath = join(OUT, "panel.receipts.json");
writeFileSync(
	receiptsPath,
	`${JSON.stringify(
		{
			act: ACT,
			schemaVersion: "ace02c6.receipts/1",
			mode: "qualifying",
			qualification: "REAL PANEL receipts",
			subject: { head: HEAD, tree: TREE },
			manifest: { path: MANIFEST, sha256: sha(manifestBytes) },
			checker: { path: C5, sha256: sha(readFileSync(C5)) },
			children,
		},
		null,
		2,
	)}\n`,
);

const verdictPath = join(OUT, "panel.verdict.json");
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
		join(OUT, "runtime-core.rows.jsonl"),
		"--runtime",
		join(OUT, "runtime-receiving.rows.jsonl"),
		"--oracle",
		join(OUT, "oracle.rows.jsonl"),
		"--mode",
		"qualifying",
		"--repo",
		".",
		"--verdict",
		verdictPath,
	],
	{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900000 },
);
process.stdout.write(q.stdout ?? "");
process.stderr.write(q.stderr ?? "");
process.stdout.write(
	`\nACE02C6_PANEL_QUALIFYING_EXIT=${String(q.status)}\nACE02C6_PANEL_EMISSIONS=${children
		.map((c) => `${String(c.role)}:${String(c.emissionCount)}`)
		.join(",")}\n`,
);
process.exit(q.status === 0 ? 0 : 1);
