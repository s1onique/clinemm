# ACT-CLINEMM-STQ-01-C6 — W0 CUSTODY AND RESIDUAL FREEZE

Evidence class: `RECON` (custody observation + frozen residual list; no production decision captured).

## 1. Custody (observed at ENTRY)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Origin | `git@github.com:s1onique/clinemm.git` (fetch+push) |
| Upstream | `https://github.com/cline/cline.git` |
| Branch | `main` |
| ENTRY_HEAD | `b04f2a010acaf14362a4352f4c2fedd9bd005c78` |
| ENTRY tree | `ff1dc78ba32a79e37c67813ba9ee7f2b87057c63` |
| `git status --short` | clean (no output) |
| Worktrees | primary `main` @ `b04f2a010` + 16 detached (`/private/tmp/*`), mostly `prunable` |
| Protected stashes | 2 — `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 …` (untouched) |
| Active Git operation | none (`.git` holds no `MERGE_HEAD` / `CHERRY_PICK_HEAD` / `rebase-*` / `BISECT` / `REVERT`, no `index.lock`) |
| Toolchain | `dafny 4.11.0`; `bun 1.4.4` (`~/.bun/bin/bun`) |

### 1.1 Entry identity vs the reported C5 seals

The ACT's reported C5 final evidence seal is
`b04f2a010acaf14362a4352f4c2fedd9bd005c78 / ff1dc78ba32a79e37c67813ba9ee7f2b87057c63`.
The LIVE ENTRY equals it exactly — no advance beyond the reported seal, no forced
checkout, no pull/rebase.

The C5 qualifying subject is
`564c677361fe073d6c9555c9e3162789367b5119 / d238a92545afb64576d5910a42c8369b46019744`
(the bounded marker-bound owner-drift repair).

`git log --oneline 564c677..HEAD` → exactly one commit, `b04f2a010`.
`git diff --stat 564c677..HEAD` → exactly one path changed,
`…/w4/W4-REGRESSION-AND-GATES.md` (76 insertions). It is evidence only.

**No unaccounted semantic drift**: the entire production, formal, model, mutant,
fixture and harness surface of the qualifying subject is byte-identical at ENTRY.
No frozen-source drift → W0 does not HALT. No push performed.

### 1.2 Task Work Ledger admission

`task_work_ledger inspect` (revision 3) showed the objective with 2 mandatory
executable child items (`repository-hygiene`, `extension-typecheck`).
Breakdown admitted five distinct work items for this ACT — `W0` (this item),
`W1`, `W2`, `W3`, `W4` — with `W0` selected as the active execution target.

## 2. Frozen residual list (from the actual C5 evidence)

Read from
`.factory/evidence/ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01/`:
`W0-SEAM-MAP-AND-CUSTODY-MANIFEST.md`, `W1-CONNECTED-OWNED-RESULT-RED.md`,
`W2-E31-ENTITLEMENT-REPAIR-GREEN.md`, `w3/*`, `w4/W4-REGRESSION-AND-GATES.md`.

### R-A — W1/W2 connected chain is composed, not complete (in scope: W1)

C5 `task-work-ledger.marker-independent-owned-result-entitlement01.c5.w1/.w2`
(6 + 4 passed) uses a **real** subprocess, a real `CommandJobManager`, real
`BackgroundNotifyCoordinator` ownership and the actual compiled E3.1 decision —
valid composed `REAL_PRODUCTION_SEAM` evidence. But:

- the continuation **enqueue callback records the job IDs and returns `delivered`**;
  it does not dispatch a real pending prompt;
- **R7 directly invokes `consumeTerminalReceipt` using `legacyConsumeTerminalPolicy`**.

Missing: actual continuation **dispatch**, the result **read through the production
`command_status` tool**, and the **canonical consuming authority** (not the legacy
policy). This residual is the whole of W1.

### R-B — W3.3 E3.1 correspondence covers 128 of 512 (in scope: W2.1)

- Model `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy`
  — 22 verified, 0 errors, 8 required semantic mutants rejected.
- Fresh oracle rows 512:
  `src x entCap x markerPresent x markerIdMatch x ownerMatch x heldEqual x heldNonEmpty x dup x capOk`.
- Observed abstract partition: `ADMIT=6`, `DENY_STALE=344`, `DENY_ENTITLEMENT=128`,
  `DENY_EMPTY_HELD=4`, `DENY_GUARD=30`.
