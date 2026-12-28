# AAR-01-C3 W3 — fresh bound capture, oracle and strict correspondence

Subject: committed content at `1a85d3e21` (W2b HEAD); working tree clean for
every bound file at capture time.

## Fresh capture (one checker invocation, actual children)

- ORACLE: `dafny run --target:py <aar01c3.correspondence-harness.dfy copied with
  the frozen C1 model into a temp dir>` → exit 0, signal null, spawn error null,
  stdout SHA-256 `a416f7675fd18d46ae2b2cc1058b5c0dceb3a29c739887ee3d8a68b673b38ac0`
  (5 verified, 0 errors; ten `AAR01C3_ROW|` rows: 5 keys × 2 arms).
- OBSERVED: `bun --cwd apps/vscode node_modules/vitest/vitest.mjs run --config
  vitest.config.ts src/sdk/aar01c2.measured-receiving.witness.test.ts` → exit 0,
  signal null, spawn error null, stdout SHA-256
  `08ee7ce2fee6f9c743cef3ca71f1da88c04d46c38308b939dbdcb3d0fe173a2b`,
  single emission SHA-256
  `3377aceafdcc57da719fdd4c2d9a5f507bfaa09b8ddf6bce622b7b3e34f570e1`.
- verifier counts are actual dafny output; the wrapper's intermittent
  `CONTAINMENT_UNAVAILABLE` diagnostic is NOT containment success.

## Strict correspondence result (shared path)

- verdict: **PASS**
- expected matched fields 50 / matched 50 (5 keys × 2 arms × 5 fields)
- errorCount 0
- committed-blob binding: TRUE for all 12 bound files (worktree blob ==
  `HEAD:<path>`), including the qualifying witness, the frozen C1 model, the
  C3 harness, the C3 checker and the frozen C1/production subject files.
- controls: 30 controls / 12 families (C01..C12); every control rejected by
  its declared intended cause.
- one-site guard ablation: probe exit 0, ablated probe `errorCount: 0`
  (50/50 matched → control survives without the guard), source bytes
  byte-identical after (SHA-256 unchanged), control rejected again on rerun.

## Per-key decision/binding correspondence (actual, projected)

| key | arm | parseState | decision | armBound | supplementObeys |
| --- | --- | --- | --- | --- | --- |
| P01 | baseline | Complete | ask | false | true |
| P01 | repaired | Complete | allow | true | true |
| P03 | baseline | Complete | allow | true | true |
| P03 | repaired | Complete | allow | true | true |
| N02 | baseline | Complete | ask | false | true |
| N02 | repaired | Complete | ask | false | true |
| N02B | baseline | Complete | ask | false | true |
| N02B | repaired | Complete | ask | false | false |
| N07 | baseline | Complete | ask | false | false |
| N07 | repaired | Complete | ask | false | false |

`inputs` matched exactly for all ten rows (the oracle's declared input encoding
equals the canonical encoding rebuilt from the ACTUAL captured arm inputs).

## N07 bounded residual (honest domain statement)

The observed N07 refusal classes are
`["path-authority-unbound", "composition-leaf-refusal"]`. The unchanged C1
model has no redirect/leaf-refusal vocabulary. The model row was built WITHOUT
a `hardFloor` premise (no premise asserted from the observed ASK): its single
observed path-bearing leaf `host_safe_ls:["apps/cli"]` is simply unbound in the
observed evidence, and `literalInventoryComplete=false` matches the observed
incomplete literal inventory (no supplement produced in either arm). The
model therefore reaches `ask` on the SAME unbound-literal predicate that the
runtime reports as `path-authority-unbound`; the surplus
`composition-leaf-refusal` class is an unreformed runtime detail and is NOT
claimed to be represented by the model.

## Raw data

- `w3-correspondence-report.json` — full checker report (children receipts,
  blob binding, 30 controls with intended causes, ablation).
- `w3-formal-verify-audit.json` — fresh verify/audit counts and inherited
  mutant citation.
