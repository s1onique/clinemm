# HAR-06 Lifecycle and Authority Maps

Static source reconnaissance only. Every claim below is drawn from pinned Dirac blob text (DR-*) and current ClineMM ENTRY_HEAD text (CM-*). Nothing here was executed, mutated or benchmarked. Tags: `DEFAULT_SELECTED`, `CONDITIONAL`, `OPT_IN`, `TEST_ONLY`, `DOCUMENTED_ONLY`, `NOT_ESTABLISHED`. Presence of a class is not proof of a selected path.

## 1. Map A — read/search/AST -> anchor/state -> edit resolution -> permission -> writer -> observed result

| Stage | Dirac mechanism (selected production seam) | Tag | ClineMM current analogue (ENTRY_HEAD) | Ref |
|---|---|---|---|---|
| Read / emit coordinates | `read_file` with `include_anchors`: ensure anchor state, reconcile over whole file, fingerprint document, emit `anchor§content` for the selected window | DEFAULT_SELECTED | `code_intelligence` returns path + 1-based line/col only (no content/anchor/revision) | DR-16, DR-01..DR-05, CM-05, CM-06 |
| Search / emit coordinates | ripgrep `formatResults` rereads each file, reconciles anchors by task id, emits `anchor§line`; unreadable file -> "anchored-results-unavailable" | CONDITIONAL (anchored search) | no anchored search coordinate analogue found | DR-17, DR-18 |
| AST emit coordinates | `inspect_ast` outline/implementation/occurrences; anchors reconciled against current source; implementation cache keyed `path::symbol#plain` | CONDITIONAL | `code_intelligence` read-only provider bridge, fail-closed read authority | DR-41..DR-45, CM-07, CM-08, CM-09 |
| Anchor state | `AnchorStateManager` per-task Map (default `default`), 32-bit FNV-1a per-line hash (internal), dictionary-allocated opaque visible IDs, `§` delimiter, `^[A-Z][a-zA-Z]*$` | DEFAULT_SELECTED | no persistent anchor state; SHA-256 content digest for observation only | DR-01, DR-02, DR-08, DR-09, CM-11 |
| Task/tasklet namespace | key `[conversationUlid, address]`; tasklet `[rootTaskId, taskletId, identity]` | DEFAULT_SELECTED | session read authority bound to one session cwd | DR-11, DR-03, CM-09 |
| Edit resolution | `EditExecutor.resolveEdits` -> `validateEdit`/`resolveAnchor` (unique ID + exact `ANCHOR§CONTENT === current line`); replacement text must contain no anchors; conflicts only within one call | DEFAULT_SELECTED | no anchor-coordinate resolution found in bounded seam; diff-edit preview is observability only | DR-23, DR-24, DR-25, CM-04 |
| Permission / approval | `EditFileApprovalFlow`: disposition first (auto_approve / manual_only / utility_eligible), one aggregated card for all prepared batches, waits for interaction | DEFAULT_SELECTED | beforeTool hook returns stop/reason only, never rewrites input; TWL composition adds skip/reason only | DR-27, DR-28, CM-01, CM-02 |
| Mutation authorization | `assertMutationAuthorized` (Plan Mode refuses file mutations; execute_command excluded); `EditorTraitBuilder` wraps mutating editor calls | DEFAULT_SELECTED | command-policy DENY discards plan; required safe profile without plan fails closed | DR-52, DR-53, DR-31, CM-03 |
| Writer (VS Code) | `DocumentOperationManager.applyAndSaveBatchSilently`: ONE WorkspaceEdit whole-document replace per file, then `Promise.all` of `document.save()` each with 10 s `pTimeout`; any rejection rejects the call | DEFAULT_SELECTED (VS Code host) | editor executor writes via its own host seam with observation-only read-back | DR-33, DR-34, DR-35, CM-11, CM-12 |
| Writer (filesystem/headless) | `FileEditProvider`: per-file sequential open/replace/save; `format` shells `biome check --write` via `exec` (path interpolated) | CONDITIONAL (headless) | no direct analogue inspected | DR-36 |
| Observed result | `EditFileApplier`: `writesApplied=true` only after `applyAndSave` resolves; `finalizeResults` uses `appliedResults.get(req.absolutePath)!`; diagnostics best-effort after save | DEFAULT_SELECTED | mutation reporter best-effort, never fails write; bounded read-back observation | DR-19, DR-29, DR-30, CM-11, CM-12 |

