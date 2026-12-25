/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- gate-owned CLOSURE IDENTITY RECEIPT.
 *
 * Binds, for the versioned C13 harness: the TRANSITIVE include closure with a
 * SHA-256 per file, the PER-MODULE verify + audit results (not only the harness
 * module -- `dafny verify <harness>` does NOT re-verify its includes, observed
 * in this ACT's M1 mutant where the harness stayed 9v/0e while c5/c10 failed),
 * the compiled artifact bytes/size/sha, the parsed corrected ROSTER, the driver
 * invocation/exit and the toolchain.
 *
 * Qualification-only; no production surface, no new dependency.
 * Usage: bun .../opd01c9c1c13.closure-receipt.ts <verification-dir> <log-dir> <compiled-js> <out.json>
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const [verDir, logDir, jsPath, outPath] = process.argv.slice(2);
if (!verDir || !logDir || !jsPath || !outPath) {
	console.error(
		"usage: bun opd01c9c1c13.closure-receipt.ts <ver-dir> <log-dir> <compiled-js> <out.json>",
	);
	process.exit(2);
}
const ROOT = "opd01c9c1c13.harness.dfy";
const sha256 = (buf: Buffer | string) =>
	createHash("sha256").update(buf).digest("hex");

/** transitive include closure, harness first, DFS in include order. */
const closure: string[] = [];
const walk = (file: string): void => {
	const abs = normalize(file);
	if (closure.includes(abs)) return;
	closure.push(abs);
	const text = readFileSync(abs, "utf8");
	for (const match of text.matchAll(/^include\s+"([^"]+)"/gm)) {
		walk(join(dirname(abs), match[1]));
	}
};
walk(join(verDir, ROOT));

/** pull the verifier's own summary line out of a captured log. */
const parseResult = (
	log: string,
): { verified: number; errors: number; exit: number } | null => {
	let text: string;
	try {
		text = readFileSync(log, "utf8");
	} catch {
		return null;
	}
	const m = /finished with (\d+) verified, (\d+) errors/.exec(text);
	const exit = /EXIT=(\d+)/.exec(text);
	if (!m)
		return { verified: -1, errors: -1, exit: exit ? Number(exit[1]) : -1 };
	return {
		verified: Number(m[1]),
		errors: Number(m[2]),
		exit: exit ? Number(exit[1]) : -1,
	};
};

const modules = closure.map((file) => {
	const name = file.split("/").pop() as string;
	return {
		file: name,
		sha256: sha256(readFileSync(file)),
		bytes: readFileSync(file).length,
		verify: parseResult(join(logDir, `verify-${name}.log`)),
		auditFindings: (() => {
			try {
				const t = readFileSync(join(logDir, `audit-${name}.log`), "utf8");
				const m = /completed with (\d+) findings/.exec(t);
				return m ? Number(m[1]) : -1;
			} catch {
				return -1;
			}
		})(),
	};
});

const js = readFileSync(jsPath);
const nodeLog = readFileSync(join(logDir, "..", "node.log"), "utf8");
const rows = nodeLog
	.split("\n")
	.map((l) => l.trim())
	.filter((l) => l.startsWith("C11_F6_"))
	.map((l) => l.split("|")[0]);
const toolchain = readFileSync(join(logDir, "..", "toolchain.log"), "utf8")
	.trim()
	.split("\n");

const problems: string[] = [];
for (const m of modules) {
	if (!m.verify) problems.push(`${m.file}: no verify log`);
	else if (m.verify.errors !== 0 || m.verify.exit !== 0)
		problems.push(
			`${m.file}: verify ${m.verify.errors} errors exit ${m.verify.exit}`,
		);
	if (m.auditFindings !== 0)
		problems.push(`${m.file}: audit findings ${m.auditFindings}`);
}
if (rows.length !== 10)
	problems.push(`parsed ${rows.length} corrected rows, required 10`);
if (new Set(rows).size !== rows.length)
	problems.push("duplicate corrected row ids");

const receipt = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13",
	harness: ROOT,
	closure,
	modules,
	compiled: { path: jsPath, bytes: js.length, sha256: sha256(js) },
	roster: { required: 10, parsed: rows.length, ids: rows },
	toolchain,
	problems,
	green: problems.length === 0,
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	`OPD01C9C1C13_CLOSURE_RECEIPT=${JSON.stringify({
		closureSize: closure.length,
		green: receipt.green,
		problems,
		compiledSha256: receipt.compiled.sha256,
		compiledBytes: receipt.compiled.bytes,
		rows: rows.length,
	})}`,
);
process.exit(receipt.green ? 0 : 1);
