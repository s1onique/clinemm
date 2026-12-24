# ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01

Dependency execution evidence root for the SDT-05 renewal performed under
ACT-CLINEMM-CQ-06-C3-C3-C2-C1-SDT05-HISTORICAL-ROSTER-RENEWAL-AND-FOUR-FAMILY-ACTIVATION-01.
Production runtime delta: NONE. Hosted enforcement: operator handoff pending.
This note records OBSERVATIONS of an executed campaign; it is not a synthetic
re-proof and it makes no re-execution claim.

## Why the renewal was required

The current SDT-05 value-import closure genuinely grew by two real production
paths (`apps/vscode/src/sdk/workspace-read-composition-decision.ts`,
`apps/vscode/src/sdk/workspace-read-composition.ts`), so the canonical source
roster is now 156 unique required inputs (154 conserved historical paths + the
2 real new `value-import:extension-sdk` paths). The incumbent accepted baseline
`ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-7ef732059c02` was executed over the prior
154-path closure, so it is a valid HISTORICAL qualification but an honest STALE
baseline for CURRENT applicability (real `INPUT_CHANGED` plus the two newly
required-but-unrecorded paths).

## Execution

- Substrate: committed HEAD `29e92e0981f6fc8454f87f2ab1226da217f2da50`,
  tree `13cb233de8665836b9686dc8302ebb1be248bc0e`, branch main, clean worktree.
- Command: `bun tools/formal-verification/status/selective-requalify.ts
  --ref <SUBJECT_HEAD> --execute --select sdt05.exact-content-search --limit 1
  --receipt-dir .factory/evidence/<this root>/sdt05` with a writable
  invocation-scoped `XDG_CACHE_HOME` and `FORCE_COLOR`/`NO_COLOR` unset.
- Exit: 0, stage CANDIDATE_PREPARED.
- Pinned environment measured at execution: dafny 4.11.0, z3 4.16.0,
  node v22.22.3, bun 1.4.4, python3 3.12.14; flake.lock SHA256
  `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`,
  nixpkgs rev `8c91a71d13451abc40eb9dae8910f972f979852f`.

## Result (observed)

- Receipt: `invocation-29e92e0981f6/campaign-receipt.json`, SHA256
  `33936111ffd130dfc0e4f85dea633ea0ea2a7b005b9760fd6c12bd5a429f2a64`.
- Phases: MODEL_VERIFY_AUDIT PASS (10 commands; 5 models/harnesses 41/0, 51/0,
  2/0, 25/0, 8/0 verify+audit), ORACLE_GENERATION PASS (3 commands; 48 fresh
  rows 22+16+10), CORRESPONDENCE_WITNESS PASS (1 structured report; 123 named
  passing tests across six files), ADVERSE PASS (9 semantic mismatch controls).
- FINAL_COMPOSED_QUALIFICATION: derived PASS, zero reasons, 23 child commands,
  31 unique phase artifacts.
- Source closure: 156 before == 156 after, no drift, no failures; fingerprint
  `10077ef273b196e226507440c20a986320bc6ca13296344b2036a32b526493e0`.
- Generated accepted successor: `ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-b8e6920eda8e`,
  supersedes `ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-7ef732059c02`, accepted input
  fingerprint `783e11c070ad00b535e90f1867a57d452ddcfdbc22ac87f1399a2260f07360ef`.
- Custody: the invocation directory, its 31 phase artifacts and the receipt were
  committed together with the generated index row
  (commit `7bc25ee2cfdc8ac8d1075eee0d363923ab44c563`, tree
  `0056f9255b39b572884e431e1988b18f3be22f05`).
