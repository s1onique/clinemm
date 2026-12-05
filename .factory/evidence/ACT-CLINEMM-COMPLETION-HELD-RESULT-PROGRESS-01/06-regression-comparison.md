# CHRP-01 - baseline vs repaired regression comparison by failing-test identity and failure signature

**Item:** `chrp01-regression-comparison`

The existing receipt `04-w4-qualification.md` compared the two regression suite sets by
AGGREGATE COUNTS only (`7 failed / 27 passed (34)` and `11 failed / 80 passed (91)`, each
reported as IDENTICAL between the stashed-repair baseline and the repaired tree).
This artifact compares the same suite sets by **failing-test identity** and
**failure signature** instead, from the vitest JSON receipts listed below.

## Method

- Baseline = the qualified production repair temporarily reverted to its parent
  (`git show 83c774c67^:apps/vscode/src/sdk/background-notify-coordinator.ts`) - the same
  stashed-repair method the existing qualification receipt used.
- Repaired = the unmodified committed tree (production file unchanged from `83c774c67`).
- The production file was restored after each baseline run; `git diff --name-only` for
  `apps/vscode/src/sdk/background-notify-coordinator.ts` is EMPTY afterwards.
- Failure signatures are normalised (ANSI stripped, volatile hex ids and numbers masked)
  so that an unchanged signature compares equal across runs.

## Receipts

| file | run |
| --- | --- |
| `06-set1-baseline.json` | SET1, repair reverted |
| `06-set1-repaired.json` | SET1, repaired tree |
| `06-set2-baseline.json` | SET2, repair reverted |
| `06-set2-repaired.json` | SET2, repaired tree |


## SET1 (BCB01 + BCB01-C/C2/C3/C4 + PCCA01 + BCCA)

Aggregate counts (what the existing receipt compared):

| run | total | passed | failed |
| --- | --- | --- | --- |
| baseline (repair reverted to `83c774c67^`) | 42 | 35 | 7 |
| repaired (`83c774c67` in tree) | 42 | 35 | 7 |

### Failing-test identity + signature comparison

| failing test identity | baseline signature | repaired signature | verdict |
| --- | --- | --- | --- |
| `background-completion-barrier01-correction02.bcb01-c2.test.ts :: BCB01-C2 — CORRECTION02 — real production consumer seam > Unit — command_status Path B drains non-notify observations > BCB-21: command_status on terminal notify=false job drains observation exactly once` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01-correction02.bcb01-c2.test.ts :: BCB01-C2 — CORRECTION02 — real production consumer seam > Unit — command_status Path B drains non-notify observations > BCB-22: command_status does NOT drain when state=running (no terminal fact delivered)` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01-correction02.bcb01-c2.test.ts :: BCB01-C2 — CORRECTION02 — real production consumer seam > Unit — command_status Path B drains non-notify observations > BCB-23: command_status idempotency — second call on already-drained observation is a no-op` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01-correction02.bcb01-c2.test.ts :: BCB01-C2 — CORRECTION02 — real production consumer seam > Unit — command_status Path B drains non-notify observations > BCB-24: command_status owner-mismatch — stale session cannot drain observation` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01-correction02.bcb01-c2.test.ts :: BCB01-C2 — CORRECTION02 — real production consumer seam > Unit — command_status Path B drains non-notify observations > BCB-25: REAL integration — run_commands + command_status → barrier releases → exactly 1 commit` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01.bcb01.test.ts :: BCB01 — background-completion barrier over task-owned jobs > Integration — production tool path > BCB-INT-01: real run_commands + CommandJobManager → barrier holds on running aggregate` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-completion-barrier01.bcb01.test.ts :: BCB01 — background-completion barrier over task-owned jobs > Integration — production tool path > BCB-INT-02: real run_commands notify=true + command_status (Path B) → barrier holds then releases` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |

### Verdict

- shared failing identities with IDENTICAL signature: **7**
- shared failing identities whose signature CHANGED: **0**
- BASELINE-ONLY failures (fixed by the repair): **0**
- REPAIRED-ONLY failures (newly introduced by the repair): **0**


