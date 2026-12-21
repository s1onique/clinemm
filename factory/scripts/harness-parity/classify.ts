#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — tracked-leaf classification rules for the comparative
 * capability-harness-parity inventory.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS MODULE IS
 * ---------------------------------------------------------------------------
 *
 * A pure, deterministic function `classifyLeaf(repository, path)` that maps a
 * tracked Git leaf to exactly ONE classification from the closed CHP-01 set.
 * It is the only place where a leaf's semantic class is decided, so the
 * collector, the validator and the fixtures all agree by construction.
 *
 * The rule set is ORDERED and FIRST-MATCH-WINS. That matters: a test fixture
 * under a product root must be classified TEST_OR_EVIDENCE before the product
 * root rule can claim it.
 *
 * ---------------------------------------------------------------------------
 * WHAT `EXAMINED_CANDIDATE_BEARING` DOES AND DOES NOT CLAIM
 * ---------------------------------------------------------------------------
 *
 * It claims exactly this: the leaf is part of a surface the CHP-01 rule set
 * ACCOUNTS FOR as a discovery source for candidate capabilities. It does NOT
 * claim that the leaf's content was read, that its contract was normalized, or
 * that the capability it suggests is available. Those are CHP-02 obligations.
 *
 * Content-level examination is tracked separately by `CONTENT_REVIEWED_PATHS`
 * (the leaves this ACT actually opened) and is never implied by this class.
 *
 * `PENDING` is the fail-closed outcome: no rule accounted for the leaf. It is
 * a legitimate, explicitly counted result — never an invisible omission.
 */

/** The closed CHP-01 leaf classification set. */
export const LEAF_CLASSES = [
	"EXAMINED_CANDIDATE_BEARING",
	"GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY",
	"TEST_OR_EVIDENCE",
	"DOCUMENTATION",
	"ASSET",
	"VENDOR",
	"BUILD_OR_DISTRIBUTION",
	"LEGACY",
	"OUT_OF_SCOPE",
	"PENDING",
] as const;

export type LeafClass = (typeof LEAF_CLASSES)[number];

/**
 * The repositories the inventory accounts for. `clinemm` and `opencode` are the
 * CHP-01 pair; `dsh` (DeepSeek Harness, DHP-01) is accounted for through the
 * same closed classification set and the same first-match-wins rule engine,
 * with only its repository-specific rule block additional (see `DSH_RULES`).
 */
export type InventoryRepository = "clinemm" | "opencode" | "dsh";

/** One ordered classification rule. */
export interface ClassificationRule {
	/** Stable rule identity, recorded on every leaf the rule matches. */
	readonly id: string;
	/** Repository the rule applies to, or `null` for both. */
	readonly repository: InventoryRepository | null;
	/** Human-readable reason recorded next to the classification. */
	readonly reason: string;
	/** The class this rule assigns. */
	readonly classification: LeafClass;
	/** Predicate over the repository-relative path. */
	readonly matches: (path: string) => boolean;
}

/** A classified leaf: the classification plus the rule that produced it. */
export interface LeafClassification {
	readonly classification: LeafClass;
	readonly ruleId: string;
	readonly reason: string;
}

const startsWith =
	(prefix: string) =>
	(path: string): boolean =>
		path === prefix || path.startsWith(prefix + "/");

const under = (...prefixes: string[]) => {
	const matchers = prefixes.map(startsWith);
	return (path: string): boolean => matchers.some((m) => m(path));
};

const endsWithAny =
	(...suffixes: string[]) =>
	(path: string): boolean => {
		const lower = path.toLowerCase();
		return suffixes.some((s) => lower.endsWith(s));
	};

/** Asset extensions. Deliberately excludes source-ish text formats. */
const ASSET_EXTENSIONS = [
	".png",
	".jpg",
	".jpeg",
	".gif",
	".webp",
	".ico",
	".icns",
	".svg",
	".woff",
	".woff2",
	".ttf",
	".eot",
	".mp4",
	".mov",
	".webm",
	".pdf",
] as const;

