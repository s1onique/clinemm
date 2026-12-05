/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F6 executable
 * export-boundary witnesses.
 *
 * W1  THE PUBLIC SURFACE IS MINIMAL: exactly ONE runtime function and ONE
 *     type. The predecessor's third export (the intermediate constant
 *     ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES) has been REMOVED,
 *     because no consumer outside the module needs it.
 * W2  THE EXPORT MAP WAS NOT WIDENED and the temporary export is DOCUMENTED
 *     with its removal trigger.
 * W3  THE MECHANISM IS DEFAULT-OFF AND DOES NOT ALTER PRODUCTION: the
 *     incumbent arm is BYTE-IDENTICAL to the production prompt.
 * W4  IT FAILS CLOSED on an unrecognised treatment.
 * W5  THE MECHANISM IS EXPERIMENT-SCOPED: no PRODUCTION entry point imports
 *     the experimental module.
 * W6  NO PRODUCTION DEFAULT CHANGED and no mutable global switch exists.
 *
 * OUTPUT: F6/f6-export-boundary.txt
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HERE = import.meta.dir;
const REPO_ROOT = join(HERE, "..", "..", "..", "..");
const SHARED_DIR = join(REPO_ROOT, "sdk", "packages", "shared");

const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};
const results: Array<{ id: string; ok: boolean; detail: string }> = [];
const check = (id: string, ok: boolean, detail: string): void => {
	results.push({ id, ok, detail });
	log(`[${ok ? "PASS" : "FAIL"}] ${id} :: ${detail}`);
};

// The BUILT package, not the source: the published surface is what matters.
const shared = (await import(
	join(SHARED_DIR, "dist", "index.js")
)) as Record<string, unknown>;

/* ---------------- W1 — the public surface is minimal ---------------- */

log("=== W1  THE PUBLIC SURFACE IS MINIMAL ===");
const ablationExports = Object.keys(shared).filter(
	(name) =>
		name.includes("ScaffoldAblation") ||
		name.includes("SCAFFOLD_ABLATION") ||
		name.includes("ACT_PROMPT_WITHOUT"),
);
log(`ablation-related exports on the built package: ${JSON.stringify(ablationExports)}`);
const exportsFunction = typeof shared.buildClineSystemPromptForScaffoldAblation === "function";
const exportsConstant = "ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES" in shared;
check(
	"W1a the experiment's runtime function IS exported",
	exportsFunction,
	`buildClineSystemPromptForScaffoldAblation=${exportsFunction}`,
);
check(
	"W1b the unnecessary intermediate constant is NO LONGER exported",
	!exportsConstant,
	`ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES exported=${exportsConstant}`,
);
check(
	"W1c exactly ONE runtime symbol is exported for the experiment",
	ablationExports.filter((name) => name !== "ScaffoldAblationTreatment").length === 1,
	`exports=${JSON.stringify(ablationExports)}`,
);
log("");

/* ---------------- W2 — the export map was not widened ---------------- */

log("=== W2  THE EXPORT MAP WAS NOT WIDENED ===");
const packageJson = JSON.parse(
	readFileSync(join(SHARED_DIR, "package.json"), "utf8"),
) as { exports: Record<string, unknown> };
const exportKeys = Object.keys(packageJson.exports);
log(`@cline/shared export map keys: ${JSON.stringify(exportKeys)}`);
const baselineExportKeys = [
	".",
	"./browser",
	"./types",
	"./storage",
	"./db",
	"./node",
	"./automation",
	"./remote-config",
];
const addedExports = exportKeys.filter((key) => !baselineExportKeys.includes(key));
check(
	"W2a no new public subpath export was added",
	addedExports.length === 0,
	`added=${JSON.stringify(addedExports)}`,
);
const indexSource = readFileSync(join(SHARED_DIR, "src", "index.ts"), "utf8");
check(
	"W2b the temporary export is DOCUMENTED at its export site",
	indexSource.includes("TEMPORARY EXPORT") && indexSource.includes("REMOVAL TRIGGER"),
	"the export block carries the TEMPORARY EXPORT and REMOVAL TRIGGER notes",
);
log("");
/* ---------------- W3 — default-off, production unaffected ---------------- */

log("=== W3  THE MECHANISM IS DEFAULT-OFF AND DOES NOT ALTER PRODUCTION ===");
const { buildClineSystemPrompt } = shared as {
	buildClineSystemPrompt: (options: Record<string, unknown>) => string;
};
const { buildClineSystemPromptForScaffoldAblation } = shared as {
	buildClineSystemPromptForScaffoldAblation: (
		options: Record<string, unknown>,
		treatment: string,
	) => string;
};
const options = {
	ide: "Terminal Shell",
	workspaceRoot: "/private/tmp/cline-f6-witness",
	workspaceName: "f6-witness",
	mode: "act",
	providerId: "openrouter",
	platform: process.platform,
};
const productionPrompt = buildClineSystemPrompt(options);
const incumbentPrompt = buildClineSystemPromptForScaffoldAblation(options, "incumbent");
const reducedPrompt = buildClineSystemPromptForScaffoldAblation(
	options,
	"reduced-cognitive-scaffold",
);
log(`production prompt bytes: ${productionPrompt.length}`);
log(`incumbent prompt bytes: ${incumbentPrompt.length}`);
log(`reduced prompt bytes: ${reducedPrompt.length}`);
check(
	"W3a the incumbent arm is BYTE-IDENTICAL to the production prompt",
	incumbentPrompt === productionPrompt,
	`identical=${incumbentPrompt === productionPrompt}`,
);
check(
	"W3b the reduced arm is NOT the production prompt",
	reducedPrompt !== productionPrompt,
	`identical=${reducedPrompt === productionPrompt}`,
);
check(
	"W3c the reduced arm is SHORTER than the production prompt",
	reducedPrompt.length < productionPrompt.length,
	`reduced=${reducedPrompt.length} production=${productionPrompt.length}`,
);
log("");

