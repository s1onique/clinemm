# W1 — comparator P0 closure (bounded qualification-code repair)

ACT: ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01

Disposition of this slice: **W1 EARNED** — R1–R4 RED reproduced on the preserved
baseline, bounded repair applied, R1–R4 GREEN plus 33/33 adverse controls refusing.
`PRODUCTION_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` · `TWL_DELTA=NONE`.
`VSIX=NOT_EXECUTED` · `INSTALLED_LIVE=NOT_EXECUTED` · `LIVE_GUI=NOT_EXECUTED` · `PUSH=NONE`.

## Preserved baseline

| Item | Value |
| --- | --- |
| Baseline commit (W0) | `16f85672ff3247f0065deb3a2a9c52899d74ffe2` / tree `0fb15ef23139066676a81093cf90ef3965d35063` |
| Baseline comparator | `69fc8c2a62883a554e58d79ad158228d9855f9bba094dc2026bd00b3e28f5f37` |
| Baseline adverse controls | `4ada2586c46acc0772f75832839760ff2c168afd584589b5ab69e3630439901f` |
| Frozen roster | `a0081c22b38cf421e5cc1c56862c8e72a7362e5eea6aa541c9d5cbd8f15dba04` (unchanged) |
| Frozen harness | `95d52180eacd123d4e4008b54ed7aac4336125ca543186f5a627334e1704e9b0` (unchanged) |
| Frozen model | `1879288f586d285eddddc616b04a64624058e68f891053a319329a9646a1da94` (unchanged) |
| Toolchain | bun `1.4.4` rev `1.4.4+38afee6c8` at `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` |

## W1a — RED on the preserved baseline (actual comparator, not a replica)

Probe: `tools/formal-verification/verification/lri01c2c2.comparator-witness-controls.ts`
importing the ACTUAL `lri01c2.correspondence-compare.ts` and the ACTUAL
`extractFrozenRoster(FROZEN_CORRESPONDENCE_PATH)`; true 49 canonical keys,
separately constructed synthetic control rows; no production observation claimed.

```
[witness] roster: 49 canonical keys, 49 distinct
[witness] FAIL R1 mismatched sourceDigest :: required=REFUSE observed=ACCEPTED (pass=true agreedCount=49 discrepancies=0)
[witness] FAIL R2 missing required outcome fields (both sides) :: required=REFUSE observed=ACCEPTED (pass=true agreedCount=49 discrepancies=0 incompleteOutcomeRows=49)
[witness] FAIL R3 expected foreign rosterDigest :: required=REFUSE observed=ACCEPTED (pass=true agreedCount=49 discrepancies=0)
[witness] FAIL R4 C06 protectedStateBefore/After (valid, complete) :: required=ACCEPT observed=REFUSED (row C06.listFleet.protectedStateConserved: unknown outcome field protectedStateBefore)
[witness] witnesses=4 satisfied=0 failed=4
EXIT=1
```

## W1b — the bounded repair (qualification code only)

Faults fixed at their causes, not only the four fixtures:

1. **Trusted subject and artifact binding.** `RequiredSubject` carries every
   binding with no optional load-bearing field: `sourceDigest`, `rosterDigest`,
   `harnessDigest`, `oracleArtifactDigest`, `collectorArtifactDigest`,
   `oracleCollector`, `productionCollector`, `oracleInvocation`,
   `collectorInvocation`, `admittedRuntimeClasses`, `route`.
   `validateRow` now binds **both** sides to the admitted subject — a
   self-declared digest is never trusted, and matching-but-foreign digests are
   refused. The compiled oracle and the production collector are distinct
   identities (an identical collector on both sides is refused).
2. **Frozen per-case required field contract.** New
   `lri01c2c2.case-contract.ts` is the reviewable 49-key case-to-field
   specification, bound to the immutable roster by a **checked bijection**
   (`assertCaseContractBoundToRoster`): exact key bijection, exact frozen prose
   equality, and every frozen backticked token accounted for. The required
   outcome-field set is DERIVED from the entry, never hand-maintained.
   `validateRow` enforces required presence per case, no extra/unapplicable
   field, exact enum/literal values, declared `a == b` relations, and
   result/failure coherence.
3. **Prose obligations retained as typed evidence.** The frozen prose
   discriminators (counts, sentinels, route/connection identity, permission
   outcome, lifetime/handle facts) are carried in a closed per-case
   `caseEvidence` channel with declared types and relations
   (`equals` / `gt` / `lteKey`). The frozen CLOSED OUTCOME SCHEMA is NOT
   widened.
   **Recorded frozen-document incompatibility (residual):** `CORRESPONDENCE.md`
   states `listening=false` as a backticked frozen expectation token for
   `C07.direct.bun.lifetime`, but the document's own closed outcome-field table
   has no `listening` row. The fact is retained as typed case evidence
   (`caseEvidence.listening`) and its relation is still enforced; the gap is
   recorded in `CASE_CONTRACT_OUTCOME_VOCABULARY_GAPS`.
4. **F07 exact protected state.** `protectedStateBefore` / `protectedStateAfter`
   are recognised as frozen `object` outcome fields (C06 only, not nullable),
   require complete structural validity (no empty placeholder, no missing nested
   fact, no inappropriate field) and two INDEPENDENT observations (a copied
   snapshot object in both slots is refused).
5. **Normalization unchanged.** N2 still removes ONLY the frozen `observedVia`
   envelope key. No failing value, identity, failure kind, payload presence,
   session relation, ownership truth, bound/settlement or protected-state
   difference is normalized away.

