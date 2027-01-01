# W2a — E:Q05 discriminating witness (PARTIAL)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Status: **VOCABULARY + RUNTIME-HELPER WITNESS EXECUTED (7 pass); the manifest
relation kind for E:Q05 is NOT yet re-declared and the D-oracle row comparison
is NOT yet explicit. Item NOT attested — see §4.**

## 1. Seams (discovered, not assumed)

- Elm authoritative vocabulary: `apps/vscode/elm/learn-decision-authority/src/Domain.elm`
  lines 79-127 — `type RefusalReason` with exactly 11 constructors and
  `refusalReasonTag : RefusalReason -> String`.
- TS closed projection: `sdk/packages/shared/src/llms/tools.ts` lines 462-474
  (`HOST_POLICY_REFUSAL_REASONS`, 11 tags, documented as the read-only
  projection of the Elm authority).
- Real runtime helpers in the same module:
  `isHostPolicyRefusalReason` (512), `createPolicyRefusal` (526),
  `decodePolicyRefusal` (545), constants `POLICY_REFUSAL_STATUS` (435) and
  `POLICY_REFUSAL_RECOVERY` (445).
- E arm collection: `verification/alm05.correspondence.collectors.ts` lines
  276-312 (`collectAlm05ECorrespondence`) builds the single `E:Q05` row
  in-process from the real Elm + TS sources (no child command exists).
- Frozen declaration: `verification/alm05.correspondence.manifest.ts:549`
  `"E:Q05": "capture_insufficient"`.

## 2. Witness executed

New file `tools/formal-verification/status/alm05c10.e-q05.witness.test.ts`
(7 tests, all driving the REAL sources and the REAL production helpers — no
replica):

| Test | What it establishes |
| --- | --- |
| exactly 11 Elm tags match the TS closed vocabulary | independent parse of `refusalReasonTag` gives 11 tags; independent parse of the TS literal gives 11; set-compare equal; `HOST_POLICY_REFUSAL_REASONS` deep-equals the Elm tag list |
| DELETED control | dropping the 11th Elm tag is detected (`missing = [elmTags[10]]`) |
| EXTRA control | adding `unknown_reason` is detected (`extra = ["unknown_reason"]`) |
| CHANGED control | renaming `hard_deny` → `hard_denied` is detected on both sides |
| REAL runtime helper | `isHostPolicyRefusalReason("unknown_reason") === false`; `createPolicyRefusal("unknown_reason")` undefined; `decodePolicyRefusal` of an unknown-reason carrier undefined; EVERY Elm tag admitted |
| REAL runtime projection | `createPolicyRefusal("authority_not_established")` → `status "policy_refused"`, `executed false` (scoped pre-dispatch only), `recovery "authorized_alternative_or_report_blocker"`, and strict-decoder round-trip equality |
| REAL runtime helper (negative) | `executed: true` NEVER decodes as a trusted refusal |

```
~/.bun/bin/bun test tools/formal-verification/status/alm05c10.e-q05.witness.test.ts
  -> 7 pass / 0 fail, 35 expect() calls, 1 file
```

## 3. Why the premise was not merely assumed

The vocabulary is parsed from the authoritative Elm source and from the TS
source independently (two different parsers), and the controls prove the
comparison discriminates a deleted, extra and changed tag. The runtime side
calls the production helpers, so the observed admissibility / result /
execution / presentation values come from the real implementation.

## 4. Residual (why this item is not attested)

1. **Relation kind not re-declared.** `ALM05_CELL_RELATIONS["E:Q05"]` is still
   `capture_insufficient`; the frozen declaration must be refined (with the
   original proposition maintained and structural/semantic distinguished) once
   the comparison below is explicit. Several incumbent content/receipt tests
   assert exactly seven capture-insufficient cells and must be updated
   deliberately with it.
2. **D-oracle row comparison not explicit.** The witness compares the runtime
   fields to the closed contract constants; it does not yet read the actual
   `Q05_unknown_reason` D oracle row and compare the admissibility / result /
   execution / presentation fields against that row's fields.
3. No production, model, oracle, corpus or Elm byte was changed.
