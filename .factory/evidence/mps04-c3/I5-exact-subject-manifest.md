# MPS-04-C3 I5 — exact-subject manifest (partial: gates produced on this subject)

## Subject

| Fact | Value |
| --- | --- |
| repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| branch | `main` |
| origin | `git@github.com:s1onique/clinemm.git` |
| QUALIFYING HEAD | `800dcd8e03a4bd81948e030588e00a8054003d0f` |
| QUALIFYING TREE | `57ecee9e2c67ad8dad5ff4baecc4f918dc14f590` |
| toolchain | Dafny `4.11.0`, Bun `1.4.4`, Vitest `4.1.10` (no `node` binary on PATH in this host) |

## Artifact hashes (SHA-256)

```
898b9d45f669dbfb8e5d2bc14b3720ac5454102b23fe67ea9571f87cbf047c4f  tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy
ac550db785d8cbb922462d99fd2e3a1f6902c138363f787851ba7c53534aaa9b  tools/formal-verification/verification/mps04c3.correspondence-harness.dfy
bdb05c05c1b06ed939b96d6892f1d5e9eb1d9a8b9620c7f694b5043fd18b0e90  tools/formal-verification/verification/mps04c3.correspondence.ts
3d10a24cfbd1a158908fb361df970bf58ae9f5c59c1f5609ba3e6e073d877792  sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts
9ee4aba858458db95b20c0e02a5b32fb5d9fc595b460073a0fde9eba4f4c009b  apps/vscode/src/sdk/skill-exposure-report.ts
b54e6bc783854c81d59cde9e2814f32adcd646837ba0fa4da9ac7b8c3b23b832  apps/vscode/src/sdk/skill-exposure-coverage.ts
eade5a216346213c769a60009e9f9cc207082ae99e120456636d61a5e31dcbb5  apps/vscode/src/sdk/slash-command-expansion.ts
f6d5d73ca937f38dc1df5fb35b4bce94c39364e0b1c73f1c5e70f01b14b016a0  apps/vscode/src/sdk/sdk-session-event-coordinator.ts
6a8ffcee13fc1c16ec088053871b102579424c51b31b6a4dfb50b73850575e0d  apps/vscode/src/sdk/dogfood-feature-profile.ts
633828e3f3c268e85e4fc12cee8ac006ba5959bce95fecf9fb2106e0a04b086c  apps/vscode/src/sdk/dogfood-feature-activation.ts
5965b162ed87a7780197552c509f7dea948d8d4c32541ed93df0a5b5be06e3bf  .factory/evidence/mps04-c3/I5-mutant-campaign.md
9d3bcd4e6920525c16a96e924cfd80c4edae626c8e438a4a208dc9dbc0de97b7  .factory/evidence/mps04-c3/I5-executable-correspondence.md
47240843d01b9ccf5c5182e690bd0ab91dd6fbfb9fffc2150dd0670afb7e075c  .factory/evidence/mps04-c3/I5-e10-paired-differential.md
c06e42b8331d7b3d918357c8a54f733d3cb6070b5e23bdd7a364ddcac5f35ae9  apps/vscode/src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts
ce2726ae49fbd47407fea547dd818927664638fd08314023e6e8618590b75898  apps/vscode/src/sdk/__tests__/mps04c3-i3c-connected-publication.test.ts
d87873d5294d2c77c688c285a233984eee7f77ee26d80357bd0279912fe8374f  apps/vscode/src/sdk/mps04c3-i4c-coverage-authority.test.ts
f2b76a22533bb8eb45e77494309d222c2c9c7c9f09ccfeca549ff3826a1c2ab1  apps/vscode/src/sdk/mps04c3-i4b-slash-routes.test.ts
f525bbb5f4c42e3cbe43fb87373510e5501878ff151f10b01853ee4582d71e49  sdk/packages/core/src/extensions/config/__tests__/mps04c3-i1-composed-observer.test.ts
d7b0786b0df56a6b76a6553edec9f0219de6c89f668d9dcb0df653be8b71ba84  sdk/packages/core/src/extensions/config/__tests__/mps04c3-i2-submission-witness.test.ts
4c1a6daa84a6743fd13f11f7ea7cbeebccfd8de2f027353f7430fc1c3474d6bc  sdk/packages/core/src/extensions/tools/__tests__/mps04c3-i4b-catalogue-not-exposure.test.ts
660fd1b21c1cfff91a6d5fa5d9cb8ce68a4c58fb3132041fbf964cccc49caec9  sdk/packages/core/src/extensions/tools/__tests__/mps04c3-i4j-hub-route-observation.test.ts
```


