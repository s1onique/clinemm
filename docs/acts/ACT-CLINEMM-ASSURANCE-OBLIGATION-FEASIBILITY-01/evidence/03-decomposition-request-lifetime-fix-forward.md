# AOF-01 — final decomposition request-lifetime fix-forward

ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 (AOF-01), final fix-forward.
Reference subject before this change: `fcc606651bd77816b390a2da620a6e78faceaa53`.

EVIDENCE CLASS: REPRODUCED_REAL_PRODUCTION_SEAM. Every observation below was
taken from the real session-open seam (`openTaskWorkLedgerForSession` ->
`TaskWorkLedgerCoordinator` -> compiled Elm kernel ->
`buildTaskWorkLedgerTool`); nothing is stubbed.

## W0 — the exact transition

`propose_breakdown` and `decompose_item` share ONE kernel transition:

```elm
ProposeBreakdown payload ->
    breakdown "propose_breakdown" payload.parentItemId payload.items payload.expectRevision model

DecomposeItem payload ->
    breakdown "decompose_item" payload.itemId payload.items payload.expectRevision model
```

That shared `breakdown` was the only transition that takes a parent out of the
awaiting window without consuming its request identity. Bounded inventory of
`pendingRequestRevision` assignments in `Transition.elm`:

```text
441, 470    initialize / restore  (fresh records: Nothing)
979         select_item           -> InProgress   (clears)   accepted AOF-01
1436        block_item            -> Blocked      (clears)   accepted AOF-01
1481        unblock_item          -> Pending      (clears)   accepted AOF-01
1533        request_verification  -> Awaiting     (binds)    the identity itself
1642-1645   consume_verification  -> conditional  (clears on exit)
1746        attest_completion     -> Attested     (clears)
1794        withdraw_item         -> Withdrawn    (clears)   accepted AOF-01
```

`breakdown` had NO assignment at all. It is reachable from
`awaiting_verification` because `isDisposed` delegates to
`hasTerminalDisposition` (`verified`, `attested`, `decomposed`, `withdrawn`) and
does not include `awaiting_verification`; its `parentState` is `InProgress` for
the root and `Decomposed` for any other container, i.e. the transition ALWAYS
leaves the awaiting window. No other reachable transition leaves that window
unconsumed.

The residue was not inert. The host adapter composes a fresh
`request_verification` only when `pendingRequestRevision === null`
(`ledger-tool.ts`, the engineering-intent composition), while the kernel admits
an attestation only from `awaiting_verification`. With a stale identity the
adapter skipped the request and the kernel refused the attestation with
`attestation_without_request`: a legitimately authorized semantic parent could
never settle, and the refusal prescribed a retry the stale identity blocked
again.

## W1 — RED on the incumbent kernel

The existing C27 witness was extended (not replaced) to require the whole
transition: a real request R1 committed, an actual decomposition committed, the
parent leaving `awaiting_verification`, the identity consumed, settlement still
refused while the mandatory child is outstanding, the child settling through its
own authorized route, the parent's composed attestation succeeding WITHOUT an
additional explicit `request_verification`, and no obligation falsely verified.
It also delivers a delayed successful result for R1 before any new request.

Observed against the incumbent source (`fcc60665`):

```text
FAIL ...aof01.amendment01.test.ts > C27 — decomposition consumes the parent
     request identity and composes its settlement
AssertionError: expected 2 to be null
 ❯ ...amendment01.test.ts:498:50
  498|   expect(decomposedRoot?.pendingRequestRevision).toBeNull()
```

RED is caused by the stale request identity itself (R1 = 2 survived the
decomposition), which is also the cause of the composed-settlement refusal
recorded in `02-amendment01-authority-conservation.md`.

## W2 — the minimal correction

One production assignment, at the shared transition:

```elm
{ item
    | state = parentState
    , childItemIds = appendUnique item.childItemIds childIds
    , pendingRequestRevision = Nothing   -- the transition always leaves the window
    , updatedRevision = revision
}
```

`parentState` is never `AwaitingVerification`, so this is exactly "only where the
transition leaves the awaiting window". Child creation, parent/child
relationships, assurance classes, evidence requirements, allocation rules and
completion authority are untouched. The TypeScript adapter was NOT modified to
compensate for kernel state, and no public field or persistence format was
introduced.

