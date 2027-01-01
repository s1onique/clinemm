# ACT-CLINEMM-ALM-05-C5 — W0a/W0b admission (custody, corpus pin, readiness, decomposition)

Date: 2027-01-01
Authorized checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (only)

## 1. Custody and ENTRY identity

| Fact | Observed |
| --- | --- |
| `git rev-parse --show-toplevel` | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| `origin` | `git@github.com:s1onique/clinemm.git` (expected) |
| branch | `main` |
| ENTRY HEAD | `f91734c25446c3801a5a0fa7a51f9a4acb3b49d3` |
| ENTRY tree | `cffb3ab51cb06ed54f5e682cfa07ab2b7528b90e` |
| tracked worktree (`git status --short --untracked-files=no`) | clean (no output) |
| protected stash `daf01-wip` | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (`stash@{0}`) intact |
| protected stash `WIP b2bf0c6c1` | `7e501263a5a52a1793458e4d273ab29f9622461d` (`stash@{1}`) intact |

Receipts: `executable-evidence:cmd_myd5qw0akxmfo2i7` (custody), `cmd_myd5qw0acv8phuiu` (corpus).

Custody verdict: **ACCEPTED** — correct checkout, correct origin, no unexpected tracked dirt.

## 2. C4 -> ENTRY reconciliation (integrated HEAD accepted)

C4 last observed HEAD `b967f0f762fb7a2c5c82f5b998c20fd135208a9f`; ENTRY is a later integrated
HEAD on the same `main` branch (51 files, +9140/-124). Load-bearing ALM-05 files checked:

| File | Delta C4 -> ENTRY |
| --- | --- |
| `apps/vscode/src/sdk/message-translator.ts` | +86 lines, **all OPD-03-C3 `appliedStop` decoding** (new `readAppliedStopRecord`, `MessageTranslatorState.turnAppliedStop`, `setTurnInterrupted` third parameter, terminal-`done` capture). The command branch and the generic-tool marker projection are untouched by this delta. |
| `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` | +10 lines, **OPD-03-C3 `appliedStop`** on the terminal `done` event only. The `decodePolicyRefusal`/`content_end.policyRefusal` production seam is unchanged. |
| `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx` | **no delta** |
| `apps/vscode/webview-ui/src/components/chat/chat-view/utils/messageUtils.ts` | **no delta** |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | **no delta** |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | **no delta** |

Conclusion: the C4 Q15 defect premises carry over to ENTRY. Line numbers are NOT contracts;
W1 re-locates the symbols on the admitted subject before patching.

C4 evidence continuity (blobs still present in Git objects at ENTRY):
`3163e82d263df1cfaaa729d7a07475ae0c78355c` (alm05c4 q15 red witness) = blob;
`33b5d67766b3f34eca8879f218d2ee60ff6f8eb9` (w3b/q15-command-route-red.md) = blob.

## 3. Frozen corpus pin (verified, unmodified)

| Fact | Observed |
| --- | --- |
| path | `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` |
| bytes | `196249` |
| SHA-256 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` |
| schema | `aa0531.workload-occurrence-ledger.v1` |
| occurrences | `108` rows / `108` unique `key` values (e.g. `DHP-I01`) |
| denominators | `positive_occurrence_rows: 108`, `frozen_predecessor_rows: 103`, `new_cohort_rows: 5` |

No corpus mutation of any kind is performed by this ACT.

## 4. Toolchain observation (actual, not assumed)

| Tool | Observed |
| --- | --- |
| Bun | `1.4.4` at `~/.bun/bin/bun` |
| Node | `v26.0.0` at `/opt/homebrew/bin/node` |
| Dafny | `4.11.0` at `/run/current-system/sw/bin/dafny` (historical pin) |
| Z3 | **not on PATH** (`z3` not found) — Dafny resolves its own solver; recorded as observed, not assumed equivalent |
| Vitest | repo-local `node_modules/.bin/vitest` present |

Formal inputs located on the admitted subject:
`tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` and
`.../alm05.typed-policy-refusal.oracle.dfy`.

## 5. Mandatory decomposition (W0b) — declared, acyclic, forward-only

Native ledger declared mandatory items (**11 outstanding**), root as aggregate only:

| Item | Direct predecessors |
| --- | --- |
| `c5-admission` | (none) |
| `c5-command-presentation-repair` | `c5-admission` |
| `c5-trust-recovery` | `c5-command-presentation-repair` |
| `c5-elm-conservation` | `c5-command-presentation-repair` |
| `c5-formal-mutants` | `c5-command-presentation-repair` |
| `c5-correspondence` | `c5-trust-recovery`, `c5-elm-conservation`, `c5-formal-mutants` |
| `c5-native-current` | `c5-correspondence` |
| `c5-seal` | `c5-native-current`, `repository-hygiene`, `extension-typecheck` |
| `repository-hygiene` | canonical host VERIFIED receipt on the qualifying subject |
| `extension-typecheck` | canonical host VERIFIED receipt on the qualifying subject |
| `root` | all mandatory items (aggregate) |

Eligible ordinary frontier observed after declaration: `c5-admission` selected and held the
execution quantum. Repair does **not** wait on formal, trust, correspondence, native CURRENT,
seal or canonical gates. `repository-hygiene` / `extension-typecheck` remain outcome gates on
the final subject and are required before `c5-seal`.

Ledger mutation receipts: `propose_breakdown` revision 6 (11 outstanding),
`select c5-admission` revision 7.

## 6. Classification

REAL_PRODUCTION_SEAM for the C4 RED witness (real `translateSessionEvent`, synthetic event).
LIVE_BEHAVIOR_NOT_OBSERVED: no live provider call, no GUI, no dogfood.
