# 01 — W0 RED observations against the real pre-repair production modules

Probe: `w0/red-probe.ts` → `w0/red-probe-output.txt` (bun 1.4.4, exit 0).
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (real adapter, registry,
classifier, plan-fact functions and the real concrete vscode binding driven with a
vscode stub + in-memory documents). No host launch, no install, no file mutation.

| ID | Priority | Finding | W0 verdict | Observed pre-repair fact |
| --- | --- | --- | --- | --- |
| R1 | P0 | registry binding ignores the validated plan | **REPRODUCED** | `first: outcome=committed dispatches=1`; `second(DIFFERENT PLAN, same id+baseline): outcome=committed duplicateObservation=true dispatches=1` — a DIFFERENT plan inherited the prior plan's terminal receipt while pending AND after terminal. Positive controls correct: same-plan replay → `duplicateObservation=true`, 1 dispatch; independent ids → 2 dispatches. `reserve(uri,inc,v)` has no plan parameter at all. |
| R2 | P1 | concrete binding reports its own local pre-native check as a receiving-side guard observation | **REPRODUCED** | `baseline_version=1 live_version=2` → `applyEdits result={"acknowledgement":"rejected","receivingGuardRejected":true} native_edit_invocations=0`. Bare-false control: `{acknowledgement:"rejected"} native_edit_invocations=1` → `rejected_unknown`. |
| R3 | P1 | LF-only line model + `undefined` collapsed to `false` | **REPRODUCED** | CRLF identity-via-normalized-newline: `validate=ok`, `isPlanNoOp=false`; `baselineLines_seen_by_LF_split=["alpha\r","beta"]`; `resultLines=["alpha","beta"]`. Out-of-range plan: `isPlanNoOp=undefined` → adapter boolean projection `planIsNoOp=false` → classifier `committed` (an UNKNOWN fact reported as a known changing effect). LF identity/change positive controls correct (`true`/`false`). |
| R4 | P2 | two C1-C1 documents say 24 focused tests while the suite has 26 | **CONFIRMED** | `grep -c '^\s*it(' revision-conditional-editor-mutation.test.ts` = 26 at ENTRY. Correction recorded in this successor report only; the frozen predecessor documents were not rewritten. |

Reuse check: no equivalent fix existed at ENTRY (all three defects reproduced against the
actual committed source), so all three were repaired; nothing was marked NOT_REPRODUCED.
