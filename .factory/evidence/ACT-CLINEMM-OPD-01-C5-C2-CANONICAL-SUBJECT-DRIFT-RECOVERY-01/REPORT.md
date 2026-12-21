# ACT-CLINEMM-OPD-01-C5-C2-CANONICAL-SUBJECT-DRIFT-RECOVERY-01

**Terminal disposition: D1 — OPD_CANONICAL_SUBJECT_DRIFT_RECOVERED.**
Qualification recovery ACT (not an OPD behaviour redesign, not a HAA-04 reopen).
All claims below are executed, observed evidence. Classification:
**SYNTHETIC_REAL / REAL_PRODUCTION_SEAM, NOT_LIVE.**

## 1. Custody

| Item | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| Remote | `origin git@github.com:s1onique/clinemm.git` |
| ENTRY_HEAD | `5d9818257ac093068bf0fe76ac9548dc874771cd` |
| ENTRY_TREE | `c6782744f70211f6682a9e505a707411115e30e9` |
| SUBJECT_HEAD (W1 fix) | `d46288a918686bf9b0e723ad894df1356d8c69fe` |
| SUBJECT_TREE | `94b6719ac759e2999adf21379d85c223099f7ca1` |
| W3 commit (CQ discovery) | `c1c7aad9cc9e138f8c4b098f163be63468f2496d` / tree `dc00b16ddac3c528cdb3f04c5472b4e7fb3d22ee` |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved untouched |

(Recon observed HEAD `4535f7b1b` / tree `c6782744f`; the actual ENTRY discovered at
admission was `5d9818257` (evidence-only successor with the SAME tree `c6782744f`).
Recon observations were advisory, not an ancestry floor.)

## 2. W0 — RED reproduced (not NOT_REPRODUCED)

`validateOpdSourceManifest` against the active C5-C1 manifest:

```
ok=false  checked=40
mismatched = ["production:agent-runtime"]
expected d8597bd9a74e1de9…  actual a489785e69b22515…
missing=extra=duplicateKeys=malformedHashes=missingFiles = []
KEYS=40
```

Causal candidate: `cf91c683d` (HAA-04-03-C4) added 12 lines (no deletions) to
`sdk/packages/agents/src/agent-runtime.ts` — `preparationRequestId: modelRequestId`
in the real `beforeModel` hook argument plus comments.

Seam analysis: the 33 SEAM witnesses and 27 CORP rows do NOT reference
`beforeModel` / `preparationRequestId` / sdk hooks (grep of
`opd01c3c5/3c7/3c8/3c9` tests returned nothing). The drifted authority is an
HAA-04 preparation-identity concern, not an OPD terminal/owner/admission
authority — so the correct bounded recovery is a verified hash refresh, which
W2 then confirmed on the real native executable route (NOT a hash-it-away PASS).

Toolchain readiness discovered: bun 1.4.4 (`~/.bun/bin`), dafny 4.11.0 (pinned),
compiled dist present for `@cline/shared|llms|agents|core`, routes
`apps/vscode/vitest.config.opd01c3c9.ts` + `opd01c3c8.ts`, and
`factory/scripts/sdk-artifact-freshness.ts`.

## 3. W1 — bounded binding repair

New versioned successor manifest
`tools/formal-verification/verification/opd01c5c2.correspondence.manifest.json`
(exact 40-key roster conserved; the C5-C1 manifest preserved byte-exact).
Validated: `ok=true checked=40` zero missing/extra/duplicate/malformed/mismatched.

Only FOUR subject digests changed (every other digest byte-identical):
- `production:agent-runtime` `d8597bd9…` → `a489785e69b22515f19d75510ae5aa01e13abdf602bfa1a8ee7b4e8361905942` (HAA-04-03-C4 drift)
- `gate:kernels` `a063a4b4…` → `a7266dd5a297d777bdff5a99b13a1f72889b105e7f18387c9d4280abab2b1a82` (registry switched to successor)
- `gate:vtk-qualify` `45b54e86…` → `55bec1de68ab6875ef3bcee55c0bb81302e0348f6de8f207e379f4c069a0c20c` (native/child canonical-manifest authority + A02 digest equality)
- `driver:c5` `dc11d18a…` → `0954bc2e2db9fc277dfab1c38d3c1ec16436a28c1b40a9ff3a1941f221cfe3dc` (DEFAULT_MANIFEST → successor)

Conserved byte-exact: both frozen Dafny models, oracle, roster, admission,
identity-sets, all 13 mutant `.dfy`, all route configs, production sources.

Canonical selection made unambiguous:
- `vtk-qualify.ts executeOpdExternalGate` passes `OPD_MANIFEST_PATH =
  join(ROOT, target.manifest)` EXPLICITLY to the child (the `run` env merge lets
  this override any inherited value), so an inherited override cannot diverge.
- `validateOpdGateReceipt` additionally requires the child receipt's
  `A02_MANIFEST_SHA256 == sha256(canonical manifest)` AND
  `A02_CHECKED == validateOpdSourceManifest(canonical).checked`, on top of the
  existing exact CORP/SEAM identity-set + marker checks.
- `OPD_MANIFEST_PATH` remains honored for the ISOLATED negative-control test only.

