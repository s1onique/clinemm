# ACT-CLINEMM-CHP-01 — Source inventory and coverage baseline

CLASSIFICATION=NEW_ENGINEERING_SUBSTRATE
PRIMARY_EPISTEMIC_PURPOSE=RECON_AND_SOURCE_INVENTORY
PARENT=HAR-03 (OpenCode comparative recon; not necessarily the current OpenCode V2 baseline)
DOWNSTREAM=CHP-02 semantic cross-map; CHP-03 selected comparative witnesses; CHP-04 incremental refresh
PRIORITY=P1
SCOPE=STATIC_READ_ONLY_COMPARATIVE_RECON
AUTHORIZATION=NO_RELEASE_NO_PUSH_NO_VSIX_INSTALL

## Objective

Create the smallest durable, source-bound capability catalogue that can support a precise answer to why ClineMM is preferred over OpenCode. It must support bidirectional comparison, including features OpenCode has that ClineMM lacks, functionally comparable capabilities with differing guarantees, and ClineMM capabilities whose counterparts are not yet established. It is not a mandate to reach numerical parity.

CHP-01 discovers and accounts for source surfaces. It does not award semantic parity, uniqueness, live correctness or absence based on filenames or marketing documents.

## W0 — custody

1. Discover the assigned local ClineMM checkout; verify origin s1onique/clinemm, intended branch, ENTRY_HEAD/TREE, clean tracked and staged state, and no active Git operation. Protect existing stashes, historical evidence and other worktrees.
2. Discover or obtain a read-only OpenCode checkout of anomalyco/opencode via operator-approved access; never execute upstream scripts, dependency lifecycle hooks, installation scripts or plugin code for static recon. Record exact stable-release tag resolution and actual commit/tree. Record dev separately if available. Do not mix stable and dev.
3. The included discovery seed is historical input pinned to the identities in its source-map. Reconcile ancestry and identities; do not assume seed heads equal current checkouts. Preserve seed bytes. If local source is not available, return D4 SOURCE_UNAVAILABLE with remaining access requirement; do not substitute a docs-only completion.

## W1 — complete source accounting

Use existing Factory inventories, schemas and TypeScript tooling where applicable. Inspect them before adding another generator. Suggested locations: factory/inventories/harness-parity/, factory/scripts/harness-parity/, factory/schemas/harness-parity.schema.json; generated human-readable projection under docs/upstream-parity/. Adjust to real repository conventions; justify any change.

At each pinned commit use Git's committed tree, not the dirty working tree or installed distribution. Enumerate all tracked leaves with recursive git ls-tree, including submodules/symlinks as typed entries. Save repository, ref, commit, tree, path, mode, object type, object ID, size if available, and classifications. Do not attribute submodule contents to the parent tree. Do not dereference symlinks or read untracked files.

Maintain explicit coverage rows:
- product runtime and native host; provider adapters and protocols; public schemas and endpoints
- CLI commands/options, TUI routes/actions, desktop/mobile/web/IDE entrypoints and surfaces
- built-in agent/tool and extension registration, command/skill/MCP/plugin catalogs
- lifecycle, persistence, recovery, cancellation, event delivery and background work
- model/context/token/cache economics, compaction, instruction discovery and provenance
- permissions, managed policy, configuration, sandbox and trust boundaries
- workspace/storage/editing/versioning, snapshots/worktrees/checkpoints, file/diff/search
- observability, diagnostics, evaluation, verification, release and qualification tooling
- hosted/closed-service interfaces, deployment, distribution, platform conditionals, feature flags
- docs, tests, fixtures, translations, generated code, vendored code, experimental/dead/legacy code.

For each tracked leaf, classify as examined candidate-bearing, generated/no independent semantic authority, test/evidence, documentation, asset, vendor, build/distribution, legacy, out of scope (with reason), or PENDING. Package-level review may account for uniform non-semantic files with an explicit rule, but not silently exclude product-bearing paths. Track examined/pending counts by product package and registration surface. Unknown/ambiguous is valid; invisible omission is not.

Derive candidates from production registries and command parsers, schema keys and defaults, public API/protocol endpoints and events, rendered actions, feature gates, provider/tool/plugin registrations, runtime entrypoints, application manifests, tests and docs. A raw symbol or heading is only a discovery record. Preserve raw provenance, then normalize into independent user-visible or runtime guarantees. Alias duplication is not a second feature; distinct failure behaviors or authority boundaries can be separate capabilities.

At minimum inspect the OpenCode V2 owners observed in the seed: packages/core, protocol, schema, server, cli, cli-rs, tui, desktop, ai, sdk, plugin, plugin-browser, codemode, sdks/vscode, services and specs/v2. Inspect all other packages explicitly; do not copy this candidate list as the completeness rule. ClineMM: apps/cli, apps/vscode, apps/cline-hub, sdk/packages, factory, tools and docs, plus other discovered product roots. V1 compatibility and V2 routes must be distinguished.

## W2 — normalized catalogue and comparison schema

Maintain stable capability IDs independent of harness implementation names. Start with the 94 candidates; merge/split/rename only with an alias/supersession record. Each capability expresses one testable contract:
- actor / precondition / action / observable result, and failure/authority semantics
- user or engineering value, surface/platform, defaults, feature gates, legacy status
- separate implementation state and evidence strength per harness
- exact commit/tree, path, blob ID, symbol or line range, registration and consumer anchor; test/receipt anchors if present
- limitations and negative-search scope, last review, reviewer disposition
- mapping relation and adoption intent; historical predecessor/successor when applicable.