/** Test / fixture path conventions shared by both repositories. */
const isTestPath = (path: string): boolean => {
	if (/(^|\/)(__tests__|__fixtures__|__mocks__)(\/|$)/.test(path)) return true;
	if (/(^|\/)tests?(\/|$)/.test(path)) return true;
	if (/(^|\/)fixtures?(\/|$)/.test(path)) return true;
	if (/\.(test|spec)\.[a-z0-9]+$/i.test(path)) return true;
	if (/\.snap$/i.test(path)) return true;
	if (/(^|\/)test[-_][^/]*\.[a-z0-9]+$/i.test(path)) return true;
	return false;
};

/** Generated / vendored / lockfile conventions shared by both repositories. */
const isGeneratedPath = (path: string): boolean => {
	if (/\.generated\.[a-z0-9]+$/i.test(path)) return true;
	if (/(^|\/)generated(\/|$)/.test(path)) return true;
	if (/(^|\/)(node_modules|dist|build|out|target|\.next)(\/|$)/.test(path)) return true;
	if (endsWithAny(".lock", ".lockb", "-lock.json")(path)) return true;
	if (/^Cargo\.lock$/.test(path)) return true;
	return false;
};

const isDocumentationPath = (path: string): boolean => {
	if (/\.(md|mdx|rst)$/i.test(path)) return true;
	if (/(^|\/)LICENSE(\.[a-z]+)?$/i.test(path)) return true;
	return false;
};

const isAssetPath = (path: string): boolean => endsWithAny(...ASSET_EXTENSIONS)(path);

/** Build-input files whose content carries no independent product semantics. */
const BUILD_INPUT_NAMES = new Set([
	"biome.json",
	"biome.jsonc",
	".gitattributes",
	".gitignore",
	".gitmodules",
	".editorconfig",
	".prettierignore",
	".oxlintrc.json",
	".dockerignore",
	".gitleaksignore",
	".gitleaks.toml",
	".nvmrc",
	".tool-versions",
	".worktreeinclude",
	"turbo.json",
	"tsconfig.json",
	"bunfig.toml",
	"rust-toolchain.toml",
	"rustfmt.toml",
	"clippy.toml",
	"deny.toml",
	"deps-allow.txt",
	"strobe.json",
]);

const baseName = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

const isBuildInputPath = (path: string): boolean => {
	const name = baseName(path);
	if (BUILD_INPUT_NAMES.has(name)) return true;
	if (/^tsconfig\.[a-z0-9.-]+\.json$/i.test(name)) return true;
	if (/^vitest\.config\.[a-z0-9.-]+\.ts$/i.test(name)) return true;
	if (name === "vitest.config.ts" || name === "vite.config.ts") return true;
	return false;
};

/**
 * ClineMM-only repositories of factory process state. These are tracked, but
 * they record engineering process rather than product semantics. `.leamas` is
 * the Factory Work Ledger: it is the ledger authority, not a product surface.
 */
