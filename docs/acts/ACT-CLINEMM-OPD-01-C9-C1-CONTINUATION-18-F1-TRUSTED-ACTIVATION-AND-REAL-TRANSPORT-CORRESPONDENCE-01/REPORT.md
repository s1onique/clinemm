# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18-F1-TRUSTED-ACTIVATION-AND-REAL-TRANSPORT-CORRESPONDENCE-01

Bounded F1 ACT only. **Production delta: NONE.** Dedicated testbed: prohibited (none).
Overall OPD remains **D2**; this bounded ACT is D1 for F1 only.

## 1. Entry custody

- Entry HEAD `7a9c295f6c741114069db27564019379f5e0e719`, tree
  `28316dec1a4460f5b26e77e9a3c1d371a4324068` (accepted C17 final, evidence-only).
- Clean tree, branch `main`, `SEP01-baseline-vscode` stash preserved, foreign
  worktrees untouched. No reset / rebase / cherry-pick / push.
- Frozen C3 inputs byte-exact: witness
  `e1ee786e7a5c257988ce6f61876051537f6cbb5937cc5d303f0a726ff83719c0`, config
  `c4f1bdf49e17fb633f8dc17dac4269945ad5b37beac97e3c5e80a2a0c8e5a4a7`.
- C17 F5, C15 F3/parser and prior model/evidence/fixture identity untouched.

## 2. Versioned successor artifacts (all NEW; predecessors byte-exact)

- `apps/vscode/src/sdk/__tests__/opd01c9c1c18.f1-transport-correspondence.test.ts`
- `apps/vscode/vitest.config.opd01c9c1c18.ts`
- `tools/formal-verification/verification/opd01c9c1c18.f1.harness.dfy`
- `tools/formal-verification/verification/opd01c9c1c18.f1.strict-correspondence.ts`
- `tools/formal-verification/verification/opd01c9c1c18.f1.comparator-controls.ts`
- `tools/formal-verification/verification/opd01c9c1c18.f1-receipt.ts`

The successor witness conserves the six C3 witnesses verbatim (they still run
and pass) and adds the twenty-row F1 roster capture driven by the REAL seam:
compiled `@cline/core`, the real `AgentRuntime` event adapter, the registered
subscription, the real `PendingPromptsController` producer, the real
`reinitExistingTaskFromId` / `initTask` task-start route and the real deferred
`sdkHost.start`.

## 3. Roster: 20 rows, per-trace

| Trace | Rows | Fields | Result |
|---|---|---|---|
| R1a (public `reinitExistingTaskFromId`) | 2 | 36 | 36/36 GREEN |
| R1b (real queued producer, own occurrence) | 7 | 126 | 126/126 GREEN |
| R2 (fresh `initTask` dispatched FROM `sdkHost.send`) | 4 | 72 | 72/72 GREEN |
| R3 (deferred `sdkHost.start`, abandoned fence + B) | 5 | 90 | 90/90 GREEN |
| NC1 (no-op subscription, harness-only control) | 2 | 36 | 36/36 GREEN |
| **TOTAL** | **20** | **360** | **360/360, 0 mismatches, 0 problems** |

Compared schema (18 typed fields per row): `phase`, `c8phase`, `ownerBound`,
`ownerRun`, `pending`, `gen`, `displacedBound`, `displacedRun`, `writer`,
`dispatch`, `delivery`, `eff`, `ctrl`, `raw`, `unclass`, `reg`, `srcOcc`,
`cause`. `stamp` is printed by the harness and declared **diagnostic-only**
(never equated to the shared production minter seq).

Occurrence mapping: ONE declared bijection per trace (A = 1, B = 2), normalized
independently of expected state. Real `seq` conservation is asserted in the
witness on the R3 abandoned-return boundary.

## 4. Activation != committed streaming != dispatch != launch != bind

The model separates the C5 substeps and keeps the transport observation
separate: `IActivationHook` (supersedes ownership/generation/pending, RETAINS
the committed phase), `ICommittedStreaming` (commits Streaming, no authority
change), `ITrustedActivation` (production combined boundary, used for rows),
and an INDEPENDENT `OpDispatch` event whose permission predicate is
`current && armed` where `armed` is set by an EXECUTED activation+streaming
commit. No dispatch count is phase-derived; no binding exists before an
authentic start; the rejected (stale) relics are no-ops.

## 5. Executable comparison

Strict comparator (C17 tokenizer conserved; observed payloads are five raw
trace documents, parsed by the same duplicate-aware tokenizer, duplicate row
ids across documents fail closed):

`required=20 executed=20 compared=360 passed=360 expectedCompared=360
green=true problems=[] mismatches=[]`

Raw expected (compiled Dafny, 20 rows) sha256
`4be70b1222f865b56885ff676db91b47320f341293bc8f8c5eff78e1dd85a417`; raw
observed sha256 `65f2504b9b8ee13c77e378d0c201b1f65a0d5275476c33aaccf9a5f96afe2343`.

## 6. Formal qualification (committed bytes)

Transitive include closure = 9 files (unique modules), each `dafny verify` AND
`dafny audit` under pinned `nix develop path:./tools/formal-verification`
(Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 / bun 1.4.4):

- harness 33 verified, 0 errors, audit 0 findings;
- C10 22, C7 5, C6 41, C5 46, C4 59, C1 49, C8 32, C3 70 verified, 0 errors,
  audit 0 findings each.

F1 lemmas over the SAME executed traces/operations: hook vs committed streaming
separation, reinit pending no dispatch, queued successor supersession and
registered bind, fresh send permitted only after activation+streaming,
abandoned fence no activation/writes/send after newer B settles, missing
subscription not delivered, publication accounting + conservation. Zero
assumptions/axioms added; inherited invariants unweakened.

## 7. Controls

22/22 (`evidence/controls-summary.json`): wrong expected/observed value,
duplicate model field, duplicate expected row, duplicate observed row (same
document), duplicate observed row ACROSS payload documents, duplicate observed
field, missing row, extra row, missing field, extra field, malformed JSON,
wrong type, zero rows, out-of-order rows, stale source identity, four F1
semantic mutants (reinit dispatch, abandoned-fence `gen`, stale-rebind
`ownerRun`, undelivered `ownerBound`), and the restored-baseline re-verification
(360/360 GREEN).

**Honest classification:** these are COMPARATOR-level controls. No Dafny
transition-mutant was executed (no admitted narrow F1 transition-mutation route
was used in this ACT); it is reported as NOT EXECUTED, never as a mutant kill.
The full affected canonical mutation set remains globally pending.

## 8. Host gates (committed subject)

`bun factory/scripts/check-repository-hygiene.ts` exit 0 (27881 tracked paths);
`cd apps/vscode && bunx tsc --noEmit` exit 0.

## 9. Identities

- Qualifying source subject: HEAD `54bf03ed83408f111d6f4ccdf32b431186e724b9`,
  tree `171857133166c59c1e33547fc077e1b960f20f36`.
- Final HEAD/tree: the evidence-only commit that adds this directory (see the
  FINAL digest in the ACT record / `git log`).
- Receipt `requiredComplete=true` bound to the committed subject
  (`evidence/f1-receipt.json`), `SHA256SUMS` for every stored artifact.

## 10. Limitations / remaining global qualification

Bounded F1 only: F4/F6/general P1, corrected C11 final strict rebinding, the
full 19-marker mapping, an integrated F1/F5/F3/F2 roster, canonical
admission/VTK/CQ and the affected full mutants remain outstanding. OPD overall
stays D2. Artifact qualification is operator-owned and NOT EXECUTED; live
qualification pending operator. No overall OPD qualified handoff.
