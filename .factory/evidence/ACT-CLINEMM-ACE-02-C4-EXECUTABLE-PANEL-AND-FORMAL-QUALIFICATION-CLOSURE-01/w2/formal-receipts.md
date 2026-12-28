# ACE-02-C4 W2 — Dafny verification, audit, compiled run, mutation receipts

Tool: `dafny --version` = **4.11.0** (incumbent). Bun: `~/.bun/bin/bun`.

## Frozen model (unchanged) and additive C4 artifacts

| File | sha256 |
| --- | --- |
| `tools/formal-verification/verification/ace02c2.argv-authorization.dfy` (FROZEN) | `664ead11d2055c9273ae48a94c9de9903d92d5ba4108ce9954ccce83a9b1b1e2` |
| `tools/formal-verification/verification/ace02c4.correspondence-harness.dfy` (ADDITIVE) | `dd368c7975a8540db3e469c2952cf4f598afb9073c406a79eae18d7670faab7d` |
| `tools/formal-verification/verification/ace02c4.mutants.ts` (ADDITIVE) | `131a82625ef105ed3b64627b69e5e7201ebbdfa740064f4fb1812b002de83881` |

EXISTING_FORMAL_MODEL_DELTA=NONE. No axioms, `assume`, `verify false`, disabled
proof or bypass were introduced. The C4 harness only `include`s the frozen C2
model and calls its computed functions.

## Fresh verify (explicit roster, include-closure NOT assumed)

| Command | Exit | Output |
| --- | --- | --- |
| `dafny verify ace02c2.argv-authorization.dfy --cores 2` | 0 | `finished with 40 verified, 0 errors` |
| `dafny verify ace02c4.correspondence-harness.dfy --cores 2` | 0 | `finished with 1 verified, 0 errors` |

The C2 model was verified explicitly (40 verified) rather than assuming the
including harness verifies its include closure.

## Separate audit

| Command | Output |
| --- | --- |
| `dafny audit ace02c2.argv-authorization.dfy` | `Dafny auditor completed with 0 findings` |
| `dafny audit ace02c4.correspondence-harness.dfy` | `Dafny auditor completed with 0 findings` |

No new unjustified audit findings.

## Compiled run (mandatory)

`dafny run --target:py ace02c4.correspondence-harness.dfy` — verifier
`1 verified, 0 errors`; the compiled child emitted 20 rows computed by
`EvaluateOne`, `PromoteV2`, `Dispatches`, `BatchAuthorized`,
`ObjectiveComplete`, `ReformulationEpisodes`. Selected outputs:

- `N04Q1.lossyKind=ask`, `denyKind=deny`, `faithfulAllKind=allow`
- `N03_missing_authority.decisionKind=ask`
- `P01_faithful_typed.decisionKind=allow`
- `P04_batch_ordered.batchAuthorized=true`
- `Q2_quote_token.decisionDecodedEvidence=ask`
- `Q2_quote_token.decisionTypedEvidence=allow`  ← **see mismatch below**
- `Q2_lossy_withheld.decision=ask`, `decisionWrongDigest=ask`
- `Q2_faithful_positive.decisionHardFloor=ask`, `decision=allow`
- `Q3_same_invocation.dispatchesSame=true`, `dispatchesDuplicate=false`
- `N06_foreign_binding.dispatchesForeign=false`
- `N09_missing_fact.objectiveCompleted=false`, `F02_neutral_legacy.objectiveCompleted=true`
- `F01_causal_R.baselineR=1`, `repairedR=0`

Note: `dafny run` also prints the model's own `promotion_gate_only` value for
`Q2_faithful_positive.source`, which is a declared model label, not a
production reason string; see W3 for the vocabulary relation.

## Semantic mutation campaign (13 frozen C2 sites renewed)

`bun ace02c4.mutants.ts /tmp/ace02c4-mutants-receipt.json`:

- baseline `40 verified`; post-restore `40 verified`;
- `restoreByteIdentical = true` (frozen model digest unchanged);
- **13/13 killed by intended verifier failure** (M01, M02a, M02b, M03a, M03b,
  M03c, M04, M05, M06, M07, M08, M08b, M09), each diagnostic naming the
  intended lemma within its declared range.

No adapter file was added for C4, so the CM1/CM2/CM3 classes map onto existing
frozen sites (recorded in `mutation-receipt.json` `classMapNote`):
CM1 → M02a/M02b/M03b/M03c, CM2 → M01/M03a/M04/M05/M07/M09/M06,
CM3 → M08/M08b. Full per-site digests and classifications are in
`mutation-receipt.json`.

## Honest correspondence finding (not reinterpreted)

The compiled oracle emits `Q2_quote_token.decisionTypedEvidence = allow` (the
model's `PromoteV2` promotes when the guard is faithful, the subject digest
binds and the evidence is bound), while the runtime capture on the same
subject's typed-token variant observed `ask` (`host_mode_safe_only_fallthrough`).
The model's `PromoteV2` is a bounded promotion-gate abstraction, not the whole
production promotion pipeline (which additionally requires a structure-only V1
ASK and an opaque composition token before promoting). This is a genuine
model-vs-runtime divergence on that field and is carried forward to W3 as an
unresolved required mismatch unless a narrower predeclared relation is applied.