const CLINEMM_RULES: ReadonlyArray<ClassificationRule> = [
	{
		id: "clinemm.factory-work-ledger",
		repository: "clinemm",
		classification: "OUT_OF_SCOPE",
		reason: "FACTORY_WORK_LEDGER_STATE",
		matches: under(".leamas"),
	},
	{
		id: "clinemm.factory-evidence",
		repository: "clinemm",
		classification: "TEST_OR_EVIDENCE",
		reason: "FACTORY_EVIDENCE_RECORD",
		matches: under(".factory/evidence"),
	},
	{
		id: "clinemm.factory-acts",
		repository: "clinemm",
		classification: "TEST_OR_EVIDENCE",
		reason: "FACTORY_ACT_RECORD",
		matches: under(".factory/acts"),
	},
	{
		id: "clinemm.factory-process-artifact",
		repository: "clinemm",
		classification: "TEST_OR_EVIDENCE",
		reason: "FACTORY_PROCESS_ARTIFACT",
		matches: under(".factory"),
	},
	{
		id: "clinemm.factory-generated-inventory",
		repository: "clinemm",
		classification: "GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY",
		reason: "FACTORY_GENERATED_INVENTORY",
		matches: under("factory/inventories", "factory/baselines", "factory/evidence"),
	},
	{
		id: "clinemm.factory-schema",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "FACTORY_SCHEMA",
		matches: under("factory/schemas"),
	},
	{
		id: "clinemm.factory-tooling",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "FACTORY_QUALIFICATION_TOOLING",
		matches: under("factory/scripts", "factory"),
	},
	{
		id: "clinemm.docs-act-record",
		repository: "clinemm",
		classification: "TEST_OR_EVIDENCE",
		reason: "ACT_RECORD_IN_DOCS",
		matches: under("docs/acts"),
	},
	{
		id: "clinemm.agent-instruction-surface",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "AGENT_INSTRUCTION_SURFACE",
		matches: under(".agents", ".claude", ".cline", ".clinerules", ".codex", ".kanban"),
	},
	{
		id: "clinemm.ci",
		repository: "clinemm",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "CI_WORKFLOW",
		matches: under(".github"),
	},
	{
		id: "clinemm.repo-tooling",
		repository: "clinemm",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "REPO_TOOLING",
		matches: under("scripts"),
	},
	{
		id: "clinemm.host-tooling",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "QUALIFICATION_OR_HOST_TOOLING",
		matches: under("tools"),
	},
	{
		id: "clinemm.native-helper",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "NATIVE_HOST_HELPER",
		matches: under("cmd"),
	},
	{
		id: "clinemm.platform-config",
		repository: "clinemm",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "PLATFORM_PACKAGING",
		matches: under("config"),
	},
	{
		id: "clinemm.evals",
		repository: "clinemm",
		classification: "TEST_OR_EVIDENCE",
		reason: "EVALUATION_OR_BENCHMARK_HARNESS",
		matches: under("evals", "benchmarks"),
	},
	{
		id: "clinemm.docs-tree",
		repository: "clinemm",
		classification: "DOCUMENTATION",
		reason: "DOCUMENTATION_TREE",
		matches: under("docs"),
	},
	{
		id: "clinemm.dependency-patch",
		repository: "clinemm",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "DEPENDENCY_PATCH",
		matches: under("patches"),
	},
	{
		id: "clinemm.editor-and-hook-config",
		repository: "clinemm",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "DEVELOPER_ENVIRONMENT_CONFIG",
		matches: under(".husky", ".vscode", ".greptile"),
	},
];

/**
 * OpenCode-only process/asset repositories. `services/site` is the published
 * documentation site; `services/legacy` is explicitly the legacy compatibility
 * service; `salesforce` is a CRM metadata sidecar with no harness semantics.
 */
const OPENCODE_RULES: ReadonlyArray<ClassificationRule> = [
	{
		id: "opencode.docs-site",
		repository: "opencode",
		classification: "DOCUMENTATION",
		reason: "PUBLISHED_DOCS_SITE",
		matches: under("services/site"),
	},
	{
		id: "opencode.legacy-service",
		repository: "opencode",
		classification: "LEGACY",
		reason: "LEGACY_COMPATIBILITY_SERVICE",
		matches: under("services/legacy"),
	},
	{
		id: "opencode.specification",
		repository: "opencode",
		classification: "DOCUMENTATION",
		reason: "SPECIFICATION_DOCUMENT",
		matches: under("specs"),
	},
	{
		id: "opencode.crm-sidecar",
		repository: "opencode",
		classification: "OUT_OF_SCOPE",
		reason: "NON_HARNESS_CRM_METADATA",
		matches: under("salesforce"),
	},
	{
		id: "opencode.desktop-vendor",
		repository: "opencode",
		classification: "VENDOR",
		reason: "VENDORED_DEPENDENCY",
		matches: under("packages/desktop/vendor"),
	},
	{
		id: "opencode.desktop-surface",
		repository: "opencode",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "DESKTOP_FEATURE_SURFACE",
		matches: under("packages/desktop"),
	},
	{
		id: "opencode.agent-instruction-surface",
		repository: "opencode",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "AGENT_INSTRUCTION_SURFACE",
		matches: under(".opencode"),
	},
	{
		id: "opencode.locale-resource",
		repository: "opencode",
		classification: "ASSET",
		reason: "LOCALIZATION_RESOURCE",
		matches: under("packages/locale"),
	},
	{
		id: "opencode.repo-tooling",
		repository: "opencode",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "REPO_TOOLING",
		matches: under("script", "nix", "patches", ".github", "packages/script"),
	},
];

