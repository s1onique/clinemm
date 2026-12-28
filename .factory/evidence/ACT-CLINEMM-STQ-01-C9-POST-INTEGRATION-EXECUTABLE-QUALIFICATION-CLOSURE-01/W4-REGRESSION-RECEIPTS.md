# ACT-CLINEMM-STQ-01-C9 — W4 REGRESSION RECEIPTS

ACT: `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
Subject: `QUALIFYING_HEAD = 14fbc4322a978728d0e4cc2e497871bbaf327371`.
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`.

Every run below used the incumbent explicit route
`env -C apps/vscode ~/.bun/bin/bun x vitest run --config vitest.config.stq01c3.ts <exact files>`
(no default suite selection, no unfiltered broad include).

## 1. Executed regressions

| Suite | Observed result |
| --- | --- |
| `task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts` (STQ-01 C1 parent / G-family) | **1 file, 7 passed (7)** — including `G06 RECOVERABLE NON-TERMINAL` (fresh PASS on the integrated subject) and `G06 POSITIVE RECOVERY` (fresh executable PASS bound to the advanced subject, then completion) |
| `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` + `task-work-ledger.c5.w3.2-correspondence.test.ts` + `task-work-ledger.c8.w2.denial-publication-conservation.test.ts` | **3 files, 26 passed | 1 skipped (27)** — the skipped test is the env-gated `STQ01C3_GATE_ABLATION` opt-in ablation arm (classification preserved, not a silent pass) |
| `task-work-ledger.c5.w3.3-correspondence.test.ts` (incumbent E3.1 correspondence) | **1 failed** — same `request_superseded` admission denial as the C7 witnesses (see `W2-CORRESPONDENCE-AND-CONNECTED-WITNESSES.md` §4 for the established cause) |
| `task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts` + `task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts` | **2 files, 3 failed (3)** — preserved RED, same cause |
| Repository hygiene gate | **PASS** (`29645 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`) |
| Canonical extension typecheck | **exit 0** (no TypeScript diagnostic) |
| Dafny verify / audit / mutants | see `W1-FRESH-DAFNY-VERIFY-AUDIT-MUTANTS-AND-ORACLES.md` |

## 2. Not executed in this ACT (honest scope statement)

The ACT named further incumbent regressions (the C6 actual-result R1/R2/R4
suites, the C5 W3.5 suite, the directly affected E3.1 pinned authority suites,
and the pre-existing hbclo01 / hbop01 / hbocp01 blocked-outcome baseline
suites). They were **not** executed here, because the ACT is already terminally
blocked on a named external prerequisite (the Elm 0.19.2 rebuild of the compiled
E3.1 kernel artifact) and every E3.1-family suite that depends on the
independent-result-drain admission would fail for the same stale-artifact cause
rather than provide independent information. No claim is made about their
status on this subject; they remain a reopen obligation, not a waived baseline.

A zero-selection PASS was never reported anywhere in this ACT.
