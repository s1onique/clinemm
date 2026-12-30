# ALM-02-C1 W4 — formal verification / mutants / correspondence (STATUS: v2 applicability-encoded C1 model verified+audited; mutants v2 done; compiled correspondence local PASS on pre-commit bytes; final committed-subject rerun pending in W5)

## Predecessor anchor binding (discovered paths, verified digests)

| Anchor | Path | Declared sha256 | Observed |
| --- | --- | --- | --- |
| model | `tools/formal-verification/verification/alm02.global-learn-lifecycle.dfy` | `789d8ec1…4156` | MATCH |
| model harness | `tools/formal-verification/verification/alm02.global-learn-lifecycle.harness.dfy` | `7c835ca1…a7db` | MATCH |
| executable harness | `tools/formal-verification/verification/alm02.correspondence-harness.dfy` | `1ec4c4fd…1d9c` | MATCH |
| runner | `tools/formal-verification/verification/alm02.correspondence-run.ts` | `94272215…12b3` | MATCH |
| manifest | `tools/formal-verification/verification/alm02.correspondence.manifest.json` | `eff3021d…fd56` | MATCH |
| panel | `apps/vscode/src/sdk/__tests__/alm02.w2.panel.test.ts` | `60726679…b413` | DRIFT |

Panel drift (recorded, admitted): `60726679…b413` is the committed blob at ALM-02
FINAL `5e0d8eea` / subject `cbd47854` (`git show <sha>:<path> | shasum`). The
CURRENT working file is `b39672b3…0492` because C1 updated ten superseded
implicit-ALL assertions (preference visible pre-task; effective override only
after applicability promotion) and added the ordinary-arm preservation check.
The predecessor panel is NOT part of the frozen formal/model/harness bytes.
Historical evidence bytes are untouched.

## Tool identity

* `dafny --version` → **4.11.0** (`/run/current-system/sw/bin/dafny`).

## Fresh verify / audit on the UNCHANGED admitted model (explicit, not include closure)

| Command | Result | Job |
| --- | --- | --- |
| `dafny verify …alm02.global-learn-lifecycle.dfy` | **50 verified, 0 errors**, exit 0 | `cmd_my9dsqw2oucdga7k` |
| `dafny verify …alm02.global-learn-lifecycle.harness.dfy` | **19 verified, 0 errors**, exit 0 | `cmd_my9dsqw2iqw7sy1k` |
| `dafny audit …alm02.global-learn-lifecycle.dfy` | **0 findings** | `cmd_my9dsqw25lj3tc4n` |
| `dafny audit …alm02.global-learn-lifecycle.harness.dfy` | **0 findings** | `cmd_my9dsqw21z0nd4qz` |

Containment wrapper diagnostic (as observed): both `dafny verify` jobs reported
`outcome=CONTAINMENT_UNAVAILABLE` in the harness diagnostic while exiting 0 with
the verifier summary above. Recorded as-is; not treated as a tool failure and
not claimed as qualified containment.

## Resumable state — remaining W4 obligations

1. Versioned C1 successor contract + harness (additive; do NOT alter the frozen
   ALM-02 model bytes) encoding the chosen C1 repairs: L1 default OFF / no live
   eligibility from pending-or-failed ON; L2 ON acknowledged only after the
   durable commit (observed writer event); L3 OFF revokes effective Learn
   immediately; L4 superseded writes/generations never resurrect a binding;
   L5 effective applicability requires the current route/capability/envelope —
   the global bit alone never promotes ALL (P0-B promotion happens only in
   `rebindGlobalLearnEnvelope`); L6 active enable / task begin use the persistent
   selection with their own fresh applicability; L7 request ownership/epoch
   conserved across awaits; L8 hard refusals + shadow independence + per-entry
   conservation.
2. Fresh `dafny verify` + `dafny audit` on every new C1 file (0 errors, 0 audit
   findings), recording args/exits/output digests and containment diagnostic.
3. Semantic mutants M01–M08 on the versioned C1 contract with intended violated
   invariants and non-vacuity controls; isolated copies; byte-identical
   restoration; post-restore clean verify/audit.
4. Compiled correspondence: extend the roster so the previously oracle-only keys
   (P07.rebind, N01, N09, N03.aba, N05.no-route, N06.hard-floor, N10) have fresh
   real-seam observations on the C1 bytes; occurrence-qualified keys; E/V/T
   field declarations; independent oracle and witness children; fail-closed
   roster/field checks; run-bound receipts bound to the final committed subject.
