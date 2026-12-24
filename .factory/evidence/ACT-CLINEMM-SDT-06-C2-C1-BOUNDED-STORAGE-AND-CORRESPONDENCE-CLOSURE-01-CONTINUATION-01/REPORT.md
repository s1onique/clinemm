# ACT-CLINEMM-SDT-06-C2-C1-...-CONTINUATION-01 — REPORT

Epic: EPIC-SDT — Structured Developer Tools. Continuation of C2-C1 qualification
only. **PRODUCTION_DELTA = NONE.**

Terminal disposition: **D1**
`SDT06_C2_C1_CONTINUATION_QUALIFICATION_CLOSED_DOGFOOD_HANDOFF_READY`.

## 0. Custody (W0)

| Item | Actual observed value |
| --- | --- |
| root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY_HEAD / TREE | `9dae146403066b45436f59d406970eb0c5827d15` / `729602d2b94b265ca3ac9a6fdbdd842d3ba33983` |
| tracked/staged at entry | clean (no dirt) |
| active Git operation | none |
| protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, never touched |
| foreign worktrees | 4 prunable linked worktrees under `/private/tmp` — untouched |
| historical C2-C1 SUBJECT | `93794c718d3a949a5a77d24dc6aee631acc9ee8b` / `6b4dd65e20efb1eb81cc8fd6b5a0bdbc66e69501` — present but **NOT** an ancestor of entry HEAD (sibling lineage: CQ-06 commits landed between) |
| production blob | `apps/vscode/src/sdk/git-history-inspection.ts` = `435b1b58727a1b5f1b8327960cf348052cda5a1e` at BOTH the historical subject and entry HEAD — production identity conserved |

Sibling drift recorded separately, not swept in: 112 paths differ between the
historical subject and entry HEAD; all are `ACT-CLINEMM-CQ-06-*` evidence trees
plus the SDT-06 evidence trees. No `sdt06` production, proof or test source
differs. No fetch, checkout, rebase, pop, prune or force sync was performed.

Predecessor evidence preserved byte-exact and verified:
`.factory/evidence/ACT-CLINEMM-SDT-06-C2-C1-.../SHA256SUMS` -> **15/15 OK**.
Earlier C1/C2 evidence trees untouched.

## 1. Toolchain / solver / lock (actual)

`dafny` 4.11.0 (`/run/current-system/sw/bin/dafny`; no `--solver`, bundled
default solver, `z3` not on PATH); `git` 2.54.0; `bun` 1.4.4
(`~/.bun/bin/bun`; declared `.tool-versions` = 1.4.2 — recorded, not changed);
`node` v26.0.0; Python 3.12.14 for `--target:py`.
`flake.lock` sha256 `28f6276b...`, `package-lock.json` sha256 `2cff0877...`
(full text in `toolchain-solver-lock.txt`).

## 2. Q1 — actual mandatory Dafny audit (P0) — CLOSED

Executed **in this continuation**. Both applicable positive proof inputs audited
with `dafny audit`:

- `sdt06c2c1.dispatch-and-storage.dfy` -> exit 0, **`Dafny auditor completed with 0 findings`**
- `sdt06c2c1.correspondence-harness.dfy` -> exit 0, **`Dafny auditor completed with 0 findings`**

Zero unresolved findings. Audit and verify are reported distinctly: both audit
runs print `Dafny program verifier did not attempt verification`.

Verify lineage re-confirmed in this continuation on identical bytes:
`25 verified, 0 errors` (model) + `2 verified, 0 errors` (harness) = **27/0**,
matching the predecessor's 27/0. Proof input hashes equal the predecessor
`w2/sha256-inputs.txt` (`776e030a...`, `4509fa59...`). No proof edit, no
assumption, no axiom, no weakening. Details: `q1/receipt.md`.

## 3. Q2 — Q2a/Q2b corrected temporal witnesses (P0) — CLOSED

New test-only file `apps/vscode/src/sdk/sdt06c2c1.continuation-temporal.witness.test.ts`;
production byte-unchanged. Executed: **exit 0, 5 passed (5)**.

- **Q2a** (REAL_PRODUCTION_SEAM): one outstanding `runGitHistoryInspection`
  (`mode: history`). A benign `git update-ref refs/heads/main <existing side
  commit>` happens at invocation 2 — after the once-only pin capture returned and
  before the operation returns — adding no object and no storage directory.
  `gitStoragePerimeterIntact` observed `true` at and after the move, so the
  admitted storage identity was conserved and this is a genuine same-identity
  ref move. Later independent observation shows the moved HEAD; the result still
  has `capturedHead === originalPin`, chain head `=== originalPin`, the moved
  commit absent, status `complete`, `invocationCount ===` actual invocations.