## SET2 (HTEC01 + observation-capacity discriminators + BCNT01 + BCCOC01 + CCHSP01-04)

Aggregate counts (what the existing receipt compared):

| run | total | passed | failed |
| --- | --- | --- | --- |
| baseline (repair reverted to `83c774c67^`) | 91 | 80 | 11 |
| repaired (`83c774c67` in tree) | 91 | 80 | 11 |

### Failing-test identity + signature comparison

| failing test identity | baseline signature | repaired signature | verdict |
| --- | --- | --- | --- |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > correction01: real terminal reasons + fast-path control > BCNT-DEADLINE-01 coordinator consumes deadline_exceeded terminal reason -> wake (cancel + deadline paths equivalent)` | `AssertionError: expected +<n> to be <n> // Object.is equality` | `AssertionError: expected +<n> to be <n> // Object.is equality` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > correction01: real terminal reasons + fast-path control > BCNT-DEADLINE-02 coordinator deadline_exceeded wake-eligibility (same path as tool consumer)` | `AssertionError: expected +<n> to be <n> // Object.is equality` | `AssertionError: expected +<n> to be <n> // Object.is equality` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > correction01: real terminal reasons + fast-path control > BCNT-FAST-01 fast-completion (state=exited within wait budget) produces zero wake (correction01 P1-1)` | `AssertionError: expected '[Command exited with code <n>]' to contain 'fast'` | `AssertionError: expected '[Command exited with code <n>]' to contain 'fast'` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > correction01: real terminal reasons + fast-path control > BCNT-NATURAL-01 natural subprocess exit fires exactly one wake` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > correction02: SdkController closure transport + real deadline terminalization > BCNT-DEADLINE-03 real CommandJobManager deadline fires deadline_exceeded -> wake (production tool path)` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | `SyntaxError: JSON Parse error: Unexpected identifier "Command"` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > run_commands integration > BCNT-01 notify=true natural terminal -> exactly one queued wake` | `AssertionError: expected +<n> to be <n> // Object.is equality` | `AssertionError: expected +<n> to be <n> // Object.is equality` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > run_commands integration > BCNT-04 newer turn same task -> notification survives queue delivery` | `AssertionError: expected +<n> to be <n> // Object.is equality` | `AssertionError: expected +<n> to be <n> // Object.is equality` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > run_commands integration > BCNT-05 different task -> discarded (owner_mismatch)` | `AssertionError: expected undefined to be defined` | `AssertionError: expected undefined to be defined` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > run_commands integration > BCNT-09 explicit cancel -> wake (terminality is the trigger)` | `AssertionError: expected +<n> to be <n> // Object.is equality` | `AssertionError: expected +<n> to be <n> // Object.is equality` | **IDENTICAL** |
| `background-command-notify-on-terminal01.bcnt01.test.ts :: ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01 > run_commands integration > BCNT-RED-01 (SYNTHETIC_REAL_UNWIRED): notify=true + terminal event produces zero wakes when coordinator is intentionally disconnected` | `SyntaxError: JSON Parse error: Unexpected EOF` | `SyntaxError: JSON Parse error: Unexpected EOF` | **IDENTICAL** |
| `held-terminal-eviction-conservation01.htec01.test.ts :: ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01 / HTEC-01 / Bounded correction gates > CAP-CONSERVATION-01/02: a 129th terminal fact refused by the cap remains drainable through the BCB's explicit capacity_drop disposition (no completion stall after eviction)` | `AssertionError: expected 'recorded' to be 'at_capacity' // Object.is equality` | `AssertionError: expected 'recorded' to be 'at_capacity' // Object.is equality` | **IDENTICAL** |

### Verdict

- shared failing identities with IDENTICAL signature: **11**
- shared failing identities whose signature CHANGED: **0**
- BASELINE-ONLY failures (fixed by the repair): **0**
- REPAIRED-ONLY failures (newly introduced by the repair): **0**