5. Rerun the 13 intended-cause controls + sensitivity controls (fabricated ack,
   failed-disable resurrected grant, unsupported-route implicit ALL, stale
   owner/ABA, incorrect per-entry start, missing runtime observation,
   constant/foreign receipt) and demonstrate one normal-path guard necessity
   ablation, restored byte-identically.
6. All captures/comparisons must run against the final COMMITTED qualifying
   bytes (after formatting) — depends on the W5 commit.

Evidence class so far: local Dafny verify/audit on the admitted unchanged model
bytes; no C1 formal artifact or correspondence capture exists yet.

## C1 successor contract — authored and verified (this session)

New additive files (frozen ALM-02 formal bytes untouched). DIGESTS UPDATED to
the v2 applicability-encoded bytes (P0-E section below; v1 digests
`d9541943…21a1` / `4782a320…0fc5` are superseded):

* `tools/formal-verification/verification/alm02c1.global-learn-activation.dfy`
  — sha256 `e348236a9631ab2acaa692b08199f9689f67facdd51d96ba057db1fd03e83354`
* `tools/formal-verification/verification/alm02c1.global-learn-activation.harness.dfy`
  — sha256 `739e5846915669397682432773e193102a818b79f2d92c10b987783f107ca930`

Module `Alm02C1` includes the unchanged `alm02.global-learn-lifecycle.dfy` and
encodes L1–L8 over the implemented C1 repair (full obligation map in the W4
checkpoint `w4-c1-model-verified`):

| Ob. | Model content | Harness witness |
| --- | --- | --- |
| L1 | `Durable(acked,pending)`; hydrate only from `acked`; pending/failed ON never live | N01 DefaultOff, N02 PendingEnableNotLive |
| L2 | `Commit(Stage(d,Enable))` is the only ON acknowledgment; `FailWrite` keeps OFF | N03 FailedWriteNeverEnables |
| L3 | `Disable` restores remembered ordinary policy, clears binding, advances generation | U05 DisableRestoresOrdinaryAndBlocks |
| L4 | re-promote with a different envelope advances the generation again → stale token rejected; same digest is a no-op | N09 (ABA disable), N10 (superseded envelope; versioned mapping = applicability supersession, NOT capability drift) |
| L5 | `BeginTask` keeps the ordinary armed policy; digest 0 promotes nothing; global ON never implicit ALL | N05, N12 GlobalOnUnsupportedRouteStaysOrdinary, N14 ActiveEnableAloneDoesNotPromote |
| L6 | acked-enable → task admitted (tokenGen 2); active enable admitted without restart (tokenGen 2, 0 confirmations, preserves OvAll); second task admitted (tokenGen 5) without re-enable; restart admitted | U01–U04 |
| L7 | foreign owner / replaced owner / stale-after-completion rejected | N04, N11 |
| L8 | hard-floor, DENY, unsupported route/backend, unavailable reservation, capability drift never admitted | N06, N07, N13 |

Fresh Dafny 4.11.0 verify/audit on the NEW C1 files:

| Command | Result | Job |
| --- | --- | --- |
| `dafny verify …alm02c1.global-learn-activation.dfy` | **37 verified, 0 errors**, exit 0 | `cmd_my9dv5vlwdafilyg` |
| `dafny verify …alm02c1.global-learn-activation.harness.dfy` | **26 verified, 0 errors**, exit 0 | `cmd_my9dv5vlynvlwaka` |
| `dafny audit …alm02c1.global-learn-activation.dfy` | **0 findings** | `cmd_my9dv5vlymmmbsoi` |
| `dafny audit …alm02c1.global-learn-activation.harness.dfy` | **0 findings** | `cmd_my9dv5vlov32din0` |

Same observed wrapper diagnostic `outcome=CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE`
on both verify jobs while exiting 0 — recorded as-is, not claimed as qualified
containment.

Evidence class so far: local Dafny verify/audit on the admitted unchanged model
bytes and the new additive C1 successor; no semantic mutant or correspondence
capture exists yet.

## P0-E — found by the correspondence witness, repaired, model renewed (v2)

While authoring the compiled correspondence witness against the REAL seam,
N05.no-backend reproduced a residual P0-B defect: `resolveLearnEffectiveEnvelope`
returns an envelope WITH `identity.digest` when the route is supported but the
sandbox backend is UNAVAILABLE; `ensureGlobalLearnBinding` previously bound on
any non-empty digest, so `override=all-learn` was promoted while Learn
admission refused (`backend_unavailable`) → implicit ALL via
`resolveSessionHostAuthorization`. RED: override `all-learn`, binding true,
admission refused. Real resolver shapes: unsupported route → no identity;
supported + unavailable backend → envelope with identity, `backendAvailable:false`.