**Not yet done in W1:** the strict one-to-one decoder from actual compiled
oracle output to the frozen typed case evidence (W1b.5) — recorded as residual
for W2.

## W1c — GREEN and refusal controls

```
[witness] roster: 49 canonical keys, route=COMPARATOR_CONTROL
[witness] baseline control accepted: 49/49 complete control rows agree
[witness] OK R1 mismatched expected/observed sourceDigest :: required=REFUSE observed=REFUSED (sourceDigest foreign-source-digest-NOT-THE-ADMITTED-SUBJECT is not the admitted subject control-fixture-source-digest)
[witness] OK R2 missing required outcome fields (both sides) :: required=REFUSE observed=REFUSED (required frozen outcome field echoedIdentity is MISSING)
[witness] OK R3 expected foreign rosterDigest :: required=REFUSE observed=REFUSED (rosterDigest ffff… is not the frozen roster 727689301d15…)
[witness] OK R4a C06 protectedStateBefore/After (valid, complete, independent) :: required=ACCEPT observed=ACCEPTED
[witness] OK R4b C06 protected state CHANGED after the observation :: required=REFUSE observed=REFUSED (outcome protectedStateBefore != protectedStateAfter)
[witness] OK R4c C06 protected state MISSING the after snapshot :: required=REFUSE observed=REFUSED (required frozen outcome field protectedStateAfter is MISSING)
[witness] OK R4d C06 protected state EMPTY placeholder :: required=REFUSE observed=REFUSED (protectedStateBefore is an empty placeholder (not an independent observation))
[witness] OK R4e C06 protected state SAME snapshot object in both slots :: required=REFUSE observed=REFUSED (the SAME snapshot, not independent observations)
[witness] witnesses=8 satisfied=8 failed=0
```

| Command | Exit | Result |
| --- | --- | --- |
| `bun lri01c2c2.comparator-witness-controls.ts` | 0 | witnesses=8 satisfied=8 failed=0 |
| `bun lri01c2.comparator-adverse-controls.ts` | 0 | controls=33 refused=33; baseline 49/49 |

**Original 16 controls conserved in meaning** (fixture shape adapted only):
field-mismatch, missing-row, duplicate-row, extra-key, key-substitution,
roster-digest-drift, harness-digest-drift, unexecuted-empty-outcome,
unknown-outcome-field, wrong-field-type, fabricated-empty-provenance,
missing-command-argv, invalid-evidence-class, wrong-schema-version,
null-vs-missing-conflation, partial-row-set-both-sides.

**17 discriminating integrity expansions:** both-sides-identical-foreign-source-digest,
observed-foreign-roster-digest, missing-required-subject-binding,
wrong-expected-harness-digest, forged-observed-invocation,
control-fixture-refused-as-real-evidence, both-sides-missing-required-field,
extra-unapplicable-outcome-field, wrong-f-binding, wrong-m-binding,
wrong-input-binding, wrong-typed-evidence-relation, missing-required-typed-evidence,
extra-case-evidence-key, f07-protected-state-missing, identical-collector-identity,
observed-runtime-class-not-admitted.

## Source identities after the repair

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/lri01c2.correspondence-compare.ts` | `765bcfd9948ad7417528edc37a444540607de23763873a0b3a3685d316fa5c5e` |
| `tools/formal-verification/verification/lri01c2c2.case-contract.ts` | `e0bd4df5c4707a667021d58c8077925fddcfdcef1866254deea9f6f2333b978c` |
| `tools/formal-verification/verification/lri01c2c2.comparator-control-fixtures.ts` | `7fd4edce4d49e25877a4b4ce46b3f98b82a6b19718482be452c1c05414ef87ec` |
| `tools/formal-verification/verification/lri01c2c2.comparator-witness-controls.ts` | `2caff2e5201caf74dab5fd395560c4869de8d405a8888d6bec623ff2ef65fecc` |
| `tools/formal-verification/verification/lri01c2.comparator-adverse-controls.ts` | `f40a9a3d48c2c9ee2d002f4a9d6c771c73aa09f2a71235a51918ed41beeba49a` |

**Pre-commit secret scan.** The husky `pre-commit` hook runs `gitleaks git
--pre-commit --redact --staged`, which reported 10 `generic-api-key` findings on
frozen ROSTER CASE KEYS (`C01.sameLabel.distinctIds.positive`,
`C02.ownedSuccess.published`, …) because a `key: "<high-entropy string>"` shape
matches the generic heuristic. These strings are NOT secrets: they are public
frozen case keys of the hash-locked `CORRESPONDENCE.md` that is already
committed. They were marked with the repository's ESTABLISHED inline
convention `// gitleaks:allow` (already used in
`apps/examples/desktop-app/sidecar/diagnostics.test.ts`), and the commit then
passed the hook with "no leaks found". No gate was weakened, disabled or
bypassed: the scan ran and succeeded.

Unchanged (byte-identical to their hard anchors): frozen model, frozen roster,
frozen harness, mutant generator.

## Residual / not claimed

- 49/49 real production correspondence — **NOT ACHIEVED** (0/49 observed records).
- 16/16 compiled semantic mutant divergences — **NOT STARTED**.
- native composed CQ registration / receipt / strict CURRENT — **NOT STARTED**.
- extension `check-types` RED on 8 pre-existing IEBC-owned errors (out of scope, no waiver).
- comparator P0 repair is qualification code only: no production, model or TWL change.
