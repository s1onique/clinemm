/**
 * ACT-CLINEMM-TDI-01-C3 — bounded TDI composed-proof campaign runner.
 *
 * Invocation (inside the pinned nix shell):
 *   bun tools/formal-verification/verification/tdi01c3.composed.campaign.ts \
 *     --ref <QUALIFYING_COMMIT> --out-dir <ACT-owned invocation dir>
 *
 * It executes the fixed phase roster on the EXACT committed subject and writes
 * the machine-readable receipt into the ACT-owned invocation root. It never
 * mutates the subject and never asserts CURRENT.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	TDI01_C3_COMPOSED_RECEIPT_FILENAME,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SOURCE_INPUTS,
	TDI01_C3_COMPOSED_SUBJECT_ID,
	TDI01_C3_FINAL_PHASE_ID,
} from "./tdi01c3.composed.roster.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const VERIF_DIR = join(REPO_ROOT, "tools/formal-verification/verification");

const sha256 = (b: Buffer | string): string =>
	createHash("sha256").update(b).digest("hex");

function sh(
	cmd: string,
	args: string[],
	cwd: string,
	env?: Record<string, string>,
): { exit: number; out: string } {
	const r = spawnSync(cmd, args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, ...(env ?? {}) },
		timeout: 1_800_000,
		maxBuffer: 64 * 1024 * 1024,
	});
	const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
	return { exit: r.status === null ? 1 : r.status, out };
}

function toolVersion(cmd: string, args: string[]): string | null {
	const r = sh(cmd, args, REPO_ROOT);
	const m = /\d+\.\d+\.\d+/.exec(r.out);
	return m === null ? null : m[0];
}

function parseNixpkgsRev(text: string): string | null {
	try {
		const j = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = j.nodes ?? {};
		const direct = nodes["nixpkgs"];
		if (typeof direct?.locked?.rev === "string" && direct.locked.rev.length > 0) {
			return direct.locked.rev;
		}
		for (const node of Object.values(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && typeof node.locked.rev === "string") {
				return node.locked.rev;
			}
		}
		return null;
	} catch {
		return null;
	}
}

interface Args {
	ref: string;
	outDir: string;
}

function parseArgs(argv: readonly string[]): Args | null {
	let ref = "";
	let outDir = "";
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--ref") ref = argv[++i] ?? "";
		else if (argv[i] === "--out-dir") outDir = argv[++i] ?? "";
	}
	if (!/^[0-9a-f]{40}$/.test(ref)) return null;
	if (outDir.length === 0 || isAbsolute(outDir) || outDir.split("/").includes(".."))
		return null;
	return { ref, outDir };
}

function main(): number {
	const args = parseArgs(process.argv.slice(2));
	if (args === null) {
		console.error("args: --ref <40hex> --out-dir <relative ACT-owned dir>");
		return 2;
	}
	if (!args.outDir.startsWith(`${TDI01_C3_COMPOSED_EVIDENCE_ROOT}/`)) {
		console.error(`out-dir not confined to ${TDI01_C3_COMPOSED_EVIDENCE_ROOT}`);
		return 2;
	}
	const head = sh("git", ["rev-parse", "HEAD"], REPO_ROOT).out.trim();
	const tree = sh("git", ["rev-parse", "HEAD^{tree}"], REPO_ROOT).out.trim();
	const dirty = sh("git", ["status", "--porcelain"], REPO_ROOT).out.trim();
	if (head !== args.ref || !/^[0-9a-f]{40}$/.test(tree) || dirty.length > 0) {
		console.error(`subject mismatch: HEAD=${head} tree=${tree} dirty=${dirty.length}`);
		return 1;
	}
	const outDirAbs = join(REPO_ROOT, args.outDir);
	mkdirSync(join(outDirAbs, "oracle"), { recursive: true });

	const recordedInputs: Record<string, string> = {};
	for (const s of TDI01_C3_COMPOSED_SOURCE_INPUTS) {
		try {
			recordedInputs[s.path] = sha256(readFileSync(join(REPO_ROOT, s.path)));
		} catch {
			console.error(`required input unreadable: ${s.path}`);
			return 1;
		}
	}

	const dafny = toolVersion("dafny", ["--version"]);
	const solver = toolVersion("z3", ["--version"]);
	const node = toolVersion("node", ["--version"]);
	if (dafny === null || solver === null || node === null) {
		console.error(`toolchain identity unestablished: ${dafny}/${solver}/${node}`);
		return 1;
	}
	const flakeLockText = readFileSync(
		join(REPO_ROOT, "tools/formal-verification/flake.lock"),
		"utf8",
	);
	const nixpkgsRev = parseNixpkgsRev(flakeLockText);
	if (nixpkgsRev === null) {
		console.error("flake.lock nixpkgs rev not established");
		return 1;
	}

	const phases: Array<{ id: string; exit: number; detail: string }> = [];

	// ---- phase MODEL_VERIFY ------------------------------------------------
	let modelExit = 1;
	let modelDetail = "";
	{
		const r = sh(
			"dafny",
			["verify", "tdi01.toolchain-dependency-injection.dfy"],
			VERIF_DIR,
		);
		writeFileSync(join(outDirAbs, "model.verify.log"), r.out);
		const m = /(\d+)\s+verified,\s*(\d+)\s+errors?/.exec(r.out);
		if (r.exit === 0 && m !== null && Number(m[2]) === 0) {
			modelExit = 0;
			modelDetail = `${m[1]} verified, 0 errors`;
		} else {
			modelDetail = `verify exit=${r.exit} summary=${m === null ? "none" : m[0]}`;
		}
		const src = readFileSync(
			join(VERIF_DIR, "tdi01.toolchain-dependency-injection.dfy"),
			"utf8",
		)
			.split("\n")
			.map((l) => l.replace(/\/\/.*$/, ""))
			.join("\n");
		const hit = /\bassume\b|\baxiom\b|\bextern\b|verify\s+false/.exec(src);
		writeFileSync(
			join(outDirAbs, "model.lexical-guard.log"),
			hit === null ? "lexical-guard: clean\n" : `lexical-guard: finding ${hit[0]}\n`,
		);
		if (hit !== null) {
			modelExit = 1;
			modelDetail = `${modelDetail}; lexical-guard finding ${hit[0]}`;
		}
	}
	phases.push({ id: "MODEL_VERIFY", exit: modelExit, detail: modelDetail });

	// ---- phase MODEL_AUDIT -------------------------------------------------
	// Q2: GENUINE pinned `dafny audit` on the whole proof subject closure
	// (model + correspondence harness). The lexical guard above is supplemental
	// only and can never stand in for this invocation.
	const auditFindings: Record<string, string> = {};
	let auditExit = 1;
	let auditDetail = "";
	{
		const targets: ReadonlyArray<{ key: string; file: string }> = [
			{ key: "model", file: "tdi01.toolchain-dependency-injection.dfy" },
			{ key: "harness", file: "tdi01.correspondence-harness.dfy" },
		];
		let clean = true;
		const seen: string[] = [];
		for (const t of targets) {
			const r = sh("dafny", ["audit", t.file], VERIF_DIR);
			writeFileSync(join(outDirAbs, `${t.key}.audit.log`), r.out);
			const m = /completed with (\d+) findings?/.exec(r.out);
			const findings = m === null ? null : Number(m[1]);
			auditFindings[`${t.key}.command`] = `dafny audit ${t.file}`;
			auditFindings[`${t.key}.exit`] = String(r.exit);
			auditFindings[`${t.key}.findings`] = findings === null ? "unparsed" : String(findings);
			if (r.exit !== 0 || findings !== 0) clean = false;
			seen.push(`${t.key}:exit=${r.exit},findings=${findings === null ? "unparsed" : findings}`);
		}
		auditFindings["subcommand"] = "dafny audit";
		auditExit = clean ? 0 : 1;
		auditDetail = seen.join(" ");
	}
	phases.push({ id: "MODEL_AUDIT", exit: auditExit, detail: auditDetail });

	// ---- phase CORRESPONDENCE ----------------------------------------------
	let corrExit = 1;
	let corrDetail = "";
	{
		const oracleBase = join(outDirAbs, "oracle", "tdi01-oracle");
		const b = sh(
			"dafny",
			["build", "--target:js", "tdi01.correspondence-harness.dfy", "-o", oracleBase],
			VERIF_DIR,
		);
		writeFileSync(join(outDirAbs, "harness.build.log"), b.out);
		if (b.exit !== 0) {
			corrDetail = `harness build exit=${b.exit}`;
		} else {
			// The Dafny-emitted oracle is CommonJS (`require('bignumber.js')`); the
			// repository root declares "type": "module", so the oracle directory
			// carries its own CommonJS marker.
			writeFileSync(
				join(outDirAbs, "oracle", "package.json"),
				'{"type":"commonjs"}\n',
			);
			const o = sh("node", [`${oracleBase}.js`], REPO_ROOT, {
				NODE_PATH: join(REPO_ROOT, "tools/formal-verification/node_modules"),
			});
			writeFileSync(join(outDirAbs, "oracle-rows.txt"), o.out);
			const oracleRows = o.out
				.split("\n")
				.filter((l) => l.startsWith("TDI01_ROW|")).length;
			const p = sh(
				process.execPath,
				[
					join(VERIF_DIR, "tdi01.observed-rows.produce.ts"),
					join(outDirAbs, "observed-rows.txt"),
				],
				REPO_ROOT,
			);
			writeFileSync(join(outDirAbs, "producer.log"), p.out);
			const observedRows = p.out
				.split("\n")
				.filter((l) => l.startsWith("TDI01_OBS|")).length;
			const c = sh(
				process.execPath,
				[
					join(VERIF_DIR, "tdi01.correspondence-check.ts"),
					join(outDirAbs, "oracle-rows.txt"),
					join(outDirAbs, "observed-rows.txt"),
				],
				REPO_ROOT,
			);
			writeFileSync(join(outDirAbs, "comparator.log"), c.out);
			const pass = c.exit === 0 && /RESULT baseline=PASS/.test(c.out);
			corrExit =
				pass && o.exit === 0 && p.exit === 0 && oracleRows > 0 && observedRows > 0
					? 0
					: 1;
			corrDetail = `oracleExit=${o.exit} oracleRows=${oracleRows} producerExit=${p.exit} observedRows=${observedRows} comparatorExit=${c.exit} pass=${pass}`;
		}
	}
	phases.push({ id: "CORRESPONDENCE", exit: corrExit, detail: corrDetail });

	// ---- phase MUTANTS -----------------------------------------------------
	// Q2: ACTUAL paired semantic mutant campaign (inherited C3 pairs + C4
	// freshness pairs) executed on the exact committed subject, with restoration.
	const mutantEvidence: Record<string, string> = {};
	let mutExit = 1;
	let mutDetail = "";
	{
		const r = sh(
			process.execPath,
			[join(VERIF_DIR, "tdi01c4.mutants.ts")],
			REPO_ROOT,
		);
		writeFileSync(join(outDirAbs, "mutants.log"), r.out);
		const res = /RESULT allKilled=(\w+) hashesRestored=(\w+) baselineGreen=(\w+)/.exec(
			r.out,
		);
		const reg = /REGISTER modelKills=(\d+)\/(\d+) productionKills=(\d+)\/(\d+)/.exec(
			r.out,
		);
		mutantEvidence.exit = String(r.exit);
		mutantEvidence.allKilled = res === null ? "unparsed" : res[1];
		mutantEvidence.hashesRestored = res === null ? "unparsed" : res[2];
		mutantEvidence.baselineGreen = res === null ? "unparsed" : res[3];
		mutantEvidence.modelKills = reg === null ? "unparsed" : `${reg[1]}/${reg[2]}`;
		mutantEvidence.productionKills =
			reg === null ? "unparsed" : `${reg[3]}/${reg[4]}`;
		mutExit =
			r.exit === 0 &&
			res !== null &&
			res[1] === "true" &&
			res[2] === "true" &&
			res[3] === "true" &&
			reg !== null &&
			Number(reg[1]) > 0 &&
			reg[1] === reg[2] &&
			reg[3] === reg[4]
				? 0
				: 1;
		mutDetail = `exit=${r.exit} modelKills=${mutantEvidence.modelKills} productionKills=${mutantEvidence.productionKills} allKilled=${mutantEvidence.allKilled} hashesRestored=${mutantEvidence.hashesRestored}`;
	}
	phases.push({ id: "MUTANTS", exit: mutExit, detail: mutDetail });

	const allZero = phases.every((p) => p.exit === 0);
	const receipt = {
		schema: TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
		subjectId: TDI01_C3_COMPOSED_SUBJECT_ID,
		scope: TDI01_C3_COMPOSED_SCOPE,
		executionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
		executionSubject: { commit: head, tree },
		invocationRoot: args.outDir,
		phases,
		finalPhaseId: TDI01_C3_FINAL_PHASE_ID,
		finalPhase: { id: TDI01_C3_FINAL_PHASE_ID, exit: allZero ? 0 : 1 },
		verdict: allZero ? "PASS" : "FAIL",
		recordedInputs,
		recordedTools: {
			dafny,
			solver_version: solver,
			solver_kind: "z3",
			node,
		},
		recordedPinnedEnv: {
			nixpkgs_rev: nixpkgsRev,
			flake_lock_sha256: sha256(flakeLockText),
		},
		recordedAudit: auditFindings,
		recordedMutants: mutantEvidence,
	};
	writeFileSync(
		join(outDirAbs, TDI01_C3_COMPOSED_RECEIPT_FILENAME),
		`${JSON.stringify(receipt, null, 2)}\n`,
	);
	console.log(
		`TDI01C3 RECEIPT verdict=${receipt.verdict} phases=${phases.map((p) => `${p.id}:${p.exit}`).join(",")} dafny=${dafny} solver=${solver} node=${node}`,
	);
	return allZero ? 0 : 1;
}

process.exit(main());