## Gate receipts PRODUCED on this subject

| Gate | Result | Receipt |
| --- | --- | --- |
| Dafny verify (`mps04.skill-exposure-accounting.dfy`) | exit 0 — `41 verified, 0 errors` | `cmd_my6zpt4au3e3pfml` |
| Dafny audit (same model) | exit 0 — `0 findings` | `cmd_my6zpt4au3e3pfml` |
| M01–M08 (+M03b), isolated mutants under `/tmp/mps04c3-mutants/` | every mutant exit 4, postcondition failure at its intended obligation | `cmd_my6zpt4au3e3pfml` |
| Oracle translation (`dafny translate js --include-runtime …mps04c3.correspondence-harness.dfy`) | exit 0 — `7 verified, 0 errors` | `cmd_my6zl334v8kkltto` |
| Oracle execution (`bun <disposable>/mps04oracle.js`) | exit 0 — 19 canonical rows | `cmd_my6zmp7cllkcdfqp` |
| Comparator (`bun …mps04c3.correspondence.ts <oracle>.js`) | exit 0 — `compared=19 mismatches=0`, 7 negative controls rejected, `CORRESPONDENCE OK` | `cmd_my6zqlrogbpybbtf` |
| E10 paired differential | 4/4 pass | `cmd_my6zp3p8ga5wl2mc` |
| Extension typecheck (`tsc -p apps/vscode/tsconfig.json --noEmit`) | exit 0 | `cmd_my6zr493j3g7mb0r` |
| apps/vscode C3 witnesses (i3c, i4b slash, i4c coverage, i4f failed-receiving, i5 e10) | 20/20 pass | `cmd_my6zrxwbeoghd0g9` |
| SDK C3 witnesses (i1, i2, i4b catalogue, i4j hub) | 12/12 pass | `cmd_my6zs6bxn370hqrd` |
| Dogfood feature conservation | OK — 10 runtime switches inventoried | `cmd_my6zs6bxbodluctu` |

The disposable oracle directory (`tools/formal-verification/.tmp-oracle-mps04c3/`)
was removed after the comparator run; it is regenerable by the translation
command and is deliberately not committed.

## Gates NOT produced on this subject (honest residual — blocks attestation)

1. **E01–E12 as a complete, individually mapped collection on this exact
   subject.** Individual obligations have witnesses (E01 catalogue-not-exposure,
   E02/I2 submission, E04/I4b slash routes, E05/I2 negative paths, E06/E08 via
   correspondence C06/C07/C14–C17, E07/E10 via the E10 differential and
   C18/C19), but no single collection maps every E-ID to a receipt on this HEAD.
2. **Incumbent MPS01/02/C1/C2/03 policy/catalogue/hub regression suites** were
   not re-run on this subject.
3. **Repository hygiene script** and `git diff --check` were not run on this
   subject.
4. **Hub-route attachment** is still absent (tracked by
   `mps04c3-i4c-complete-window`): the hub proxy's `createExtension` accepts no
   observer, so a production window can never be `complete` on that route and
   the published section remains the honest `unavailable` state.
5. **Host receiver render/copy capture** (ChatRow / CompletionOutputRow) was not
   re-executed on this subject.

D1 is therefore NOT claimed. ACT disposition remains
**D2 — MPS04_C3_BOUNDED_IMPLEMENTATION_OR_QUALIFICATION_RESIDUAL**.
Reopen condition: attach the hub route, run the E01–E12 collection plus the
incumbent regression suites, hygiene and `git diff --check` on one exact
subject, and re-run every receipt above on that same subject.
