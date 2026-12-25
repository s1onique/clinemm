# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-04-COMPOSED-FORMAL-AND-CANONICAL-EXECUTABLE-CLOSURE

2026-12-25 | EXECUTE | qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2 (partial milestone)**
`OPD01_C9_C1_CONTINUATION04_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This is a PARTIAL milestone commit. It delivers the W0 custody, the W2 composed
F1–F6 successor Dafny model (verified AND audited) and the W3 **first milestone**
(compiled verified JS oracle executed). The per-step production correspondence
comparator roster, the M1–M6 semantic mutants/controls, the W4 canonical scoped
OPD gate receipt + affected CQ renewal, and the fresh short host gates remain
UNEXECUTED. It does NOT claim D1.

---

## 1. W0 — Custody (observed)

- ROOT = `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- origin = `git@github.com:s1onique/clinemm.git`; branch = `main`
- ENTRY_HEAD = `e62a939c2118d9d96fdb4743a21990cc15c7f259`
- ENTRY_TREE = `75ec2478d253f896a007cc3f4ee571e8ec9179cf`
- `git status --short` clean at entry; no active MERGE/rebase/cherry-pick.
- Preserved: stash `SEP01-baseline-vscode`; four foreign worktrees
  (`/private/tmp/acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`);
  prior qualification bytes and evidence.

Frozen participant SHA-256 verified byte-exact at entry (6/6):

| Artifact | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts` | `e1ee786e7a5c257988ce6f61876051537f6cbb5937cc5d303f0a726ff83719c0` |
| `apps/vscode/vitest.config.opd01c9c1c3.ts` | `c4f1bdf49e17fb633f8dc17dac4269945ad5b37beac97e3c5e80a2a0c8e5a4a7` |
| `tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy` | `476ea1dac4ea7a8e27a168429c1c259ced9851af7f5f5df3744369e2f308affe` |
| `apps/vscode/src/sdk/SdkController.ts` | `93eb20952c1e2466f424973a2324d8accb8beaf76f13d328a441b48a1cc4a7d1` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17` |
| `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` |

Note: the custody table's first path (`.../sdk/tests/...`) resolves in this tree
to `.../sdk/__tests__/...`; the artifact bytes are identical (hash matches).

## 2. W2 — Composed F1–F6 successor model (EXECUTED, GREEN)

New versioned successor: `tools/formal-verification/verification/opd01c9c1c4.composed-owner-lifecycle.dfy`
(includes the 49/0 accepted draft byte-exact; no frozen model edited).

- `dafny verify` → **59 verified, 0 errors** (`evidence/w2-verify.log`).
  dafny 4.11.0 / z3 4.16.0.
- `dafny audit` → **0 findings** (`evidence/w2-audit.log`), no-bypass scan clean
  (the single `extern` grep hit is the prose word "externally" in a header
  comment, not a bypass token).
- Composed transition: one non-ghost transition `ComposedStep` (dispatched by
  operation, fenced by `opCurrent`) built from factored functions over the
  frozen C8/C3 primitives; the compiled oracle invokes it directly.
  - F4 `DerivedTruthfulPhase` derives the truthful phase from the actual
    terminal record (C3 `Terminal` status/outcome/reason), prior authority, a
    committed-response flag and the actual blocker context — no caller-supplied
    phase. `TAwaitingFollowup` extends the C8 domain WITHOUT equating it with
    `Completed`.
  - F5 incumbent straggler guard integrated; `effectiveCount` (effective
    settlement) is distinguished from raw `stamp`/`history` writes;
    `F5_ComposedEffectiveAtMostOnce` proved.
  - F6 requested-only confers no terminal authority/settlement; marker deposit
    samples the accepted generation; release eligibility is derived
    (blocker/scope/authority); eligible release publishes a marker-derived
    phase once, a real blocker retains the marker, an obsolete marker is
    discarded without publication.
  - F2 raw `BindStart` is kept SEPARATE from the source-supported legality
    premise `TransportAdmits`; `Reachability_RawOlderNonDisplacedReplayBinds`
    preserves the raw older non-displaced A counterexample (ADVERSARIAL
    SYNTHETIC), while `F2_LegalExcludesOlderOccurrence` excludes it legally.
- Reachability/nonvacuity witnesses across F1–F6 (positive + adverse).

## 3. W3 — Compiled executable oracle (FIRST MILESTONE EXECUTED)

- Harness: `tools/formal-verification/verification/opd01c9c1c4.harness.dfy`
  (includes the verified model; `Main` runs the actual verified `ComposedStep`
  / `ComposedTerminal` / `ComposedRelease` over a fixed source-mapped roster).
- `dafny build --target:js ... -o /tmp/opd01c9c1c4-build/comp` → `comp.js`
  (`evidence/w3-compiled-oracle.log`). Compiled-artifact sha256
  `04dd0376c824c400d52f4d2085e8045f0acde88357e9bdf94135a80bddc65250`.
- `node comp.js` (NODE_PATH=bignumber.js) exit 0, emitted 14 derived rows:
  F4 Resumable / AwaitingFollowup / Completed / Hold-withholds; F6
  requested-only no-authority; F5 duplicate effective conserved; F1 abandoned
  no-op + activation gen; F2 legal bind vs raw older replay (gen 4) vs displaced
  no-op; F6 release eligible/blocked/obsolete branches.

## 4. NOT EXECUTED (this milestone)

- W3 per-step production correspondence comparator roster (compiled-expected vs
  observed real Controller/adapter/producer + incumbent fixtures).
- W3 M1–M6 semantic mutants + comparator corruption/missing/extra/duplicate
  controls + restore.
- W4 canonical `--target opd01-canonical-adversarial-gate` receipt, affected CQ
  exact-source renewal, fresh short host gates (lint/hygiene/typecheck), ledger
  settlement.

## 5. Production delta inventory

PRODUCTION_DELTA=NONE. Only new qualification files added (model, harness, ACT
evidence); all frozen product/formal/participant bytes re-verified unchanged.

## 6. Exact reopen condition

1. W3 per-step production correspondence comparator + M1–M6 mutants + controls
   + restore.
2. W4 canonical scoped OPD gate receipt + affected CQ renewal + fresh short host
   gates (lint, git diff --check, repository-hygiene, `bunx tsc --noEmit`).
3. Ledger settlement of root + machine-checkable children.

## 7. Prior short-gate reconciliation

CONTINUATION-03 REPORT.md states short host gates NOT DONE (follow-up admission
denied) and reports historical receipt IDs `executable-evidence:cmd_my2yew1ityfa9ga7`
and `cmd_my2i9p6shsotnqo`. Those historical receipts are NOT independently
fetched in this successor; fresh exact-subject short gates are required in W4.
