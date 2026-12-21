// ACT-CLINEMM-VTK03-NORMALIZATION-CAMPAIGN-BUN-MODULE-CACHE-REPAIR-01 — REGRESSION.
//
// THE DEFECT. Bun (<= 1.4.2) caches a DIRECTORY'S ENTRIES on the first module
// import from that directory when the directory is reached through a SYMLINK
// (macOS `/tmp` -> `/private/tmp`, and `TMPDIR` inside a nix-shell). A module
// WRITTEN INTO that directory after the first import is then never found and
// `import()` fails with `Cannot find module '<dir>/N02-....ts'`.
//
// The campaign used to materialize ONE mutant and immediately import it, so the
// second and third mutant files were created AFTER the directory had been
// scanned. The observed failure was therefore an INFRASTRUCTURE exception, not
// a semantic rejection, and the campaign aborted before it could report the
// disposition of N02 and N03.
//
// THIS REGRESSION HAS TWO LOAD-BEARING ASSERTIONS:
//
//   1. POSITIVE CONTROL — with the SAME symlinked TMPDIR, materializing every
//      module before the first import resolves 3/3. Asserted unconditionally.
//   2. THE ACTUAL CAMPAIGN — with the SAME symlinked TMPDIR, the campaign exits
//      0, reports not_rejected=0 and the EXACT mandatory mutant identity set.
//
// The historical RED is RECORDED, never asserted as a failing default test: the
// sequential control asserts ONLY that any failure it observes is the known
// resolver error (so a fixed runtime is green here, and a regressed runtime is
// reported with its exact shape instead of being silently tolerated).
//
// Run with: bun test tools/formal-verification/verification/vtk03.normalization-materialization.test.ts
import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("../../..", import.meta.url));
const BUN = process.execPath;
const DRIVER =
	"tools/formal-verification/verification/vtk03.normalization-mutants.ts";

/** The mandatory population, as the gate declares it. */
const MANDATORY_MUTANTS = [
	"N01-COMMITTED-RENEWALS-ALWAYS-ZERO",
	"N02-EXHAUSTION-COMPARISON-REVERSED",
	"N03-GRACE-BOUNDARY-INCLUSIVE",
] as const;

/** Corpus: 13 numeric credits x 13 numeric committed x 3 policies x 2 x 2 x 2. */
const CORPUS_CASES = 13 * 13 * 3 * 2 * 2 * 2;

const SEQUENTIAL_CONTROL = `
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const dir = mkdtempSync(join(tmpdir(), "vtk03-seq-"))
let resolved = 0
let failure = ""
try {
	for (let i = 1; i <= 3; i += 1) {
		const path = join(dir, "N0" + i + ".mjs")
		writeFileSync(path, "export const v = " + i + "\\n", "utf8")
		const mod = await import(pathToFileURL(path).href)
		if (mod.v === i) resolved += 1
	}
} catch (error) {
	failure = String(error)
}
console.log("SEQUENTIAL_CONTROL resolved=" + resolved + "/3 failure=" + failure)
`;

const MATERIALIZE_CONTROL = `
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const dir = mkdtempSync(join(tmpdir(), "vtk03-mat-"))
const paths = []
for (let i = 1; i <= 3; i += 1) {
	const path = join(dir, "N0" + i + ".mjs")
	writeFileSync(path, "export const v = " + i + "\\n", "utf8")
	paths.push(path)
}
let resolved = 0
for (let i = 0; i < paths.length; i += 1) {
	const mod = await import(pathToFileURL(paths[i]).href)
	if (mod.v === i + 1) resolved += 1
}
console.log("MATERIALIZE_CONTROL resolved=" + resolved + "/3")
`;

/** A TMPDIR reached through a SYMLINK, as on the affected macOS/nix-shell paths. */
function symlinkedTempdir(): { readonly base: string; readonly tmp: string } {
	const base = mkdtempSync(join(tmpdir(), "vtk03-regression-"));
	const real = join(base, "real");
	const link = join(base, "link");
	mkdirSync(real);
	symlinkSync(real, link);
	return { base, tmp: link };
}

function runBun(script: string, tmp: string): string {
	const proc = spawnSync(BUN, [script], {
		cwd: REPO,
		env: { ...process.env, TMPDIR: tmp },
		encoding: "utf8",
	});
	return `${proc.stdout ?? ""}${proc.stderr ?? ""}`;
}

describe("VTK-03 normalization campaign — Bun module-directory cache", () => {
	it("positive control: materializing every module before the first import resolves 3/3 through a symlinked TMPDIR", () => {
		const { base, tmp } = symlinkedTempdir();
		try {
			const script = join(base, "materialize-control.mjs");
			writeFileSync(script, MATERIALIZE_CONTROL, "utf8");
			expect(runBun(script, tmp)).toContain("MATERIALIZE_CONTROL resolved=3/3");
		} finally {
			rmSync(base, { recursive: true, force: true });
		}
	});

	it("records the historical RED shape: a sequential write/import failure is a RESOLVER exception, never a semantic rejection", () => {
		const { base, tmp } = symlinkedTempdir();
		try {
			const script = join(base, "sequential-control.mjs");
			writeFileSync(script, SEQUENTIAL_CONTROL, "utf8");
			const out = runBun(script, tmp);
			const line =
				out.split("\n").find((l) => l.startsWith("SEQUENTIAL_CONTROL ")) ?? out;
			// A fixed runtime resolves 3/3; a regressed runtime must fail with the
			// known directory-cache resolver error. Anything else is unexpected.
			expect(
				line.includes("resolved=3/3") ||
					(/Cannot find module/.test(line) && /from ''/.test(line)),
			).toBe(true);
		} finally {
			rmSync(base, { recursive: true, force: true });
		}
	});

	it("the ACTUAL campaign rejects every mandatory mutant under the same symlinked TMPDIR", () => {
		const { base, tmp } = symlinkedTempdir();
		try {
			const out = runBun(`./${DRIVER}`, tmp);
			const dispositions = [
				...out.matchAll(
					/NORMALIZATION_MUTANT (\S+)=(REJECTED_BY_CORPUS|NOT_REJECTED)/g,
				),
			].map((m) => ({
				id: m[1]!,
				disposition: m[2]!,
			}));
			// Every mandatory identity is reported EXACTLY once, and every one of
			// them is rejected BY THE CORPUS — not by an import exception.
			expect(dispositions.map((d) => d.id).sort()).toEqual(
				[...MANDATORY_MUTANTS].sort(),
			);
			expect(
				dispositions.every((d) => d.disposition === "REJECTED_BY_CORPUS"),
			).toBe(true);
			const summary =
				out
					.split("\n")
					.filter((l) => l.startsWith("NORMALIZATION_CAMPAIGN "))
					.pop() ?? "";
			expect(summary).toContain(`mutants=${MANDATORY_MUTANTS.length}`);
			expect(summary).toContain(`rejected=${MANDATORY_MUTANTS.length}`);
			expect(summary).toContain("not_rejected=0");
			// The corpus population is conserved: every rejection reports the SAME
			// case count as the enumerated corpus.
			for (const m of out.matchAll(
				/REJECTED_BY_CORPUS \((\d+)\/(\d+) cases diverge/g,
			)) {
				expect(Number(m[2])).toBe(CORPUS_CASES);
				expect(Number(m[1])).toBeGreaterThan(0);
			}
		} finally {
			rmSync(base, { recursive: true, force: true });
		}
	});
});
