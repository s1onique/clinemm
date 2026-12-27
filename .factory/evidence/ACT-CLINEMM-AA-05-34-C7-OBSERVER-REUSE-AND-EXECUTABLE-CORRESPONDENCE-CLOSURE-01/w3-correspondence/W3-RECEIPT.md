# AA-05-34-C7 — W3 FRESH COMPILED ORACLE + UNCHANGED C6 STRICT COMPARATOR

ACT: ACT-CLINEMM-AA-05-34-C7-OBSERVER-REUSE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
QUALIFICATION-ONLY. `PRODUCTION_DELTA=NONE`, `CORPUS_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`.
Evidence class SYNTHETIC_REAL. NOT LIVE.

## 1. Fresh unchanged compiled oracle (C5 harness, no edit)

- Command: `dafny run --target:py tools/formal-verification/verification/aa0534c5.correspondence-harness.dfy`
  (job `cmd_my6gfwc0e63zyc1o`), Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`, job `cmd_my6gfhxwurivvzfp`).
- Child result: `Dafny program verifier finished with 5 verified, 0 errors`; emitted all 47 rows
  (`AA0534C5_W3|<key>|...`). Fresh rows persisted at `c7-oracle-rows.txt`.
- Fresh rows SHA-256: `03cbeaddd80a88082018229237599700caa809400b39ef6852a13e256e123a22`
  (job `cmd_my6gg492sg198dkk`).
- Frozen C5 oracle rows SHA-256: `03cbeaddd80a88082018229237599700caa809400b39ef6852a13e256e123a22`
  (job `cmd_my6gg492apnnbbj8`). **BYTE-IDENTICAL** — the fresh compiled run matches the frozen 47-row values.
- Immutable source identities re-verified (job `cmd_my6gk7kfxhadpead`):
  - `aa0534c5.correspondence-harness.dfy` = `064ea0d7031d3894621efc6b14fcdf766f6d10c7678db176c23228957148e28d`
  - `aa0534c5.correspondence-adapter.dfy` = `12e67f978a2fb8813376172a9ef68cdef21d3c2d970185e3130075cbac619ac9`
  - `aa0534c4.dafny-readiness-and-effective-projection.dfy` = `389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157`
  - `aa0534c6.strict-comparator.ts` = `e64ef0063d6ac2ec98b9101e9e91b497ed072a16cf15154cfb1c1917d501c3aa`

## 2. Unchanged C6 strict comparator (fresh envelope + fresh oracle)

Invocation (job `cmd_my6gg8awp9f58pkq`, exit code 1):

```
AA0534C6_ENVELOPE=<C7 w1-observer w1b envelope> \
AA0534C6_ORACLE=<C7 w3-correspondence/c7-oracle-rows.txt> \
AA0534C6_MANIFEST=<C7 w1-observer/manifest-expected-comparator.json> \
AA0534C6_RECEIPT=<C7 w1-observer/receipt-comparator.json> \
AA0534C6_REPO_ROOT=/Volumes/.../clinemm \
~/.bun/bin/bun tools/formal-verification/verification/aa0534c6.strict-comparator.ts
```

Evidence: `w1-observer/envelopes/DNE_RUNTIME/envelope-aa0534c7-w1b-dne-run-2026-12-28t01.json`
(envelope SHA-256 `1b2d81c34e3fe4f5fe3945e2a5f0556c85313f182d1bbad0043dc3d7e1d312f2`).

### Baseline result — NOT GREEN (46/47, ONE key disagreement)

```json
{ "ok": false, "matchedKeys": 46, "fieldComparisons": 161,
  "perFamily": { "D": { "keys": 7, "fields": 29 }, "N": { "keys": 25, "fields": 73 }, "E": { "keys": 15, "fields": 59 } },
  "reasons": [
    "value_mismatch:E08:readiness:rt=UNKNOWN:or=ABSENT",
    "value_mismatch:E08:reason:rt=EFFECTIVE_CONTEXT_UNESTABLISHED:or=ABSENT" ],
  "admissionErrors": [], "bindingErrors": [], "oracleParseErrors": [],
  "envelopeDigest": "1b2d81c34e3fe4f5fe3945e2a5f0556c85313f182d1bbad0043dc3d7e1d312f2",
  "admittedKeys": 47 }
```

Zero parse/subject/run/invocation/field-missing/incomparable mismatch. The single residual is
EXACTLY TWO typed value fields on key `E08`:

| key | field | oracle (expected, immutable) | fresh C7 runtime capture (actual) |
| --- | --- | --- | --- |
| E08 | readiness | ABSENT | UNKNOWN |
| E08 | reason | ABSENT | EFFECTIVE_CONTEXT_UNESTABLISHED |

(E08 attempts=0 and starts=0 agree in both — only readiness/reason differ.)

### 35 sensitivity controls — ALL rejected as intended

`allControlsOk: true`, `controlCount: 35`. Preserved C5 names C01–C10 + X_* plus repaired C6 Q1
controls (`Q1a_dup_row_identical`, `Q1a_dup_row_conflicting_masked`, `Q1b_foreign_invocation`,
`Q1c_zero_digests`, `Q1d_dup_rowcount_property`, `Q1d_dup_fields_identical`,
`Q1d_dup_fields_conflicting_masked`) — every control `rejected=true`, `intendedMatched=true`.
The controls are independent of the E08 baseline mismatch.

## 3. E08 discrepancy — genuine, independently reproduced (NOT a C7 harness artifact)

- The frozen oracle's E08 is a harness-hard-coded typed ABSENCE
  (`Emit("E08", "readiness=ABSENT|reason=ABSENT" ...)`, comment: "The native run_commands path
  surfaces NO readiness diagnostic line (observed W1)").
- The fresh C7 capture measured the ACTUAL native receiving path (`run_commands.execute`, inert
  terminal exit code 1) and read the explicit diagnostic line
  `[toolchain-readiness] tool=dafny readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED ...`.
- Independent control (temporary probe `aa0534c7.e08-probe.test.ts`, WITHOUT any C7 `vi.mock`
  observer/substitution wrappers, removed before seal) reproduced the SAME explicit line on two
  consecutive runs (jobs `cmd_my6gilzqufkjm6ny`, `cmd_my6gjccrnee6zlf9`):
  `E08_PROBE_LINE_FOUND=true`, line readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED.
  => the C7 value is the genuine current production receiving-path output; the mismatch is NOT
  introduced by the C7 observer / derive-mock edits.
- No tuning performed: the oracle, comparator, schema and production code were NOT changed to
  force GREEN. Per the ACT, an observed field difference is reported as the exact D2 discrepancy.

## 4. Nearest lawful reopening criterion (for a successor effort)

Reconcile the E08 correspondence: either (a) re-derive the formal E08 encoding in the C5
adapter/harness so it emits the actual native receiving-path token
(`UNKNOWN/EFFECTIVE_CONTEXT_UNESTABLISHED`) rather than the typed absence — this is a
FORMAL_MODEL_DELTA change (out of this ACT's `FORMAL_MODEL_DELTA=NONE` authority); or (b) produce
an independent host-seam observation showing the native receiving path genuinely WITHHOLDS the
diagnostic line, then re-run this same strict comparator. Until one of these is authorised, the
source/correspondence closure remains OPEN (D2 residual) with the exact E08 witness above.
