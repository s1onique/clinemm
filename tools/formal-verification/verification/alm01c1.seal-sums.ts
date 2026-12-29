/**
 * ACT-CLINEMM-ALM-01-C1 (W6) — non-self-referential SHA256SUMS producer.
 * Usage: bun tools/formal-verification/verification/alm01c1.seal-sums.ts
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const DIR = ".factory/evidence/ACT-CLINEMM-ALM-01-C1-SANDBOX-CAPABILITY-LEARNING-AND-EXECUTABLE-CLOSURE-01";

function walk(dir: string, acc: string[] = []): string[] {
	for (const name of readdirSync(dir).sort()) {
		const full = join(dir, name);
		const st = statSync(full);
		if (st.isDirectory()) walk(full, acc);
		else if (name !== "SHA256SUMS") acc.push(full);
	}
	return acc;
}

const files = walk(DIR).sort();
const lines = files.map((full) => {
	const sha = createHash("sha256").update(readFileSync(full)).digest("hex");
	return `${sha}  ${relative(DIR, full)}`;
});
writeFileSync(join(DIR, "SHA256SUMS"), `${lines.join("\n")}\n`);
console.log(JSON.stringify({ members: files.length, sums: lines.length }));
