# ACT-CLINEMM-SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01 — terminal report

ACT_ID=ACT-CLINEMM-SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01
TERMINAL_DISPOSITION=D1 SDT01_NATIVE_WORKSPACE_GLOB_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=52113cc8b3cb339a15bf4318d33b53d68a47741b / f90cf3ffdb3b343354199e0fe5c2f3c29b02ff77

## W0 — recon (actual files, callable seams)

- Production kernel: `apps/vscode/src/sdk/repository-inspection.ts`
  (`runListRepositoryFiles`, `runInspectGit`, `resolveContainedDirectory`,
  `isInsideRoot`).
- Model-facing tools: `apps/vscode/src/sdk/repository-inspection-tool.ts`
  (`list_repository_files`, `inspect_git`; strict zod + JSON schema; 5s timeout).
- Host authority seam: `apps/vscode/src/sdk/repository-inspection-host.ts`
  (`createVscodeRepositoryInspectionHost`: authorized root = session cwd, live
  session read authority = `.clineignore` via ClineIgnoreController, active
  owner identity, editor trust, per-path disclosure boundary, fail-closed).
- Registration: `apps/vscode/src/sdk/vscode-runtime-builder.ts`
  `createVscodeExtraTools`, gated by
  `resolveRepositoryInspectionEnabled() && options.repositoryInspectionHost`.
- Feature gate: `repository-inspection` in
  `apps/vscode/src/sdk/dogfood-feature-profile.ts` (DOGFOOD_DEFAULT_ON_QUALIFIED,
  dogfoodDefault true, stableDefault false, override `CLINEMM_REPOSITORY_INSPECTION`).
- Auto-approval class: `apps/vscode/src/sdk/sdk-tool-policies.ts` (read-class via
  the incumbent readFiles consent gate).
- Session host lifecycle: `apps/vscode/src/sdk/vscode-session-host.ts`
  (read authority created/revoked per session).
- Internal VS Code file finder: `apps/vscode/src/services/glob/list-files.ts`
  (globby, never model-callable; not a second authority).
- Incumbent lack: `namePattern` is whole-basename only (one `*`, rejects `/` via
  `UNSUPPORTED_PATTERN_CHARS`) — nested path globs are impossible at the
  model-facing surface.

W0_EXISTING_DISCOVERY_TOOL_REGISTRATION_AND_REUSE_DISPOSITION=REUSE_WITH_BOUNDED_ADAPTATION
W0_WORKSPACE_AUTHORITY_AND_HOST_PROFILE_BOUNDARY=incumbent RepositoryInspectionHost (session cwd root + live .clineignore read boundary + owner + editor trust, fail-closed); feature id `repository-inspection` (dogfood default ON, stable OFF, override CLINEMM_REPOSITORY_INSPECTION)

## W1 — frozen contract

Tool id: `glob_workspace_files` (no collision; distinct from `list_repository_files`,
`inspect_git`, and the legacy `list_files` alias to `run_commands`).

Input (strict Zod + JSON schema, `additionalProperties:false`):
`{ operationId: string(min 1), glob: string(1..256), directory?: string (relative, contained), limit?: int 1..200 }`
No absolute path, no root selector, no authority field, no limit-raiser.

Glob grammar: `/`-separated segments; `**` as a WHOLE segment = zero-or-more path
segments (recursive); `*` (zero-or-more chars) and `?` (one char) within a segment;
every other char literal. Rejected as `unsupported_input`: `[]{}` and backslash,
absolute (`/`-leading), `~`, `.`/`..`, empty segments, trailing `/`, `a**b`.
Case-sensitive byte matching.

Host-owned limits (`DEFAULT_GLOB_WORKSPACE_FILES_LIMITS`): maxGlobChars 256,
maxEntries 200, maxVisitedDirectories 2000, maxElapsedMs 2000, maxOutputChars 65536.
The model may narrow `limit`; it cannot raise any bound.

Result: `{ operationId, status, reason?, glob, directory, entries[{name,path,type}], entryCount, matchedCount, truncated, truncatedBy?, visitedDirectoryCount, filteredProtectedCount, skippedLinkCount, authorityApplied, note? }`
- `status`: complete | truncated | no_matches | not_found | unsupported_input | refused | cancelled
- `truncatedBy`: limit | scan_budget | time_budget | output_budget
- Paths are ROOT-relative POSIX only (never absolute, never content, no secrets).
- Cancellation: `context.signal.aborted` (incumbent lifecycle; cancelled status).
- Exclusions: incumbent per-path `.clineignore` boundary (`resolvePathAuthority`);
  symlinks never followed or disclosed (`skippedLinkCount`); authority
  `"unavailable"` refuses the whole operation (fail-closed).
- Ordering: deterministic BFS over byte-order-sorted directory entries; no duplicates.
- Traversal is pattern-pruned (a directory whose glob-NFA state set is empty is
  never read), so a small result does not scan the whole tree.

