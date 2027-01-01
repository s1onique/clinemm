# W1 — C8 residual discriminators and the C9 receipt-bound complete dispatch

ACT: `ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01`
Item: `c9-w1-receipt-binding`
Scope: qualification-only — additive `opd02c9.*` files plus this evidence. Frozen Dafny models,
frozen C1–C8 qualification sources, production TS/Elm, compiled vendor and TWL are byte-exact.

## 1. Executed RED — the C8 receipt does NOT bind the families it claims

Command (pinned shell, `NODE_PATH=<repo>/tools/formal-verification/node_modules`,
`XDG_CACHE_HOME=/tmp/c9x`):

```
nix develop --offline --no-write-lock-file path:./tools/formal-verification \
  --command /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
    tools/formal-verification/verification/opd02c8.trusted-invocation.ts
```

Actual output on clean `HEAD d8ea752e39462141af7ca7e8b2253c0c54c5b7e6`:

```
closure_files=23 closure_absent=0
observed_rows=49 observed_raw_sha=c3296e812235 observed_acquisitions=1
c8_family name=C1C2-baseline-policy required=56 executed=56 compared=56 passed=56 mismatches=0
c8_family name=C1C2-baseline-fields required=137 executed=137 compared=137 passed=137
c8_family name=C4-strict-readback required=19 executed=19 compared=19 passed=19
c8_compared_rows=261
c8_FAILURES=0
c8_ALL_PASS=true
c8_verdict=ADMITTED_GREEN
c8_qualifying=true
```

**RB1 reproduced.** The one identity-bound qualifying receipt serialized 49 observed rows
(12 semantic + 28 additive + 9 wrapper) while claiming 261 comparisons across six families.
The 56-row / 137-field policy observed raw and the 19 strict read-back observed values are
absent from the receipt. A 49-only observed receipt therefore coexists with
`c8_qualifying=true`.

**RB2 reproduced.** Same subject, frozen source: `opd02c8.trusted-invocation.ts` serializes
`observedRaw` at line 282, performs its post-collection admission at line 293, and then calls
`compareRowsC2` at line 335. That call acquires the policy observations
(`observeBridge`/`observeCommitted`/`observeDetail` at
`opd02c2.compiled-correspondence.ts:1169-1172`, `observeAdditiveRow` at 1245) — AFTER the
admission boundary and never entering the receipt. `observedAcquisitions` was the literal
constant `+= 1`, so the printed `observed_acquisitions=1` is not a physical-observation count.

**RB3 reproduced.** `closure_files=23`: the frozen C7 `INPUT_CLOSURE` list has no entry for the
C8 dispatcher that drives it. `postCompareReverify` is imported by C8 and never invoked, and
the transport driver / policy artifact identities were retained as strings without any
re-observation of the bytes.

**RB4 reproduced (source; no exploit claimed).** `c8CompleteInvocation` is exported, accepts a
caller-supplied `closure`, `transportRaw` and digests, and mints with a shallow
`Object.freeze`. This is a source-identified risk, not a claimed executed exploit against C8.

## 2. The versioned C9 successor (additive, no frozen byte edited)

| File | Role |
| --- | --- |
| `opd02c9.receipt-binding.ts` | C9 invoked closure; complete observed raw stream; fixed roster from the FROZEN `ROSTER_C6`/`ADDITIVE_ROSTER_C6`; PURE `comparePolicyBaselineC9` and `compareStrictC9` |
| `opd02c9.trusted-invocation.ts` | the one C9 qualifying entrypoint, process-local capability brand, acquisition phase, single pure dispatch, post-dispatch reverify, explicitly non-qualifying control path |
| `opd02c9.controls.ts` | executed control corpus |
| `opd02c9.replay.ts` | disjoint independent replay |

Closure: `C9_INVOKED_CLOSURE` = the frozen 23 entries **plus**
`opd02c8.trusted-invocation.ts`, `opd02c9.receipt-binding.ts`,
`opd02c9.trusted-invocation.ts` = **26 entries**, hashed from disk before and after the
dispatch (observed `c9_closure_files=26 frozen_closure_files=23`).

Observed raw: a TAB-separated, backslash-escaped, duplicate-aware, order-preserving record
stream `family<TAB>id<TAB>slot<TAB>value` — not a JSON object, so JSON last-key-wins cannot
silently drop a duplicate identity.

## 3. Executed C9 GREEN

