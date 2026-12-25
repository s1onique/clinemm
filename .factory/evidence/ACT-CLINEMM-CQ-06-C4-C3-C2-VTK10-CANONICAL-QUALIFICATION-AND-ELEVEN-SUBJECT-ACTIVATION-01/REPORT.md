# ACT-CLINEMM-CQ-06-C4-C3-C2-VTK10-CANONICAL-QUALIFICATION-AND-ELEVEN-SUBJECT-ACTIVATION-01

Terminal disposition: **D2 — CQ06_C4_C3_C2_VTK10_QUALIFICATION_OR_ACTIVATION_PARTIAL**

PRODUCTION_RUNTIME_DELTA=NONE
VTK10_INSTALLED_ARTIFACT=NOT_OBSERVED
FULL_VTK07_CROSS_KERNEL_COMPOSITION=NOT_CLAIMED
DOGFOOD_BUILD_AND_LIVE=OPERATOR_HANDOFF
HOSTED_ENFORCEMENT=OPERATOR_HANDOFF_PENDING_UNLESS_ACTUALLY_OBSERVED

## 0. Authorized checkout (operator override)

The ACT text names clinemm-fourth; the operator overrode the authorized write checkout to
**clinemm-review**. All work below is in clinemm-review.

- root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- origin: `git@github.com:s1onique/clinemm.git`, branch `main`
- entry HEAD/tree: `89d930eca99731158473b73b61c47c4782fd2c8c` / `c257d4d86e9fe3bf44d15b25e746c7f28d53670f`
- custody at entry: clean tracked/untracked tree (0 porcelain), no stash, single worktree, no
  operation markers (MERGE/REBASE/CHERRY_PICK/BISECT absent)
- accepted index at entry: 11 rows, SHA256
  `d1581e7b63d4697a200fa91e389c600f0b6e47585ad9789ff9680d1f366cbc44`; all 11 receipt digests
  matched actual bytes

clinemm-review HEAD is **35 commits ahead** of clinemm-fourth's `d07a1ab5e...` (an ancestor).
The intervening commits (AA-05-29-C1, SDT-03-C1, OPD-01-C9) changed inputs of two unrelated
supported subjects — the decisive deviation recorded in §2.

## 1. W0 — authentic provenance custody

Four indexed qualifying commit/tree pairs were absent in clinemm-review and were transferred
from the sibling `clinemm` checkout by the bounded local `recover_exact` procedure (no origin
fetch; source tree untouched; `GIT_NO_REPLACE_OBJECTS=1`):

| subject | commit | tree | local ref |
| --- | --- | --- | --- |
| ESPC-02 | `fc57a85f61df3d42b9bda6775b36f0f6a1ba1427` | `d267d628acf69829dd6f21862d95fbbe4bbeb91f` | `refs/cq-provenance/espc02/fc57a85f...` |
| VTK-07 | `fc3da2742fda56b9dbd260bfb839b1d09bcdeeeb` | `c68a3b029eb3eb71ba2b09b3d84e9c063bbb0241` | `refs/cq-provenance/vtk07/fc3da274...` |
| SDT-02 successor | `b9e0351f24b5369034c5e74751f4908a6d1b99d1` | `6546070341622387cb7ffc8a931514178c59d240` | `refs/cq-provenance/sdt02/b9e0351f...` |
| VTK-10 baseline | `430d17a9f309f5c182c79d3e216421954d0045d6` | `66e1bc1deeb627735255aa14deecccba0d896c64` | `refs/cq-provenance/vtk10/430d17a9...` |

- ESPC-02 was already present; retained with an exact ref, no fetch.
- HEAD and accepted-index SHA were verified unchanged before/after every transfer.
- The historical standalone SDT-02 test object `5779dddc94ccf2922e70e5481509572543a26bf3`
  (tree `107dd17517f610ad8bc94f67693fdbeea55494b7`) **already resolves** in clinemm-review;
  no transfer was needed and no new acceptance/index row was created.
- Transfer log: `provenance-transfer.log`.

## 2. W0b — baseline at the actual recovered HEAD (DECISIVE DEVIATION)

Actual strict-eleven at entry HEAD: **8 CURRENT / 3 STALE**.

| subject | status | reason |
| --- | --- | --- |
| vtk-kernel.renewal-budget | CURRENT | — |
| espc02.epistemic-progress-authority | CURRENT | — |
| sdt05.exact-content-search | **STALE** | INPUT_CHANGED (intervening drift) |
| sdt02.revision-safe-formatter | **STALE** | INPUT_CHANGED (intervening drift) |
| vtk-kernel.renewal-classification | CURRENT | — |
| vtk-kernel.renewal-decision | CURRENT | — |
| vtk-kernel.editor-auto-approval | CURRENT | — |
| vtk-kernel.local-receipt-gate | CURRENT | — |
| vtk-kernel.local-observed-subject | CURRENT | — |
| vtk-kernel.multi-target-aggregation | CURRENT | — |
| vtk10.elm-obligation-eligibility | **STALE** | INPUT_CHANGED (legitimate: Codec/Domain/Transition.elm, coordinator/elm-bridge/kernel-integrity/kernel-path.ts) |

