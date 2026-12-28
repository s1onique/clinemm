# STQ-01-C5 W2 — E3.1 entitlement repair: connected GREEN, conservation and consumption

ACT: ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01
Work item: W2-e31-entitlement-repair-green
Evidence class: REAL_PRODUCTION_SEAM (real CommandJobManager job, real
BackgroundNotifyCoordinator ownership, real compiled E3.1 Elm kernel through the
production SdkSessionEventCoordinator).

## 1. Production delta (narrowly authorized seam only)

Elm (`apps/vscode/elm/deferred-completion-barrier/src/`):

| File | Change | sha256 |
| --- | --- | --- |
| `Domain.elm` | closed `AuthoritySource = MarkerBound \| IndependentResultDrain`, `EntitlementEvidence = EntitlementPositive \| EntitlementAbsentOrUnknown`, two new `Facts` fields, new reason `EntitlementAbsent`; `factsIsExpected` branches on `authoritySource`; conservative defaults (MarkerBound / absent_or_unknown) | d9b1099d991f11225f88f3c9418b729a0f4996e6a554b3f7200cc3371ec0f68d |
| `Policy.elm` | `decide` dispatches to `decideMarkerBound` (P1–P6 VERBATIM, unchanged) or `decideIndependentResultDrain` (EntitlementAbsent → P4 dedupe → P5 heldJobCount → PermitEnqueue, same payload shape) | ab79f6dd81f6552e5aacb03a66c4ad18620933a3615c109b515c8332b81e77ff |
| `Codec.elm` | `factsDecoder` extended; `authoritySourceDecoder` (missing → MarkerBound, unknown → fail); `entitlementEvidenceDecoder` (missing → absent_or_unknown, unknown → fail); `encodeReason` adds `entitlement_absent` | db0d01f805dd1c2a69677386a8099b25d278bdd77d1e0df0d8153d87cb6a20aa |
| `Main.elm` | unchanged | 00322b80c5a4f850c13fcfd934c9bde5daa1e5e718ec7da2aacb65fc35561918 |

TypeScript:

- `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts`: exported
  `DeferredCompletionBarrierAuthoritySource` / `DeferredCompletionBarrierEntitlementEvidence`,
  optional facts input fields, wire JSON fields with conservative defaults,
  `entitlement_absent` added to the directive reason union and boundary validator.
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
  - capture-time (in `enqueueCompletionContinuationIfHeld`): `authoritySource =
    marker_bound` when a marker is held else `independent_result_drain`;
    `entitlementEvidence = positive` ONLY when the owner-scoped unconsumed count
    AND the owner-scoped owned job-id roster are BOTH non-empty; else
    `absent_or_unknown`.
  - commit-time (in `consultE31BarrierForFacts`, after the async consult):
    revalidate the captured authority source. Marker-bound → incumbent marker
    identity check (unchanged). Independent drain → marker must STILL be absent,
    captured entitlement must be positive, entitlement must STILL be positive for
    the current owner, the owned job-id set must be IDENTICAL, and the owner
    occurrence (session/task/epoch) must be unchanged. Drift → `request_superseded`
    (terminal, no fallback even on kernel_offline / decode_error).

## 2. Canonical rebuild (no hand-edited JS)

Command: `ELM_BIN=/opt/homebrew/bin/elm ELM_HOME=/tmp/elm-home bash apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh`

- elm 0.19.2 (`/opt/homebrew/bin/elm`, sha256 3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b)
- toolchain notes: the default resolver picked Nix elm 0.19.1 → HALT_ELM_TOOLCHAIN_VERSION_MISMATCH;
  `$HOME/.elm` is read-only in this sandbox → the build script's documented
  fallback `ELM_HOME=/tmp/elm-home` (populated from the readable 0.19.2 package cache) was used.
- candidate artifact `vendor/deferred-completion-barrier.js` sha256:
  **7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13**

## 3. GREEN witnesses on the rebuilt kernel

Command: `~/.bun/bin/bun --cwd=apps/vscode x vitest run --config vitest.config.stq01c3.ts <file>`

`task-work-ledger.marker-independent-owned-result-entitlement01.c5.w1.test.ts` — **6/6 passed**
`task-work-ledger.marker-independent-owned-result-entitlement01.c5.w2.test.ts` — **4/4 passed**
(joint run: 2 files, 10 tests, 10 passed)

