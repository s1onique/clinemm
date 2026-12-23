// ACT-CLINEMM-CCC-01-C2-INTEGRATED-CONTINUITY-QUALIFICATION-CLOSURE-01
// CCC-C2 — FAIL-CLOSED DAFNY + ALIGNED EXECUTABLE CORRESPONDENCE RUNNER.
//
// Verification-only tooling. It proves nothing itself. It runs the PINNED Dafny
// toolchain against the CCC-C2 kernel and its executable anti-vacuity harness and
// compares the kernel's own PRODUCED rows against the REAL production functions
// evaluated on the SAME semantic corpus (case identities F5A-F5G):
//
//   baseline   `dafny verify` on the CCC-C2 kernel reports 0 errors and at least
//              the frozen verified floor.
//   audit      comment-stripped kernel + harness carry none of
//              assume / {:axiom} / {:verify false} / expect / extern.
//   harness    `dafny translate js --include-runtime` (verification ENABLED)
//              exits cleanly; the emitted JS EXECUTES under bun; its PRODUCED rows
//              EQUAL the frozen expected rows; a deliberately wrong expectation is
//              DISTINGUISHED.
//   correspond the model's PRODUCED outcome for each F5 case is compared with the
//              REAL production outcome for the SAME transformation:
//                - projectSessionCompactionState
//                - canonicalSourcePrefixKey
//                - FileSessionService (session-scoped sidecar ownership, F5F)
//   mutants    disposable copies of the kernel — the CCC-C1 semantic mutants plus
//              the NEW C2 discriminator (ID-only prefix comparator, M06) — each
//              FAIL verification with a genuine semantic error.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/ccc01c2.correspondence.ts \
//     --out-dir <evidence-dir>/formal

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL = join(HERE, "ccc01c2.resume-compaction-continuity.dfy");
const HARNESS = join(HERE, "ccc01c2.execution-harness.dfy");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun");
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun");
const VERIFIED_FLOOR = 68;

function arg(name: string): string | null {
	const i = process.argv.indexOf(name);
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null;
}
const OUT_DIR = resolve(
	REPO,
	arg("--out-dir") ??
		"tools/formal-verification/verification/ccc01c2.correspondence-receipt",
);
mkdirSync(OUT_DIR, { recursive: true });

function sha256(data: string | Buffer): string {
	return createHash("sha256").update(data).digest("hex");
}