- Executable comparator
  `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
  after the C5 drift extension compares **128 of 512** rows: `dup=false` and the
  imposed reachable relation `entCap positive <=> owned roster non-empty`, with the
  owner/roster drifts realized at the real commit-time revalidation.
- The comparator asserts materialized admission/denial and **enqueue cardinality**,
  not every distinct modeled denial class.
- C5 discovered + repaired a genuine **marker-bound owner-drift** divergence
  (`knownDivergence` two arms → 0 after the `564c67736` repair).
- Excluded dims recorded by C5: `ownerMatch=false` 128, `heldEqual=false` 128,
  `dup=true` 256, plus the unreachable `entCap>0 with empty roster` combination.

### R-C — W3.2 C4 epilogue correspondence covers 7 of 12 arms / 3 of 6 fields (in scope: W2.2)

- Model `tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy`
  — 20 verified, 0 errors.
- Fresh oracle 12 rows `auth ∈ {current, foreign, stale, duplicate} × t ∈
  {accepted_success, accepted_non_success, interruption}`, six fields each:
  `report, payload, resumable, ledger, completed, commits`.
- Comparator `task-work-ledger.c5.w3.2-correspondence.test.ts` compared **7 arms**
  and only three fields — `resumable`, `completed`, and a **proxy** for `commits`
  ("any epilogue effect happened").
- Not compared: actual `reportRetained`, committed outward `payloadRetained`,
  `ledgerRecorded` (accounting/ledger conservation), and true
  `logicalTerminalCommits` count.
- Negative control was the bare harness's **inability to authorize genuine success**
  — not a sufficient negative control for a completed connected comparison.
- C5 residual rows: 3 (`current ; interruption`) and 12 (`duplicate ; interruption`)
  RESIDUAL, 4–9 PARTIAL.

### R-D — G06 missing positive recovery clause (in scope: W3.2)

The existing parent-STQ witness establishes that **nonterminal subject advancement
does not trigger a stale-terminal abort**. It does **not** establish recovery of a
previously qualified subject through a genuine fresh executable PASS bound to the
advanced git subject. A test that began with no PASS and confirms "does not
terminate" is not that lifecycle.

### R-E — G10 is not a new test (out of scope for duplication)

G10 (bounded adversarial repeat) is already an adversarial repeat step inside the
parent STQ regression (`stale-terminal-qualification-dead-end01.stq01`, step 7).
Do not create a duplicate test solely to give it a separate name; execute the
existing route once.

### R-F — environmental gates (in scope: W4)

| gate | C5 status | note |
| --- | --- | --- |
| Scoped Biome | D2 | `Found a nested root configuration, but there's already a root configuration` (`apps/vscode/biome.jsonc` vs repo-root `biome.json`). C5 recorded the pre-commit hook route ran `biome check --write --staged …` COMPLETED per file. Fixing the nested root is forbidden. |
| `extension-typecheck` | BLOCKED | two pre-existing diagnostics in `apps/vscode/src/sdk/skill-exposure-report.ts` (TS2554 @337, TS2339 @443) from unrelated `mps04c4`/`mps04c5` commits — MPS-04 owner. |
| `runtime-completion-authority` | 1 failed (P2) | pre-existing "ambiguous" hold-text wording assertion vs the current hold text; unrelated baseline, no semantic authority regression. |
| Repository hygiene | PASS | `29604 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`. |

### R-G — previously executed proof families, retained (no re-proof)

C1 24 verified / C3 12 / C5 epilogue 20 / C5 E3.1 22 (0 errors); C1 M1–M6,
C3 N1–N6, epilogue 5 mutants, E3.1 8 mutants; C1 54-row (27/25/1/1) and C3
21-row comparators; C2 exact discriminator; C3/C4 connected report/phase witnesses;
W3.5 host lifecycle; LQRA/EQISC suites. These are retained, not restarted.

## 3. Frozen-source identity to preserve

- C5 generated E3.1 vendor SHA-256 reported
  `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13`
  (canonical asset is generated locally, not presumed committed).
- Production delta for C6: **NONE** by default.
- Frozen: C1 host + decision blobs, C3 completion-eligibility, C4 epilogue repair,
  C5 E3.1 Domain/Policy/Codec/TS adapter and receiving-coordinator behaviour,
  original models, mutants, fixtures, predecessor evidence, C2 discriminator.

## 4. W0 exit

Custody recorded, residuals frozen, no mutation performed beyond this evidence
document. Next: W1 — close the connected actual-result chain through the real
dispatch / tool-read / canonical-consuming-authority path.