The ACT predicted 9/9 mandatory CURRENT (10/11) with VTK-10 the only stale member. That
prediction holds for clinemm-fourth's `d07a1ab5e`, not for the operator-authorized checkout.
sdt05 and sdt02 are STALE because 35 intervening commits changed
`apps/vscode/src/sdk/workspace-read-composition.ts`, `...-decision.ts`,
`repository-inspection-tool.ts`, `vscode-runtime-builder.ts`, `vitest.config.ts`,
`task-work-ledger/session-host.ts`, `vscode-run-commands-tool.ts`.

Per ACT W0b, new post-integration drift affecting another subject is **disclosed and bounded**,
and unrelated subjects are **NOT renewed** inside this ACT. W3 (eleven-subject activation)
requires all eleven CURRENT and is therefore **blocked** — see §6.

## 3. W1 — new ACT evidence destination

`tools/formal-verification/status/selective-requalify.ts`:
- added `SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT =
  ".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C2-VTK10-CANONICAL-QUALIFICATION-AND-ELEVEN-SUBJECT-ACTIVATION-01"`
- appended it to `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`; every previous root and the
  source-bound read authority are preserved; admission remains exact-root (no prefix/wildcard).

`tools/formal-verification/status/selective-requalify.vtk10.admission.test.ts`: added
`CQ06-C4-C3-C2-D1` exact-destination test (admitted own root + `vtk10/` subdir; prefix sibling
refused; unlisted root refused; traversal/escape refused; repo root invalid; a previous act's
sealed VTK-10 root still resolves only against its own exact root).

Commit: `48a547b6f133cb743ae644c452cb03d8244bdcce` (tree `a12497e6f1231b81521d085802dfc7602a50c100`).

## 4. W2 — genuine VTK-10 canonical compiled-artifact qualification

Environment (effective, observed from the executing context):

- preflight: `ok=true`, `selectedEnvironment=single-host-effective-toolchain`, `reasons=[]`
  (run under the pinned offline nix shell; `XDG_CACHE_HOME` invocation-owned)
- vendored Elm compiler: `0.19.2`, SHA256
  `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b` (matches committed sidecar)
- Dafny `4.11.0`; Z3 `4.16.0` (pinned Dafny wrapper store path)
- Node `v22.22.3` (pinned shell); `/opt/homebrew/bin/node` `v26.0.0` (source-bound tool path)
- Bun `1.4.4`
- flake.lock SHA256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`
- nixpkgs rev `8c91a71d13451abc40eb9dae8910f972f979852f`

One blocked attempt preceded the genuine run: a quoting bug in the launch wrapper expanded
`$PATH` in the outer shell and dropped the nix store node, so the route returned
`BLOCKED / CANONICAL_NODE_UNAVAILABLE` with **invocations 0** and no writes. Corrected and
re-run; the blocked attempt is not a qualification.

Genuine run (one scoped invocation, committed HEAD `48a547b6f...`):

```
bun tools/formal-verification/status/selective-requalify.ts \
  --ref 48a547b6f133cb743ae644c452cb03d8244bdcce --execute \
  --select vtk10.elm-obligation-eligibility --limit 1 \
  --receipt-dir .factory/evidence/<ACT>/vtk10
