# ACT-CLINEMM-VE-BRQ-04-B-C1 — Compatibility matrix, schema policy, closure map

## 1. Actual older-reader discriminator (C01) — executed, not reconstructed

Old reader = pre-B source from Git `2241cab06` compiled with elm 0.19.2 to
`/tmp/brq04bc1/old/task-work-ledger.js` (sha256 `3df8edf8…`).
New reader = current source compiled to `/tmp/brq04bc1/new/task-work-ledger.js`
(pre-repair `916e3718…` == predecessor artifact; post-repair `ad0c6a32…`).
Both driven through the ACTUAL `restore_snapshot` path (`Codec.modelDecoder`)
with a SYNTHETIC relative-shaped snapshot emitted by a synthetic `Harness.elm`
through the real `Transition.apply` + `Codec.encodeModel`.

| Fixture | Reader | schemaVersion | Outcome | Semantic readback |
| --- | --- | --- | --- | --- |
| relative-shaped (pre-repair emit) | OLD pre-B | 3 | **ACCEPTED** | item.criterion `<ABSENT>`, receipt.criterion/relativeResult/relativeBinding `<ABSENT>`, verdict `verified`, source `host_observation` — **relative PASS silently downgraded to an absolute receipt** |
| relative-shaped (pre-repair emit) | NEW (pre-repair) | 3 | ACCEPTED | `baseline_relative` / `pass` / full binding preserved |
| relative-shaped (post-repair emit) | OLD pre-B | 4 | **REFUSED** | `snapshot_schema_unsupported:4` |
| relative-shaped (post-repair emit) | NEW (post-repair) | 4 | ACCEPTED | `baseline_relative` / `pass` / full binding preserved |

Cause: BRQ-04-B emitted additive `criterion`/`relativeResult`/`relativeBinding`
in schema **v3** while retaining the incumbent `verified`/`host_observation`
vocabulary. A pre-B v3 reader (`Decode.map7` receipt decoder, no `criterion`)
accepted the record and dropped the relative fields — semantic erasure.

## 2. Schema write/read/rollback policy

| Schema | Role | Writer | Reader |
| --- | --- | --- | --- |
| v2 | legacy | — | deterministic upgrade to v3 (unchanged) |
| v3 | **legacy, absolute-only** | all-absolute model keeps v3 | refuses relative state at decode (`legacyVersionCarriesRelativeState`) and at `upgradeSnapshot` |
| v4 | **relative-capable** | emitted whenever ANY baseline-relative state is present (`effectiveSchemaVersion`) | adopted verbatim; per-receipt criterion/result/binding validated (`validateReceipt` / TS `snapshotValid`) |
| other | unsupported | — | explicit `SnapshotSchemaUnsupported` / `snapshotValid=false` |

- **Forward**: a current reader understands v2 (upgrade), v3 (legacy) and v4.
- **Backward**: an old v2/v3-only reader REFUSES v4 (executed above) — no silent
  erasure, no unsupported downgrade.
- **Rollback**: a v3 snapshot is never rewritten to v4 gratuitously; ordinary
  BRQ-disabled users stay v3. A v4 record cannot be downgraded to v3 (would be
  refused at decode on reintroduction).
- **Missing criterion on genuine legacy v2/v3**: incumbent `absolute` semantics.
  No absence/default fallback on a version-incompatible new record.

## 3. Elastic files changed (SUBJECT)

- `apps/vscode/elm/task-work-ledger/src/Domain.elm` — `relativeSchemaVersion=4`,
  `relativeStateShouldBeV4`, item/receipt relative-state helpers (exposed).
- `apps/vscode/elm/task-work-ledger/src/Codec.elm` — `effectiveSchemaVersion`
  (v4 iff relative state) in `encodeModel`/`encodeProjection`;
  `legacyVersionCarriesRelativeState` decode refusal.
- `apps/vscode/elm/task-work-ledger/src/Transition.elm` — `upgradeSnapshot`
  accepts v4 verbatim, refuses v3-with-relative, keeps v2 upgrade.
- `apps/vscode/src/sdk/task-work-ledger/contracts.ts` —
  `TWL_SUPPORTED_SCHEMA_VERSIONS=[2,3,4]`, criterion/relative constants,
  `snapshotValid` relative-state validation + helpers.
- `apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts` — `TWLRelativeBindingJson`,
  optional `criterion`/`relativeResult`/`relativeBinding` on item/receipt types.
- `apps/vscode/elm/task-work-ledger/tests/Brq04bc1SchemaBarrierTest.elm` —
  C02/C03 round-trip witnesses; wired into `scripts/test-elm.sh`.
