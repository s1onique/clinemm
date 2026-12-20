# ACT-CLINEMM-CHP-01 — terminal report

ACT_ID=ACT-CLINEMM-CHP-01
TERMINAL_DISPOSITION=D1 CHP01_SOURCE_INVENTORY_BASELINE_COMPLETE
ENTRY_HEAD=b78983823caa3f4e56b88c8546b12292c261c82c
ENTRY_TREE=a6d30518e78cae3373389773d48508249c3bcab6
OPENCODE_STABLE_REF=v2.6.6
OPENCODE_STABLE_HEAD=bd15a6c20e7fc1af357e209f5627f184e644c40c
OPENCODE_STABLE_TREE=2ecf21f6f88ff20ee383e342f582af77cd90c9a2
OPENCODE_DEV_HEAD=285ae0a4e7d11efa8591fed211fa4183957a5802 (observed, NOT pinned)
OPENCODE_DEV_TREE=1e736a218845be0a2055469d2a782be3919485fb
OPENCODE_ORIGIN_DEV_TIP=e3f917c46e1129a133e24b9556c04663b25a4590 (not fetched)
SUBJECT_HEAD=FINAL_HEAD (the commit that carries this ACT)
NO_RELEASE_NO_PUSH_NO_VSIX=true

## Tracked-leaf accounting

| Snapshot | Leaves | Dirs | PENDING | content-reviewed |
|---|---|---|---|---|
| clinemm | 22220 | 3228 | 0 | 11 |
| opencode-v2.6.6 | 17965 | 2356 | 0 | 0 |
| opencode-dev | 17789 | 2312 | 0 | 0 |

## Registration surfaces

22 coverage rows (11 CHP-01 domains x 2 repositories); 2 rows EXAMINED
(non-product), 20 rows PARTIAL with the deferred sub-surface named in the note.
No row is PENDING.

## Candidates

94 (78 OPENCODE_FIRST, 16 CLINEMM_FIRST) across 12 domains.
qualified vs unmapped: 0 qualified comparison claims; availability UNKNOWN on
both sides for all 94 (i.e. no absence claim, no equivalent/stronger claim).
Seed anchor reconciliation: 217 IDENTITY_UNCHANGED, 5 OBJECT_ID_CHANGED,
0 PATH_ABSENT_AT_PIN.

## Validation results (exact commands)

    bun factory/scripts/harness-parity/validate.ts
      -> {"result":"PASS","capabilities":94,"coverageRows":22,
          "snapshots":{"clinemm":22220,"opencode-v2.6.6":17965,"opencode-dev":17789},
          "failureCount":0,"failures":[]}   exit=0

    bun test factory/scripts/harness-parity/validate.test.ts
      -> 12 pass, 0 fail, 16 expect() calls   exit=0
      (1 GREEN baseline + 11 RED witnesses)

Determinism: `determinism.txt` records identical SHA-256 before and after a
full re-render.

## Excluded scopes and reason

- working tree / untracked files / installed distribution: NOT_READ (committed tree only)
- submodule contents (evals/cline-bench): NOT_ATTRIBUTED (typed gitlink recorded only)
- symlink targets: NOT_DEREFERENCED (typed blob leaf recorded only)
- .leamas/ Factory Work Ledger state (1326 leaves): OUT_OF_SCOPE FACTORY_WORK_LEDGER_STATE
- salesforce/ CRM metadata (13 leaves): OUT_OF_SCOPE NON_HARNESS_CRM_METADATA
- packages/desktop/vendor (136 leaves): VENDOR, not attributed as product semantics
- services/legacy (11 leaves): LEGACY
- hosted/closed services: not qualified (static inference only)

## Next ACT admission

CHP-02 — bidirectional semantic comparison.
