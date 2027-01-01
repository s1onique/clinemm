# W2 / R2 — ALM-05 native composed-proof family registration

ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01

Entry subject: HEAD `be9cb219414a3f06c5f54509e7b7cb2a01943826`, branch `main`.
R2 source commits (this ACT, no push):

- `4d7b35085` — native ALM-05 composed-proof family registration, strict receipt
  parser and selector dispatch
- `855243ecf` — executable ALM-05 campaign/phase collector + exercised
  fail-closed controls

## Recon finding (before the change)

No ALM-05 native qualification registration existed anywhere in
`tools/formal-verification/`. A scan for `alm05` / `ALM-05` / `ALM05` found only
the two Dafny files (`alm05.typed-policy-refusal.dfy`,
`alm05.typed-policy-refusal.oracle.dfy`). There was NO composed family adapter,
NO receipt parser, NO campaign declaration and NO registration. The composed
family census (`COMPOSED_PROOF_FAMILY_ADAPTERS`) held exactly the eight
incumbent families.

## Delivered (R2 source)

New modules:

- `tools/formal-verification/verification/alm05.composed.campaign.ts` —
  declarations: receipt schema (`ALM05_COMPOSED_PROOF_RECEIPT`, v1.0.0), subject
  `alm05.typed-policy-refusal`, exact scope, the defining ACT / execution owner
  act, the ACT-owned evidence root, receipt filename `campaign-receipt.json`,
  binding discriminator `alm05-composed-proof-receipt`, the FIVE ordered
  required phases (+ DERIVED `FINAL_COMPOSED_QUALIFICATION`), the whole-file
  source-input closure (`ALM05_COMPOSED_SOURCE_INPUTS`, 36 paths), the 13 D
  oracle subkeys, the 14 intended mutation ids + obligations, the 16 required
  adverse-control ids, the three toolchain pins and the declared per-phase
  artifact population + expected execution counts. It then adds the executable
  collector `collectAlm05ComposedReceipt` (see below).
- `tools/formal-verification/status/alm05.composed.receipt.ts` — the narrow,
  INDEPENDENT strict parser/validator. Acceptance is derived from recorded
  structure + the immutable Git execution subject + the ACTUAL artifact bytes
  re-read from the confined invocation root; it never trusts a recorded verdict.
  Sections: identity/schema/subject/scope; bounded invocation argv + confined
  invocation root; execution subject (before==after, provenance tree/commit);
  source-input closure (recomputed fingerprint + per-path blob digest);
  required phase roster + per-phase artifact required/missing/duplicate and
  re-read output digest; 13 oracle subkeys exact-once/emitted; 14 mutations
  (intended obligation + killed + `cause==="postcondition"` + restored);
  16 adverse controls (refused + `cause==="intended"`); false verified/accepted
  metadata never trusted; derived final phase id. `acceptanceValid` is
  `reasons.length === 0`.
- `tools/formal-verification/status/alm05.composed.receipt.test.ts` — 35 tests:
  one clearly SYNTHETIC contract-shaped positive fixture (marked NOT accepted
  evidence) plus ~30 independent single-field negative controls, each rejected
  for its intended code.
- `tools/formal-verification/status/alm05.composed.collector.test.ts` — 16 tests:
  SYNTHETIC positive collector→parser round-trip + 14 fail-closed controls.

Wired into the incumbent native CQ architecture (bounded, no redesign):

- `tools/formal-verification/status/composed-proof-family.ts` — added the
  `ALM05_ADAPTER`; `COMPOSED_PROOF_FAMILY_ADAPTERS` is now NINE families
  (`alm05-composed-proof-receipt` / `alm05.typed-policy-refusal` added; all
  incumbents conserved verbatim).
- `tools/formal-verification/status/registrations.ts` — added
  `Alm05ComposedProofReceiptBinding` (typed binding), union arm,
  `buildAlm05Registrations()` and its `buildRegistrations()` composition. One
  stable ALM-05 target registered; historical disposition `PARTIAL` (registration
  is NOT accepted CURRENT — only an accepted index entry for a genuinely executed
  fresh successor can award CURRENT).
- `tools/formal-verification/status/selective-requalify.ts` — added
  `SELECTIVE_ALM05_EVIDENCE_ROOT` to `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`; extended
  the composed artifact overlay so ALM-05's bare-filename phase artifacts are
  keyed by the authoritative confined invocation root (same treatment as CTX).

Census assertions updated 8→9 in the incumbent tests (neighbours conserved):
`ctx01c2.composed.receipt.test.ts` (incl. the frozen union kinds/subjects),
`selective-requalify.{iwad01,sdt05,sdt02,iebc01c9}.test.ts`.

## Executable evidence (observed)

- `~/.bun/bin/bun test tools/formal-verification/status/alm05.composed.receipt.test.ts`
  → **35 pass, 0 fail** (75 expect() calls).
- `~/.bun/bin/bun test tools/formal-verification/status/alm05.composed.collector.test.ts`
  → **16 pass, 0 fail** (39 expect() calls).
- `~/.bun/bin/bun build .../status/alm05.composed.receipt.ts` and
  `.../verification/alm05.composed.campaign.ts` → bundled cleanly.
- Census tests: the SDT05-W1-08 regression that appeared while the edits were
  UNCOMMITTED was proven to be only the live-vs-HEAD
  `REGISTRATION_POLICY_SNAPSHOT_MISMATCH` (the policy-correspondence check reads
  the live policy source vs the HEAD snapshot); after the commit it passes again.
  Pre-existing failures at HEAD are unchanged (SDT05 9, SDT02 6, IWAD01 2 — same
  test sets before and after). `ctx01c2.composed.receipt.test.ts` → 10 pass.

## Honest residual / limitation

- NO native campaign has been executed, NO accepted receipt exists and NO
  CURRENT is claimed. The pinned native toolchain (Dafny 4.11.0 / Z3 4.16.0 /
  Node 22) is an INDEPENDENT prerequisite tracked at `c8-native-toolchain`; a
  missing pin does not block this registration/parser/collector/selector work.
- The tests use SYNTHETIC contract-shaped fixtures (clearly marked, never
  accepted evidence). One fixture cannot manufacture native acceptance.
- Registration presence, parser fixture GREEN and a local looking PASS are NOT
  native CURRENT. Native execution + accepted index entry + strict CURRENT are
  the separate `c8-native-current` obligation.

## Conserved

No model/oracle/asset/corpus edits (MODEL_DELTA=NONE); protected stashes and
unrelated source untouched; corpus bytes untouched.