Controls GREEN in `tools/formal-verification/gate/opd01c5-gate-integration.test.ts`
(32 pass / 0 fail): preserved exact witness-set, real A02 tamper rejection,
foreign-subject AFV rejection, AFV no-launch, unrelated-kernel scope exclusion,
PLUS new C5-C2 controls — different digest rejected; otherwise-valid ALTERNATE
manifest digest rejected; different `A02_CHECKED` rejected; absent rejected.

## 4. W2 — native executable qualification (EXACT SUBJECT, EXIT=0)

```
bun tools/formal-verification/gate/vtk-qualify.ts \
  --target opd01-canonical-adversarial-gate --adversarial
```

`OPD_QUALIFICATION_VERDICT=PASS`, `EXIT=0`, on SUBJECT_HEAD `d46288a9…` / tree
`94b6719a…` (clean tracked subject). Receipt: `logs/opd-native-receipt-final.txt`.

- Formal models: C3-C3 `f0cda86b…` **70 verified** audit clean; C8 `f3eee91e…`
  **32 verified** audit clean.
- Adversarial: **13/13** semantic mutants rejected on intended postconditions.
- A02: **40** source subjects admitted, zero mismatches.
- **Digest equality**: native A02 manifest SHA
  `3c1e9687f051433e2298a496ceb166c378a0b7c5d26b2a6452b421899e10a199` == child
  `A02_MANIFEST_SHA256`; native `A02_CHECKED=40` == child `A02_CHECKED=40`.
- AFV: `FRESH_AFTER_REBUILD`, subject head/tree == committed subject; route config
  digest `5f759c54…` (opd01c3c9); resolved artifacts `@cline/shared 4d42c324…`,
  `@cline/llms c5251ee2…`, `@cline/agents 6df0fb12…`, `@cline/core 18f93025…`.
- Child correspondence EXIT=0, receipt SHA `f62004ed…`; CORP **27/27** PASS (exact
  `CORP_ROW_IDS`); SEAM **33/33** matched (exact `SEAM_WITNESS_IDS` set);
  `SEAM_VITEST_EXIT=0`.
- Preserved artifacts: `w2-run/opd-afv-receipt.json`,
  `w2-run/correspondence/opd-correspondence-receipt.txt` + process log.

First-path note: an initial run failed `SEAM_VITEST_EXIT=-1` because the driver
spawns `node` via `spawnSync` and `node` was absent from my shell PATH (node exists
in the nix store; `flake.nix` pins `pkgs.nodejs_22`; `qualify.sh` requires `node` on
PATH). PATH blocker, NOT a semantic failure; re-running with nix nodejs-22.22.3 on
PATH passed every layer. Partial failed attempt preserved at
`logs/opd-native-run.log` / `logs/opd-native-receipt.txt`.

Full unscoped VTK gate was NOT executed (targeted OPD only); no "all VTK passed"
claim. Default-selection that OPD appears once + scoped exclusion are proved by
`opdScopeSelection` in the integration control.

## 5. W3 — canonical freshness visibility (bounded, report-only)

`tools/formal-verification/status/registrations.ts` now derives
`OPD_TARGET_SUBJECT_ID = vtk-target.opd01-canonical-adversarial-gate` ONCE from
`OPD_TARGET`, as `GATE_TARGET` with `binding: {kind:"none"}`, historical
`NOT_QUALIFIED`, requalification entry
`tools/formal-verification/qualify.sh --target opd01-canonical-adversarial-gate`,
readiness prerequisites = `qualify.sh`, successor manifest and both models.

- **Visible but explicitly UNBOUND / never CURRENT**: the incumbent
  `GateTargetBinding` is single-model and cannot misrepresent OPD's two-model
  receipt, so the typed TWO-model OPD receipt binding is **DEFERRED to a successor
  CQ ACT**. This does NOT invalidate the successful native OPD qualification.
- No CI mandatory / unattended enrollment policy change (OPD not auto-enrolled).
- `freshness-status.test.ts`: IT4 updated (documented) to 22 subjects,
  NOT_QUALIFIED 2, census `added=[OPD]`, `removed=[]` (the 21-subject CQ-01 census
  is historical frozen evidence, NOT edited). Two new controls: OPD appears once
  and is never CURRENT; absent/stale/incomplete never CURRENT.
  Remaining 2 failures (C05, IT3) are PRE-EXISTING: caused by Elm sources
  (`Codec/Domain/Main/Transition.elm`) changed vs the legacy VTK-10 manifest,
  unrelated to this ACT (ENTRY→final diff touches no Elm file).

## 6. Gates

- `bun factory/scripts/check-repository-hygiene.ts`: **PASS** EXIT=0
  (`logs/repository-hygiene.log`).
- `apps/vscode bunx tsc --noEmit`: **PASS** EXIT=0 zero errors
  (`logs/extension-typecheck.log`).
- OPD gate integration test: **32 pass / 0 fail**.
- OPD native targeted gate: **PASS** EXIT=0.

## 7. Prohibitions honoured

No automatic manifest regeneration; no expected digest derived from the bytes
being admitted (digests are independently recomputed source hashes of the
verified subject); no ignored A02 failure; no baseline exemption for canonical
OPD; no fake AFV receipt; no stale compiled dist; no CI enrollment/runner change;
no VSIX install/deploy; no HAA-04 revert; unrelated worktree state preserved.

