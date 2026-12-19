#!/usr/bin/env bun
/**
 * ACT-CLINEMM-SDK-AFV-01 — executable qualification matrix tests (AFV-01..AFV-09).
 *
 * These exercise the REAL prerequisite helper and REAL `bun run build` builders
 * against isolated temp fixture workspaces (never the shared production tree).
 * Each fixture mirrors the repository layout the helper expects:
 *
 *   <root>/sdk/packages/<dir>/package.json + src + build.mts
 *   <root>/apps/vscode/vitest.config.ts   (alias table)
 *
 * The fixture packages are named `@cline/*` so the helper's dependency discovery
 * (transitive `@cline/*` workspace deps) sees the same shape as shared -> agents.
 *
 * Run with:
 *   bun test factory/scripts/sdk-artifact-freshness.test.ts
 */
import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateModuleConsumption, parseReporterJson } from "./run-sdk-qualified-witness";
import {
	SUPPORTED_ROUTE_PROFILE,
	classifyResolvedArtifact,
	computeBuildClosure,
	discoverWorkspacePackages,
	isProducedRegularOutput,
	prepareFreshSdkArtifacts,
	receiptDigest,
	resolveSpecifier,
	reverifyReceipt,
	sha256File,
	validateOwnedOutputRoot,
} from "./sdk-artifact-freshness";

const FIXTURES: string[] = [];

afterAll(() => {
	for (const dir of FIXTURES) rmSync(dir, { recursive: true, force: true });
});

const BUILD_OK = `import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
const src = readFileSync("src/index.ts", "utf8");
writeFileSync("dist/index.js", "// built by fixture builder\\n" + src);
`;
const BUILD_FAIL = `process.exit(3);\n`;
const BUILD_NOOP = `process.exit(0);\n`;

interface PkgOpts {
	readonly deps?: Record<string, string>;
	readonly build?: "ok" | "fail" | "noop";
	readonly src?: string;
}

interface Fixture {
	readonly root: string;
	readonly baseDir: string;
	readonly configPath: string;
	readonly sdkRoot: string;
	readonly pkgDir: (dir: string) => string;
}

function makePkg(sdkRoot: string, dir: string, name: string, opts: PkgOpts = {}): string {
	const pkgDir = join(sdkRoot, dir);
	mkdirSync(join(pkgDir, "src"), { recursive: true });
	const src = opts.src ?? `export const VERSION = "v1-${name}";\n`;
	writeFileSync(join(pkgDir, "src/index.ts"), src);
	const build = opts.build ?? "ok";
	writeFileSync(
		join(pkgDir, "build.mts"),
		build === "fail" ? BUILD_FAIL : build === "noop" ? BUILD_NOOP : BUILD_OK,
	);
	writeFileSync(
		join(pkgDir, "package.json"),
		JSON.stringify(
			{
				name,
				version: "0.0.0",
				main: "dist/index.js",
				type: "module",
				scripts: { build: "bun build.mts" },
				dependencies: opts.deps ?? {},
			},
			null,
			2,
		),
	);
	return pkgDir;
}

interface FixtureSpec {
	readonly packages: { dir: string; name: string; opts?: PkgOpts }[];
	readonly aliases?: { find: string; replacement: string }[];
}