/**
 * DHP-01 (DeepSeek Harness) repository rules. Discovered at the selected DSH
 * pin (see factory/inventories/harness-parity/dsh/pins.dsh.json): the tracked
 * tree is `packages/<group>/<name>`, `apps/<name>`, `native/`, `python/`,
 * `vendor/`, `snapshots/`, `benchmarks/`, `website/`, `docs/`, `.agents/`,
 * `.github/`, `scripts/`, `patches/` plus root build/configuration files.
 *
 * Ordering follows CHP-01's contract: anything that is NOT an independent
 * product surface (vendor, expectations, docs, packaging) is claimed BEFORE the
 * product-root rule, and the product-root rule is the explicit, auditable
 * package-level rule of last resort.
 */
const DSH_RULES: ReadonlyArray<ClassificationRule> = [
	{
		id: "dsh.vendor",
		repository: "dsh",
		classification: "VENDOR",
		reason: "VENDORED_THIRD_PARTY_SOURCE",
		matches: under("vendor"),
	},
	{
		id: "dsh.snapshot-expectations",
		repository: "dsh",
		classification: "TEST_OR_EVIDENCE",
		reason: "SNAPSHOT_EXPECTATION_DATA",
		matches: under("snapshots"),
	},
	{
		id: "dsh.benchmarks",
		repository: "dsh",
		classification: "TEST_OR_EVIDENCE",
		reason: "EVALUATION_OR_BENCHMARK_HARNESS",
		matches: under("benchmarks"),
	},
	{
		id: "dsh.website",
		repository: "dsh",
		classification: "DOCUMENTATION",
		reason: "PUBLISHED_DOCS_SITE",
		matches: under("website"),
	},
	{
		id: "dsh.docs",
		repository: "dsh",
		classification: "DOCUMENTATION",
		reason: "DOCUMENTATION_TREE",
		matches: under("docs"),
	},
	{
		id: "dsh.agent-notes",
		repository: "dsh",
		classification: "DOCUMENTATION",
		reason: "INTERNAL_DESIGN_NOTES",
		matches: under(".agents/notes"),
	},
	{
		id: "dsh.agent-skill-surface",
		repository: "dsh",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "AGENT_INSTRUCTION_SURFACE",
		matches: under(".agents/skills", ".claude"),
	},
	{
		id: "dsh.ci",
		repository: "dsh",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "CI_WORKFLOW",
		matches: under(".github"),
	},
	{
		id: "dsh.repo-tooling",
		repository: "dsh",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "REPO_TOOLING",
		matches: under("scripts"),
	},
	{
		id: "dsh.dependency-patch",
		repository: "dsh",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "DEPENDENCY_PATCH",
		matches: under("patches"),
	},
	{
		id: "dsh.test-support",
		repository: "dsh",
		classification: "TEST_OR_EVIDENCE",
		reason: "TEST_SUPPORT_PACKAGE",
		matches: under("packages/test-support"),
	},
	{
		id: "dsh.experimental",
		repository: "dsh",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "EXPERIMENTAL_FIRST_PARTY_PACKAGE",
		matches: under("packages/experimental"),
	},
	{
		id: "dsh.translation-pair-record",
		repository: "dsh",
		classification: "GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY",
		reason: "I18N_PAIRING_HASH_RECORD",
		matches: (path) => path.toLowerCase().endsWith(".i18n.yaml"),
	},
	{
		id: "dsh.repo-build-config",
		repository: "dsh",
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "REPO_BUILD_OR_TOOLING_CONFIG",
		matches: (path) =>
			[
				"Makefile",
				"lefthook.yml",
				".jscpd.json",
				".rgignore",
				"pytest.ini",
				"tsdown.config.ts",
				"pnpm-workspace.yaml",
				"pnpm-lock.yaml",
				".gitlab-ci.yml",
				".oxlintrc.json",
				".oxlintrc.staged.json",
				"vitest.shared.ts",
			].includes(baseName(path)) || /^vitest\.[a-z0-9.-]+\.ts$/i.test(baseName(path)),
	},
];

