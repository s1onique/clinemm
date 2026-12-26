# W0 — custody, predecessor conservation, frozen source inventory, route matrix

ACT: ACT-CLINEMM-AA-05-30-C2-SESSION-EVIDENCE-RESERVATION-REACHABILITY-AND-AUTHORITY-CLOSURE-01

## 1. Repository custody (observed at ENTRY)

| Fact | Value |
| --- | --- |
| toplevel | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY HEAD | `3a38f9660c2fa56651ff5d0b544e54d9b3b78852` |
| ENTRY TREE | `41baa2c00c1294d554d3d306fa198ff222cc5b14` |
| `git status --porcelain=v1` | empty (clean tracked/staged/untracked) |
| operation markers | no MERGE_HEAD, no rebase-merge/rebase-apply, no CHERRY_PICK_HEAD, no RERERE; inert AUTO_MERGE and ORIG_HEAD present |
| protected stashes | `stash@{0}` (daf01-wip), `stash@{1}` (WIP on main b2bf0c6c1) — PRESERVED |
| detached worktrees | 15 prunable detached worktrees under /private/tmp — NOT pruned |

Custody clean; no HALT condition.

## 2. Predecessor conservation (verified bytes)

| Artifact | sha256 | result |
| --- | --- | --- |
| `apps/vscode/src/sdk/aa0530c1.host-managed-session-evidence.c1.test.ts` | `e5b69c34c65ea87bfdfffefeb396301d720420e540e3fedb8e3889db09cbd4b5` | MATCH |
| `tools/formal-verification/verification/aa0530.host-managed-session-evidence.dfy` | `a68f9fc5b8519df59a8e5bb884279f8bed9e9a1bbcb2ed74e13238db2b119cce` | MATCH |
| C1 `terminal-report.md` (AA-05-30-C1 evidence dir) | `88331bb37fab230817e891de1a60b86b38bee730ee862944bb575d5b9560ed5e` | MATCH |

C1 evidence dir contains `SHA256SUMS` + `terminal-report.md`. Predecessor bytes PRESERVED; C1 D2 disposition not rewritten. AA-05-30 historical unsealed logs remain UNAVAILABLE, not reconstructed. AA-05-29 90-key corpus and AA-05-31 96-key successor untouched (no corpus file written by this ACT).

## 3. Frozen source inventory (production routes relevant to the reservation claim)

| # | Route | Owning source |
| --- | --- | --- |
| R1 | Host evidence-location creation/binding | `sdk/task-work-ledger/evidence-location.ts` `openTWLEvidenceLocation`: one entry `<canonical sessionsDir>/<sessionId>.evidence`; refuses audited-root entry, symlink; creates only after the refusal decision; pins the entry with an open directory descriptor; live `roots()` re-checks the pinned incarnation |
| R2 | Host identity boundary (real producer) | `sdk/task-work-ledger/session-host.ts` `attachTaskWorkLedgerForStartedSession` L4715; evidence grant L4871; `liveEvidenceLocations.set` L4884; `getLiveTWLEvidenceLocation` L2070; disposal L4111/L4114. `sessionsDir = input.sessionsDir ?? resolveSessionDataDir()` (L4783) |
| R3 | Editor mutation admission (pre-approval) | `sdk/sdk-interaction-coordinator.ts` `handleEditorOrApplyPatchApproval` L1040-1041: `scopeTaskRoot = this.options.getCwd?.()` -> `evaluateEditMutationScope(...)`; refusal returned `refused:true` BEFORE any approval card |
| R4 | Editor mutation dispatch | `sdk/sdk-diff-edit-coordinator.ts` `executeEditorTool` L125: same `evaluateEditMutationScope` with the executor `cwd` immediately before the write |
| R5 | Central scope evaluator | `sdk/editor-mutation-scope.ts` `evaluateEditMutationScope`: consults ONLY canonical resolvability + containment + independent nested-repository `.git` boundary. NO host-store identity or host-namespace input |
| R6 | Canonical path classification | `sdk/editor-path-authority.ts` `resolveCanonicalEditTarget` / `classifyEditTarget` / `aggregateClassifications` (`unavailable > outside > inside`) |
| R7 | Other routes on the same scope mechanism | `revision-conditional-editor-mutation-vscode-host.ts` L474; `native-document-formatter-vscode-host.ts` L475 |
| R8 | Ordinary command route | SDK shell tool + `sdk/sandbox-policy.ts` (`filterWorkspaceRootsForWritable`, `resolveExperimentalSandboxMode`, `defaultSandboxBackendResolver`) + `command-job-manager.ts`. A command string is NOT an effect inventory |
| R9 | TWL inspect guidance | `sdk/task-work-ledger/ledger-tool.ts` `evidenceLocationsNote` (corrected reserved host-owned notice, AA-05-30) |
| R10 | AA-05-29 publication (PARKED) | `session-host.ts` `liveEvidenceLocations` hand-off + `repository-custody-publication-host.ts` |

### Owning question

R5 consults `identityKnown` and `insideTaskRoot` only. R1/R2 place the store outside the audited workspace root by REFUSING a grant inside one. That refusal protects the CREATION geometry; it does not constrain which task root a later or concurrent task may have.

`SdkController.getWorkspaceRoot()` (L5376) returns the operator's VS Code workspace folder (or `lastKnownWorkspaceRoot` / the no-workspace fallback `~/.cline/data/workspaces/chat`). There is no guard that the selected folder does not contain the host session-data directory (`resolveSessionDataDir()` = `~/.cline/data/sessions` by default).
