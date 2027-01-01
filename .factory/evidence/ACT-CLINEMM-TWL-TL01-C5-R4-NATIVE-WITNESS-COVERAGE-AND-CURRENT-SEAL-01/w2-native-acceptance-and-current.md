# C5-R4 W2 — one qualifying campaign, native acceptance, observed CURRENT

ACT: ACT-CLINEMM-TWL-TL01-C5-R4-NATIVE-WITNESS-COVERAGE-AND-CURRENT-SEAL-01
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE · PUSH=NONE

## 1. Campaign chain (every attempt retained)

| Attempt | Subject | Out-dir | Result |
| --- | --- | --- | --- |
| 1 | `d83e3f9b…` | `…/c5r4-fresh-1` | `COMPOSED_INCOMPLETE` — `E_ROSTER_EXIT:1`, `RUNNER_RECEIPT_STALE`, `RUNNER_TOTAL_DRIFT:subkeys=106:receipt=131` |
| 2 | `248464266…` | `…/c5r4-fresh-2` | `COMPOSED_PASS`, zero reasons, exit 0 |
| 3 | `087a8fb0…` | `…/invocation-087a8fb02ac9` | campaign `COMPOSED_PASS` but native acceptance **REFUSED** (`TWL_TL01_ARTIFACT_MISSING` on `admission-rows.txt`) |
| 4 | `b37ced43…` | `…/invocation-b37ced43bf3b` | **ACCEPTED**, `published: true`, `acceptanceStage: INDEX_PUBLISHED` |

Attempt 1 was a genuine consequence of the corrected 21/131 corpus: the E01–E18 subkey roster
still bound the predecessor outcome roster. `twl-tl01.e-subkeys.json` was rebound to the
corrected deterministic outcome hash
`9db17fc252ec9bb37d14fdf3e5eed6c13b733e7e6e853da795d68d6037d5b272` (21 files / 131 tests /
131 passed). The hash function was verified to reproduce the predecessor bound value
`12194717…b133` exactly on the old 106-test roster.

Attempt 3 exposed a second genuine defect in the campaign adapter: the `ORACLE_CORRESPONDENCE`
ordered artifact roster listed only 6 of the 7 names required by `TWL_TL01_PHASE_ARTIFACT_FILES`
while the adapter genuinely wrote `admission-rows.txt`. The name was added to that ordered roster
(no artifact content, semantics or expected-roster constant changed).

## 2. Canonical acceptance writer and the bounded TL01 admission

The canonical native writer is:

```
bun tools/formal-verification/status/selective-requalify.ts --execute \
  --select twl-tl01.terminal-liveness-and-qualification-admission \
  --receipt-dir .factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01
```

A first `--execute` invocation was REFUSED with `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`
(exit 3): the TL01 composed subject had no first-candidate admission arm. The exact diagnostics
were **measured** through the status authority (UNKNOWN with
`TWL_TL01_BINDING_ACCEPTANCE_NOT_INDEXED`, `TWL_TL01_SOURCE_ROSTER_ENTRY_MISSING` ×3,
`TWL_TL01_ARTIFACT_MISSING`, `TWL_TL01_CORPUS_ROSTER_UNRESOLVABLE`,
`KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE`, `INPUT_CHANGED`,
`LEGACY_UNRECORDED_REQUIRED_INPUTS`), and a **bounded, scope-local** TL01 first-candidate
admission was added to `diagnosisUnderstood`, mirroring the incumbent TDI01/IEBC01 pattern
(`TWL_TL01_COMPOSED_FRESH_CANDIDATE_ADMISSION` / `_CODES`). It applies only to that one subject
and its declared scope, and only while genuinely unindexed
(`admitsFirstComposedCandidate` still requires the bare single-reason REFUSED shape).

Consumer controls (`status/twl-tl01.corpus-coverage.test.ts`, 14 pass / 0 fail) prove:
the TL01 subject is admitted as `RUN_CANDIDATE` while unindexed; it is NOT admitted when not
explicitly selected; and it is NOT admitted when an unmeasured diagnostic code appears
(scope-local set is closed).

## 3. Accepted receipt and published index row

- acceptanceId `ACC-CQ03-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-8a63740ba001`
- receiptPath `.factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/invocation-b37ced43bf3b/campaign-receipt.json`
- receiptSha256 `66d2a0125ebd7951f98d8a9de5c7fd46aa3f4534ee825e87a5210fa0f9bc9083`
- inputFingerprint `b430e65c6e6a45a14b5b424c010e0267ee4e7d380446f3c59f688787739c4040`
- qualifiedSubjectCommit `b37ced43bf3bf0ec75085c4db889f041f204e349`,
  qualifiedSubjectTree `f87fe52d7df49bee7621a3bca8a5e19ff18edf71`
- acceptedByAct `ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION`
- requiredScopes `MODEL_VERIFY_AUDIT, MUTATION_CAMPAIGN, ORACLE_CORRESPONDENCE, CONNECTED_TESTS, FINAL_COMPOSED_QUALIFICATION`

Accepted receipt content: `COMPOSED_PASS`, zero reasons; all four phases PASS;
`ORACLE_CORRESPONDENCE` carries all 7 artifacts (including `admission-rows.txt`);
`CONNECTED_TESTS` carries `corpus.json` (21 files / 131 passed) and `e-roster.json`.

## 4. Strict CURRENT with genuine host observation

```
bun tools/formal-verification/status/freshness-status.ts --strict \
  --require twl-tl01.terminal-liveness-and-qualification-admission --observe-host
```

executed inside the pinned `nix develop path:./tools/formal-verification` shell
(`XDG_CACHE_HOME=/tmp/c5r4-nix-cache`, `TMPDIR=/tmp/c5r4-tmp`, `PATH=$HOME/.bun/bin:$PATH`):

- `EXIT=0`
- `evaluatedCommit e4be92102e1c1223a9b3fe1b57d59a7d99d35fe2`,
  `evaluatedTree 5d595ca968a2fe692cdfeecd3a380bc77f03fdf4`
- applicability **CURRENT**, scope `TWL_TL01_COMPOSED_SOURCE_QUALIFICATION`, reasons `[]`
- sourceFreshness **MATCHED / COMPLETE_WHOLE_FILE**, 28 recorded inputs
- selection source `ACCEPTED_INDEX_ENTRY`
- observer `{ dafny: 4.11.0, node: v22.22.3, bun: 1.4.4, probeErrors: [] }`

The default suppressed-observer invocation is NOT used as evidence; the observer was executed.