## W3 — conservation

Corrected C27 and both AOF witness files:

```text
✓ task-work-ledger.assurance-obligation-feasibility01.aof01.test.ts (8 tests)
✓ task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts (8 tests)
  Test Files  2 passed (2)
       Tests  16 passed (16)
     EXIT=0
```

Within corrected C27:

- the parent leaves `awaiting_verification` with `pendingRequestRevision === null`;
- a delayed SUCCESSFUL result for R1 delivered after the decomposition and
  before any new request is refused (`verification_without_request`) with no
  receipt, no revision, no token, no ownership and no verification change;
- the durable snapshot is valid after the decomposition and after the stale
  result (`snapshotValid(model) === true`);
- settlement remains refused while the mandatory child is outstanding
  (`unresolved_children`), so consuming the identity grants nothing;
- the parent's composed settlement then succeeds with no extra explicit
  `request_verification`, and `verifiedCount === 0` / `attestedCount === 2` — no
  obligation is falsely verified;
- C25 (unchanged) shows a legitimate awaiting request surviving an unrelated
  quantum yield.

## Kernel identity

Canonical producer (`apps/vscode/elm/task-work-ledger/scripts/build-elm.sh`,
Elm 0.19.2, shared `scripts/elm_toolchain.sh` resolver):

```text
KERNEL_BUILD_EXIT=0
Success! Compiled 1 module.
vendor/task-work-ledger.js -> 5a55d56f122f4b86fa9ccc9ae2ffdf4af1f97c3eb52b74f4c14a13c38f889972
src/Transition.elm.sha256  -> 97d5ce816b0eaad63410002d17548da3a06ec6d1d4d40618dcd9869d6e877b18
```

`vendor/*.js` and `vendor/*.sha256` are build artifacts excluded by the kernel's
own `.gitignore`; the tracked source sidecar `src/Transition.elm.sha256` is
refreshed by that producer and is committed with the source. The bundle hash
above is the identity of the compiled kernel that produced the GREEN result.

`bun scripts/check-elm-policy-kernels.ts` -> `Elm policy kernels: OK (6 kernels
present and hash-verified)`. `bunx biome check` on the changed witness ->
`Checked 1 file ... No fixes applied`.

## Terminal values

```text
DECOMPOSITION_REQUEST_LIFETIME_RED=RED (C27: expected 2 to be null — R1 survived propose_breakdown on fcc60665)
DECOMPOSITION_REQUEST_LIFETIME_GREEN=GREEN (C27: identity null, composed settlement committed via the shared breakdown transition)
COMPOSED_PARENT_SETTLEMENT=SUCCEEDED (one intent; adapter composed request_verification; no extra explicit request)
UNRESOLVED_CHILDREN_CONSERVATION=CONSERVED (unresolved_children refusal before the child settles; nothing granted)
STALE_SUCCESSFUL_RESULT_CONSERVATION=CONSERVED (verification_without_request; no receipt/revision/token/ownership mutation; snapshotValid)
DURABLE_SNAPSHOT_VALIDITY=VALID (snapshotValid after decomposition and after the stale result)
OTHER_AWAITING_EXIT_DEFECTS=NONE (bounded inventory: select/block/unblock/withdraw/attest/consume/breakdown all consume)
FOCUSED_TEST_RESULTS=16/16 PASSED (2 files, 0 failed; EXIT=0)
KERNEL_BUILD_EXIT=0 (Elm 0.19.2; vendor bundle 5a55d56f122f4b86fa9ccc9ae2ffdf4af1f97c3eb52b74f4c14a13c38f889972)
ACT_OWNED_DIAGNOSTICS=NONE (check-elm-policy-kernels OK; biome clean)
SUBJECT_HEAD=93169c7842e0083f79bdc99ed5b13ee0e939dab5 (the correction commit containing this document)
```

No VSIX packaging, no push, no merge, no protected-stash mutation. No `leamas`
ledger record names AOF-01, so no ledger item was mutated to record this
closure; it is recorded here and in the delivered commit.
