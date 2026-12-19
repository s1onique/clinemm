#!/usr/bin/env bun
/**
 * ACT-CLINEMM-SDK-AFV-01-C1 — pre-fix causal discriminator probes.
 *
 * Imports the REAL incumbent prerequisite module (no test-local copy of the
 * authority) and exercises it against isolated temp fixtures to establish
 * whether the frozen review findings F1..F4 reproduce on the current subject.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	prepareFreshSdkArtifacts,
	reverifyReceipt,
} from "../../../../factory/scripts/sdk-artifact-freshness";

const roots: string[] = [];

const BUILD_OK = `import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
const src = readFileSync("src/index.ts", "utf8");
writeFileSync("dist/index.js", "// built by probe builder\\\\n" + src);
`;
const BUILD_NOOP = `process.exit(0);\n`;

function makePkg(sdkRoot: string, dir: string, name: string) {
	const pkgDir = join(sdkRoot, dir);
	mkdirSync(join(pkgDir, "src"), { recursive: true });
	writeFileSync(join(pkgDir, "src/index.ts"), `export const VERSION = "v1-${name}";\n`);
	writeFileSync(join(pkgDir, "build.mts"), BUILD_OK);
	writeFileSync(
		join(pkgDir, "package.json"),
		JSON.stringify(
			{
				name,
				version: "0.0.0",
				main: "dist/index.js",
				type: "module",
				scripts: { build: "bun build.mts" },
				dependencies: {},
			},
			null,
			2,
		),
	);
	return pkgDir;
}

interface Fixture {
	root: string;
	baseDir: string;
	configPath: string;
	sdkRoot: string;
}

function makeFixture(aliasesSubdir = "apps/vscode"): Fixture {
	const root = mkdtempSync(join(tmpdir(), "afv-probe-"));
	roots.push(root);
	const baseDir = join(root, aliasesSubdir);
	const sdkRoot = join(root, "sdk", "packages");
	mkdirSync(baseDir, { recursive: true });
	mkdirSync(sdkRoot, { recursive: true });
	makePkg(sdkRoot, "fa", "@cline/fa");
	const configPath = join(baseDir, "vitest.config.ts");
	writeFileSync(
		configPath,
		`export default { resolve: { alias: [ { find: "@cline/fa", replacement: ${JSON.stringify(join(sdkRoot, "fa", "dist", "index.js"))} } ] } };\n`,
	);
	return { root, baseDir, configPath, sdkRoot };
}

const out: Record<string, unknown> = {};

// ---------------------------------------------------------------- F1: new generation
{
	const f = makeFixture();
	const first = await prepareFreshSdkArtifacts({
		repoRoot: f.root,
		configPath: f.configPath,
		baseDir: f.baseDir,
		specifiers: ["@cline/fa"],
	});
	const distPath = join(f.sdkRoot, "fa", "dist", "index.js");
	const v1 = readFileSync(distPath, "utf8");
	// Builder becomes a no-op that produces nothing new; source changes.
	writeFileSync(join(f.sdkRoot, "fa", "build.mts"), BUILD_NOOP);
	writeFileSync(join(f.sdkRoot, "fa", "src/index.ts"), `export const VERSION = "v2-@cline/fa";\n`);
	const second = await prepareFreshSdkArtifacts({
		repoRoot: f.root,
		configPath: f.configPath,
		baseDir: f.baseDir,
		specifiers: ["@cline/fa"],
	});
	const v2 = readFileSync(distPath, "utf8");
	out.F1_noop_builder_with_preexisting_output = {
		firstRun: { outcome: first.outcome, ok: first.ok },
		expected: "refusal (no NEW output generated; pre-existing stale bytes must not qualify)",
		observed: {
			outcome: second.outcome,
			ok: second.ok,
			buildLog: second.receipt.buildLog,
			dist_still_v1: v2.includes("v1-@cline/fa"),
			dist_contains_v2: v2.includes("v2-@cline/fa"),
			dist_identical_to_first: v1 === v2,
		},
	};
}

// ---------------------------------------------------------------- F2: unresolved specifier absorbed
{
	const f = makeFixture();
	const r = await prepareFreshSdkArtifacts({
		repoRoot: f.root,
		configPath: f.configPath,
		baseDir: f.baseDir,
		specifiers: ["@cline/fa", "@cline/does-not-exist"],
	});
	out.F2_unresolved_required_specifier = {
		expected: "refusal (a required requested specifier did not resolve)",
		observed: {
			outcome: r.outcome,
			ok: r.ok,
			diagnostics: r.receipt.diagnostics,
			artifacts: r.receipt.artifacts.map((a) => a.specifier),
			requested: r.receipt.requestedSpecifiers,
		},
	};
}

// ---------------------------------------------------------------- F3: unsupported route accepted
{
	const f = makeFixture("elsewhere/nonstandard");
	const r = await prepareFreshSdkArtifacts({
		repoRoot: f.root,
		configPath: f.configPath,
		baseDir: f.baseDir,
		specifiers: ["@cline/fa"],
	});
	out.F3_alternate_config_base_accepted = {
		expected: "typed refusal (route outside the fixed support policy)",
		observed: {
			configPath: f.configPath.replace(f.root, "<fixture>"),
			baseDir: f.baseDir.replace(f.root, "<fixture>"),
			outcome: r.outcome,
			ok: r.ok,
			receiptConfig: r.receipt.config.replace(f.root, "<fixture>"),
		},
	};
}

// ---------------------------------------------------------------- F4: config identity unbound
{
	const f = makeFixture();
	const r = await prepareFreshSdkArtifacts({
		repoRoot: f.root,
		configPath: f.configPath,
		baseDir: f.baseDir,
		specifiers: ["@cline/fa"],
	});
	const clean = await reverifyReceipt(r.receipt, f.root);
	// Change the config in a way that does NOT change the resolved @cline/fa path.
	writeFileSync(
		f.configPath,
		`export default { resolve: { alias: [ { find: "@cline/fa", replacement: ${JSON.stringify(join(f.sdkRoot, "fa", "dist", "index.js"))} }, { find: "@cline/other", replacement: ${JSON.stringify(join(f.sdkRoot, "fa", "dist", "index.js"))} } ] } };\n`,
	);
	const afterConfigChange = await reverifyReceipt(r.receipt, f.root);
	out.F4_config_change_not_bound = {
		expected: "mismatch reported (relevant config identity changed)",
		observed: { beforeConfigChange: clean, afterConfigChange },
	};
}

// ---------------------------------------------------------------- F4: source-direct content unbound
{
	const root = mkdtempSync(join(tmpdir(), "afv-probe-src-"));
	roots.push(root);
	const baseDir = join(root, "apps", "vscode");
	const sdkRoot = join(root, "sdk", "packages");
	mkdirSync(baseDir, { recursive: true });
	mkdirSync(sdkRoot, { recursive: true });
	const pkgDir = makePkg(sdkRoot, "fa", "@cline/fa");
	const srcFile = join(pkgDir, "src", "index.ts");
	writeFileSync(
		join(baseDir, "vitest.config.ts"),
		`export default { resolve: { alias: [ { find: "@cline/fa", replacement: ${JSON.stringify(srcFile)} } ] } };\n`,
	);
	const r = await prepareFreshSdkArtifacts({
		repoRoot: root,
		configPath: join(baseDir, "vitest.config.ts"),
		baseDir,
		specifiers: ["@cline/fa"],
	});
	const clean = await reverifyReceipt(r.receipt, root);
	writeFileSync(srcFile, `export const VERSION = "MUTATED-SOURCE-DIRECT";\n`);
	const afterSrcChange = await reverifyReceipt(r.receipt, root);
	out.F4_source_direct_content_not_bound = {
		expected: "mismatch reported (source-direct content changed)",
		observed: {
			prerequisiteOutcome: r.outcome,
			packagesInReceipt: r.receipt.packages.length,
			beforeSrcChange: clean,
			afterSrcChange,
		},
	};
}

process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
for (const root of roots) {
	try {
		rmSync(root, { recursive: true, force: true });
	} catch {
		/* best effort */
	}
}