function run(cmd: string, args: string[]) {
	const r = spawnSync(cmd, args, {
		cwd: REPO,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	return {
		status: r.status ?? -1,
		stdout: r.stdout ?? "",
		stderr: r.stderr ?? "",
		combined: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	};
}

const decisions: Array<{ id: string; pass: boolean; detail: string }> = [];
function decide(id: string, pass: boolean, detail: string) {
	decisions.push({ id, pass, detail });
	console.log(`${pass ? "PASS" : "FAIL"} ${id} — ${detail}`);
}

const cleanSource = (text: string) =>
	text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

// ---------------------------------------------------------------- baseline
const baseline = run(DAFNY, ["verify", MODEL]);
const verifiedMatch = /finished with (\d+) verified, (\d+) errors/.exec(
	baseline.combined,
);
const verified = verifiedMatch ? Number(verifiedMatch[1]) : -1;
const errors = verifiedMatch ? Number(verifiedMatch[2]) : -1;
decide(
	"baseline",
	errors === 0 && verified >= VERIFIED_FLOOR,
	`verified=${verified} errors=${errors} floor=${VERIFIED_FLOOR}`,
);

// ------------------------------------------------------------------- audit
const forbidden = ["assume", "{:axiom}", "{:verify false}", "expect", "extern"];
const kernelText = cleanSource(readFileSync(MODEL, "utf8"));
const harnessText = cleanSource(readFileSync(HARNESS, "utf8"));
const hits = forbidden.filter(
	(tok) => kernelText.includes(tok) || harnessText.includes(tok),
);
decide("audit", hits.length === 0, `forbidden_hits=${hits.join(",") || "none"}`);

// ----------------------------------------------------------------- harness
const workDir = mkdtempSync(join(tmpdir(), "ccc01c2-correspondence-"));
const outBase = join(workDir, "ccc01c2witness");
const translate = run(DAFNY, [
	"translate",
	"js",
	"--include-runtime",
	HARNESS,
	"-o",
	outBase,
]);
const jsPath = `${outBase}.js`;
const harnessExecuted =
	translate.status === 0 && existsSync(jsPath)
		? run(BUN, [jsPath])
		: { status: -1, stdout: "", stderr: translate.combined, combined: "" };
const producedRows = harnessExecuted.stdout
	.trim()
	.split("\n")
	.map((l) => l.trim())
	.filter(Boolean);

const FROZEN_ROWS = [
	"F5A|adopt=SUMMARY|u2,a3,t4",
	"F5B|adopt=NONE",
	"F5C_ROLE|adopt=NONE",
	"F5C_DURABLE|adopt=NONE",
	"F5D|adopt=SUMMARY|u2,a3,t4",
	"F5E_TRUNC|adopt=NONE",
	"F5E_CARDINALITY|adopt=NONE",
	"F5E_REORDER|adopt=NONE",
	"F5E_EQUAL_SWAP|adopt=SUMMARY|u2,a3,t4",
	"F5E_EQUAL_SWAP|identityConserved=true",
	"F5GAP|transportIdEqual=true|canonicalEqual=false",
	"F5F_FOREIGN|adopt=NONE",
	"F5F_PURE|project=SUMMARY|u2,a3,t4",
	"F5G_APPEND|adopt=SUMMARY|u2,a3,t4,tail-u,tail-a",
	"F1_ACK|ok=true|rev=1",
	"F1_REFUSED|ok=false|rev=0",
	"F1_CANCELLED|ok=false|rev=0",
	"F1_CANCEL_PRIOR|ok=false|rev=1|retainsPrior=true",
	"F2_RESUME|activationIndependent=true",
	"F2_RESUME|projection=SUMMARY|u2,a3,t4,tail-u,tail-a",
	"F2_RESUME|stateConserved=true",
	"F3_TAIL|tail=u2,a3,t4,tail-u,tail-a",
	"F4_CYCLES|rev=1|history=u0,a1,u2,a3,t4,tail-u,tail-a",
	"F6_BELOW|recompacted=false",
	"F6_AT|recompacted=true",
	"F6_ABOVE|recompacted=true",
	"WIRE|prefixConserved=true",
];
const rowsEqual = JSON.stringify(producedRows) === JSON.stringify(FROZEN_ROWS);
decide(
	"harness",
	harnessExecuted.status === 0 && rowsEqual,
	`rows=${producedRows.length} equal=${rowsEqual}`,
);
const wrongRows = [...FROZEN_ROWS];
wrongRows[1] = "F5B|adopt=SUMMARY|u2,a3,t4";
decide(
	"comparator_control",
	JSON.stringify(producedRows) !== JSON.stringify(wrongRows),
	"a wrong expected row is distinguished",
);

const modelRow = (prefix: string) =>
	producedRows.find((r) => r.startsWith(prefix)) ?? "";
const modelValue = (prefix: string) => {
	const row = modelRow(prefix);
	const eq = row.indexOf("=");
	return eq >= 0 ? row.slice(eq + 1) : "";
};

// ------------------------------------------------------------- production
const sc = await import(
	pathToFileURL(
		join(REPO, "sdk/packages/core/src/session/models/session-compaction.ts"),
	).href
);
const { FileSessionService } = await import(
	pathToFileURL(
		join(
			REPO,
			"sdk/packages/core/src/session/services/file-session-service.ts",
		),
	).href
);

type PM = {
	role: "user" | "assistant";
	content: string;
	id: string;
	ts?: number;
	metrics?: Record<string, number>;
};

// The SAME semantic corpus as the model harness (contents u0,a1,u2,a3,t4;
// prefix boundary 2; summary content SUMMARY; tail contents tail-u,tail-a).
const h: PM[] = [
	{ role: "user", content: "u0", id: "u0", ts: 1, metrics: { inputTokens: 10 } },
	{ role: "assistant", content: "a1", id: "a1", ts: 2, metrics: { inputTokens: 11 } },
	{ role: "user", content: "u2", id: "u2", ts: 3, metrics: { inputTokens: 12 } },
	{ role: "assistant", content: "a3", id: "a3", ts: 4, metrics: { inputTokens: 13 } },
	{ role: "user", content: "t4", id: "t4", ts: 5, metrics: { inputTokens: 14 } },
];
const summary: PM[] = [
	{ role: "assistant", content: "SUMMARY", id: "sum", ts: 6, metrics: { inputTokens: 16 } },
];
const tail: PM[] = [
	{ role: "user", content: "tail-u", id: "t5", ts: 7, metrics: { inputTokens: 17 } },
	{ role: "assistant", content: "tail-a", id: "t6", ts: 8, metrics: { inputTokens: 18 } },
];
const B = 2;
const updatedAt = "2026-01-01T00:00:00.000Z";

const contentOf = (m: PM) =>
	typeof m.content === "string" ? m.content : JSON.stringify(m.content);
const joined = (ms: PM[]) => ms.map(contentOf).join(",");
const outcome = (state: { messages: PM[] }, projected: PM[] | undefined) => {
	if (projected === undefined) return "NONE";
	const n = state.messages.length;
	return `${joined(projected.slice(0, n))}|${joined(projected.slice(n))}`;
};
const buildState = (source: PM[], blocked: PM[] = summary) =>
	sc.createSessionCompactionState({
		sourceMessages: source as never,
		compactedMessages: blocked as never,
		updatedAt,
	}) as unknown as { messages: PM[]; source_message_count: number };

const state = buildState(h.slice(0, B));
const project = (st: { messages: PM[] }, msgs: PM[]) =>
	outcome(
		st,
		sc.projectSessionCompactionState(st as never, msgs as never) as unknown as
			| PM[]
			| undefined,
	);

const hB = h.map((m, i) => (i === 1 ? { ...m, content: "a1-MUTATED" } : m));
const hCRole = h.map((m, i) => (i === 1 ? { ...m, role: "user" as const } : m));
const hCDur = h.map((m, i) =>
	i === 1 ? { ...m, metrics: { inputTokens: 99 } } : m,
);
const hD = h.map((m, i) => ({ ...m, id: `regen-${i}`, ts: 100 + i }));
const hEq: PM[] = [
	{ role: "user", content: "same", id: "e0", ts: 11, metrics: { inputTokens: 7 } },
	{ role: "user", content: "same", id: "e1", ts: 12, metrics: { inputTokens: 7 } },
	h[2]!,
	h[3]!,
	h[4]!,
];
const stateEq = buildState(hEq.slice(0, B));
const swappedEq = [hEq[1]!, hEq[0]!, hEq[2]!, hEq[3]!, hEq[4]!];
const stateOver1 = buildState(h.slice(0, 1));
const forgedCardinality = {
	...stateOver1,
	source_message_count: B,
} as unknown as { messages: PM[] };
const swappedH = [h[1]!, h[0]!, h[2]!, h[3]!, h[4]!];

const prefixKey = (ms: PM[]) =>
	sc.canonicalSourcePrefixKey(ms as never) as unknown as string;

const prodOutcome: Record<string, string> = {
	"F5A|adopt": project(state, h),
	"F5B|adopt": project(state, hB),
	"F5C_ROLE|adopt": project(state, hCRole),
	"F5C_DURABLE|adopt": project(state, hCDur),
	"F5D|adopt": project(state, hD),
	"F5E_TRUNC|adopt": project(state, h.slice(0, 1)),
	"F5E_CARDINALITY|adopt": project(forgedCardinality, h),
	"F5E_REORDER|adopt": project(state, swappedH),
	"F5E_EQUAL_SWAP|adopt": project(stateEq, swappedEq),
	"F5E_EQUAL_SWAP|identityConserved": String(
		prefixKey(swappedEq) === prefixKey(hEq),
	),
	"F5G_APPEND|adopt": project(state, [...h, ...tail]),
};

// F5F — the ACTUAL ownership boundary: the sidecar is session-scoped on disk.
const ownerDir = mkdtempSync(join(tmpdir(), "ccc01c2-owner-"));
let foreignOwnerOutcome = "NONE";
try {
	const service = new FileSessionService(ownerDir);
	await service.persistSessionCompactionState("session-a", state as never);
	const fresh = new FileSessionService(ownerDir);
	const sameSession = await fresh.readSessionCompactionState("session-a");
	const foreignSession =
		await fresh.readSessionCompactionState("session-foreign");
	foreignOwnerOutcome =
		sameSession !== undefined && foreignSession === undefined
			? "NONE"
			: `LEAK:same=${sameSession !== undefined},foreign=${foreignSession !== undefined}`;
} catch (error) {
	foreignOwnerOutcome = `ERROR:${(error as Error).message.slice(0, 80)}`;
}
prodOutcome["F5F_FOREIGN|adopt"] = foreignOwnerOutcome;
prodOutcome["F5F_PURE|project"] = project(state, h);
rmSync(ownerDir, { recursive: true, force: true });

// F5GAP — the exact CCC-C1 abstraction gap, on BOTH sides: the transport
// occurrence identity cannot distinguish the F5B content mutation while the
// canonical prefix identity does.
const modelGap = modelRow("F5GAP").slice("F5GAP|".length);
const prodGap =
	`transportIdEqual=${hB.map((m) => m.id).join(",") === h.map((m) => m.id).join(",")}` +
	`|canonicalEqual=${prefixKey(hB.slice(0, B)) === prefixKey(h.slice(0, B))}`;
decide(
	"correspond_F5GAP",
	modelGap === prodGap && modelGap.length > 0,
	`model=${modelGap} production=${prodGap}`,
);

let correspondenceOk = true;
for (const [key, prod] of Object.entries(prodOutcome)) {
	const model = modelValue(key);
	const same = model === prod;
	if (!same) correspondenceOk = false;
	decide(
		`correspond_${key.replace(/[|=]/g, "_")}`,
		same,
		`model=${model} production=${prod}`,
	);
}
decide(
	"correspondence_all_aligned",
	correspondenceOk,
	`${Object.keys(prodOutcome).length} shared semantic cases`,
);

// ---------------------------------------------------------------- mutants
const MUTANTS: Array<{ id: string; from: string; to: string; property: string }> =
	[
		{
			id: "M01_INSTALL_ON_REFUSAL",
			from: "if authorized && candidateValid && outcome == Installed then",
			to: "if authorized && candidateValid then",
			property: "F1 refused install must retain prior",
		},
		{
			id: "M02_OWNER_IGNORED",
			from: "if o == owner && (if b <= |H| then pf == PrefixIdentity(H, b) else false) then",
			to: "if (if b <= |H| then pf == PrefixIdentity(H, b) else false) then",
			property: "F5F foreign owner must be rejected at admission",
		},
		{
			id: "M03_TAIL_DROPPED",
			from: "if b <= |H| then H[b..] else []",
			to: "[]",
			property: "F3 projection must retain the ordered tail",
		},
		{
			id: "M04_GATE_ALWAYS_COMPACT",
			from: "inputEstimate >= effectiveTrigger",
			to: "true",
			property: "F6 below-trigger must not authorize fresh compaction",
		},
		{
			id: "M05_PREFIX_IGNORED",
			from:
				"  case Committed(o, b, pf, sum, rev) =>\n    o == owner && (if b <= |H| then pf == PrefixIdentity(H, b) else false)\n}",
			to: "  case Committed(o, b, pf, sum, rev) =>\n    o == owner\n}",
			property: "F5 changed canonical prefix must be rejected",
		},
		{
			// NEW C2 discriminator: replace the content-sensitive canonical
			// projection with an ID-ONLY projection (role + envelope id). The
			// same-ID content mutation must then be (wrongly) ADMITTED, so the
			// strengthened F5B lemma must FAIL verification for that reason.
			id: "M06_ID_ONLY_COMPARATOR",
			from: "function CanonicalOf(m: Message): CanonicalValue {\n  m.canonical\n}",
			to: 'function CanonicalOf(m: Message): CanonicalValue {\n  CanonicalValue(m.canonical.role, "", m.envelope.id.v)\n}',
			property: "F5B same-ID content mutation must be rejected by the identity",
		},
	];
const modelSource = readFileSync(MODEL, "utf8");
const mutantRows: Array<{ id: string; killed: boolean; detail: string }> = [];
for (const m of MUTANTS) {
	const occurrences = modelSource.split(m.from).length - 1;
	if (occurrences !== 1) {
		mutantRows.push({
			id: m.id,
			killed: false,
			detail: `mutation anchor occurs ${occurrences} times`,
		});
		continue;
	}
	const dir = mkdtempSync(join(tmpdir(), "ccc01c2-mutant-"));
	const mutatedPath = join(dir, "model.dfy");
	writeFileSync(mutatedPath, modelSource.replace(m.from, m.to));
	const r = run(DAFNY, ["verify", mutatedPath]);
	const genuine = /Error:/.test(r.combined) && !/parse error/.test(r.combined);
	const firstError = (r.combined.match(/Error:[^\n]*/) ?? [""])[0];
	mutantRows.push({
		id: m.id,
		killed: genuine,
		detail: genuine
			? `verification failed: ${firstError.slice(0, 140)}`
			: `NOT KILLED by a semantic error (${m.property})`,
	});
	rmSync(dir, { recursive: true, force: true });
}
decide(
	"mutants",
	mutantRows.every((m) => m.killed),
	mutantRows
		.map((m) => `${m.id}:${m.killed ? "killed" : "SURVIVED"}`)
		.join(","),
);

// ---------------------------------------------------------------- receipt
const allPass = decisions.every((d) => d.pass);
const receipt = {
	act: "ACT-CLINEMM-CCC-01-C2-INTEGRATED-CONTINUITY-QUALIFICATION-CLOSURE-01",
	runner_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	model_path:
		"tools/formal-verification/verification/ccc01c2.resume-compaction-continuity.dfy",
	model_sha256: sha256(readFileSync(MODEL)),
	harness_path:
		"tools/formal-verification/verification/ccc01c2.execution-harness.dfy",
	harness_sha256: sha256(readFileSync(HARNESS)),
	toolchain: {
		dafny_version: run(DAFNY, ["--version"]).stdout.trim().split("\n")[0],
		bun_version: run(BUN, ["--version"]).stdout.trim(),
	},
	baseline: { verified, errors, floor: VERIFIED_FLOOR },
	produced_rows: producedRows,
	frozen_rows: FROZEN_ROWS,
	production_outcomes: prodOutcome,
	mutants: mutantRows,
	decisions,
	conclusion: allPass ? "CCC01_C2_FORMAL_CORRESPONDENCE_PASS" : "FAIL_CLOSED",
};
writeFileSync(
	join(OUT_DIR, "ccc01c2.correspondence-receipt.json"),
	`${JSON.stringify(receipt, null, 2)}\n`,
);
rmSync(workDir, { recursive: true, force: true });
console.log(
	allPass
		? "CCC01_C2_FORMAL_CORRESPONDENCE_PASS"
		: "CCC01_C2_FORMAL_CORRESPONDENCE_FAIL",
);
process.exit(allPass ? 0 : 1);
