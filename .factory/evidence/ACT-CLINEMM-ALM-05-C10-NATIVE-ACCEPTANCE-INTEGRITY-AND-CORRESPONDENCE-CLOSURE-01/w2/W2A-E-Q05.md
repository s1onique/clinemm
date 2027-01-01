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

## 4. D relation comparison (executed)

The witness reads the ACTUAL `Q05_unknown_reason` D oracle row from the frozen
oracle stdout and compares the runtime projection fields to its columns:

```
Q05_unknown_reason  UNKNOWN  not_admitted  not_started  unknown  no_retry  no_ask  no_card  no_escalate  alt_eligible  work_eligible  no_blocker  unknown
```

- admissibility: D column `not_admitted` <-> `isHostPolicyRefusalReason("unknown_reason") === false`
- no_retry / no_ask / no_card / no_escalate <-> the closed recovery directive
  `authorized_alternative_or_report_blocker`, which contains neither "retry"
  nor "ask" (asserted, not assumed)

Result: `8 pass / 0 fail, 45 expect() calls`.

## 5. Relation-kind re-declaration ATTEMPTED and REVERTED (why)

`ALM05_CELL_RELATIONS["E:Q05"]` was changed from `capture_insufficient` to
`semantic_equality` and the ALM-05 suites were run. Four incumbent controls
failed (`alm05.correspondence.validator.test.ts` x2,
`alm05.correspondence.provenance.test.ts` x2) because they assert the
capture-insufficient set and the comparable count 29.

Root cause (not just a stale assertion): the E ROW emitted by
`collectAlm05ECorrespondence` carries ONLY `{ vocabularyEqual, elmTagCount }`.
Re-declaring the relation would therefore let the cell be accepted on
**vocabulary equality alone** — which the ACT states is explicitly
insufficient. The declaration was reverted to `capture_insufficient` and the
manifest comment now records exactly what was executed and what the
re-declaration requires.

After the revert: `53 pass / 0 fail, 192 expect() calls` across validator +
provenance + the new E:Q05 witness.

## 6. Residual (recorded explicitly)

1. **Relation re-declaration requires E-row facts.** The E row must carry the
   runtime-projection comparison (e.g. admission result, execution disposition,
   result class, presentation/recovery, and agreement with the D row) before
   `E:Q05` can move off `capture_insufficient`; `ALM05_CORRESPONDENCE_KEYS`
   expected facts and the four capture-insufficient/comparable assertions must
   be updated with it.
2. **Explicit relation kind recorded:** `E:Q05` remains
   `capture_insufficient` (manifest.ts:561) with the executed-witness and
   re-declaration prerequisites documented inline.
3. No production, model, oracle, corpus or Elm byte was changed.