## 2. Map B — command classifier -> policy -> optional Utility -> permission -> sandbox/dispatch

| Stage | Dirac mechanism | Tag | ClineMM current analogue | Ref |
|---|---|---|---|---|
| Classifier | `CommandSafetyChecker`: imports `classify` from `braket-cli`; non-POSIX, unknown commands, and git `hash-object`/`--ext-diff`/`--textconv` -> capability `-1` | DEFAULT_SELECTED (POSIX) | none found in bounded seam | DR-47, DR-55 |
| Capability shape | `DEFAULT_COMMAND_CAPABILITIES` (ten 3-bit fields); `getMissingCommandCapabilities` undefined for `-1`; `isSafeCommand` requires defined empty missing set | DEFAULT_SELECTED | not applicable | DR-47 |
| Static policy | `autoApprove.resolveCommandApproval`: deny -> required + not Utility-eligible; unknown `-1` -> required + not Utility-eligible; required = not auto-approved and not pattern-matched; utilityEligible = required | DEFAULT_SELECTED | `evaluateCommandToolApprovalWithPlan`: DENY discards plan; missing safe-profile plan -> fail closed | DR-48, CM-03 |
| Optional Utility | `UtilityPermissionDecisionService.decide`: `approve` or `escalate`; escalate on prohibited/ambiguous/silent policy; request <=128KiB, output <=8KiB, timeout 15 s; FALLBACK = escalate | CONDITIONAL (only when a permissionDecisionBinding exists, not manual_tool, not staticOnly, not already escalated) | no Utility model tier in bounded seam | DR-51, DR-49, DR-50 |
| Permission composition | Host card: `manual_tool` skips Utility to a displayed card; revision re-check (configurationRevision, commandPermissionRevision) after decide and after publication; mismatch/escalate -> displayed card | DEFAULT_SELECTED | no equivalent card layer found | DR-49 |
| Tasklet scope | `authorizeTaskletPermission`/`taskletPermissionDisposition`: `staticOnly` never consults Utility; per-kind disposition (`commands`/`browser`/`paths`/`tool`); `manual_only` short-circuits | CONDITIONAL (tasklet path) | tasklet/join comparison not in scope | DR-50, DR-54 |
| Sandbox context | `ExecuteCommandTool` captures `env.system.captureCommandSandbox?.()` and attaches to each normalized command | DEFAULT_SELECTED (descriptive) | none established | DR-59 |
| Native sandbox enforcement | NOT_ESTABLISHED — activation/enforcement boundary not inspected; classifier output is advisory and is NOT a sandbox | NOT_ESTABLISHED | `mandatorySeatbeltExecution` is a policy flag in the command-approval path | DR-47, CM-03 |

## 3. Anchor / AST writer comparison (Dirac vs ClineMM)

| Property | Dirac | ClineMM (ENTRY_HEAD bounded) |
|---|---|---|
| Model-facing coordinate | `ANCHOR§CONTENT`; ID opaque dictionary label; content is exact line text | none at edit-time; `code_intelligence` returns path + line/col |
| Internal content identity | 32-bit FNV-1a per-line hex (non-cryptographic, cache/reconcile metadata) | SHA-256 content digest for observation/progress only |
| Whole-file revision identity | SHA-256 over JSON `[[hash,anchor]]` — binds anchors, not raw bytes | none |
| Range binding at mutation | endpoint lines only (`ANCHOR§CONTENT` equality at start/end); interior of multi-line replace unbound | not established (no anchor range concept) |
| Revision captured at prepare | none; content read once in `prepareEdits`, not re-checked before VS Code batch save | not established |
| Revision recheck at write | `edit_file`: none in `EditFileApplier`. `edit_ast`: `readText(current) === originalContent` per file then await save (check-then-write, non-atomic) | not established |
| Multi-file atomicity | none (one WorkspaceEdit + `Promise.all` saves; sequential headless provider); partial landing possible | not established |
| Missing-receipt handling | `if (!saveResult) return;` then `appliedResults.get(...)!` — silent skip or throw | bounded read-back distinguishes absent/too_large/unavailable |
| Persistence of identity | operation records + hydrate; structural validation; application-record restore, not crash-consistent ordering | durable state is StateManager-backed (out of bounded scope) |

