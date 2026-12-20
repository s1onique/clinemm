/**
 * ACT-CLINEMM-VTK-CQ-06-C2-C1 — hosted bootstrap fix-forward controls.
 *
 * B01 (CWD-independent flake reference) and B02 (durable Nix directory handoff
 * across separate CI steps) are exercised through the ACTUAL production seams
 * (`ci-nix-env.sh` sourced by `ci-runner-bootstrap.sh` and
 * `ci-admitted-command.sh`), not through string copies of the sources.
 *
 * These controls never contact a remote and never represent a hosted admission
 * observation: the hosted run is reported separately and is NOT asserted here.
 */
import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_PINNED_DAFNY_VERSION, GATE_PINNED_NODE_MAJOR } from "./registrations.ts";

const STATUS_DIR = fileURLToPath(new URL(".", import.meta.url));
const REPO_ROOT = resolve(STATUS_DIR, "../../..");
const BOOTSTRAP = "tools/formal-verification/status/ci-runner-bootstrap.sh";
const WRAPPER = "tools/formal-verification/status/ci-admitted-command.sh";
const NIX_ENV = join(STATUS_DIR, "ci-nix-env.sh");

const FIXTURES: string[] = [];
function fixture(): string {
	const dir = mkdtempSync(join(tmpdir(), "cq06c2c1-"));
	FIXTURES.push(dir);
	return dir;
}
afterAll(() => {
	for (const dir of FIXTURES) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const BASH = "/bin/bash";
const NIX_AVAILABLE = spawnSync("nix", ["--version"], { encoding: "utf8" }).status === 0;

/** Minimal PATH that contains a POSIX shell and coreutils but never a system nix. */
const BARE_PATH = "/usr/bin:/bin";

/**
 * Environment for the real pinned-flake control: it uses the ambient PATH (the
 * nix that made NIX_AVAILABLE true), never the nix-free fixture PATH. An
 * ambient XDG_CACHE_HOME is passed through so a read-only default nix cache
 * cannot mask the path-resolution behaviour under test.
 */
const NIX_ENV_RUN: Record<string, string | undefined> = {
	PATH: process.env.PATH ?? BARE_PATH,
	XDG_CACHE_HOME: process.env.XDG_CACHE_HOME,
};

interface ShellResult {
	readonly status: number | null;
	readonly stdout: string;
	readonly stderr: string;
}

function run(
	cmd: string,
	args: string[],
	options: { cwd?: string; env?: Record<string, string | undefined> } = {},
): ShellResult {
	const r = spawnSync(cmd, args, {
		cwd: options.cwd ?? REPO_ROOT,
		env: { HOME: process.env.HOME ?? "", PATH: BARE_PATH, ...options.env },
		encoding: "utf8",
		timeout: 300_000,
		maxBuffer: 64 * 1024 * 1024,
	});
	return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/**
 * B01 — the flake reference is resolved against the canonical repository root,
 * so it is identical from the repository root and from a disposable archive
 * extraction, and refuses a root it cannot address.
 */
test("C2C1/B01 devShell reference is resolved against the canonical root, not the CWD", () => {
	const probe = `source "$1"; ci_devshell_path_ref "$2"`;
	const fromRoot = run(BASH, ["-c", probe, "bash", NIX_ENV, REPO_ROOT], { cwd: REPO_ROOT });
	expect(fromRoot.status).toBe(0);
	const ref = fromRoot.stdout.trim();
	expect(ref).toBe(`path:${REPO_ROOT}/tools/formal-verification`);
	// an absolute, CWD-independent reference — never the defective relative form
	expect(ref.startsWith("path:/")).toBe(true);
	expect(ref).not.toContain("path:./");

	// the SAME reference resolves from an unrelated working directory
	const elsewhere = fixture();
	const fromElsewhere = run(BASH, ["-c", probe, "bash", NIX_ENV, REPO_ROOT], { cwd: elsewhere });
	expect(fromElsewhere.status).toBe(0);
	expect(fromElsewhere.stdout.trim()).toBe(ref);

	// the committed flake + lock the reference addresses exist
	expect(readFileSync(join(REPO_ROOT, "tools/formal-verification/flake.nix"), "utf8")).toContain("devShells");
	expect(readFileSync(join(REPO_ROOT, "tools/formal-verification/flake.lock"), "utf8")).toContain("narHash");

	// a root the nix `path:` reference cannot address is REFUSED, never silently retargeted
	const spaced = join(fixture(), "root with space");
	mkdirSync(join(spaced, "tools/formal-verification"), { recursive: true });
	const refused = run(BASH, ["-c", probe, "bash", NIX_ENV, spaced]);
	expect(refused.status).not.toBe(0);
	expect(refused.stdout.trim()).toBe("");
	// a root without the committed flake/lock is refused too
	expect(run(BASH, ["-c", probe, "bash", NIX_ENV, fixture()]).status).not.toBe(0);
	// a relative root is refused (the reference must be rooted at the canonical repo)
	expect(run(BASH, ["-c", probe, "bash", NIX_ENV, "tools/formal-verification/../.."]).status).not.toBe(0);
});

/**
 * B01 (executable, real pinned flake) — the corrected reference selects the
 * real canonical pinned flake from BOTH the repository root and a disposable
 * archive extraction, while the retired relative reference fails from the
 * disposable extraction exactly as the hosted RED did.
 */
test.skipIf(!NIX_AVAILABLE)(
	"C2C1/B01 corrected reference selects the pinned devShell from the disposable warm-up CWD",
	() => {
		const disposable = fixture();
		const archive = spawnSync(
			BASH,
			[
				"-c",
				`git archive HEAD -- apps/vscode/elm/task-work-ledger apps/vscode/elm/completion-authority/vendor scripts/elm_toolchain.sh | tar -x -C "$1"`,
				"bash",
				disposable,
			],
			{ cwd: REPO_ROOT, encoding: "utf8" },
		);
		expect(archive.status).toBe(0);

		const identities = `dafny --version; node --version`;
		const corrected = run(
			BASH,
			[
				"-c",
				`source "$1"; ref="$(ci_devshell_path_ref "$2")" || exit 7; nix develop "$ref" --command bash -c "$3"`,
				"bash",
				NIX_ENV,
				REPO_ROOT,
				identities,
			],
			{ cwd: disposable, env: NIX_ENV_RUN },
		);
		expect(corrected.status).toBe(0);
		const lines = corrected.stdout.trim().split("\n");
		expect(lines[lines.length - 2]).toBe(GATE_PINNED_DAFNY_VERSION);
		expect(lines[lines.length - 1]).toMatch(new RegExp(`^v${GATE_PINNED_NODE_MAJOR}\\.`));

		// the same reference is valid from the repository root (one flake, one lock)
		const fromRoot = run(
			BASH,
			[
				"-c",
				`source "$1"; ref="$(ci_devshell_path_ref "$2")" || exit 7; nix develop "$ref" --command bash -c "$3"`,
				"bash",
				NIX_ENV,
				REPO_ROOT,
				"dafny --version",
			],
			{ cwd: REPO_ROOT, env: NIX_ENV_RUN },
		);
		expect(fromRoot.status).toBe(0);
		expect(fromRoot.stdout.trim().split("\n").pop()).toBe(GATE_PINNED_DAFNY_VERSION);

		// RED discriminator: the retired relative reference does NOT resolve from
		// the disposable extraction (the hosted bootstrap failure).
		const retired = run(
			BASH,
			["-c", `nix develop path:./tools/formal-verification --command bash -c true`],
			{ cwd: disposable, env: NIX_ENV_RUN },
		);
		expect(retired.status).not.toBe(0);
		expect(retired.stderr).toContain(`${disposable}/tools/formal-verification`);
	},
	// the pinned devShell is evaluated three times; no network install is needed
	// when the input is already in the local nix store
	300_000,
);

/** Write a fixture `nix` executable that records how it was invoked. */
function fakeNixDir(root: string, traceFile: string): string {
	const bin = join(root, "nix-dist", "bin");
	mkdirSync(bin, { recursive: true });
	const exe = join(bin, "nix");
	writeFileSync(exe, `#!/bin/sh\nprintf '%s %s\\n' "$0" "$*" >> "$NIX_TRACE"\nexit 0\n`, {
		mode: 0o755,
	});
	chmodSync(exe, 0o755);
	chmodSync(join(root, "nix-dist"), 0o755);
	return bin;
}

/**
 * B02 — the discovered Nix directory reaches a SEPARATE CI step through the
 * documented GITHUB_PATH mechanism, and the admitted wrapper selects the Nix
 * executable from that handoff in a fresh shell. Missing Nix still refuses.
 */
test("C2C1/B02 separate CI steps: GITHUB_PATH handoff binds the admitted wrapper's nix", () => {
	const root = fixture();
	const home = join(root, "home");
	mkdirSync(home, { recursive: true });
	const trace = join(root, "nix-trace.log");
	writeFileSync(trace, "");
	const nixBin = fakeNixDir(root, trace);
	const githubPath = join(root, "github_path");
	writeFileSync(githubPath, "");

	// step 1: the production handoff, with nix discoverable ONLY through the
	// discovered distribution directory (no system nix on this PATH)
	const handoff = run(
		BASH,
		["-c", `source "$1"; ci_bind_nix_path; echo "rc=$? dir=$CI_NIX_BIN_DIR"`, "bash", NIX_ENV],
		{ env: { HOME: home, PATH: `${nixBin}:${BARE_PATH}`, GITHUB_PATH: githubPath } },
	);
	expect(handoff.status).toBe(0);
	expect(handoff.stdout).toContain("rc=0");
	expect(handoff.stdout).toContain(`dir=${nixBin}`);
	expect(readFileSync(githubPath, "utf8")).toBe(`${nixBin}\n`);

	// step 2: a FRESH shell applies the handed-off path (as GitHub Actions does)
	const handedOff = `${readFileSync(githubPath, "utf8").trim()}:${BARE_PATH}`;
	const which = run(BASH, ["-c", "command -v nix"], { env: { HOME: home, PATH: handedOff } });
	expect(which.status).toBe(0);
	expect(which.stdout.trim()).toBe(join(nixBin, "nix"));

	// step 3: the ACTUAL admitted wrapper in a fresh shell selects that nix and
	// addresses the canonical committed flake (not a relative path)
	const wrapped = run(BASH, [join(REPO_ROOT, WRAPPER), "echo", "admitted"], {
		cwd: root,
		env: { HOME: home, PATH: handedOff, NIX_TRACE: trace, CQ06_PINNED_DEVSHELL: "1" },
	});
	expect(wrapped.status).toBe(0);
	expect(readFileSync(trace, "utf8").trim()).toBe(
		`${join(nixBin, "nix")} develop path:${REPO_ROOT}/tools/formal-verification --command echo admitted`,
	);

	// without the handoff a fresh shell has no nix and the admitted wrapper
	// fails closed (no silent downgrade to an unadmitted toolchain)
	const missing = run(BASH, [join(REPO_ROOT, WRAPPER), "echo", "admitted"], {
		cwd: root,
		env: { HOME: home, PATH: BARE_PATH, NIX_TRACE: trace, CQ06_PINNED_DEVSHELL: "1" },
	});
	expect(missing.status).toBe(1);
	expect(missing.stderr).toContain(
		"CQ06_ADMITTED_ENV_REFUSED: pinned devShell marker set but nix is unavailable",
	);
});

/**
 * B02 — a discovered directory that is not a trustworthy distribution
 * directory is refused instead of being written into the CI path file, and a
 * local invocation without GITHUB_PATH keeps its plain current-shell binding.
 */
test("C2C1/B02 untrusted directory refused; local invocation keeps PATH binding only", () => {
	const root = fixture();
	const trace = join(root, "trace.log");
	writeFileSync(trace, "");
	const nixBin = fakeNixDir(root, trace);
	const githubPath = join(root, "github_path");
	writeFileSync(githubPath, "");

	// world-writable distribution directory → refusal, nothing written
	chmodSync(nixBin, 0o777);
	const refused = run(
		BASH,
		["-c", `source "$1"; ci_bind_nix_path; echo "rc=$?"`, "bash", NIX_ENV],
		{ env: { PATH: `${nixBin}:${BARE_PATH}`, GITHUB_PATH: githubPath } },
	);
	expect(refused.stdout).toContain("rc=2");
	expect(readFileSync(githubPath, "utf8")).toBe("");
	chmodSync(nixBin, 0o755);

	// no nix at all → refusal (rc=1)
	const noNix = run(BASH, ["-c", `source "$1"; ci_bind_nix_path; echo "rc=$?"`, "bash", NIX_ENV], {
		env: { PATH: BARE_PATH, GITHUB_PATH: githubPath },
	});
	expect(noNix.stdout).toContain("rc=1");
	expect(readFileSync(githubPath, "utf8")).toBe("");

	// GITHUB_PATH absent (ordinary local run): PATH is bound in this shell only
	const withNixPath = run(
		BASH,
		[
			"-c",
			`source "$1"; ci_bind_nix_path; echo "rc=$? dir=$CI_NIX_BIN_DIR which=$(command -v nix)"`,
			"bash",
			NIX_ENV,
		],
		{ env: { PATH: `${nixBin}:${BARE_PATH}` } },
	);
	expect(withNixPath.stdout).toContain("rc=0");
	expect(withNixPath.stdout).toContain(`which=${join(nixBin, "nix")}`);
	expect(withNixPath.stdout).not.toContain("GITHUB_PATH");
});

/**
 * B03 (source contract) — the bootstrap and the admitted wrapper both use the
 * shared production seams; the defective relative reference is gone; every
 * pinned devShell invocation (including the disposable Elm warm-up) uses the
 * CWD-independent reference; the read-only / no-substitution boundaries hold.
 */
test("C2C1/B03 bootstrap entrypoint uses the shared seams (no relative devShell reference)", () => {
	const bootstrap = readFileSync(join(REPO_ROOT, BOOTSTRAP), "utf8");
	const wrapper = readFileSync(join(REPO_ROOT, WRAPPER), "utf8");
	const seam = readFileSync(NIX_ENV, "utf8");

	// the shared seam is proven (a missing seam is a hard refusal in both entrypoints)
	expect(bootstrap).toContain('source "$SCRIPT_DIR/ci-nix-env.sh"');
	expect(wrapper).toContain('source "$ROOT/tools/formal-verification/status/ci-nix-env.sh"');
	expect(seam).toContain("ci_devshell_path_ref()");
	expect(seam).toContain("ci_bind_nix_path()");
	expect(seam).toContain("ci_nix_effective_bin_dir()");
	expect(seam).toContain("GITHUB_PATH");

	// the flake reference is produced by ONE production function, CWD-independent
	expect(bootstrap).toContain('DEVSHELL_PATH="$(ci_devshell_path_ref "$ROOT")"');
	expect(wrapper).toContain('DEVSHELL_PATH="$(ci_devshell_path_ref "$ROOT")"');
	expect(bootstrap).not.toContain("path:./tools/formal-verification");
	expect(wrapper).not.toContain("path:./tools/formal-verification");

	// every pinned devShell invocation, including the disposable warm-up, uses it
	const developCalls = [...(bootstrap + "\n" + wrapper).matchAll(/nix develop\s+(\S+)/g)].map(
		(m) => m[1],
	);
	expect(developCalls.length).toBeGreaterThan(0);
	for (const target of developCalls) {
		expect(target).toBe('"$DEVSHELL_PATH"');
	}
	expect(bootstrap).toContain('( cd "$DISPOSABLE" && nix develop "$DEVSHELL_PATH" --command bash');

	// durable discovery across steps, fail-closed
	expect(bootstrap).toContain("ci_bind_nix_path ||");
	expect(bootstrap).toContain("CQ06_BOOTSTRAP_NIX_BIN_DIR=");
	expect(bootstrap).toContain("CQ06_BOOTSTRAP_REFUSED");
	expect(wrapper).toContain("CQ06_ADMITTED_ENV_REFUSED");

	// preserved boundaries: archive extraction, isolated warm-up, no substitution,
	// no activation coupling, no repository write, no additional credentials
	expect(bootstrap).toContain("git archive HEAD --");
	expect(bootstrap).toContain("mktemp -d");
	expect(bootstrap).toContain("npm ci");
	expect(bootstrap).toContain("--frozen-lockfile");
	expect(bootstrap).not.toContain("CQ06_UNATTENDED_ACTIVATION");
	expect(bootstrap).not.toMatch(/git\s+push/);
	expect(bootstrap).not.toMatch(/git\s+commit/);
	expect(bootstrap).not.toContain("secrets.");
	expect(wrapper).not.toContain("CQ06_UNATTENDED_ACTIVATION");
	expect(wrapper).not.toMatch(/git\s+push/);
	// exactly one flake directory is referenced anywhere in the shared seam
	expect(seam.match(/tools\/formal-verification\/flake\.nix/g)?.length).toBe(1);
});
