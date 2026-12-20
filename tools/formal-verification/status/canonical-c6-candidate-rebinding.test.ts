/**
 * ACT-CLINEMM-VTK-CQ-05-C6 — FOCUSED CANDIDATE SOURCE-REBINDING CONTROLS.
 *
 * These drive the REAL incumbent adapter entrypoint inside disposable Git
 * fixtures — no repository mutation, no pin edit, no accepted proof/spec or
 * expected-output change.
 *
 * Controls:
 *   (1) frozen-mode pin mismatch refuses; candidate mode rebinds a supported
 *       non-semantic whole-file drift without editing any pin;
 *   (2) an unsupported form, a closure drift and a projection drift are refused;
 *   (3) a supported REPRESENTATION change is still rejected by the UNCHANGED
 *       independent specification proof.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const VERIF = "tools/formal-verification/verification";
const ADAPTER = "vtk10.elm-eligibility.adapter.ts";
const MODEL = "vtk10.elm-obligation-eligibility.model.dfy";
const SPEC = "vtk10.elm-obligation-eligibility.spec.dfy";
const ELM_SRC = "apps/vscode/elm/task-work-ledger/src";
const BUN = process.execPath;

function git(repo: string, args: readonly string[]): string {
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], {
		cwd: repo,
		encoding: "utf8",
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});
	if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return (r.stdout ?? "").trim();
}

function commit(repo: string, message: string): string {
	git(repo, ["add", "-A"]);
	git(repo, ["commit", "-q", "-m", message]);
	return git(repo, ["rev-parse", "HEAD"]);
}

function writeIn(repo: string, path: string, text: string): void {
	mkdirSync(dirname(join(repo, path)), { recursive: true });
	writeFileSync(join(repo, path), text, "utf8");
}

/** Disposable Git fixture carrying a COPY of the real adapter + real sources. */
function fixture(): { repo: string; vdir: string; srcDir: string; adapter: string } {
	const repo = mkdtempSync(join(tmpdir(), "cq05c6-rebind-"));
	git(repo, ["init", "-q"]);
	git(repo, ["config", "user.email", "c6@example.invalid"]);
	git(repo, ["config", "user.name", "C6 Control"]);
	const vdir = join(repo, VERIF);
	mkdirSync(vdir, { recursive: true });
	copyFileSync(join(ROOT, VERIF, ADAPTER), join(vdir, ADAPTER));
	for (const f of ["Transition.elm", "Domain.elm"]) {
		writeIn(repo, `${ELM_SRC}/${f}`, readFileSync(join(ROOT, ELM_SRC, f), "utf8"));
	}
	return { repo, vdir, srcDir: join(repo, ELM_SRC), adapter: join(vdir, ADAPTER) };
}