## 4. Discriminators (source hypotheses; all NOT_EXECUTED)

| ID | Hypothesis | Lead refs | Static conclusion | Future minimal witness | RED |
|---|---|---|---|---|---|
| A1 | Stable coordinates under benign insertion vs stale identity | DR-04, DR-02, DR-06 | SUPPORTED_BY_SOURCE_PATH: reconcile preserves IDs for unchanged runs; content equality checked at resolve | insert unrelated line; reuse unchanged line anchor and a deleted/changed line's prior anchor | RED = wrong occurrence resolved or stale ID silently acts on a different occurrence |
| A2 | Stale range interior | DR-24, DR-26, DR-16 | SOURCE_COUNTEREXAMPLE_CANDIDATE: multi-line replace validates endpoints only; interior unbound | change interior line, keep endpoints, attempt old range replacement | RED = silent overwrite of intervening content while both endpoints still match (desired stronger ClineMM invariant, not a Dirac defect) |
| A3 | TOCTOU across prepare/approval/save | DR-21, DR-27, DR-34, DR-33 | SOURCE_COUNTEREXAMPLE_CANDIDATE: content read at prepare, no precondition passed to writer; whole-document replace | pause dispatch after approval, mutate destination externally, release writer | RED = old planned replacement overwrites new content while approval bound to old revision |
| B | Same-named/stale symbol or repeated request after source change/compaction | DR-46, DR-43, DR-44 | stale-index check is textual slice equality (not semantic); cache suppression is 32-bit contentHash and assumes prior result visible; anchored bypass | request implementation, change file, request again after compaction | RED = wrong symbol modified; missing model-required content suppressed by stale cache; stale plan accepted |
| C1 | Permission/working-config change after approval before writer | DR-28, DR-49, DR-52 | permission disposition resolved before the user wait and not re-resolved after; revision re-checks at card boundary | change permission/mode while queued, then release writer | RED = write occurs with obsolete authority or changed unapproved revision |
| C2 | One file saves, later file/save times out or fails | DR-34, DR-29, DR-30, DR-19 | SOURCE_COUNTEREXAMPLE_CANDIDATE: `Promise.all` rejection after earlier saves; `writesApplied` only after resolve -> effects inside a rejecting call report via generic "Edit failed" | first save ok, later save timeout/failure; inspect per-file receivable identity | RED = first effect not identifiable or whole batch reported safe to retry; missing result treated as success |
| C3 | Duplicate/canonical-equivalent path or overlapping edits across entries/tasks | DR-20, DR-25 | SOURCE_COUNTEREXAMPLE_CANDIDATE: loop per entry, cards keyed by `absolutePath` with no dedupe; conflicts only within one file entry | submit two entries for same file (or canonical-equivalent alias) in one batch | RED = lost/conflicting mutation or silently wrong result identity |
| D | Classifier unavailable/unknown, changed binding, or Utility approves a static/manual-only case | DR-47, DR-48, DR-49, DR-51, DR-50 | SUPPORTED_BY_SOURCE_PATH for fail-closed path: unknown -> manual + not Utility-eligible; manual_tool skips Utility; escalate fallback; staticOnly never consults Utility | inject classification failure/-1 or disallowed decision into host predicate | RED = unknown authorization silently becomes allowed or bypasses stricter host policy |

## 5. Empirical limits

- No Dirac runtime, dependency install, parser, classifier, benchmark or test executed.
- `braket-cli` internals not inspected (dependency absent; NOT_ESTABLISHED).
- Native sandbox enforcement not established.
- ClineMM equivalents read only at the bounded seams cited; absence claims bounded to searched scope.
- Anchor persistence durability ordering vs file saves is NOT_ESTABLISHED (F07).
- Static source counterexample candidates are not reproduced bugs.
