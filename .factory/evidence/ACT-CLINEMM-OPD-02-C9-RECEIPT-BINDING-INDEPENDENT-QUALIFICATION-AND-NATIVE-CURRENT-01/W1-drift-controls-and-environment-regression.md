# W1 — drift controls and the external pinned-environment regression

ACT: `ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01`
Item: `c9-w1-receipt-binding`

## 1. Drift control — 14 of 16 arms GREEN, on real bytes, on isolated scratch

`tools/formal-verification/verification/opd02c9.drift-controls.ts` executed in the pinned shell on
clean `HEAD 80be60ebe49a7ba947981e3cd6e5659abce05cc2`. The arms mutate ONLY the runner's own
outside-repo scratch; no tracked working-tree file is mutated.

| Arm | Observed |
| --- | --- |
| baseline_green | `verdict=ADMITTED_GREEN` |
| driver_real_bytes_retained | `sha=553f693b2312 bytes=137213` |
| driver_clean_passes_guard | clean driver passes |
| driver_bytes_really_changed | `new_sha=2dd9f9865657 new_bytes=137240 was=137213` |
| **driver_drift_detected** | `DRIFT_DRIVER_CHANGED:2dd9f986…!=553f693b…` |
| artifact_replaced_same_path | `new_sha=ae89c313aedc was=774c7ed461e4` |
| **artifact_replacement_detected** | `DRIFT_ARTIFACT_CHANGED:ae89c313…!=774c7ed4…` |
| **artifact_disappearance_detected** | `DRIFT_ARTIFACT_DISAPPEARED:…/c9transport.js` |
| closure_self_consistent | `closure_files=26` |
| **closure_drift_detected** | `C9_CLOSURE_DRIFT:tools/formal-verification/flake.lock:a2069f6b…!=28f6276b…` |
| closure_absence_detected | absent closure member refused |
| tracked_closure_unmutated | tracked closure still 26 members |
| fresh_rerun_still_green_after_scratch_mutation | **RED** — see §2 |
| fresh_rerun_semantics_unchanged | **RED** — see §2 |
| totals | `c9drift_FAILURES=2 c9drift_ALL_PASS=false` |

Honest classification: this is a REAL byte-level drift witness on isolated scratch, NOT a
mid-invocation injected drift inside a running dispatch. It proves the RB3 guards re-read actual
disk bytes and sizes against the retained identity (driver, compiled artifact, closure) and
refuse a changed, replaced or vanished file.

## 2. The two RED arms are an EXTERNAL environment regression, not a C9 defect

The second (fresh) invocation inside the drift control refused pre-collection. The refusal is
NOT `DIRTY_CLOSURE_REFUSED`: `git status --porcelain` was empty then and is empty now. The
actual observed refusal on a **clean** subject is:

```
step=build-transport-oracle exit=3 stdout_bytes=59 stderr_bytes=1038
C9_REFUSAL C9_TRANSPORT_BUILD_EXIT:3
C9_REFUSAL C9_TRANSPORT_RUN_EXIT:1
C9_REFUSAL C9_POLICY_ORACLE_ADMISSION:STEP_NOT_CLEAN:build:3
C9_REFUSAL C9_EXPECTED_TRANSPORT_RAW_ABSENT
```

The `dafny build` step now fails with:

```
Error: Cannot find module 'bignumber.js'
Require stack: - /Volumes/.../clinemm-fourth/[stdin]
    at [stdin]:5:19
Node.js v22.22.3
BUILD_EXIT=3
```

Root cause, established by direct filesystem observation:

| Fact | Observed |
| --- | --- |
| `tools/formal-verification/node_modules` | a **symlink** → `/nix/store/4493vqhcxh9d7kar6cgdyrs1hhr2pi0i-source/node_modules` |
| that nix store path | **ABSENT** (`store path absent`) |
| `tools/formal-verification/node_modules/bignumber.js/package.json` | **ENOENT** |
| nix store entries matching `bignumber` | **0** of 33,039 entries |
| repo-root / `apps/vscode` / `sdk` / `apps/cli` `node_modules/bignumber.js` | ENOENT (never present there) |
| git tracking of that path | untracked; `.gitignore:4 node_modules` |

So the pinned dependency set the frozen toolchain relies on (`tools/formal-verification/
package.json` pins `bignumber.js 9.3.1` and `lemmascript 0.6.21`) is no longer resolvable on
this host: its nix store backing was garbage-collected mid-session. The regression appeared
after the GREEN replay on `42de868e`; the same command that succeeded at that commit now fails
with `build exit=3` on the unchanged source.

This is an **external prerequisite**, not a C9 defect and not caused by any committed C9
change: no tracked file differs (`git status --porcelain` empty), the C9 sources are byte-exact
as they were for the GREEN run, and the drift arms touched only outside-repo scratch.
`nix develop --offline --no-write-lock-file path:./tools/formal-verification` cannot restore it
offline (the store path is gone), and installing a dependency is outside this ACT's authority
(`No tool install, unpinned bare PATH/lock change or omission`).

## 3. What is NOT established

- The "fresh re-run after controlled drift" arm is NOT GREEN, for the external reason above.
- Any further execution of the C9 runner, C8 runner, C6/C7 gates or the Dafny formal work
  (W3 cardinality: fresh per-file verify AND audit, affected semantic mutants) is blocked by
  the same missing pinned dependency, because they all require a successful
  `dafny build --target:js` or the pinned shell's node/vendor resolution.
- Therefore W1 is NOT settled and W2/W3 cannot start on this host in this state.
  `EXACT_REOPEN_CONDITION`: restore the pinned nix store path backing
  `tools/formal-verification/node_modules` (so `bignumber.js 9.3.1` resolves), then re-run
  `opd02c9.drift-controls.ts` and `opd02c9.trusted-invocation.ts`.

## 4. Delivered and independently re-verifiable on the committed bytes

Committed C9 evidence that was executed GREEN *before* the regression, on the exact committed
source: C9 receipt-bound invocation (`c9_compared_rows=261`,
`c9_observed_records=262`, `c9_verdict=ADMITTED_GREEN`), the 23-arm control corpus
(`c9ctl_ALL_PASS=true`), and the disjoint independent replay (`c9replay_ALL_PASS=true`). These
remain true statements about those commits; they are not re-asserted for the current
environment state.