State dimensions MUST remain separate:
- availability: UNKNOWN, ABSENT_WITHIN_DECLARED_SCOPE, DECLARED_ONLY, CODE_PRESENT_UNREACHABLE, REACHABLE_GATED, REACHABLE_DEFAULT, REMOVED, EXTERNAL_SERVICE_UNVERIFIED
- evidence: STRUCTURAL, DOC_REPORTED, STATIC_PRODUCTION_PATH, TEST_EXECUTED, REAL_PRODUCTION_SEAM, LIVE, FORMAL_MODEL, FORMAL_CORRESPONDENCE. Formal model and correspondence are distinct. Never imply execution from test presence.
- comparison: UNQUALIFIED, EQUIVALENT, PARTIAL_OVERLAP, DIFFERENT_SEMANTICS, CLINEMM_STRONGER, OPENCODE_STRONGER, CLINEMM_ONLY, OPENCODE_ONLY, NOT_COMPARABLE
- intent: UNREVIEWED, KEEP, ADOPT, ADAPT, INTENTIONALLY_OMIT, DEFER, RETIRE.

For CHP-01 leave comparison UNQUALIFIED except if already supported by independent evidence explicitly in scope and recorded at the exact source identity; no broad inference. Do not mark the other harness absent merely because no matching symbol is found. Distinguish runtime authority from UI affordance, observability from enforcement, source qualification from installed/live default.

A no-equivalent finding requires declaring the searched implementation boundaries, alternative mechanisms considered, release/platform/profile scope, evidence and residual uncertainty. Known OpenCode specifications on session admission/recovery, event architecture, tool contracts and managed policy are comparison inputs—not proof that ClineMM invented or lacks an equivalent.

## W3 — generated projections and invariants

Generate CSV/Markdown matrix from the canonical data. Human-authored claims belong to the catalogue, never the generated table. Validate:
- unique stable IDs, valid alias graph, allowed states and consistent identities;
- anchor exists at pinned commit and blob ID matches, symbol/line check where present;
- all Git leaves accounted for and all enumerated registration surfaces examined or explicitly pending;
- no unqualified absence; no stronger/equivalent claim without contract and two-sided evidence;
- deterministic output from identical inputs, no network/dependency side effects during validation.

Provide small fixtures: invalid/missing anchors, duplicate ID, feature-flag default flip, deleted feature and renamed source path, new unclassified file, doc-only claim, unknown versus absent. Execute validation and renderer; demonstrate RED invalid fixtures and GREEN valid fixture. No upstream dependency installs to produce this proof.

## W4 — terminal and successor handoff

Produce raw snapshots, normalized records, review queues, counts, source map coverage and deterministic digests; preserve seed custody separately. End with a bounded report of exactly what was discovered. Do not qualify live behavior or an external hosted service by static inference.

D1 CHP01_SOURCE_INVENTORY_BASELINE_COMPLETE — complete tracked-leaf accounting in both pinned stable/release trees, explicit uncovered/deferred surfaces, schema/generator and executed consistency/negative fixtures. It does not mean all behavior is proven.
D2 CHP01_SOURCE_INVENTORY_PARTIAL — useful inventory but any defined scope or registration surface not accounted for; list exact missing scopes.
D4 CHP01_SOURCE_UNAVAILABLE — required source custody missing.
P0 contradictions or incorrect source identity HALT; P1 fix once; P2 nonblocking.

Mandatory report:
ACT_ID, TERMINAL_DISPOSITION, ENTRY_HEAD/TREE, OPENCODE_STABLE_REF/HEAD/TREE, OPENCODE_DEV_HEAD/TREE or NOT_FETCHED, SUBJECT_HEAD/TREE, FINAL_HEAD/TREE, tracked leaf counts and accounted/pending counts by repository, registration surfaces examined/pending, candidate counts by domain, qualified vs unmapped counts, changed files, validation results with exact commands and outputs, excluded scopes and reason, next ACT admission, SHA256SUMS, no push/release/VSIX install.

## Follow-on roadmap (not executed here)

CHP-02 — bidirectional semantic comparison: independently normalize and trace each candidate through both production routes; use source qualification and actual existing HAR/HAA/VTK/CQ evidence without laundering historical identity. Prioritize user-visible functionality AND internal correctness/calibration. Capture stable-release and dev separately.

CHP-03 — selected comparative executable witnesses: same explicit capability contract, equivalent operational configurations, positive and negative controls, same fixtures/model where applicable. Run only on approved isolated local harnesses. Test semantics rather than implementation names; no universal claims from bounded evidence. Publish public-facing claims solely from qualified ledger.

CHP-04 — incremental refresh and drift: compare pinned Git trees (A/M/D/R, blob changes and dependency/schema/flag edges); carry forward only evidence whose subjects and relevant dependency anchors remain valid; mark changed/unknown/removed precisely. New files/registrations must enter the discovery queue. Generate deterministic diff report and reviewer queue. Validate no false carry-forward on rename/delete/config change.

Proposed cadence: ClineMM main change checks against known anchors; weekly OpenCode stable+dev observation and on each stable release; monthly bounded review of unresolved/high-value rows. Upstream changes create a review queue or PR, never automatically alter runtime or truth claims. No scheduled job is configured by this ACT.