/** Rules shared by both repositories, applied after the repository rules. */
const SHARED_RULES: ReadonlyArray<ClassificationRule> = [
	{
		id: "shared.package-manifest",
		repository: null,
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "PACKAGE_MANIFEST_AND_ENTRYPOINTS",
		matches: (path) => baseName(path) === "package.json",
	},
	{
		id: "shared.distribution-entrypoint",
		repository: null,
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "DISTRIBUTION_ENTRYPOINT_OR_FLAKE",
		matches: (path) => ["install", "flake.nix", "Cargo.toml", "go.mod"].includes(baseName(path)),
	},
	{
		id: "shared.editor-environment",
		repository: null,
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "DEVELOPER_ENVIRONMENT_CONFIG",
		matches: under(".husky", ".vscode", ".zed", ".greptile"),
	},
	{
		id: "shared.test-or-evidence",
		repository: null,
		classification: "TEST_OR_EVIDENCE",
		reason: "TEST_FIXTURE_OR_SNAPSHOT",
		matches: (path) => isTestPath(path),
	},
	{
		id: "shared.generated",
		repository: null,
		classification: "GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY",
		reason: "GENERATED_OR_LOCKFILE",
		matches: (path) => isGeneratedPath(path),
	},
	{
		id: "shared.asset",
		repository: null,
		classification: "ASSET",
		reason: "BINARY_OR_IMAGE_ASSET",
		matches: (path) => isAssetPath(path),
	},
	{
		id: "shared.build-input",
		repository: null,
		classification: "BUILD_OR_DISTRIBUTION",
		reason: "BUILD_CONFIGURATION_INPUT",
		matches: (path) => isBuildInputPath(path),
	},
	{
		id: "shared.documentation",
		repository: null,
		classification: "DOCUMENTATION",
		reason: "MARKDOWN_OR_LICENSE",
		matches: (path) => isDocumentationPath(path),
	},
];

/**
 * Final product-root accounting rule, per repository. This is the EXPLICIT
 * package-level rule the CHP-01 contract permits: a leaf under a declared
 * product root that no more specific rule claimed is recorded as
 * candidate-bearing for discovery. It is NOT a claim that its content was
 * read, and it never overrides a more specific rule (tests, generated files,
 * assets and documentation are matched first).
 */
const PRODUCT_ROOT_RULES: ReadonlyArray<ClassificationRule> = [
	{
		id: "clinemm.product-root",
		repository: "clinemm",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "PRODUCT_ROOT_RULE",
		matches: (path) => PRODUCT_ROOTS.clinemm.some((root) => startsWith(root)(path)),
	},
	{
		id: "opencode.product-root",
		repository: "opencode",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "PRODUCT_ROOT_RULE",
		matches: (path) => PRODUCT_ROOTS.opencode.some((root) => startsWith(root)(path)),
	},
	{
		id: "dsh.product-root",
		repository: "dsh",
		classification: "EXAMINED_CANDIDATE_BEARING",
		reason: "PRODUCT_ROOT_RULE",
		matches: (path) => PRODUCT_ROOTS.dsh.some((root) => startsWith(root)(path)),
	},
];

