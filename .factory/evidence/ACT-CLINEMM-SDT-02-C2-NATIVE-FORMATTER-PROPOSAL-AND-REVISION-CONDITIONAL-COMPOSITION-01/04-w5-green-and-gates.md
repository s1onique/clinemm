# 04 — W5 focused GREEN, host gates and disposition

## Focused GREEN (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL)

```
$ (apps/vscode) bunx vitest run --config vitest.config.ts \
    src/sdk/native-document-formatter.test.ts \
    src/sdk/revision-conditional-editor-mutation.test.ts
 ✓ src/sdk/revision-conditional-editor-mutation.test.ts (41 tests)
 ✓ src/sdk/native-document-formatter.test.ts (16 tests)
 Test Files  2 passed (2)
      Tests  57 passed (57)
```

`w5/focused-tests.log`. The 41 adapter observations are the predecessor's qualified suite
(lineage preserved). The 16 new formatter witnesses cover:

* Registered `format_document` end-to-end through the host fixture: admission → provider
  proposal → original-revision-bound plan → guarded adapter → typed result; one admitted
  effect; no shell/save/other-document mutation; schema/tool-name/profile registration.
* Valid no-change proposal (`no_op`); `undefined`/`null`/`[]` provider results distinguished
  from a proven no-op (`provider_no_result` / `no_edits_offered`); disabled/untrusted route;
  provider throw; cooperative cancel → late proposal discarded; no auto-install/fallback.
* Baseline revision change during the awaited provider → old proposal NOT rebound
  (`rejected_stale`); same URI reopened / subject-unavailable across await refused; newer
  text and existing independent edit preserved. Fixture after-capture rejection is labelled
  SYNTHETIC_REAL, not native.
* Invalid/malformed UTF-16/ranges/overlap/equal-position/oversized/cross-document/unsupported
  EOL → `proposal_invalid`, no partial apply; identity encoding RED→GREEN; envelope frozen
  across awaits.
* Pending duplicate at provider and mutation ack refused; same id + changed plan refused;
  unknown receipt with unchanged revision not retried; independent valid operation positive;
  actual dispatch counters; no stale receipt reuse.

## Mandatory host gates (run on the committed subject — see committed log files)

| Gate | Command | Result |
| --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0 (`w5/repository-hygiene.log`) |
| extension typecheck | `bun x tsc --noEmit -p tsconfig.json` in `apps/vscode` | exit 0, 0 errors (`w5/extension-typecheck.log`) |
| dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | OK, 10 switches inventoried (`w5/dogfood-feature-conservation.log`) |
| Dafny verify/audit | see `03` | 34 verified / 0 errors; 0 audit findings |

## Disposition

**D1 SDT02_C2_NATIVE_FORMATTER_SOURCE_QUALIFIED_DOGFOOD_HANDOFF_READY** — identity correction
and the actual model-facing `format_document` route are implemented through the qualified
conditional-mutation adapter; trusted provider-host and guarded mutation premises are
source-qualified; mandatory Dafny verify/audit, production correspondence and isolated
negative controls pass; focused and host gates pass. Dogfood handoff GO. This is NOT a
LIVE/native qualification.

## Evidence classes

* REAL_PRODUCTION_SEAM / SYNTHETIC_REAL: focused suite, W1 identity probe, observed-rows
  emitter, negative-control mutants (real production modules + controlled fixtures).
* STRUCTURAL: source-level conservation checks, host guard premise, provider identity
  UNKNOWN.
* NATIVE / LIVE: none executed in this ACT.