- **Q2b** (REAL_PRODUCTION_SEAM): one outstanding
  `runInspectGitHistoryToolRequest`. Observed order:
  loss on the receiving boundary -> healthy storage at the ACTUAL final
  publication boundary -> operation returned. The original `.git` inode is
  restored and independently observed healthy through
  `gitStoragePerimeterIntact === true` at path-call 2 (outer gate
  `usable(authorizedRoot)`, after the kernel returned and before the storage
  observation re-consumption). Result: real invocations **1** (no follow-on
  protected dispatch), `status=refused`, `reason=authority_unavailable`,
  `invocationCount=0`, `capturedHead` undefined, 0 rows, `scopeComplete=false`.
- **Q2b composition** (explicitly composed premise): `settleAuthority()`
  short-circuits once latched, so the frozen pure transition
  `stepGitHistoryDiscovery` is exercised directly — an admissible event before
  the loss is admitted, the loss latches, and a later otherwise-admissible event
  is absorbed (state unchanged, invocations stays 1, latch survives). No
  diagnostic side effect was added and no synthetic-as-live promotion is made.

R2 conserved: an earlier allowed real invocation coexists with a returned zero
counter (`actual=1`, `reported=0`). Details: `q2/receipt.md`.

## 4. Q3 — accounting claim corrected (P1) — CLOSED

The predecessor's "cumulative 20,000-entry operation budget" wording is
**superseded** (the frozen C2-C1 report is not rewritten):

```
PER_DISCOVERY_PASS_AGGREGATE_ENTRY_BUDGET = 20000
OPERATION_WIDE_20000_ENTRY_BUDGET = NOT_IMPLEMENTED_NOT_CLAIMED
```

`GIT_STORAGE_AGGREGATE_ENTRY_BUDGET = 20000` is initialized fresh inside each
`discoverGitStoragePerimeter` call and charged across that pass's directories
(including the one-entry lookahead); exhaustion refuses the layout; the handle is
closed deterministically. `GIT_STORAGE_ENTRY_CAP = 1024` stays the per-directory
bound. Bound to committed source (lines 641, 649, 715-723, 727-735, 868-871,
939-943) in `q3/q3.source-binding.txt`, reused R4 tests, and a minimal
test-only observation (three independent passes each report a fresh
`aggregateBudget = 20000`, the same aggregate `examinedEntries > 100`, and an
actual operation completes). No production change; no cumulative-budget
implementation. Details: `q3/receipt.md`.

## 5. Q4 — persisted independent executable correspondence evidence (P1) — CLOSED

- **Executed oracle**: `dafny run --target:py sdt06c2c1.correspondence-harness.dfy`
  -> exit 0, 28 rows; byte-identical to the frozen fixture;
  sha256 `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623`.
- **Independently observed production rows**: the actual corrected reference test
  re-run with a minimal opt-in test-only capture (`SDT06C2C1_CONTINUATION_CAPTURE*`)
  -> exit 0, **8 passed (8)**; `observed.production.rows.txt` sha256
  `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623`.
- **Comparator**: `comparatorOk=true`, `comparatorProblems=[]`,
  denominators F1=6 F2=4 F3=3 F4=3 F5=5 F6=3 F7=4 (28), missing=0, duplicate=0,
  extra=0, mismatch=0, malformed=0. All six comparator controls plus the
  exact-roster control pass. Case set preserved (no shrink, no extra case).
- Schema unchanged: `family|id|status|reason|rows|head|complete|actual|reported`.

Details: `q4/receipt.md`.

## 6. CQ disposition — conserved, no reopening

Policy `cq04-ci-policy-v1`, mandatory cohort
`cq06-two-family-mandatory-cohort-v1`, denominator 2; SDT-06 is **not** a
mandatory member and its active proof enrollment remains **pending
out-of-cohort**. The incumbent aggregate check exits 1 for renewal/ESPC
acceptance-not-indexed/UNKNOWN with guard OK and classified pending gaps; EPIC-CQ
owns its resolution. No CQ requalification, enrollment, adapter, index/policy,
workflow or cross-checkout synchronization was performed. This is **not** green
CQ and not an accepted CURRENT claim.

## 7. Host gates (on the committed identity)

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| repository hygiene | `bun run verify:repository-hygiene` (repo root) | **0** | `repository-root hygiene gate PASS: 26801 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| extension typecheck | `bun run check-types` (`apps/vscode`) | **0** | tsc compat + webview tsc clean |

Raw logs: `gates/repository-hygiene.log`, `gates/extension-typecheck.log`.

## 8. Scope and limitations

- `PRODUCTION_DELTA=NONE`. Only two test files changed (one new witness file, one
  opt-in capture block in an existing test) plus this evidence root.
- No dedicated extension host, testbed, VM, VSIX, packaging, installation, GUI,
  remote action, release or push.
- `NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED`; `ECONOMIC_EFFECT=UNMEASURED`;
  observed finite authority/identity continuity only.
- No hard wall-clock, OS-snapshot or race-freedom claim.
- Dogfood handoff GO; the operator owns manual artifact build/install/session.
- The earlier C2-C1 D1 report is preserved byte-exact as a historical record, not
  as a current acceptance receipt.