/**
 * The complete ordered rule set: repository rules, then shared rules, then the
 * explicit product-root accounting rule. A leaf that matches none of them is
 * `PENDING` (fail-closed).
 */
export const CLASSIFICATION_RULES: ReadonlyArray<ClassificationRule> = [
	...CLINEMM_RULES,
	...OPENCODE_RULES,
	...DSH_RULES,
	...SHARED_RULES,
	...PRODUCT_ROOT_RULES,
];

/**
 * Classify one tracked leaf.
 *
 * Deterministic and total: every input yields exactly one classification.
 * Unmatched leaves are `PENDING` with rule id `unmatched`.
 */
export function classifyLeaf(
	repository: InventoryRepository,
	path: string,
	rules: ReadonlyArray<ClassificationRule> = CLASSIFICATION_RULES,
): LeafClassification {
	for (const rule of rules) {
		if (rule.repository !== null && rule.repository !== repository) continue;
		if (!rule.matches(path)) continue;
		return { classification: rule.classification, ruleId: rule.id, reason: rule.reason };
	}
	return { classification: "PENDING", ruleId: "unmatched", reason: "NO_RULE_ACCOUNTED_FOR_LEAF" };
}

/**
 * Product roots: the first path segment(s) that make a leaf candidate-bearing.
 * Used to decide whether a `PENDING` leaf blocks an `EXAMINED_COMPLETE` claim.
 */
export const PRODUCT_ROOTS: Readonly<Record<InventoryRepository, ReadonlyArray<string>>> = {
	clinemm: ["apps", "sdk", "tools", "cmd", "factory", ".agents", ".claude", ".cline", ".clinerules", ".codex"],
	opencode: ["packages", "sdks", "services", "specs", ".opencode"],
	dsh: ["packages", "apps", "native", "python", "scripts", ".agents", ".claude"],
};

/** True when the leaf lives under one of the repository's product roots. */
export function isProductBearingLeaf(repository: InventoryRepository, path: string): boolean {
	return PRODUCT_ROOTS[repository].some((root) => startsWith(root)(path));
}

/**
 * Leaves whose CONTENT this ACT actually opened and read. This is the honest
 * record of content-level examination; it is deliberately small and it is
 * NEVER inferred from a path rule. CHP-02 owns contract-level qualification.
 */
export const CONTENT_REVIEWED_PATHS: Readonly<Record<InventoryRepository, ReadonlyArray<string>>> = {
	clinemm: [
		"factory/scripts/subject-tree.ts",
		"factory/scripts/execution-identity.ts",
		"factory/scripts/repository-hygiene.ts",
		"factory/scripts/check-repository-hygiene.ts",
		"factory/inventories/repository.json",
		"factory/schemas/repository.schema.json",
		"docs/upstream-parity/settings-authority-parity01.md",
		"package.json",
		"apps/vscode/package.json",
		"README.md",
		"AGENTS.md",
	],
	opencode: [],
	dsh: [
		"package.json",
		"LICENSE",
		"README.md",
		"pnpm-workspace.yaml",
		"apps/cli/package.json",
		"apps/web/package.json",
		"apps/desktop/package.json",
		"packages/bundle/base/package.json",
		"packages/bundle/base/cordis.patch.yml",
		"packages/bundle/web-app/package.json",
		"packages/bundle/web-app/cordis.patch.yml",
		"packages/bundle/headless/package.json",
		"packages/bundle/acp-app/package.json",
		"packages/bundle/sdk-app/package.json",
		"packages/bundle/sdk-minimal/package.json",
		"packages/bundle/sdk-preset/package.json",
	],
};
