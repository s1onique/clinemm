# ACT-CLINEMM-TWL-TAC-01-C4-ABANDONED-CHECKOUT-RECONCILIATION-01

**Date:** 2026-12-30  
**Purpose:** Discard the abandoned independent TWL-TAC-01-C4 implementation and align `clinemm-fourth/main` exactly with the deliberately consolidated upstream `origin/main`, after bounded executable qualification.  
**Target disposition:** D1 — `TWL_TAC01_C4_ABANDONED_CHECKOUT_DISCARDED_AND_UPSTREAM_ALIGNED`  
**Production delta:** NONE. **Formal-model delta:** NONE. **New commits:** NONE. **Push:** NONE.

## 0. Authority and observed custody

Authorized checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`; expected origin `git@github.com:s1onique/clinemm.git`; local branch `main`. The operator explicitly identified this as the abandoned implementation and has authorized discarding all 35 local-only commits. **Do not create an archive branch, backup ref, tag, bundle, patch export, duplicate evidence tree, or preservation commit.** Do not replay, merge or selectively transplant any abandoned commit, test or historical receipt. Ordinary Git reflog behavior is incidental, not an ACT deliverable; this is branch alignment, not an instruction to expire reflogs, prune objects or destroy unrelated refs.

Read-only recon established:

| Role | Commit | Tree |
|---|---|---|
| Abandoned local main | `7c558bd7c239a9bc58c0c3cb275ac090ca9377a6` | `5ba96f30eaf43bcebef03def1986117eef14c92f` |
| Observed origin/main | `d3d77c13161f8edd9d3fdfe2ca7b6f0417cdcc63` | `457e63257064499ff31b0dc540de475d114b71b0` |
| Common ancestor | `568beca756aecc66390fb54440eadbcc5460d14b` | discover |
| Upstream consolidation | `eb9fd61b352e7942f42a2679db054671e9362062` | `58e38e19b6874b918c71ed6737f671fca07ccd57` |

Observed divergence: 35 local-only / 74 upstream-only commits. The aborted rebase first conflicted at `b399a3601230c00651739804d865f843d86c1a3b` on the protocol, task-start ingress, C4 ingress test and applicability-intent paths. The working tree was clean after abort. Upstream already deliberately consolidated the parallel implementations in `eb9fd61b3`; exact equality was observed for `accepted-answer-occurrence.ts`, `task-applicability.ts`, `session-host.ts`, `turn-abort-origin.ts`, the Dafny model, harness, mutation runner and 33-case roster. Upstream also contains downstream fixes that must not be overwritten. Additionally, the non-TWL ACE-02-C8-B1 classifier fix is already represented upstream by `a8e2032c7`; the extra local test/report are explicitly abandoned with the rest of the 35 commits. Do not recreate them or start a commit-by-commit reconciliation campaign.

Protected stash `stash@{0}: On main: SEP01-baseline-vscode` and existing unrelated/prunable worktrees are out of scope. Preserve all existing stash entries and unrelated refs/worktrees. No `git gc`, `git prune`, reflog expiration, worktree pruning, changes to other checkouts, production fixes, formal rewrites, native CQ enrollment, VSIX, release or GUI launch. This ACT does not reopen C5 or claim native CURRENT.

## 1. Mandatory work ledger

Use the actual task-work-ledger tool/schema and incumbent mandatory host verification children, not sidecars. Keep decomposition bounded:

| Child | Mandatory completion condition |
|---|---|
| `alignment-custody` | exact authorized root/origin, clean main, approved abandoned HEAD, refreshed upstream containing consolidation, protected stash and worktree state recorded |
| `alignment-source` | exact refreshed upstream candidate; canonical source/build/hygiene gates and connected existing TWL regression cohort executed successfully |
| `alignment-formal` | current Dafny model, harness, affected OPD verification and audit; all registered semantic mutants killed |
| `alignment-correspondence` | actual compiled oracle vs independent real production collectors: current frozen 33-row exact agreement and rejection controls |
| `alignment-final` | local main relocated to exact refreshed upstream with 0 ahead / 0 behind, clean checkout, stash untouched, no commits/backup refs/push |

No duplicate ACT decomposition or archival bookkeeping. Root attestation comes last, conditioned on actual evidence and final identity. Mandatory gate failure prevents D1. Execute independent runnable gates and honestly classify inaccessible premises.

## 2. W0 — admission and choose exact upstream

1. In `clinemm-fourth`, record actual root, origin, branch, HEAD/TREE, `git status --porcelain=v1 -uall`, active Git operations, `git worktree list --porcelain`, `git stash list --format='%H %gd %gs'`, relevant refs and upstream tracking. Verify no active operation, no unexpected dirt, main is not checked out elsewhere, and the actual local HEAD is the authorized abandoned commit. If local HEAD contains subsequently added, unauthorized work, stop before dropping it. Leave known exempt files untouched.
2. `git fetch origin`; freeze actual `UPSTREAM_HEAD` and `UPSTREAM_TREE` from `refs/remotes/origin/main`. Require `eb9fd61b352e7942f42a2679db054671e9362062` to be an ancestor with the deliberate integrated survivor present. Record actual before-divergence using `git rev-list --left-right --count origin/main...main`. Confirm the local-only range remains the authorized abandoned history; no per-commit salvage review. Do not hardcode a new upstream SHA if origin advanced; qualify refreshed committed bytes and stop only on genuine scope/custody ambiguity. Do not use `git pull`, `git rebase`, `git merge`, `git cherry-pick`, or `git reset --hard`.
3. Set `ENTRY_HEAD=$(git rev-parse refs/heads/main)` and record tree. Start qualification directly on the exact refreshed upstream snapshot using `git switch --detach "$UPSTREAM_HEAD"`. This creates **no branch or backup ref**; local main remains at ENTRY until qualification passes. Confirm detached HEAD equals upstream and tracked tree clean. If qualification is blocked or fails before relocation, return to old main when safe, without force or discarding unexpected changes. No new source commit is permitted.

## 3. W1 — mandatory exact-current source qualification

Use existing repository infrastructure, pinned tools and actual scripts. Rebuild required SDK/Elm/protocol artifacts rather than reuse stale dist; run actual applicable canonical build, extension typecheck (including compatibility/webview), Biome scoped lint/hygiene and protobuf generation/lint. Retain actual command exits, output and artifacts in the tool's normal evidence authority or an external temporary evidence directory; **do not create a repository evidence commit**. No skip flags or global host/policy modifications. Any required gate failure is a truthful residual, not authority to repair upstream.

Run the existing current integrated TWL-TAC-C4 connected tests and relevant affected incumbent tests (C1/C2 ingress, semantic completion, restore/ownership/session lifecycle, accepted answer, R03 applied pause, C9/C10, telemetry invariance, registry and v2 restore fixture, affected agent-runtime/Learn seam, upstream ACE exhaustiveness fixture). Resolve actual filenames/config; no obsolete deleted tests and no new testbed. Verify R01a operator per-request authority and negative starts, R01b occurrence ownership and known-restore fail-closed, R02 current accepted answer before C10 only under valid answer-delivery condition, R03 applied matching stop/pause only, E01–E12 connected mapping and telemetry non-interference. Existing authoritative 33-case roster and production semantics remain unchanged. No obligation to revive any additional abandoned witness.

Record exact candidate HEAD/TREE, commands, actual counts, evidence classes and host verification receipts. If an unrelated upstream baseline is genuinely red, record it; do not edit production, tests, models or policies to obtain green. Do not broaden to full unrelated epic qualification.

## 4. W2 — mandatory Dafny, audit, semantic mutants and executable correspondence

On the exact detached upstream candidate, execute the existing integrated formal subject with its actual supported runtime and dependency premises. Discover actual tools and paths; the observed canonical commands are:

```sh
F=tools/formal-verification/verification
dafny verify "$F/twl-tac01.task-applicability-and-conversational-completion.dfy"
dafny audit  "$F/twl-tac01.task-applicability-and-conversational-completion.dfy"
dafny verify "$F/twl-tac01.harness.dfy"
dafny audit  "$F/twl-tac01.harness.dfy"
dafny verify "$F/opd01c1.pause-occurrence-authority.dfy"
dafny audit  "$F/opd01c1.pause-occurrence-authority.dfy"
node "$F/twl-tac01.mutants.mjs"
node "$F/twl-tac01.correspondence.check.mjs"
```

- F01–F07 + harness/affected OPD: expected historical 48/1/34 verified, no errors/audit observations. Actual fresh results required; no copied receipts.
- Frozen TAC-M01–M12 + M03a–d: 16/16 semantic mutants killed at intended verification obligations. No token/import/spawn failure, timeout, skipped or unexecuted row counted. Capture raw diagnostic witnesses using existing runner/isolated disposable copies without changing tracked files; no new model or campaign semantics.
- Existing integrated `.factory/evidence/twl-tac01-c4/correspondence.roster.json`: 33 unique cases. Actual compiled Dafny oracle plus independent current production collector executions, exact identity and value match, 0 missing/extra/duplicate/mismatch. Run existing rejection controls (historically 12 paired controls), require intended rejections; capture actual raw streams and identities. No archived/reconstructed oracle streams. No fallback to removed 34-row formal suite or competing implementation.
- Native CQ status may be inspected read-only. C5 owns independent CURRENT registration/admission; do not perform it here or confuse local executable qualification with native CURRENT.

No tracked changes to models, harness, runners, roster, production, tests or evidence. If a qualification premise is unavailable or a genuine defect exists, retain honest failure/NOT_EXECUTED and stop D1; do not launch a new repair under this ACT.

## 5. W3 — discard original local main and align exactly

Before relocating main, require the mandatory gates above genuinely PASS, protected stash/unrelated refs unchanged, exact detached candidate HEAD/TREE equal frozen UPSTREAM_HEAD/TREE, no tracked dirt or active operation, local main still exactly ENTRY_HEAD, and main not checked out in any worktree. Check that the fetched target is still the admitted `origin/main`; if it changed materially, re-admit/qualify the new target rather than silently claiming alignment.

From the detached, qualified checkout, update the local branch atomically using Git's expected-old OID guard. **This is the explicitly authorized discard of the 35 local commits**, not a merge, rebase or archive. Use discovered full identities, never a hard-coded stale target.

```sh
# ENTRY_HEAD and UPSTREAM_HEAD discovered and verified above
git update-ref -m 'discard abandoned TWL-TAC-01-C4 implementation' \
  refs/heads/main "$UPSTREAM_HEAD" "$ENTRY_HEAD"
