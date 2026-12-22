# ACT-CLINEMM-OPD-01-C5-C4-AA05-09-SUBJECT-DRIFT-RECOVERY-01

**Terminal disposition: D2 — OPD_C5_C4_PARTIAL_QUALIFICATION.**
The AA-05-09 `SdkController` source drift is RECOVERED with exact semantic
conservation evidence and a fresh identity-bound successor qualification: the
real validator now admits the exact committed subject (40/40), the native OPD
qualification PASSES on the committed subject, and both mandatory host gates
PASS. The packaging-equivalent **unscoped** adversarial qualification (W3) was
**NOT executed** in this environment: the operator instructed the agent to stop
rather than run the ~18-minute unscoped gate here. It is therefore
**NOT CONCLUDED — not a PASS**.

Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM, NOT_LIVE.
ARTIFACT_IDENTITY=NOT_PRODUCED. LIVE_QUALIFICATION=NOT_PERFORMED.

---

## Mandatory terminal report

```
ACT_ID=ACT-CLINEMM-OPD-01-C5-C4-AA05-09-SUBJECT-DRIFT-RECOVERY-01
TERMINAL_DISPOSITION=D2 OPD_C5_C4_PARTIAL_QUALIFICATION
ENTRY_HEAD/TREE=f4cb5f80df923b38f6fa9b4b9658bb093d44c033 / 7f9efa97cf0196463a991425c2c10f51c6b98e88 (branch main; tracked/staged clean; no active git op; protected stashes daf01-wip + DURABLE-JOB-OBSERVATION-01-CORRECTION-02 preserved)
OPERATOR_INCIDENT_AND_PREDECESSOR_CUSTODY=incident: FAIL OPD_A02_SOURCE_ADMISSION subject 'production:SdkController' expected efff5b66f14deb30… actual d1ee6d61c286aa0b…; C5-C3 SHA256SUMS verified 13/13 OK; AA-05-09 SHA256SUMS verified 12/12 OK; C5-C1/C5-C2/C5-C3 manifests preserved byte-exact. logs/predecessor-custody.log, logs/aa0509-custody.log
REAL_VALIDATOR_RED_AND_COMPLETE_MISMATCH_INVENTORY=validateOpdSourceManifest(opd01c5c3.manifest sha256 5fa71063…, unmodified source) => ok=false checked=40 mismatched=[production:SdkController] expected efff5b66f14deb30… actual d1ee6d61c286aa0b…; missing/extra/duplicateKeys/malformedHashes/missingFiles all empty; validator_exit=3; gate-integration RED 7 fail / 38 pass. logs/w0-red-validator.txt, logs/w0-gate-integration-red.log
CAUSAL_COMMIT_OLD_NEW_SOURCE_IDENTITY_DISCRIMINATOR=330bedb9f9c9e987963a3fbf2934bf332723ec0c (AA-05-09) apps/vscode/src/sdk/SdkController.ts +49 / -0 lines (import + ephemeral TaskResourceScopeReviewStore field + reviewTaskResourceScope() operator RPC); old bytes sha256 efff5b66f14deb302f4535f4a20d80e0df381aa113130ecaa9e7624a7b9c2d81 (C5-C3 accepts), new/HEAD bytes sha256 d1ee6d61c286aa0b81618680c0de9154a9ca5511a043f9219ac7b66287438c7d (C5-C3 rejects). Pure insertion: no existing line changed; the new symbols are referenced only by the AA-05-09 review module/correspondence tooling, never by the OPD driver, roster, identity-sets, oracle, models or OPD tests.
OPD_SEMANTIC_NON_INTERFERENCE_WITNESSES=PASS. New real-seam witness apps/vscode/src/sdk/__tests__/opd01c5c4.aa0509-non-interference.test.ts (route apps/vscode/vitest.config.opd01c5c4.ts) drives the REAL SdkController: N1 accepted review never admits execution/access and leaves published OPD state identical; N2 non-interference pair with the REAL AgentRuntime stagnation stop — control vs review-interleaved publish deep-equal on phase/writer/label/cause/detail/writerId, occurrence==producer runId; N3 with accepted review, stale owner review INVALIDATED, stale A terminal no-op (seq unchanged), foreign session event no-op, unknown interruption -> unavailable; N4 cancelTask() still commits operator_interruption. 4/4 pass. logs/w1-noninterference-witness-green.log
PRODUCTION_DELTA_OR_NONE=NONE (AA-05-09 production bytes are bound, not edited; C5-C4 changes are manifest + gate/driver bindings + tests/config only)
DAFNY_PROOF_AUDIT_MUTANTS_AND_EXECUTED_CORRESPONDENCE=PASS [OPD_FORMAL] c3c3 verified=70 audit clean sha=f0cda86b21523500…; c8 verified=32 audit clean sha=f3eee91e0e6e3257…; PASS [OPD_MUTATIONS] 13/13 semantic mutants rejected; PASS [OPD_EXTERNAL_GATE] correspondence executed fresh exit=0 receipt=6aa10eff30f8a416. logs/w2-native-qualify.log
SUCCESSOR_SUBJECT_BINDINGS_AND_CHANGED_DIGEST_LEDGER=tools/formal-verification/verification/opd01c5c4.correspondence.manifest.json sha256 0848a1926e55fb5f823225bb662ca47fe78aabee8483eb620872b7766f78a1d7; 40 keys; 3 changed (production:SdkController d1ee6d61…, gate:kernels 331ebf52…, driver:c5 85cf647a…), 37 unchanged. CHANGED-DIGEST-LEDGER.md
```