function runAdapter(args: readonly string[], cwd: string) {
	const r = spawnSync(BUN, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
	return { status: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function replaceOnce(text: string, find: string, replace: string): string {
	const n = text.split(find).length - 1;
	if (n !== 1) throw new Error(`fixture target not unique (${n}): ${find.slice(0, 50)}`);
	return text.replace(find, replace);
}

test("C6-C1 frozen pin mismatch refuses; candidate rebind accepts supported drift without editing pins", () => {
	const f = fixture();
	commit(f.repo, "fixture subject");
	const subject = git(f.repo, ["rev-parse", "HEAD"]);
	const adapterBefore = readFileSync(f.adapter, "utf8");
	const committedModelPath = join(f.vdir, MODEL);
	writeFileSync(committedModelPath, readFileSync(join(ROOT, VERIF, MODEL)), "utf8");
	const committedModelBefore = readFileSync(committedModelPath, "utf8");

	// (a) FROZEN pinned mode refuses the genuinely drifted source.
	const frozen = runAdapter([f.adapter, "--check"], f.vdir);
	expect(frozen.status).not.toBe(0);
	expect(frozen.out).toContain("SOURCE_PIN_MISMATCH");

	// (b) CANDIDATE mode derives identity from the immutable subject and rebinds.
	const out = join(f.vdir, "candidate.model.dfy");
	const candidate = runAdapter([f.adapter, "--candidate-rebind", "--commit", subject, "--out", out], f.vdir);
	expect(candidate.status).toBe(0);
	expect(candidate.out).toContain("WHOLE_FILE_DRIFT_OUTSIDE_MEASURED_CLOSURE_STABLE_DECLARATIONS");
	expect(candidate.out).toContain("CANDIDATE_BINDING");
	const generated = readFileSync(out, "utf8");
	const bodyOf = (text: string): string => text.split("\n").filter((l) => !l.startsWith("//")).join("\n");
	expect(bodyOf(generated)).toBe(bodyOf(committedModelBefore));

	// (c) NOTHING accepted was edited: adapter bytes (pins) and committed model unchanged.
	expect(readFileSync(f.adapter, "utf8")).toBe(adapterBefore);
	expect(readFileSync(committedModelPath, "utf8")).toBe(committedModelBefore);

	// (d) candidate mode never overwrites the committed representation.
	const overwrite = runAdapter(
		[f.adapter, "--candidate-rebind", "--commit", subject, "--out", committedModelPath],
		f.vdir,
	);
	expect(overwrite.status).not.toBe(0);
	expect(overwrite.out).toContain("CANDIDATE_OUT_COMMITTED");

	// (e) an unobservable subject is refused, not silently accepted.
	const bogus = runAdapter(
		[f.adapter, "--candidate-rebind", "--commit", "0".repeat(40), "--out", join(f.vdir, "bogus.model.dfy")],
		f.vdir,
	);
	expect(bogus.status).not.toBe(0);
	expect(bogus.out).toContain("SOURCE_UNOBSERVABLE");
});

test("C6-C2 unsupported form, closure drift and projection drift are refused in candidate mode", () => {
	const f = fixture();
	commit(f.repo, "base");
	const cases: { id: string; find: string; replace: string; expect: string }[] = [
		{
			id: "unsupported-form",
			find: "not (List.isEmpty (unresolvedDependencies m item.dependencies))",
			replace: "List.length (unresolvedDependencies m item.dependencies) > 0",
			expect: "UNSUPPORTED_ELM_FORM",
		},
		{
			id: "closure-drift",
			find: "not (List.isEmpty (unresolvedDependencies m item.dependencies))",
			replace: "not (dependenciesSatisfied m item.dependencies)",
			expect: "CLOSURE_DRIFT",
		},
		{
			id: "projection-drift",
			find: "else if item.state == Blocked && not (List.isEmpty item.blockers) then",
			replace: 'else if item.state == Blocked && not (List.isEmpty item.blockers) && item.title == "x" then',
			expect: "PROJECTION_DRIFT",
		},
	];
	const p = join(f.srcDir, "Transition.elm");
	const original = readFileSync(p, "utf8");
	for (const c of cases) {
		writeFileSync(p, replaceOnce(original, c.find, c.replace), "utf8");
		const subject = commit(f.repo, `drift: ${c.id}`);
		const r = runAdapter(
			[f.adapter, "--candidate-rebind", "--commit", subject, "--out", join(f.vdir, `${c.id}.model.dfy`)],
			f.vdir,
		);
		expect(r.status).not.toBe(0);
		expect(r.out).toContain(c.expect);
		writeFileSync(p, original, "utf8");
		commit(f.repo, `restore after ${c.id}`);
	}
});

test("C6-C3 a supported representation change still fails the UNCHANGED independent specification", () => {
	const f = fixture();
	commit(f.repo, "base");
	const p = join(f.srcDir, "Domain.elm");
	writeFileSync(
		p,
		replaceOnce(
			readFileSync(p, "utf8"),
			"    state == Verified || state == Attested || state == Withdrawn",
			"    state == Verified || state == Attested || state == Withdrawn || state == Decomposed",
		),
		"utf8",
	);
	const subject = commit(f.repo, "semantic change");
	const generated = join(f.vdir, "regenerated.model.dfy");
	const r = runAdapter([f.adapter, "--candidate-rebind", "--commit", subject, "--out", generated], f.vdir);
	expect(r.status).toBe(0);
	const generatedText = readFileSync(generated, "utf8");
	expect(generatedText).not.toBe(readFileSync(join(ROOT, VERIF, MODEL), "utf8"));
	// The candidate representation is placed beside the independent specification
	// (copied VERBATIM: never regenerated, never relaxed) for the unchanged proof.
	writeFileSync(join(f.vdir, MODEL), generatedText, "utf8");
	copyFileSync(join(ROOT, VERIF, SPEC), join(f.vdir, SPEC));
	const dafny = spawnSync("dafny", ["--version"], { encoding: "utf8" });
	if (dafny.status !== 0) return;
	const verify = spawnSync("dafny", ["verify", SPEC], { cwd: f.vdir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
	const text = `${verify.stdout ?? ""}${verify.stderr ?? ""}`;
	expect(verify.status === 0 && !/Error:/.test(text) && /\b0 errors\b/.test(text)).toBe(false);
});