REPAIR (smallest seam, `apps/vscode/src/sdk/SdkController.ts`
`ensureGlobalLearnBinding`): bind/promote only when
`envelope.supportedRoute === true && envelope.backendAvailable === true` and a
non-empty digest exists. Post-repair sha256
`61ab26d8db51915ab85c84c110ea1cdb904d06b4cf8405e8d94ef16c93b681ee`.
Necessity ablation: removed ONLY those two guard lines → witness 1 failed /
19 passed (`N05.no-backend` override `all-learn`, expected `none`; row not
emitted); restored byte-identically (same digest) → 20/20 GREEN, 22 rows.

Formal model renewal (v2): `Promote(s, applicable: bool, digest: nat)` now
requires `applicable && digest != 0`; new lemma
`L5_NonApplicableRoutePromotesNothing` (a non-zero digest on a non-applicable
route promotes nothing — override != OvLearn, hasBinding false, no admission);
harness adds `N05b_BackendUnavailableNeverPromotes`; oracle rows N05.no-route
`(false,0)` and N05.no-backend `(false,42)`. Fresh Dafny 4.11.0:
model **38 verified / 0 errors** (`cmd_my9e8z8ya53mkf5u`), harness **28 / 0**
(`cmd_my9e8z8y9cgcu6zl`), oracle **1 / 0** (`cmd_my9e8z8y1qurptjx`); audits
**0 findings** each (`cmd_my9e92mf0yrzfvbs`, `cmd_my9e92mfzjgm4gu2`,
`cmd_my9e92mf04q4lbtg`); same observed `CONTAINMENT_UNAVAILABLE` wrapper
diagnostic on the verify jobs, recorded as-is. Mutants M01–M08 RENEWED on v2
(all exit 4, real postcondition failures; see W4-MUTANTS.md).

## Compiled E/V/T correspondence — local PASS on pre-commit bytes

* Oracle `tools/formal-verification/verification/alm02c1.correspondence-harness.dfy`
  — sha256 `913aba3e447251105a1a776e71aa5c346b88bb26f5881d8dc915b1bb121792f0`
  (module Alm02C1Oracle); emits 22 `ALM02C1_ROW|…` lines.
* Manifest `tools/formal-verification/verification/alm02c1.correspondence.manifest.json`
  — sha256 `29e6374414b6bf2ce54addc799759c6cb2c1b379815279d5c19fbf3f1723f25e`
  (frozenBeforeResults; 22-key eRoster; E override/binding/learnAdmitted;
  V1–V5 relations; T key+seam; versioned N10 mapping = applicability
  supersession, capability drift = N13; all 17 predecessor families mapped;
  13 predecessor + 8 C1 sensitivity controls; guard-ablation control).
* Runner `tools/formal-verification/verification/alm02c1.correspondence-run.ts`
  — sha256 `d2675ee3e6965a834d5b03ef529817e44725000d0fa801af0348b01ba3b22447`.
* Real-seam witness `apps/vscode/src/sdk/__tests__/alm02c1.correspondence-witness.test.ts`
  — sha256 `8ca2ddd3ed4812d9af579c3e01ad32c54702e7725599b947aa854ed87f86bc7f`;
  20 tests emitting 22 occurrence-qualified rows (real
  `SessionAutoApprovalStore`, `composeLearnAdmission`, `ensureGlobalLearnBinding`,
  `updateSettings`, real `StateManager` + `ClineFileStorage` held/failed writes).

Local comparator run (pre-commit HEAD `5e0d8eea`, subject digests in the run
output): oracleKeys 22, runtimeRows 22, captureExitCode 0, problems [], normal
`exact_match`; 21/21 controls rejected with their intended causes (13
predecessor + fabricated_persisted_ack, resurrected_disable_grant,
unsupported_route_implicit_all, stale_owner_aba, wrong_per_entry_start,
missing_runtime_observation, constant_counter, foreign_receipt_substitution);
guard ablation `duplicate_json_property` → withGuardDisabled exact_match,
withGuardRestored duplicate_json_property, necessityDemonstrated true;
receiptBinding current/final `receipt_bound`, foreign `foreign_receipt`.
Receipt digest `7728724bd4a58cc0b7c5bdecc5f0e5c34e24c73dc52d6874cd128c8541c78bad`
(runId `alm02c1-1798590450828-28977`). Earlier masked control note: the
duplicate-property control originally appended a semantically conflicting
duplicate (`"starts":0`) that V1 rejected independently; it now duplicates a
benign field so the duplicate-property guard is the sole discriminator, and
its necessity ablation is therefore demonstrative.

The FINAL qualifying correspondence run must be made on the COMMITTED
qualifying bytes (W5) with a fresh receipt.