W1 (updated from the pre-repair RED contract to the repaired GREEN contract; R2b/R3/R4
denials retained):

- R1: real owned unconsumed result + accepted non-success + marker absent →
  outcome `delivered`, enqueues 1 with the REAL `heldJobIds=[<real jobId>]`,
  retained count 1, `completedWrites` 0. (Pre-repair this exact assertion was
  `request_superseded`, enqueues 0.)
- R2: marker cleared by the real `reevaluateDeferredCompletionBarrier` → fresh
  request re-establishes entitlement → `delivered`, enqueues 1.
- R2b: OLD marker-bound request cleared mid-consult → `request_superseded`,
  enqueues 0 (no fallback).
- R3: valid incumbent marker (positive control) → `delivered`, enqueues 1,
  `heldJobIds=[<real jobId>]`.
- R4: foreign owner → `not_held` (E3.1 never consulted); valid owner + marker
  absent + no positive entitlement → `request_superseded`.

W2 (new conservation/denial/consumption suite):

- R5: unauthorized marker-free requests denied — foreign owner (real owner-scoped
  count 0) → `not_held`; foreign owner with claimed count 1 → `request_superseded`
  (commit-time ownership revalidation); count 1 with NO owned roster →
  `request_superseded` (entitlement `absent_or_unknown`, never a grant);
  untruthful capability (`liveTools: []`) → `fail_closed`, 0 enqueues,
  retained count 1, `completedWrites` 0.
- R6: entitlement disappears mid-consult via the REAL canonical receipt drain
  (`consumeTerminalReceipt` → `resolved`) → `request_superseded`, 0 enqueues.
- R6b: marker APPEARS mid-consult → `request_superseded`; kernel_offline
  (non-directive) + entitlement drift → still `request_superseded` (no TS
  predecessor fallback grant).
- R7: duplicate notification re-record does not amplify the roster (count stays 1);
  first drain `delivered`; identical second request → `stalled_no_progress`
  (incumbent stall bound, 1 delivery only); REAL consumption (`consumeTerminalReceipt`
  → `resolved`, count 0, roster []); a NEW real terminal result re-establishes
  entitlement → `delivered` with the new real jobId; `completedWrites` 0 throughout.

## 4. W3.5 (R8) — all-blocked ledger does not discard required result consumption

Command: `~/.bun/bin/bun --cwd=apps/vscode x vitest run --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts -t W3.5`

Result: **1 passed** (4 skipped by the -t filter). The previously reported failing
assertion `enqueued.length > 0` is now GREEN; the continuation carries
`job-terminal-1` for `SESSION-W3-SETTLEMENT` and no `completed` phase is committed.

## 5. Targeted ablation (test-execution only; candidate restored byte-exact)

Ablation: in `Policy.elm` the `decideIndependentResultDrain` first guard was
replaced with `if True then RejectStaleIdentity { reason = MarkerAbsent }`
(the pre-repair marker-absent restriction), rebuilt with the canonical script
(artifact sha256 `e0136ad1d6b6bd48db8bf3a081f76b97ab7bb380f152f8c9cdcbdd4f070da4ee`,
`Policy.elm` sha256 `f8cbe54ca4ab258302db8987d3b90ef368010bf800d04f62f1a01d8339e45b82`).

Observed: W1 R1 and R2 FAIL at the same receiving-seam assertion
(`expected 'request_superseded' to be 'delivered'`), enqueues 0, retained count 1,
`completedWrites` 0; R2b, R3, R4 and the necessity discriminator retain their
intended behaviour (4 passed / 2 failed).

Restored: the original guard was restored and the canonical script rebuilt;
the artifact sha256 returned to **7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13**
and `Policy.elm` to `ab79f6dd81f6552e5aacb03a66c4ad18620933a3615c109b515c8332b81e77ff`.
No mutant remains; W1+W2 re-run GREEN (10/10) on the restored candidate.

## 6. Scope / limitations

- No qualification claim: W3 (Dafny verify/audit/mutants/oracles/correspondence) and
  W4 (regression closure, scoped Biome, hygiene, typecheck, commit + exact-subject
  receipts) remain OUTSTANDING.
- Toolchain: the canonical resolver's system elm is 0.19.1 (HALT); the pinned
  0.19.2 compiler and the build script's documented `/tmp/elm-home` fallback were used.
- No production source change beyond the authorized E3.1 seam and its receiving adapter.