`opd02c9.trusted-invocation.ts` in the same pinned shell, on clean
`HEAD 919297bbce0eab188e93a2bc9fafba58adc0d7e6`:

```
c9_closure_files=26 frozen_closure_files=23
step=dafny-version exit=0 ...   step=node-version exit=0 ...
step=build-transport-oracle exit=0 ...   step=run-transport-oracle exit=0 ...
transport_oracle_rows=31 parse_failures=0
policy_oracle_rows=56
c9_observed_records=262 observed_raw_sha=ab80a92287e1 observed_raw_bytes=27186
c9_policy_rows=56 c9_policy_fields=137 passed=137
c9_strict observed=19 refused=0 substituted=0
c9_family name=C1C2-baseline-policy required=56 executed=56 compared=56 passed=56 mismatches=0
c9_family name=C1C2-baseline-fields required=137 executed=137 compared=137 passed=137
c9_family name=C4-strict-readback required=19 executed=19 compared=19 passed=19
c9_family name=C7-semantic required=12 executed=12 compared=12 passed=12
c9_family name=C7-wrapper-publication required=9 executed=9 compared=9 passed=9
c9_family name=C4-additive+C6-length required=28 executed=28 compared=28 passed=28
c9_compare_dispatches=1
c9_logical_acquisition_phases=1
c9_compared_rows=261
c9_compared_fields=262
c9_post_dispatch_reverify_failures=0
c9_FAILURES=0
c9_ALL_PASS=true
c9_verdict=ADMITTED_GREEN
c9_qualifying=true
c9_branded=true
```

Accounting (overlap mapped, never summed as distinct observations): the 56 ROW family and the
137 FIELD family are the SAME 56 policy rows at two granularities (70 diagnosis + 25 detail +
42 typed input identity = 137). 261 = 56 + 137 + 19 + 12 + 9 + 28 is the sum of per-family
compared counts, NOT 261 distinct production observations. `c9_compared_fields=262` counts
137 policy field outcomes + 76 strict field outcomes (status / source / verdict /
value_present per obligation) + 49 gate outcomes.

## 4. Executed control corpus — 23 arms, all GREEN

`opd02c9.controls.ts` on clean `HEAD 977d80481c62023bf26193acd5e4cac6b7cbfcba`:

| Arm | Observed |
| --- | --- |
| baseline | `verdict=ADMITTED_GREEN branded=true records=262 raw_sha=ab80a92287e1` |
| omission_policy_family | `failures=137 first=C9_POLICY_OBSERVED_MISSING:W4-01-controller-cancel:bridge` |
| omission_policy_not_green | `passed=0/137` |
| omission_strict_family | `failures=76 first=C9_STRICT_OBSERVED_MISSING:W4-15-rt-stagnation-recovery:status` |
| omission_strict_not_observed | `observed=0` |
| omission_49_only_shape_is_red | frozen-C8 49-only shape yields `policy_failures=137 strict_failures=76` |
| shape_duplicate_key | `C9_OBSERVED_RAW_DUPLICATE` |
| shape_malformed_line | `C9_OBSERVED_RAW_MALFORMED` |
| shape_empty_value | `C9_OBSERVED_RAW_EMPTY_VALUE` |
| **e9_w4_16_detail_collapse** | `id=W4-16-rt-reconnaissance mismatches=1 slot=detail passed=136/137` — E9 `stagnation_reconnaissance`→`stagnation_recovery` reds exactly that detail field with the coarse diagnosis untouched |
| wrong_diagnosis_valid_shape | `mismatches=1 slots=bridge` |
| wrong_typed_input_identity | `mismatches=1 slots=inputKey` |
| strict_readback_substitution_refused | `observed=18 substituted=1` |
| strict_readback_refusal_typed | `observed=18 refused=1` |
| forgery_shallow_object | shallow frozen `{schema, verdict}` is not a capability |
| forgery_json_roundtrip | a JSON round-trip of a REAL receipt is not a capability |
| forgery_object_spread | a spread copy of a REAL receipt is not a capability |
| control_path_never_branded | `verdict=REFUSED_PRE_DISPATCH branded=false` |
| refusal_consumes_zero | `dispatches=0 rows=0 fields=0` |
| refusal_not_branded | `verdict=REFUSED_PRE_COLLECTION` |
| totals | `c9ctl_FAILURES=0 c9ctl_ALL_PASS=true` |