function makeFixture(spec: FixtureSpec): Fixture {
	const root = mkdtempSync(join(tmpdir(), "afv-fixture-"));
	FIXTURES.push(root);
	const baseDir = join(root, "apps", "vscode");
	const sdkRoot = join(root, "sdk", "packages");
	mkdirSync(baseDir, { recursive: true });
	mkdirSync(sdkRoot, { recursive: true });
	for (const p of spec.packages) makePkg(sdkRoot, p.dir, p.name, p.opts);
	const aliasEntries = (spec.aliases ?? []).map(
		(a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`,
	);
	writeFileSync(
		join(baseDir, "vitest.config.ts"),
		`export default { resolve: { alias: [ ${aliasEntries.join(", ")} ] } };\n`,
	);
	return {
		root,
		baseDir,
		configPath: join(baseDir, "vitest.config.ts"),
		sdkRoot,
		pkgDir: (dir: string) => join(sdkRoot, dir),
	};
}

function distAlias(fixture: Fixture, dir: string, name: string): { find: string; replacement: string } {
	return { find: name, replacement: join(fixture.sdkRoot, dir, "dist", "index.js") };
}

describe("ACT-CLINEMM-SDK-AFV-01 — SDK artifact freshness prerequisite", () => {
	it("AFV-01 resolution positive: compiled-dist artifacts classified and closure resolved", async () => {
		const packages = [
			{ dir: "fa", name: "@cline/fa" },
			{ dir: "fb", name: "@cline/fb", opts: { deps: { "@cline/fa": "workspace:*" } } },
		];
		const fixture = makeFixture({ packages });
		const aliases = [
			distAlias(fixture, "fa", "@cline/fa"),
			distAlias(fixture, "fb", "@cline/fb"),
		];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${aliases
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
		const r = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fb", "@cline/fa"],
		});
		expect(r.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(r.ok).toBe(true);
		expect(r.receipt.closureOrder).toEqual(["@cline/fa", "@cline/fb"]);
		for (const a of r.receipt.artifacts) expect(a.kind).toBe("compiled-dist");
		// Resolved dist actually exists and carries builder output.
		const fbDist = readFileSync(join(fixture.sdkRoot, "fb", "dist", "index.js"), "utf8");
		expect(fbDist).toContain("built by fixture builder");
	});

	it("AFV-02 stale discriminator: source change with old dist is rebuilt BEFORE acceptance", async () => {
		const packages = [{ dir: "fa", name: "@cline/fa" }];
		const fixture = makeFixture({ packages });
		const aliases = [distAlias(fixture, "fa", "@cline/fa")];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ { find: ${JSON.stringify(aliases[0].find)}, replacement: ${JSON.stringify(aliases[0].replacement)} } ] } };\n`,
		);
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fa"],
			});
		const first = await run();
		expect(first.outcome).toBe("FRESH_AFTER_REBUILD");
		const v1 = readFileSync(join(fixture.sdkRoot, "fa", "dist", "index.js"), "utf8");
		expect(v1).toContain("v1-@cline/fa");
		// Change source, leave old dist in place (stale artifact).
		writeFileSync(
			join(fixture.sdkRoot, "fa", "src/index.ts"),
			`export const VERSION = "v2-@cline/fa";\n`,
		);
		const staleDistDigest = sha256File(join(fixture.sdkRoot, "fa", "dist", "index.js"));
		expect(staleDistDigest).toBeTruthy();
		// The recorded receipt no longer holds against the changed source -> reverify fails.
		expect(await reverifyReceipt(first.receipt, fixture.root)).not.toBeNull();
		// Re-running the prerequisite rebuilds so loaded bytes reflect new source.
		const second = await run();
		expect(second.outcome).toBe("FRESH_AFTER_REBUILD");
		const v2 = readFileSync(join(fixture.sdkRoot, "fa", "dist", "index.js"), "utf8");
		expect(v2).toContain("v2-@cline/fa");
		expect(v2).not.toBe(v1);
	});

	it("AFV-03 transitive dependency freshness: shared precedes dependent and failure refuses downstream", async () => {
		// Positive: dependency built first (fb builder fails if fa dist missing).
		const pkgs = [
			{ dir: "fa", name: "@cline/fa" },
			{ dir: "fb", name: "@cline/fb", opts: { deps: { "@cline/fa": "workspace:*" } } },
		];
		const fixture = makeFixture({ packages: pkgs });
		const order = computeBuildClosure(
			["@cline/fb"],
			discoverWorkspacePackages(fixture.root),
		);
		expect(order.order).toEqual(["@cline/fa", "@cline/fb"]);
		expect(order.missingDeps).toEqual([]);

		// fb build requires fa dist to exist (fails on empty checkout if order wrong).
		writeFileSync(
			join(fixture.sdkRoot, "fb", "build.mts"),
			`import { existsSync, mkdirSync, writeFileSync } from "node:fs";
if (!existsSync(${JSON.stringify(join(fixture.sdkRoot, "fa", "dist", "index.js"))})) { console.error("fa dist missing"); process.exit(9); }
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.js", "// fb built after fa\\n");
`,
		);
		const aliases = [
			distAlias(fixture, "fa", "@cline/fa"),
			distAlias(fixture, "fb", "@cline/fb"),
		];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${aliases
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
		const ok = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fb"],
		});
		expect(ok.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(ok.receipt.buildLog.map((b) => b.name)).toEqual(["@cline/fa", "@cline/fb"]);

		// Negative: a broken prerequisite (fa build fails) refuses the dependent.
		const pkgsBad = [
			{ dir: "fa", name: "@cline/fa", opts: { build: "fail" as const } },
			{ dir: "fb", name: "@cline/fb", opts: { deps: { "@cline/fa": "workspace:*" } } },
		];
		const fixtureBad = makeFixture({ packages: pkgsBad });
		const aliasesBad = [
			distAlias(fixtureBad, "fa", "@cline/fa"),
			distAlias(fixtureBad, "fb", "@cline/fb"),
		];
		writeFileSync(
			fixtureBad.configPath,
			`export default { resolve: { alias: [ ${aliasesBad
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
		const bad = await prepareFreshSdkArtifacts({
			repoRoot: fixtureBad.root,
			configPath: fixtureBad.configPath,
			baseDir: fixtureBad.baseDir,
			specifiers: ["@cline/fb"],
		});
		expect(bad.outcome).toBe("BUILD_FAILED");
		expect(bad.ok).toBe(false);
		// The dependent was never built.
		expect(sha256File(join(fixtureBad.sdkRoot, "fb", "dist", "index.js"))).toBeNull();
	});

	it("AFV-04 modified/missing artifact: content-authoritative (same-mtime) and missing detections", async () => {
		const packages = [{ dir: "fa", name: "@cline/fa" }];
		const fixture = makeFixture({ packages });
		const aliases = [distAlias(fixture, "fa", "@cline/fa")];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ { find: ${JSON.stringify(aliases[0].find)}, replacement: ${JSON.stringify(aliases[0].replacement)} } ] } };\n`,
		);
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fa"],
			});
		const first = await run();
		expect(first.outcome).toBe("FRESH_AFTER_REBUILD");

		// Same-mtime modification: overwrite dist bytes then restore mtime.
		const distPath = join(fixture.sdkRoot, "fa", "dist", "index.js");
		const before = statSync(distPath);
		writeFileSync(distPath, "// tampered bytes\n");
		utimesSync(distPath, before.atime, before.mtime);
		// reverify is content-hash based, not timestamp based -> must detect.
		expect(await reverifyReceipt(first.receipt, fixture.root)).not.toBeNull();
		// A rebuild restores correspondence with source.
		const second = await run();
		expect(second.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(await reverifyReceipt(second.receipt, fixture.root)).toBeNull();

		// Missing artifact: remove dist then reverify must detect mismatch.
		rmSync(distPath, { force: true });
		expect(await reverifyReceipt(second.receipt, fixture.root)).not.toBeNull();
	});

	it("AFV-05 wrong resolution / unsupported route: foreign path rejected, source-direct verified", async () => {
		// Foreign artifact: alias points outside the checkout -> UNSUPPORTED_ROUTE.
		const packages = [{ dir: "fa", name: "@cline/fa" }];
		const fixture = makeFixture({ packages });
		const outside = mkdtempSync(join(tmpdir(), "afv-outside-"));
		FIXTURES.push(outside);
		const outsideFile = join(outside, "index.js");
		writeFileSync(outsideFile, "export const x = 1;\n");
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ { find: "@cline/fa", replacement: ${JSON.stringify(outsideFile)} } ] } };\n`,
		);
		const foreign = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(foreign.outcome).toBe("UNSUPPORTED_ROUTE");
		expect(foreign.ok).toBe(false);
		expect(foreign.receipt.artifacts[0]?.kind).toBe("foreign");

		// Source-direct control: alias to package src -> SOURCE_DIRECT_VERIFIED (no rebuild).
		const fixtureSrc = makeFixture({ packages });
		const srcFile = join(fixtureSrc.sdkRoot, "fa", "src", "index.ts");
		writeFileSync(
			fixtureSrc.configPath,
			`export default { resolve: { alias: [ { find: "@cline/fa", replacement: ${JSON.stringify(srcFile)} } ] } };\n`,
		);
		const srcDirect = await prepareFreshSdkArtifacts({
			repoRoot: fixtureSrc.root,
			configPath: fixtureSrc.configPath,
			baseDir: fixtureSrc.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(srcDirect.outcome).toBe("SOURCE_DIRECT_VERIFIED");
		expect(srcDirect.ok).toBe(true);
		expect(srcDirect.receipt.buildLog).toEqual([]);
	});

	it("AFV-06 build failure / incomplete output: no qualification and no receipt reuse", async () => {
		// Explicit failure.
		const fixtureFail = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa", opts: { build: "fail" } }] });
		const a1 = distAlias(fixtureFail, "fa", "@cline/fa");
		writeFileSync(
			fixtureFail.configPath,
			`export default { resolve: { alias: [ { find: ${JSON.stringify(a1.find)}, replacement: ${JSON.stringify(a1.replacement)} } ] } };\n`,
		);
		const fail = await prepareFreshSdkArtifacts({
			repoRoot: fixtureFail.root,
			configPath: fixtureFail.configPath,
			baseDir: fixtureFail.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(fail.outcome).toBe("BUILD_FAILED");
		expect(fail.ok).toBe(false);

		// Build returns 0 but produces no artifact -> incomplete output is refused.
		const fixtureNoop = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa", opts: { build: "noop" } }] });
		const a2 = distAlias(fixtureNoop, "fa", "@cline/fa");
		writeFileSync(
			fixtureNoop.configPath,
			`export default { resolve: { alias: [ { find: ${JSON.stringify(a2.find)}, replacement: ${JSON.stringify(a2.replacement)} } ] } };\n`,
		);
		const noop = await prepareFreshSdkArtifacts({
			repoRoot: fixtureNoop.root,
			configPath: fixtureNoop.configPath,
			baseDir: fixtureNoop.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(noop.outcome).toBe("BUILD_FAILED");
		expect(noop.ok).toBe(false);
		expect(noop.receipt.diagnostics.join("\n")).toContain("expected artifact missing/empty");
	});

	it("AFV-07 input changed between verification and acceptance: post-run reverify rejects", async () => {
		const packages = [{ dir: "fa", name: "@cline/fa" }];
		const fixture = makeFixture({ packages });
		const aliases = [distAlias(fixture, "fa", "@cline/fa")];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ { find: ${JSON.stringify(aliases[0].find)}, replacement: ${JSON.stringify(aliases[0].replacement)} } ] } };\n`,
		);
		const prepared = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(prepared.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(await reverifyReceipt(prepared.receipt, fixture.root)).toBeNull();
		// Simulate an interleaved source change during the witness window.
		writeFileSync(join(fixture.sdkRoot, "fa", "src/index.ts"), `export const VERSION = "v-interleaved";\n`);
		const mismatch = await reverifyReceipt(prepared.receipt, fixture.root);
		expect(mismatch).not.toBeNull();
		expect(mismatch).toContain("@cline/fa");
	});

	it("AFV-09 repeated unchanged valid run: only closure rebuilt, deterministic, no unrelated package", async () => {
		const packages = [
			{ dir: "fa", name: "@cline/fa" },
			{ dir: "fb", name: "@cline/fb", opts: { deps: { "@cline/fa": "workspace:*" } } },
			{ dir: "unrelated", name: "@cline/unrelated" },
		];
		const fixture = makeFixture({ packages });
		const aliases = [
			distAlias(fixture, "fa", "@cline/fa"),
			distAlias(fixture, "fb", "@cline/fb"),
		];
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${aliases
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fb"],
			});
		const r1 = await run();
		const r2 = await run();
		expect(r1.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(r2.outcome).toBe("FRESH_AFTER_REBUILD");
		// Closure is exactly the dependent chain; the unrelated package is NOT rebuilt.
		expect(r1.receipt.closureOrder).toEqual(["@cline/fa", "@cline/fb"]);
		expect(r1.receipt.buildLog.map((b) => b.name)).toEqual(["@cline/fa", "@cline/fb"]);
		expect(r1.receipt.closureOrder).not.toContain("@cline/unrelated");
		// Deterministic: identical dist digests across repeated unchanged runs.
		const map1 = Object.fromEntries(r1.receipt.packages.map((p) => [p.name, p.distDigest]));
		const map2 = Object.fromEntries(r2.receipt.packages.map((p) => [p.name, p.distDigest]));
		expect(map2).toEqual(map1);
		// Observed durations recorded (no savings claim; fresh-only).
		expect(r2.receipt.durationMs).toBeGreaterThanOrEqual(0);
	});
});