## 1. Custody

| Item | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY_HEAD / TREE | `f4cb5f80df923b38f6fa9b4b9658bb093d44c033` / `7f9efa97cf0196463a991425c2c10f51c6b98e88` |
| QUALIFYING_HEAD / TREE | `68e1ab3148833b3e452aca55a1e2df531e804cfd` / `4890b20ee0e48b7e39d801a2ce7cf34defeb7b82` |
| Protected stashes | `daf01-wip`, `DURABLE-JOB-OBSERVATION-01-CORRECTION-02` — preserved untouched |
| Predecessor evidence | C5-C3 `SHA256SUMS` 13/13 OK; AA-05-09 `SHA256SUMS` 12/12 OK |

No reset, pull, merge, stash pop, push, packaging or install was performed.

## 2. W0 — RED reproduced on the real validator

- `validateOpdSourceManifest(opd01c5c3.manifest, current source)` =>
  `ok=false`, `checked=40`, `mismatched=["production:SdkController"]`
  `expected efff5b66f14deb30… actual d1ee6d61c286aa0b…`, all other lists empty.
  Exit 3 (`logs/w0-red-validator.txt`).
- Gate-integration route RED on the drifted subject: 7 fail / 38 pass
  (`logs/w0-gate-integration-red.log`).
- Causal commit `330bedb9f9c9e987963a3fbf2934bf332723ec0c` (AA-05-09):
  `SdkController.ts` `+49 / -0`. Old bytes `efff5b66…`; new bytes `d1ee6d61…`.

## 3. W1 — semantic conservation before subject re-admission (PASS)

New witness `apps/vscode/src/sdk/__tests__/opd01c5c4.aa0509-non-interference.test.ts`
(+ `apps/vscode/vitest.config.opd01c5c4.ts`, excluded from the base route):
4/4 pass (`logs/w1-noninterference-witness-green.log`). The AA-05-09 review
boundary is display-only; OPD observation/decision/publication is identical
with and without an accepted review; review consent confers no terminal
authority and no command authority.

Successor manifest `opd01c5c4.correspondence.manifest.json`
(sha256 `0848a192…`, 40 keys, 3 changed, 37 unchanged; see
`CHANGED-DIGEST-LEDGER.md`). `OPD_MANIFEST` in `gate/kernels.ts` and
`DEFAULT_MANIFEST` in `verification/opd01c5.formal-verify.ts` wired to the
successor. Gate-integration suite: 54 pass / 0 fail
(`logs/w1-gate-integration-green.log`).

## 4. W2 — native qualification on the committed subject (PASS)

```
XDG_CACHE_HOME=$PWD/.factory/tmp/c5c4-nix-cache \
nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh \
  --target opd01-canonical-adversarial-gate --adversarial
```

`W2_NATIVE_EXIT=0`, `OPD_QUALIFICATION_VERDICT=PASS` (`logs/w2-native-qualify.log`):
OPD_FORMAL c3c3 70 verified / audit clean, c8 32 verified / audit clean;
OPD_MUTATIONS 13/13; OPD_A02 40 subjects admitted (manifest `0848a1926e55fb5f…`);
OPD_AFV FRESH_AFTER_REBUILD subject `68e1ab314883…`;
OPD_EXTERNAL_GATE correspondence executed fresh exit=0 receipt `6aa10eff30f8a416`.

## 5. Gates on the committed subject

- `bun factory/scripts/check-repository-hygiene.ts`: PASS EXIT=0
  (`logs/repository-hygiene.log`).
- `apps/vscode bunx tsc --noEmit`: EXIT=0 (`logs/extension-typecheck.log`).
- AA-05-09 review store + operator RPC regression tests: 15/15 pass
  (`logs/w3-aa0509-regression.log`).

## 6. W3 — unscoped adversarial qualification (NOT EXECUTED → D2)

Per the operator's instruction the ~18-minute unscoped gate was **not run** in
this environment. A background launch issued just before that instruction was
terminated; its partial log (`logs/w3-unscoped-qualify.log`) shows base proof
qualification, RID and TOCA stages passing but contains **no
QUALIFICATION_VERDICT and no exit code**. It is NOT CONCLUDED, not a PASS.

## 7. Reopen condition

Reopen **W3 only** on the committed subject
`68e1ab3148833b3e452aca55a1e2df531e804cfd` / tree
`4890b20ee0e48b7e39d801a2ce7cf34defeb7b82`, on a host without the short
command deadline, and require overall `QUALIFICATION_VERDICT=PASS` /
`RESULT=PASS`, exit 0.