```

Result: stage `CANDIDATE_PREPARED`, exit 0, invocations 1.

| item | value |
| --- | --- |
| acceptance id | `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-06bbd97f9596` |
| supersedes | `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e` |
| receipt | `vtk10/vtk10.elm-obligation-eligibility.06bbd97f9596.qualify-receipt.json` |
| receipt SHA256 | `2fc50d0c8553344845b42686b28788bd5365654225871fefc4c1ac7a0a783994` |
| inputFingerprint | `0c424fadb6366615e8dc063e413acaef8ff5673c26b2eca53f93fd6e9fff4421` |
| qualifying commit/tree | `48a547b6f133cb743ae644c452cb03d8244bdcce` / `a12497e6f1231b81521d085802dfc7602a50c100` |
| artifact | `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` |
| artifact SHA256 | `79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf` |
| artifact size | `256124` bytes |
| buildInputDigest | `sha256:04bf014f598370af95afd4125be1a84c6fbb03a4cccdcc113bda7667a8401b5f` |
| two independent builds | both exit 0, byte-equal, metadata-equal (`build-1`/`build-2`) |
| raw phases (12) | adapter, theorems-model, theorems-spec, theorems-census, l1-census, l2-witness, l3-consumer, adverse, source-binding, build-1.metadata, build-2.metadata, loader-correspondence |

Commit: `c0a9f7df36550cef9822734bdac6a41180a11462` (tree `78c390fc3a568e36fd3892310b856b5cdfeb7c08`)
— generated successor receipt + 12 raw artifacts + incumbent prepared index, 11→11, only the
VTK-10 row superseded; the other ten rows and their receipt bytes are conserved.

Post-commit evaluation: VTK-10 is **CURRENT via `ACCEPTED_INDEX_ENTRY`**, binding
`COMPLETE_WHOLE_FILE`, reasons `[]`.

## 5. Index conservation

- entry: 11 rows, SHA256 `d1581e7b63d4697a200fa91e389c600f0b6e47585ad9789ff9680d1f366cbc44`
- after W2: 11 rows, SHA256 `be852d6281b5967c009ef3cf458837d37e4a6bb55cad72ec85aa6a3c959d50c8`,
  all 11 receipt digests match actual bytes.
- ESPC-02, VTK-07, SDT-02 receipts reused unchanged; no unrelated subject was renewed.

## 6. W3 — BLOCKED (not delivered)

Eleven-subject mandatory activation requires **all eleven CURRENT** and a strict-eleven exit 0.
Actual strict eleven after W2: **9 CURRENT / 2 STALE** (`sdt05`, `sdt02`), exit 1.
The old no-selector CI check also exits 1 (`cq06-nine-subject-mandatory-cohort-v1`, denominator
9, `guard.ok=true`, `proofInvocations=0`, `publicationCount=0`, `committedAcceptance=false`).

Because the ACT forbids renewing unrelated subjects inside this ACT, no policy edit was made:
`ci-qualification.ts` still carries the frozen nine-member cohort. No second roster, no
auto-enrollment, no workflow/required-check change.

Reopen condition: authorize renewal of `sdt05.exact-content-search` and
`sdt02.revision-safe-formatter` (or run this ACT on clinemm-fourth at `d07a1ab5e`), then
re-run W3 activation and the strict-eleven / no-selector gates.

## 7. W4 — focused controls, census, gates

Focused suites on committed HEAD:

| suite | result |
| --- | --- |
| proof-coverage | 19 pass / 0 fail |
| freshness-status | 45 pass / 0 fail |
| selective-requalify | 20 pass / 0 fail |
| selective-requalify.vtk10.admission | 10 pass / 0 fail |
| canonical-c5-snapshot-identity | 1 pass / 0 fail |
| canonical-c6-candidate-rebinding | 3 pass / 0 fail |
| external-dependency-commitment | 5 pass / 0 fail |
| ci-qualification | 28 pass / **9 fail** (state-dependent: expect 9/9 CURRENT; §2 drift) |
| canonical-v2-acceptance | 9 pass / **1 fail** (pre-existing `C3-01` fixture) |
| selective-requalify.sdt02 | 9 pass / **2 fail** (`SDT02-W1-03`, `SDT02-W1-04`; §2 drift) |

All failures are **baseline state-dependent**, not ACT-introduced: they expect a full
all-CURRENT state that clinemm-review does not have at entry. Preserving them (no expectation
weakening, no skips) is the honest record.

Census (incumbent `evaluateProofCoverage` / `deriveRouteAuthority`): before and after are
identical — **11 supported / 14 refused**, 434 classifications, 400 gaps
(`PROOF_ROUTE_MISSING` 193, `CQ_ENROLLMENT_MISSING` 193, `ROUTE_UNSUPPORTED` 14),
`fullCensusOk=false`. See `census/proof-coverage-census.json`.

Host gates on the committed subject:
- `bun run verify:repository-hygiene` → exit 0 (`gates/repository-hygiene.log`)
- `cd apps/vscode && bun run check-types` → exit 0 (`gates/extension-typecheck.log`)

## 8. Honest limitations

- `canonical-v2-acceptance` `C3-01` is a pre-existing failing fixture in this checkout
  (documented as such by the predecessor); it was not weakened or "repaired".
- `selective-requalify.sdt02` `W1-03`/`W1-04` fail because the SDT-02 closure roster is behind
  a newly added production file and because the accepted SDT-02 receipt is genuinely STALE in
  clinemm-review. Fixing either would be SDT-02 scope, explicitly out of scope here.
- VTK-10's disposable canonical proof build is **not** an installed artifact; no VSIX,
  installation, release or live dogfood was performed.
- Remote reachability of the locally recovered provenance objects and hosted required-check
  enforcement remain operator handoff.