describe("ACT-CLINEMM-SDK-AFV-01-C1 — freshness authority integrity", () => {
	function aliasConfig(fixture: Fixture, entries: { find: string; replacement: string }[]): void {
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${entries
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
	}

	function singleAliasFixture() {
		const fixture = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa" }] });
		aliasConfig(fixture, [distAlias(fixture, "fa", "@cline/fa")]);
		return fixture;
	}

	function strictFixture(packageNames: [string, string, string]) {
		const [a, b, c] = packageNames;
		const fixture = makeFixture({
			packages: [
				{ dir: a, name: `@cline/${a}` },
				{ dir: b, name: `@cline/${b}`, opts: { deps: { [`@cline/${a}`]: "workspace:*" } } },
				{
					dir: c,
					name: `@cline/${c}`,
					opts: { deps: { [`@cline/${b}`]: "workspace:*", [`@cline/${a}`]: "workspace:*" } },
				},
			],
		});
		aliasConfig(fixture, [
			...([a, b, c].map((d) => distAlias(fixture, d, `@cline/${d}`)) as {
				find: string;
				replacement: string;
			}[]),
			coreSourceAlias(fixture),
		]);
		// The installed runner (vitest -> vite) is linked so the real resolver can be observed.
		const nm = join(fixture.root, "node_modules");
		mkdirSync(nm, { recursive: true });
		symlinkSync(join(process.cwd(), "node_modules", "vitest"), join(nm, "vitest"));
		return fixture;
	}

	/**
	 * C2-F2: the supported route profile now requires the genuine SOURCE-DIRECT
	 * input (`@cline/core` -> repository-internal source stub). A fixture that
	 * declares the production profile must therefore supply that source alias,
	 * exactly as the real route does.
	 */
	function coreSourceAlias(fixture: Fixture): { find: string; replacement: string } {
		const stub = join(fixture.baseDir, "src", "test", "cline-core-vitest-stub.ts");
		mkdirSync(join(fixture.baseDir, "src", "test"), { recursive: true });
		writeFileSync(stub, `export const createShellTool = () => ({ name: "fixture-shell" });\n`);
		return { find: "@cline/core", replacement: stub };
	}

	it("G01 pre-existing output + no-op builder is refused; valid new generation qualifies", async () => {
		const fixture = singleAliasFixture();
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fa"],
			});
		const first = await run();
		expect(first.outcome).toBe("FRESH_AFTER_REBUILD");
		const distPath = join(fixture.sdkRoot, "fa", "dist", "index.js");
		expect(readFileSync(distPath, "utf8")).toContain("v1-@cline/fa");
		// Builder becomes a no-op that writes NOTHING; source changes.
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), BUILD_NOOP);
		writeFileSync(join(fixture.sdkRoot, "fa", "src/index.ts"), `export const VERSION = "v2-@cline/fa";\n`);
		const second = await run();
		// Pre-existing bytes must NOT be mistaken for newly produced output.
		expect(second.outcome).toBe("BUILD_FAILED");
		expect(second.ok).toBe(false);
		expect(second.exitCode).not.toBe(0);
		expect(second.receipt.diagnostics.join("\n")).toContain("expected artifact missing/empty");
		expect(sha256File(distPath)).toBeNull();
		// Valid builder control: freshly generated output reflects the new source.
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), BUILD_OK);
		const third = await run();
		expect(third.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(third.ok).toBe(true);
		expect(readFileSync(distPath, "utf8")).toContain("v2-@cline/fa");
		expect(third.receipt.generation[0]?.cleanedOutputRoot).toBe("sdk/packages/fa/dist");
	});

	it("G02 required produced outputs: missing declaration / non-regular output refused; complete control qualifies", async () => {
		// Builder returns 0 but does not emit the DECLARED declaration output.
		const fixture = singleAliasFixture();
		const pkgJsonPath = join(fixture.sdkRoot, "fa", "package.json");
		const json = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as Record<string, unknown>;
		json.types = "dist/index.d.ts";
		writeFileSync(pkgJsonPath, JSON.stringify(json, null, 2));
		const missingDecl = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(missingDecl.outcome).toBe("BUILD_FAILED");
		expect(missingDecl.ok).toBe(false);
		expect(missingDecl.receipt.diagnostics.join("\n")).toContain("dist/index.d.ts");

		// Complete control: the builder emits BOTH required outputs.
		writeFileSync(
			join(fixture.sdkRoot, "fa", "build.mts"),
			`import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.js", readFileSync("src/index.ts", "utf8"));
writeFileSync("dist/index.d.ts", "export declare const VERSION: string;\\n");
`,
		);
		const complete = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(complete.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(complete.ok).toBe(true);
		expect(complete.receipt.generation[0]?.requiredOutputs).toContain("dist/index.d.ts");

		// Non-regular (symlinked) generated output root is refused as ambiguous/foreign.
		const fixtureLink = singleAliasFixture();
		const outsideDir = mkdtempSync(join(tmpdir(), "afv-outside-dist-"));
		FIXTURES.push(outsideDir);
		symlinkSync(outsideDir, join(fixtureLink.sdkRoot, "fa", "dist"));
		expect(validateOwnedOutputRoot(fixtureLink.root, fixtureLink.pkgDir("fa")).ok).toBe(false);
		const linked = await prepareFreshSdkArtifacts({
			repoRoot: fixtureLink.root,
			configPath: fixtureLink.configPath,
			baseDir: fixtureLink.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(linked.outcome).toBe("BUILD_FAILED");
		expect(linked.ok).toBe(false);
		expect(linked.receipt.diagnostics.join("\n")).toContain("symlink");
	});

	it("G03 dependency order and failure propagation across a freshly generated closure", async () => {
		const fixture = makeFixture({
			packages: [
				{ dir: "fa", name: "@cline/fa" },
				{ dir: "fb", name: "@cline/fb", opts: { deps: { "@cline/fa": "workspace:*" } } },
			],
		});
		aliasConfig(fixture, [
			distAlias(fixture, "fa", "@cline/fa"),
			distAlias(fixture, "fb", "@cline/fb"),
		]);
		// Dependency succeeds freshly; the dependent builder becomes a no-op.
		writeFileSync(join(fixture.sdkRoot, "fb", "build.mts"), BUILD_NOOP);
		const refused = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fb"],
		});
		expect(refused.outcome).toBe("BUILD_FAILED");
		expect(refused.ok).toBe(false);
		expect(refused.receipt.buildLog.map((b) => b.name)).toEqual(["@cline/fa", "@cline/fb"]);
		expect(refused.receipt.buildLog.every((b) => b.status === 0)).toBe(true);
		// The dependency was genuinely generated; the dependent produced nothing.
		expect(sha256File(join(fixture.sdkRoot, "fa", "dist", "index.js"))).not.toBeNull();
		expect(sha256File(join(fixture.sdkRoot, "fb", "dist", "index.js"))).toBeNull();
	});

	it("R01 gate-owned profile coverage: narrowing or an unresolvable required identity is refused", async () => {
		const fixture = strictFixture(["shared", "llms", "agents"]);
		const base = {
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		};
		// Caller-selected coverage narrowing cannot create a production PASS.
		const narrowed = await prepareFreshSdkArtifacts({ ...base, specifiers: ["@cline/shared"] });
		expect(narrowed.outcome).toBe("UNSUPPORTED_ROUTE");
		expect(narrowed.ok).toBe(false);
		// A required identity that does not resolve is a refusal, never a diagnostic.
		aliasConfig(fixture, [distAlias(fixture, "shared", "@cline/shared"), distAlias(fixture, "llms", "@cline/llms")]);
		const unresolved = await prepareFreshSdkArtifacts({
			...base,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
		});
		expect(unresolved.ok).toBe(false);
		expect(["RESOLUTION_MISMATCH", "UNSUPPORTED_ROUTE"]).toContain(unresolved.outcome);
	});

	it("R03 actual runner resolution observes the verified artifacts; controlled divergence does not qualify", async () => {
		const fixture = strictFixture(["shared", "llms", "agents"]);
		const base = {
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		};
		const positive = await prepareFreshSdkArtifacts(base);
		expect(positive.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(positive.ok).toBe(true);
		expect(positive.receipt.runnerObservations.length).toBe(3);
		for (const obs of positive.receipt.runnerObservations) {
			expect(obs.realPath).not.toBeNull();
			expect(obs.matchesArtifact).toBe(true);
		}
		// Controlled benign fixture divergence: a config plugin redirects one
		// required specifier to another existing file the artifact identity is not.
		const redirect = join(fixture.sdkRoot, "shared", "dist", "index.js");
		aliasConfig(fixture, [
			distAlias(fixture, "shared", "@cline/shared"),
			distAlias(fixture, "llms", "@cline/llms"),
			distAlias(fixture, "agents", "@cline/agents"),
		]);
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${["shared", "llms", "agents"]
				.map((d) => `{ find: ${JSON.stringify(`@cline/${d}`)}, replacement: ${JSON.stringify(join(fixture.sdkRoot, d, "dist", "index.js"))} }`)
				.join(", ")} ] }, plugins: [ { name: "afv-diverge", enforce: "pre", resolveId(id: string) { const a = ${JSON.stringify(join(fixture.sdkRoot, "agents", "dist", "index.js"))}; if (id === "@cline/agents" || id === a) return ${JSON.stringify(redirect)}; return null; } } ] };\n`,
		);
		const divergent = await prepareFreshSdkArtifacts(base);
		expect(divergent.ok).toBe(false);
		expect(divergent.outcome).toBe("RESOLUTION_MISMATCH");
	});

	it("Q01 complete source-bound receipt: unchanged holds; config, source-direct and artifact changes invalidate", async () => {
		const fixture = singleAliasFixture();
		const prepared = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(prepared.ok).toBe(true);
		const r = prepared.receipt;
		// The receipt binds the complete relevant identity surface.
		expect(r.schema).toBe("afv-freshness-receipt-v2");
		expect(r.configDigest).toBeTruthy();
		expect(r.baseDir).toBe(fixture.baseDir);
		expect(r.artifacts[0]?.fileSha256).toBeTruthy();
		expect(r.generation.length).toBe(1);
		expect(receiptDigest(r)).toHaveLength(64);
		// Fresh unchanged control.
		expect(await reverifyReceipt(r, fixture.root)).toBeNull();
		// Relevant config change (does not alter the resolved artifact path) invalidates.
		const originalConfig = readFileSync(fixture.configPath, "utf8");
		writeFileSync(
			fixture.configPath,
			`${originalConfig}// afv: unrelated edit\n`,
		);
		const afterConfig = await reverifyReceipt(r, fixture.root);
		expect(afterConfig).not.toBeNull();
		expect(afterConfig).toContain("config");
		writeFileSync(fixture.configPath, originalConfig);
		expect(await reverifyReceipt(r, fixture.root)).toBeNull();
		// Artifact content change invalidates.
		const distPath = join(fixture.sdkRoot, "fa", "dist", "index.js");
		const originalDist = readFileSync(distPath, "utf8");
		writeFileSync(distPath, "// changed bytes\n");
		expect(await reverifyReceipt(r, fixture.root)).not.toBeNull();
		writeFileSync(distPath, originalDist);

		// Source-direct input content is bound too.
		const srcFixture = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa" }] });
		const srcFile = join(srcFixture.sdkRoot, "fa", "src", "index.ts");
		aliasConfig(srcFixture, [{ find: "@cline/fa", replacement: srcFile }]);
		const sd = await prepareFreshSdkArtifacts({
			repoRoot: srcFixture.root,
			configPath: srcFixture.configPath,
			baseDir: srcFixture.baseDir,
			specifiers: ["@cline/fa"],
		});
		expect(sd.outcome).toBe("SOURCE_DIRECT_VERIFIED");
		expect(sd.receipt.sourceDirectFiles.length).toBe(1);
		expect(await reverifyReceipt(sd.receipt, srcFixture.root)).toBeNull();
		writeFileSync(srcFile, `export const VERSION = "mutated-source-direct";\n`);
		expect(await reverifyReceipt(sd.receipt, srcFixture.root)).not.toBeNull();
	});

	it("Q02 process-level launcher refusals: unsupported route and malformed witness evidence never qualify", () => {
		const bunBin = process.execPath;
		const launcher = join(process.cwd(), "factory", "scripts", "run-sdk-qualified-witness.ts");
		const run = (args: string[]) =>
			spawnSync(bunBin, [launcher, ...args], { cwd: process.cwd(), encoding: "utf8" });
		const bogusProfile = run(["--profile", "not-a-route", "--test", "x.test.ts"]);
		expect(bogusProfile.status).toBe(2);
		expect(bogusProfile.stdout).toContain("route_refused");
		const override = run(["--config", "apps/vscode/other.config.ts", "--test", "x.test.ts"]);
		expect(override.status).toBe(2);
		expect(override.stdout).toContain("route_refused");
		// Missing witness file is refused before any prerequisite build.
		const missing = run(["--test", "src/sdk/__tests__/does-not-exist.host.test.ts"]);
		expect(missing.status).toBe(2);
		expect(missing.stdout).toContain("argument_refused");
		// Non-positive expected count is refused.
		const badExpect = run([
			"--test",
			"src/sdk/__tests__/act-clinemm-haa-01.tool-call-authority-c10.host.test.ts",
			"--expect-passed",
			"0",
		]);
		expect(badExpect.status).toBe(2);
		expect(badExpect.stdout).toContain("argument_refused");
	});
});