git switch main
# Only if the tracking configuration differs:
# git branch --set-upstream-to=origin/main main
```

If compare-and-swap fails, stop; do not blindly retry against a changed expected-old ref. If switching fails after successful ref update, report actual state and recover only by a verified safe transition to local main; do not force checkout, restore abandoned commits unnecessarily, or hide partial state. No `git gc`/prune; do not manipulate protected stashes or unrelated refs simply because they may keep old objects reachable.

After switching, require:

```sh
test "$(git branch --show-current)" = main
test "$(git rev-parse HEAD)" = "$(git rev-parse refs/remotes/origin/main)"
test "$(git rev-list --left-right --count origin/main...main | tr '\t' ' ')" = '0 0'
git status --short --branch
```

Verify exact tree, clean tracked state, no active operation, unchanged stash entries, absence of any **ACT-created** archive/backup/tag/branch or preservation artifacts, no newly committed files, and no remote mutation. Ordinary ignored build outputs and reflog history do not invalidate alignment; no forced cleanup. Report real host verification and final command exits. If successful, the resulting checkout is exactly origin/main, not another integration branch.

## 6. Terminal dispositions

- **D1 — `TWL_TAC01_C4_ABANDONED_CHECKOUT_DISCARDED_AND_UPSTREAM_ALIGNED`:** exact upstream qualification passes, `main == origin/main` (0 ahead, 0 behind), clean tracked checkout, all 35 superseded local commits removed from local main's unique history, no archive/ref preservation, no new commits, no production or formal-model delta, existing stash conserved, no push. No claim that Git has erased every underlying object and no native CQ CURRENT claim.
- **D2 — `TWL_TAC01_C4_ABANDONED_CHECKOUT_ALIGNMENT_RESIDUAL`:** genuine executable or custody/relocation residual. Finish all independent runnable work, retain truthful receipts, leave main at entry if no relocation performed; report exact state and smallest reopen action. Do not create backup refs, commit evidence, patch production, or launch speculative further ACTs.
- **D3 — `TWL_TAC01_C4_ABANDONED_CHECKOUT_CUSTODY_NO_ADMISSION`:** wrong checkout/origin, unauthorized newer local work, unexpected dirt, active operation, or uncertain protected state. No branch relocation.

Required final concise summary: actual ENTRY / UPSTREAM / FINAL main HEAD+TREE; before/after divergence; source/formal/audit/mutant/correspondence/host gate results; stash and clean-tree conservation; `ARCHIVE_CREATED=NO`, `NEW_COMMITS=0`, `PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`, `PUSH=NONE`. Final root attestation only on actual completed condition. No unnecessary documentation project.
