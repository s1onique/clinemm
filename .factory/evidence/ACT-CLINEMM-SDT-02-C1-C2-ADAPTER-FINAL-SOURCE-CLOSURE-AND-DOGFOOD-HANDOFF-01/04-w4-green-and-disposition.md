# 04 — W4 focused GREEN, conservation, gates and disposition

## Focused GREEN (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL)

```
$ (apps/vscode) bun x vitest run --config vitest.config.ts src/sdk/revision-conditional-editor-mutation.test.ts
✓ src/sdk/revision-conditional-editor-mutation.test.ts (41 tests)
Tests  41 passed (41)
```

* The prior 26 observations are conserved (26 → 41). The suite's existing Fixture now declares
  the host-observed `eol` (default `"lf"`) and reports `nativeInvoked`, because the fixture
  DOES invoke its modelled native primitive — a truthful modelling correction, not a weakened
  expectation. One expectation was corrected: the later readback after a guarded rejection now
  correctly observes the CONCURRENT operator version (2), not the pre-rejection version.
* New witnesses added (15): same-id/different-plan conflict after terminal and while pending,
  same-plan replay control, mutable-borrow conservation across the await, canonical plan
  identity, typed local pre-native refusal with zero native invocation, unobservable
  invocation → `unknown`, bare-false still `rejected_unknown` with readback supplying no
  cause, LF/CRLF proven no-change/proven change, unsupported/mixed EOL → explicit `unknown`,
  accepted+unknown → `accepted_change_unknown`, CRLF no-op through the real adapter.

## Conservation checks

* No new save call, no disk fallback, no formatter registry entry, no profile/default change:
  the source delta adds no `save`, no `workspace.fs`, no formatter registration; the concrete
  binding still only calls `boundEditor.edit(...)`. `REVISION_CONDITIONAL_LIMITS` unchanged.
* HAA-03 disk-revision preflight and the incumbent write-scope/approval path are untouched
  (`evaluateEditMutationScope` call unchanged; approval still must bind to the operation id).
* Only one document is bound per host instance; a different editor/document cannot become the
  subject.
* SDT-02 formatter activation remains HOLD until SDT-02-C2: the adapter stays internal and
  default-inactive; no model-facing tool, no formatter, no wire field was added.
* Reverted-shape check: no `assume`/`axiom`/`verify false` in the successor model (audit 0).

## Mandatory gates (run against the committed subject)

| Gate | Command | Result |
| --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | see `w4/repository-hygiene-committed.log` |
| extension typecheck | `bun x tsc --noEmit -p tsconfig.json` (in `apps/vscode`) | see `w4/extension-typecheck-committed.log` |
| Dafny verify | see `03` | 40 verified, 0 errors, exit 0 |
| Dafny audit | see `03` | 0 findings, exit 0 |
| correspondence | `python3 compare-rows-c2.py` | CORRESPONDENCE_PASS 117+24 rows |
| isolated negative controls | three `*.mutation.ts` | exit 1 each, discriminating |

## Disposition

**D1 SDT02_C1_C2_ADAPTER_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY** — R1–R3 corrected, required
proof/audit/production correspondence and the host gates pass, source-bound host guard and
authority premises recorded. SDT-02-C2 consumer admission **GO**. Native/LIVE qualification
**NOT_EXECUTED** (this is not a relabelling of C1-C1's missing native witness).