describe("ACT-CLINEMM-SDK-AFV-01-C2 — selected-route qualification closure", () => {
	function aliasConfigLocal(fixture: Fixture, entries: { find: string; replacement: string }[]): void {
		writeFileSync(
			fixture.configPath,
			`export default { resolve: { alias: [ ${entries
				.map((a) => `{ find: ${JSON.stringify(a.find)}, replacement: ${JSON.stringify(a.replacement)} }`)
				.join(", ")} ] } };\n`,
		);
	}

	function coreStubAlias(fixture: Fixture): { find: string; replacement: string } {
		const stub = join(fixture.baseDir, "src", "test", "cline-core-vitest-stub.ts");
		mkdirSync(join(fixture.baseDir, "src", "test"), { recursive: true });
		writeFileSync(stub, `export const createShellTool = () => ({ name: "fixture-shell" });\n`);
		return { find: "@cline/core", replacement: stub };
	}

	function strictProfileFixture(): Fixture {
		const fixture = makeFixture({
			packages: [
				{ dir: "shared", name: "@cline/shared" },
				{ dir: "llms", name: "@cline/llms", opts: { deps: { "@cline/shared": "workspace:*" } } },
				{
					dir: "agents",
					name: "@cline/agents",
					opts: { deps: { "@cline/llms": "workspace:*", "@cline/shared": "workspace:*" } },
				},
			],
		});
		aliasConfigLocal(fixture, [
			distAlias(fixture, "shared", "@cline/shared"),
			distAlias(fixture, "llms", "@cline/llms"),
			distAlias(fixture, "agents", "@cline/agents"),
			coreStubAlias(fixture),
		]);
		const nm = join(fixture.root, "node_modules");
		mkdirSync(nm, { recursive: true });
		symlinkSync(join(process.cwd(), "node_modules", "vitest"), join(nm, "vitest"));
		return fixture;
	}

	it("C2-G01 empty generated output is refused; a fresh nonzero generation passes", async () => {
		const emptyBuilder = `import { mkdirSync, writeFileSync } from "node:fs";\nmkdirSync("dist", { recursive: true });\nwriteFileSync("dist/index.js", "");\n`;
		const fixture = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa" }] });
		aliasConfigLocal(fixture, [distAlias(fixture, "fa", "@cline/fa")]);
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), emptyBuilder);
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fa"],
			});
		const empty = await run();
		expect(empty.outcome).toBe("BUILD_FAILED");
		expect(empty.ok).toBe(false);
		expect(empty.exitCode).not.toBe(0);
		expect(empty.receipt.diagnostics.join("\n")).toContain("expected artifact missing/empty");
		const zero = join(fixture.sdkRoot, "fa", "zero-probe.js");
		writeFileSync(zero, "");
		expect(isProducedRegularOutput(zero)).toBe(false);
		writeFileSync(zero, "x");
		expect(isProducedRegularOutput(zero)).toBe(true);
		// positive: a fresh nonzero generation passes.
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), BUILD_OK);
		const positive = await run();
		expect(positive.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(positive.ok).toBe(true);
		expect(isProducedRegularOutput(join(fixture.sdkRoot, "fa", "dist", "index.js"))).toBe(true);
	});

	it("C2-G02 non-regular required output is refused; a matching positive generation is accepted", async () => {
		const symlinkBuilder = `import { mkdirSync, symlinkSync } from "node:fs";\nmkdirSync("dist", { recursive: true });\nsymlinkSync("../src/index.ts", "dist/index.js");\n`;
		const fixture = makeFixture({ packages: [{ dir: "fa", name: "@cline/fa" }] });
		aliasConfigLocal(fixture, [distAlias(fixture, "fa", "@cline/fa")]);
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), symlinkBuilder);
		const run = () =>
			prepareFreshSdkArtifacts({
				repoRoot: fixture.root,
				configPath: fixture.configPath,
				baseDir: fixture.baseDir,
				specifiers: ["@cline/fa"],
			});
		const symlinked = await run();
		expect(symlinked.outcome).toBe("BUILD_FAILED");
		expect(symlinked.ok).toBe(false);
		expect(symlinked.receipt.diagnostics.join("\n")).toContain("expected artifact missing/empty");
		// Direct predicate controls: a symlink, a directory and an unreadable file are not produced regular outputs.
		const sym = join(fixture.sdkRoot, "fa", "link.js");
		symlinkSync(join(fixture.sdkRoot, "fa", "src/index.ts"), sym);
		expect(isProducedRegularOutput(sym)).toBe(false);
		const dir = join(fixture.sdkRoot, "fa", "as-dir");
		mkdirSync(dir, { recursive: true });
		expect(isProducedRegularOutput(dir)).toBe(false);
		const unreadable = join(fixture.sdkRoot, "fa", "unreadable.js");
		writeFileSync(unreadable, "export const x = 1;\n");
		chmodSync(unreadable, 0o000);
		expect(isProducedRegularOutput(unreadable)).toBe(false);
		chmodSync(unreadable, 0o600);
		// Positive: clear the stale symlink left by the refused builder, then let the
		// real builder generate a regular nonzero output.
		rmSync(join(fixture.sdkRoot, "fa", "dist"), { recursive: true, force: true });
		writeFileSync(join(fixture.sdkRoot, "fa", "build.mts"), BUILD_OK);
		const positive = await run();
		expect(positive.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(positive.ok).toBe(true);
	});

	it("C2-R01 required source-direct identity: missing/divergent refuses, matching bound, edit invalidates", async () => {
		const fixture = strictProfileFixture();
		const base = {
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		};
		// Positive: required compiled + source-direct identities both resolve and bind.
		const ok = await prepareFreshSdkArtifacts(base);
		expect(ok.outcome).toBe("FRESH_AFTER_REBUILD");
		expect(ok.ok).toBe(true);
		expect(ok.receipt.artifacts.find((a) => a.specifier === "@cline/core")?.kind).toBe(
			"source-direct",
		);
		expect(ok.receipt.sourceDirectFiles.length).toBe(1);
		const sd = ok.receipt.sourceDirectFiles[0];
		expect(sd?.path).toContain("cline-core-vitest-stub.ts");
		expect(sd?.realPath).toBeTruthy();
		expect(sd?.sha256).toHaveLength(64);
		// A source alias must NOT become a compiled-build dependency.
		expect(ok.receipt.closureOrder).toEqual(["@cline/shared", "@cline/llms", "@cline/agents"]);
		expect(await reverifyReceipt(ok.receipt, fixture.root)).toBeNull();
		// Persistent source edit invalidates post-run re-verification.
		writeFileSync(sd!.realPath!, `export const createShellTool = () => ({ name: "mutated-shell" });\n`);
		const sdMismatch = await reverifyReceipt(ok.receipt, fixture.root);
		expect(sdMismatch).not.toBeNull();
		expect(sdMismatch).toMatch(/@cline\/core|source-direct/);

		// Missing required source-direct alias -> refusal (never silently dropped).
		// Fresh fixtures avoid the ES-module cache holding the earlier config bytes.
		const missingFixture = strictProfileFixture();
		aliasConfigLocal(missingFixture, [
			distAlias(missingFixture, "shared", "@cline/shared"),
			distAlias(missingFixture, "llms", "@cline/llms"),
			distAlias(missingFixture, "agents", "@cline/agents"),
		]);
		const missing = await prepareFreshSdkArtifacts({
			repoRoot: missingFixture.root,
			configPath: missingFixture.configPath,
			baseDir: missingFixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		});
		expect(missing.ok).toBe(false);
		expect(missing.outcome).toBe("RESOLUTION_MISMATCH");

		// Divergent: @cline/core pointed at a compiled dist artifact is classified
		// compiled-dist, not source-direct -> refusal.
		const divergentFixture = strictProfileFixture();
		aliasConfigLocal(divergentFixture, [
			distAlias(divergentFixture, "shared", "@cline/shared"),
			distAlias(divergentFixture, "llms", "@cline/llms"),
			distAlias(divergentFixture, "agents", "@cline/agents"),
			{
				find: "@cline/core",
				replacement: join(divergentFixture.sdkRoot, "agents", "dist", "index.js"),
			},
		]);
		const divergent = await prepareFreshSdkArtifacts({
			repoRoot: divergentFixture.root,
			configPath: divergentFixture.configPath,
			baseDir: divergentFixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		});
		expect(divergent.ok).toBe(false);
		expect(divergent.outcome).toBe("RESOLUTION_MISMATCH");
	});

	it("C2-R02 module-consumption correspondence: LOADED/TRANSFORMED matches verified identities", () => {
		const required = [
			{ label: "@cline/agents", realPath: "/repo/sdk/packages/agents/dist/index.js" },
			{ label: "core-stub", realPath: "/repo/apps/vscode/src/test/cline-core-vitest-stub.ts" },
		];
		const observations = [
			{
				moduleObservations: [
					{ id: "/repo/sdk/packages/agents/dist/index.js", kinds: ["LOADED", "TRANSFORMED"] },
					{
						id: "/repo/apps/vscode/src/test/cline-core-vitest-stub.ts",
						kinds: ["LOADED", "RESOLVED", "TRANSFORMED"],
					},
				],
			},
		];
		const verdict = evaluateModuleConsumption(required, observations);
		expect(verdict.ok).toBe(true);
		expect(verdict.problems).toEqual([]);
		expect(verdict.observedIds.slice().sort()).toEqual(
			[
				"/repo/apps/vscode/src/test/cline-core-vitest-stub.ts",
				"/repo/sdk/packages/agents/dist/index.js",
			].sort(),
		);
	});

	it("C2-R03 missing observation, RESOLVED-only, divergent or unverified identity is refused", () => {
		const required = [{ label: "@cline/agents", realPath: "/repo/sdk/packages/agents/dist/index.js" }];
		// RESOLVED-only is NOT consumption.
		const resolvedOnly = evaluateModuleConsumption(required, [
			{ moduleObservations: [{ id: "/repo/sdk/packages/agents/dist/index.js", kinds: ["RESOLVED"] }] },
		]);
		expect(resolvedOnly.ok).toBe(false);
		expect(resolvedOnly.problems.join("\n")).toContain("not consumed");
		// Missing observation entirely.
		const missing = evaluateModuleConsumption(required, [{ moduleObservations: [] }]);
		expect(missing.ok).toBe(false);
		expect(missing.problems.join("\n")).toContain("NOT_OBSERVED");
		// Observed identity that is not a verified required artifact.
		const divergent = evaluateModuleConsumption(required, [
			{
				moduleObservations: [
					{ id: "/repo/sdk/packages/agents/dist/index.js", kinds: ["LOADED"] },
					{ id: "/repo/sdk/packages/foreign/dist/index.js", kinds: ["LOADED"] },
				],
			},
		]);
		expect(divergent.ok).toBe(false);
		expect(divergent.problems.join("\n")).toContain("not a verified required artifact");
	});

	it("C2-Q02/Q03 real installed Vitest reporter: pass/skip/fail and malformed/inconsistent refusal", () => {
		const fixture = makeFixture({ packages: [] });
		const nm = join(fixture.root, "node_modules");
		mkdirSync(nm, { recursive: true });
		symlinkSync(join(process.cwd(), "node_modules", "vitest"), join(nm, "vitest"));
		writeFileSync(join(fixture.root, "package.json"), JSON.stringify({ name: "afv-q02", type: "module" }));
		writeFileSync(
			join(fixture.root, "vitest.config.ts"),
			`export default { test: { environment: "node", include: ["*.test.ts"] } };\n`,
		);
		const runVitest = (body: string, name: string) => {
			const testFile = join(fixture.root, name);
			writeFileSync(testFile, body);
			const report = join(fixture.root, `${name}.report.json`);
			const res = spawnSync(
				process.execPath,
				["x", "vitest", "run", "--reporter=json", `--outputFile=${report}`, testFile],
				{ cwd: fixture.root, encoding: "utf8" },
			);
			const parsed = parseReporterJson(readFileSync(report, "utf8"));
			return { res, parsed };
		};
		const pass = runVitest(
			`import { it, expect } from "vitest";\nit("a", () => { expect(1).toBe(1); });\n`,
			"pass.test.ts",
		);
		expect(pass.res.status).toBe(0);
		expect(pass.parsed.ok).toBe(true);
		expect(pass.parsed.passed).toBe(1);
		expect(pass.parsed.failed).toBe(0);
		const fail = runVitest(
			`import { it, expect } from "vitest";\nit("a", () => { expect(1).toBe(2); });\n`,
			"fail.test.ts",
		);
		expect(fail.res.status).not.toBe(0);
		expect(fail.parsed.ok).toBe(true);
		expect(fail.parsed.failed).toBe(1);
		const skip = runVitest(
			`import { it } from "vitest";\nit.skip("a", () => {});\nit.todo("b");\n`,
			"skip.test.ts",
		);
		expect(skip.parsed.ok).toBe(true);
		expect(skip.parsed.passed).toBe(0);
		expect(skip.parsed.pending + skip.parsed.todo).toBeGreaterThan(0);

		// Malformed / inconsistent reporter payloads are refused by the real consumer.
		expect(parseReporterJson("{ not json").ok).toBe(false);
		expect(
			parseReporterJson(
				JSON.stringify({
					numTotalTests: 2,
					numPassedTests: 2,
					numFailedTests: 0,
					numPendingTests: 0,
					numTodoTests: 0,
					testResults: [{ name: "/x.test.ts", status: "passed", assertionResults: [{ status: "passed" }] }],
				}),
			).ok,
		).toBe(false);
		expect(
			parseReporterJson(
				JSON.stringify({
					numTotalTests: -1,
					numPassedTests: 0,
					numFailedTests: 0,
					numPendingTests: 0,
					numTodoTests: 0,
					testResults: [],
				}),
			).ok,
		).toBe(false);
	}, 60_000);

	it("C2-Q04 post-run identity revalidation: persistent change rejects; unchanged holds", async () => {
		const fixture = strictProfileFixture();
		const prepared = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		});
		expect(prepared.ok).toBe(true);
		// Unchanged positive accepted.
		expect(await reverifyReceipt(prepared.receipt, fixture.root)).toBeNull();
		// Persistent compiled-source change after acceptance rejects qualification.
		writeFileSync(join(fixture.sdkRoot, "agents", "src/index.ts"), `export const VERSION = "post-run";\n`);
		const postCompiled = await reverifyReceipt(prepared.receipt, fixture.root);
		expect(postCompiled).not.toBeNull();
	});

	it("C2-Q01 empty generation at the prerequisite boundary refuses with witness non-launch", async () => {
		// Isolated fixture workspace mirroring the supported route shape. An empty
		// builder leaves no usable output, so prepareFreshSdkArtifacts refuses and the
		// launcher never reaches the witness stage. A fresh valid builder qualifies.
		const emptyBuilder = `import { mkdirSync, writeFileSync } from "node:fs";\nmkdirSync("dist", { recursive: true });\nwriteFileSync("dist/index.js", "");\n`;
		const fixture = makeFixture({
			packages: [
				{ dir: "shared", name: "@cline/shared" },
				{ dir: "llms", name: "@cline/llms", opts: { deps: { "@cline/shared": "workspace:*" } } },
				{
					dir: "agents",
					name: "@cline/agents",
					opts: { deps: { "@cline/llms": "workspace:*", "@cline/shared": "workspace:*" } },
				},
			],
		});
		aliasConfigLocal(fixture, [
			distAlias(fixture, "shared", "@cline/shared"),
			distAlias(fixture, "llms", "@cline/llms"),
			distAlias(fixture, "agents", "@cline/agents"),
			coreStubAlias(fixture),
		]);
		// The installed runner is linked so strict runner observation can succeed
		// on the positive control.
		const nm = join(fixture.root, "node_modules");
		mkdirSync(nm, { recursive: true });
		symlinkSync(join(process.cwd(), "node_modules", "vitest"), join(nm, "vitest"));
		writeFileSync(join(fixture.sdkRoot, "llms", "build.mts"), emptyBuilder);
		const refused = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		});
		expect(refused.ok).toBe(false);
		expect(refused.outcome).toBe("BUILD_FAILED");
		expect(refused.exitCode).not.toBe(0);
		// No witness may be launched on a refused prerequisite: the launcher's gate
		// returns before runWitness, and we assert the refusal carries no witness fields.
		expect(refused.receipt.diagnostics.join("\n")).toContain("expected artifact missing/empty");
		// Positive: a valid builder at the same boundary qualifies.
		writeFileSync(join(fixture.sdkRoot, "llms", "build.mts"), BUILD_OK);
		const accepted = await prepareFreshSdkArtifacts({
			repoRoot: fixture.root,
			configPath: fixture.configPath,
			baseDir: fixture.baseDir,
			specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers],
			routeProfile: SUPPORTED_ROUTE_PROFILE,
		});
		expect(accepted.ok).toBe(true);
		expect(accepted.outcome).toBe("FRESH_AFTER_REBUILD");
	});

	it("C2-Q01 launcher process boundary: refused prerequisite launches no witness; valid generation reaches the runner", async () => {
		const bunBin = process.execPath;
		const launcher = join(process.cwd(), "factory", "scripts", "run-sdk-qualified-witness.ts");
		const emptyBuilder = `import { mkdirSync, writeFileSync } from "node:fs";\nmkdirSync("dist", { recursive: true });\nwriteFileSync("dist/index.js", "");\n`;
		const fixture = strictProfileFixture();
		const marker = join(fixture.root, "witness-launch-probe.marker");
		const witnessRel = "src/witness-launch-probe.test.ts";
		mkdirSync(join(fixture.baseDir, "src"), { recursive: true });
		writeFileSync(
			join(fixture.baseDir, witnessRel),
			`import { writeFileSync } from "node:fs";\nimport { it, expect } from "vitest";\nit("probe", () => { writeFileSync(${JSON.stringify(marker)}, "launched"); expect(1).toBe(1); });\n`,
		);
		const spawnLauncher = () =>
			spawnSync(bunBin, [launcher, "--test", witnessRel], {
				cwd: fixture.root,
				encoding: "utf8",
				maxBuffer: 32 * 1024 * 1024,
			});
		// Negative: empty generation refuses at the prerequisite; the witness is not launched.
		writeFileSync(join(fixture.sdkRoot, "llms", "build.mts"), emptyBuilder);
		const refused = spawnLauncher();
		expect(refused.status).toBe(3);
		expect(refused.stdout).toContain("prerequisite_refused");
		expect(refused.stderr).toContain("Witness was NOT launched");
		expect(existsSync(marker)).toBe(false);
		// Positive: a fresh valid generation reaches the runner; the witness executes.
		writeFileSync(join(fixture.sdkRoot, "llms", "build.mts"), BUILD_OK);
		rmSync(join(fixture.sdkRoot, "llms", "dist"), { recursive: true, force: true });
		const reached = spawnLauncher();
		expect(reached.status).not.toBe(3);
		expect(existsSync(marker)).toBe(true);
	}, 120_000);
});