W1_FROZEN_INPUT_RESULT_LIMIT_AND_CANCELLATION_CONTRACT=glob_workspace_files {operationId,glob,directory?,limit?}; root-relative typed paths; host limits 256/200/2000/2000ms/65536; statuses complete|truncated|no_matches|not_found|unsupported_input|refused|cancelled; truncatedBy; signal cancellation
W1_RED_OR_REUSE_BASELINE_WITNESS=w1-red-baseline.log — ENTRY_HEAD probe exit 1: 1 failed (glob tool absent) | 1 passed (incumbent namePattern refuses **/*.test.ts as unsupported_input)

## W2 — production delta and composition

Files changed (ACT-owned):
- `apps/vscode/src/sdk/repository-inspection.ts` — added bounded path-glob kernel
  (`runGlobWorkspaceFiles`, `globDirectoryBounded`, glob grammar/NFA helpers,
  `DEFAULT_GLOB_WORKSPACE_FILES_LIMITS`, types).
- `apps/vscode/src/sdk/repository-inspection-tool.ts` — added
  `GLOB_WORKSPACE_FILES_TOOL_NAME`, strict schema, JSON schema, description,
  `runGlobWorkspaceFilesToolRequest`, `createGlobWorkspaceFilesTool`,
  optional host-owned `globLimits`.
- `apps/vscode/src/sdk/vscode-runtime-builder.ts` — registers the tool under the
  SAME `resolveRepositoryInspectionEnabled() && repositoryInspectionHost` gate.
- `apps/vscode/src/sdk/sdk-tool-policies.ts` — added `glob_workspace_files` to the
  read-class auto-approval lists (readFiles consent gate; no new grant).
- `apps/vscode/src/sdk/sdt01.native-workspace-glob-discovery.witness.test.ts` —
  REAL_PRODUCTION_SEAM witness (16 cases).
- `apps/vscode/src/sdk/sdt01.red-baseline.probe.test.ts` — RED/GREEN probe (2 cases).

W2_PRODUCTION_DELTA_AND_REGISTERED_TOOL_ID=glob_workspace_files registered in createVscodeExtraTools under the incumbent repository-inspection gate (no new feature bit, no new env var)
W2_AUTHORITY_AND_NO_MUTATION_COMPOSITION=reuses RepositoryInspectionHost + .clineignore per-path boundary; read-class under incumbent readFiles gate; no shell, no writes, no symlink follow, no new authority

## W3 — executable qualification (observed)

- GREEN witness + probe (main tree): `w3-green-witness.log` — 2 files, 18 tests PASS
  (probe 2, witness 16).
- RED baseline at ENTRY_HEAD (worktree): `w1-red-baseline.log` — 1 failed | 1 passed.
- Incumbent regressions: 3 files, 44 tests PASS (aa0522c1 13, aa0522 17, aa0521c1 14).
- Gates: repository-hygiene PASS (25945 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths) — `gate-repository-hygiene.log`; extension
  typecheck `tsc --noEmit -p apps/vscode/tsconfig.json` EXIT 0 (no output) —
  `gate-extension-typecheck.log`; dogfood-feature conservation OK.

W3_REAL_PRODUCTION_SEAM_POSITIVE_NEGATIVE_WITNESSES=18/18 GREEN through real registration+host+authority; protected/ignored file withheld; symlink not followed; invalid input/refused/not_found/no_matches/cancelled distinct
W3_DISCOVERY_BUDGET_CANCELLATION_AND_TRUNCATION=limit truncation (truncatedBy=limit), scan_budget truncation with visitedDirectoryCount<=1, cancellation via signal; pattern-pruned traversal
W3_SELECTED_HOST_PROFILE_REGISTRATION_AND_FOLLOWUP_READ=VS Code host, dogfood profile registers glob_workspace_files (+ list_repository_files, inspect_git; no list_files); stable OFF; explicit CLINEMM_REPOSITORY_INSPECTION=0 disables; returned path readable via authority.resolveReadAuthority

FORMAL_QUALIFICATION_IF_APPLICABLE=NOT_APPLICABLE — no new pure decision relation warranting a Dafny model; production-path executable witnesses used instead
REGRESSION_TESTS_AND_MANDATORY_HOST_GATES=44/44 incumbent repository-inspection tests PASS; repository-hygiene PASS; extension-typecheck EXIT 0
EVIDENCE_ROOT_AND_SHA256SUMS=.factory/evidence/ACT-CLINEMM-SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01/ (SHA256SUMS)
DOGFOOD_HANDOFF_AND_ACTIVATION=CLINEMM_RUNTIME_PROFILE=dogfood (no extra flag) OR CLINEMM_REPOSITORY_INSPECTION=1; prompt e.g. "use glob_workspace_files to find **/*.test.ts under src"; expected model-visible typed relative path list; native dispatch identified by tool name glob_workspace_files in transcript (not run_commands)
LIVE_QUALIFICATION=NOT_EXECUTED
ECONOMIC_EFFECT=UNMEASURED
NO_PUSH_NO_RELEASE_NO_VSIX=YES
CHP_DRIFT_REVIEW_LEAD=tool.glob — candidate drift-review update for future CHP maintenance
UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=CLI/shared-host exposure NOT_EXECUTED (VS Code host primary); single authorized root per incumbent host
NEXT_ACT_ADMISSION=SDT-02 formatter integration (separate admission)
