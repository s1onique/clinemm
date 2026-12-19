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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	classifyResolvedArtifact,
	computeBuildClosure,
	discoverWorkspacePackages,
	prepareFreshSdkArtifacts,
	resolveSpecifier,
	reverifyReceipt,
	sha256File,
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