/* ---------------- W4 — fails closed ---------------- */

log("=== W4  IT FAILS CLOSED ON AN UNRECOGNISED TREATMENT ===");
let failureMessage: string | undefined;
try {
	buildClineSystemPromptForScaffoldAblation(options, "not-a-treatment");
} catch (error) {
	failureMessage = error instanceof Error ? error.message : String(error);
}
log(`unrecognised treatment -> ${failureMessage ?? "NO ERROR (would degrade silently)"}`);
check(
	"W4a an unrecognised treatment THROWS",
	failureMessage !== undefined,
	failureMessage ?? "no error",
);
check(
	"W4b the error names the unrecognised treatment",
	(failureMessage ?? "").includes("not-a-treatment"),
	failureMessage ?? "no error",
);
log("");

/* ---------------- W5 — experiment-scoped ---------------- */

log("=== W5  THE MECHANISM IS EXPERIMENT-SCOPED ===");
const grep = (pattern: string): string => {
	try {
		return execFileSync(
			"grep",
			["-rn", pattern, "apps", "sdk", "--include=*.ts", "--include=*.tsx"],
			{ cwd: REPO_ROOT, encoding: "utf8" },
		);
	} catch (error) {
		return (error as { stdout?: string }).stdout ?? "";
	}
};
const importers = grep("prompt/experimental/scaffold-ablation")
	.split("\n")
	.filter((line) => line.trim().length > 0)
	// Only an actual IMPORT or EXPORT STATEMENT counts as an importer. A
	// documentation comment that merely names the module path is not an
	// import, and neither is a build artefact under dist/.
	.filter((line) => /(^|:)\s*(import|export)\b/.test(line))
	.map((line) => line.split(":")[0])
	.filter((path) => !path.includes("/dist/"));
const productionImporters = importers.filter(
	(path) =>
		!path.includes("/scripts/") &&
		!path.includes(".test.ts") &&
		!path.includes("src/prompt/experimental/") &&
		!path.includes("src/index.ts"),
);
log(`importers of the experimental module: ${JSON.stringify(importers)}`);
log(`PRODUCTION importers: ${JSON.stringify(productionImporters)}`);
check(
	"W5a no PRODUCTION entry point imports the experimental module",
	productionImporters.length === 0,
	`productionImporters=${JSON.stringify(productionImporters)}`,
);
const clineSource = readFileSync(join(SHARED_DIR, "src", "prompt", "cline.ts"), "utf8");
check(
	"W5b the production prompt assembly contains NO reference to the experiment",
	!clineSource.includes("scaffold-ablation") &&
		!clineSource.includes("ScaffoldAblation") &&
		!clineSource.includes("ACT_PROMPT_WITHOUT"),
	"src/prompt/cline.ts has no experiment reference",
);
log("");

/* ---------------- W6 — no production default changed ---------------- */

log("=== W6  NO PRODUCTION DEFAULT CHANGED ===");
const envGates = grep("CLINE_ABLATION").split("\n").filter((line) => line.trim().length > 0);
check(
	"W6a there is NO mutable global switch for the experiment",
	envGates.length === 0,
	`switches=${JSON.stringify(envGates)}`,
);
const actSource = readFileSync(
	join(SHARED_DIR, "src", "prompt", "system", "act.ts"),
	"utf8",
);
check(
	"W6b the production Act-mode prompt constant does not IMPORT the experiment",
	!/(^|\n)\s*(import|export)\b[^\n]*scaffold-ablation/.test(actSource),
	"src/prompt/system/act.ts has no import/export statement for the experiment (only a documentation comment)",
);
const actImports = actSource
	.split("\n")
	.filter((line) => /^\s*(import|export)\b/.test(line));
log(
	`the production Act-mode prompt constant's import/export statements: ${JSON.stringify(actImports)}`,
);
log("");

/* ---------------- verdict ---------------- */

const failed = results.filter((result) => !result.ok);
log(
	`F6 witnesses executed: ${results.length}; passed: ${results.length - failed.length}; failed: ${failed.length}`,
);
for (const failure of failed) {
	log(`FAILED: ${failure.id} :: ${failure.detail}`);
}
log(`ALL F6 EXECUTABLE WITNESSES PASSED: ${failed.length === 0}`);
log("");
log("DOCUMENTED TEMPORARY EXPORT AND ITS REMOVAL TRIGGER");
log("  surface: the @cline/shared root export of buildClineSystemPromptForScaffoldAblation");
log("           and the type ScaffoldAblationTreatment (one runtime symbol).");
log("  removal trigger: delete the export block in sdk/packages/shared/src/index.ts");
log("           and the module sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts");
log("           when the ablation experiment is closed. The removal restores the");
log("           previous production surface exactly: the incumbent arm is");
log("           byte-identical to the production prompt and no production default");
log("           depends on the experiment.");

writeFileSync(join(HERE, "f6-export-boundary.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
process.exit(failed.length === 0 ? 0 : 1);

