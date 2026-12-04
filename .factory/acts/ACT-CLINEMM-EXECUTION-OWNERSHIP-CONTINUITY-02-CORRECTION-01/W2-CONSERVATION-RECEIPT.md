# W2 — FOCUSED CONSERVATION AND SOURCE CLOSURE (CORRECTION-01)

ACT: `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01`
All commands run from `apps/vscode` unless stated. Every result below is an observed
exit status, not an inference.

---

## A. Executed gates

| Gate | Command | Result | Classification |
|---|---|---|---|
| New lifecycle witness (3) | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/execution-ownership-continuity02-c01.deferred-lifecycle.test.ts` | **3 passed (3)**, `EXIT=0` | SYNTHETIC_REAL |
| Original EOC02 witnesses (4) | same config, `...execution-ownership-continuity02.eoc02-synthetic-real.test.ts` | **4 passed (4)**, `EXIT=0` | SYNTHETIC_REAL |
| Terminal continuation (10) | same config, `...background-command-terminal-continuation01.btcont01.test.ts` | **10 passed (10)**, `EXIT=0` | SYNTHETIC_REAL |
| Awaiting-followup guard family (5) | same config, `...background-command-awaiting-followup-guard01.bcafg01-synthetic-real.test.ts` | **5 passed (5)** (file-level) | SYNTHETIC_REAL |
| Controller composition (44) | same config, `src/sdk/SdkController.test.ts` | **44 passed (44)**, `EXIT=0` | SYNTHETIC_REAL |
| Post-commit combined re-run (17) | EOC02 + EOC02-C01 + BTCONT01 on the committed tree | **3 files passed, 17 passed (17)**, `EXIT=0` | SYNTHETIC_REAL |
| Typecheck | `bun x tsc --noEmit` (direct, exit captured to file; **not** piped) | **`TSC_EXIT=0`**, log **0 bytes** | REAL |
| Security gate | `bun run verify:repository-hygiene` (`factory/scripts/check-repository-hygiene.ts`) | **`HYGIENE_EXIT=0`**, `15941 tracked paths, 0 ephemeral root fixtures` | REAL |
| Ledger | `leamas ledger validate` | **`ledger validation PASSED`** | REAL |
| Live (in-extension) | — | `NOT_EXECUTED` | NOT_EXECUTED |

## B. Pre-existing failure baseline, discriminated (not assumed)

`src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01.test.ts` returns
**13 failed | 11 passed (24)** in this environment. That family was NOT accepted as
"pre-existing" by assertion; it was discriminated against the entry tree:

1. current (repaired) run → failure list captured;
2. the single production file was reverted to `HEAD`
   (`git checkout -- apps/vscode/src/sdk/sdk-session-event-coordinator.ts`),
   the same file re-run;
3. `diff baseline-fails repaired-fails` → **`IDENTICAL_FAILURE_SET`** (13 vs 13);
4. the file was restored from the pre-revert copy and verified byte-identical
   (SHA-256 `ca573bbc94c8cffdfc50eeb41439cb6e604230ef64e680a74f727af30e5f3d17`,
   `+93 / −1`), and later the committed blob equalled the working-tree blob
   (`git rev-parse HEAD:…` == `git hash-object …`).

**Consequence.** These 13 failures are environmental/harness-incompleteness in the
`run_commands` integration path (`JSON Parse error: Unexpected EOF` from the tool
result, `expected +0 to be 1` wake counts). They are unchanged by this ACT, are NOT
ACT-owned, and were deliberately not repaired (out of scope).

## C. Commit

| Property | Value |
|---|---|
| Commit | `06860d3c478fb3149d60b79d4f2fa91a7908e95a` |
| Subject | `fix(sdk): fail closed on unattributable running jobs at the deferred handoff boundary` |
| Files | 12 (`+2626 / −1`) |
| Tree | clean immediately after the commit (`git status --short` empty) |
| Blob identity | committed `sdk-session-event-coordinator.ts` blob `78336aa1…011a` == working-tree blob |

`SUBJECT_HEAD` was **discovered**, never predicted, and the pre-commit hook
(gitleaks + biome `--write`) was allowed to run: the post-commit combined re-run above
is the evidence that the committed bytes — not the pre-hook working tree — still produce
GREEN.

## D. Claim corrections (mandatory, recorded verbatim)

- **No-job handoff is not user-follow-up qualification.** `EOC02-CONSERVATION-C05`
  proves only that the absence of outstanding autonomous work still permits
  `awaiting_followup`. It does NOT exercise, and must never be cited as, an explicit
  operator follow-up turn.
- **Regression equivalence is not direct execution.** The 4 EOC02 witnesses, the 10
  BTCONT01 witnesses, the 5 BCAFG01 witnesses and the 44 controller-composition
  witnesses are independent suites; that they pass together is regression evidence,
  not direct execution of every conservation scenario this ACT discusses.
- **The EOC02 predicate has a bounded scope.** It repairs jobs whose owner identity is
  *observed* as unknown (`ownerSessionId == null`) in the authoritative active map, at
  the `done` boundary and now at the discharge boundary. It does NOT repair arbitrary
  identity drift (a wrong-but-present owner), and it does NOT repair hosts that wire
  neither `hasRunningBackgroundJobForOwner` nor `getActiveJobOwnershipSnapshot`
  (the known `OC3` gap: Hub/Remote omit both, so the predicate is inert there).
- **Historical incident causality remains unproven:**
  `ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`.

## E. Outstanding

- W3 exact-head artifact from this committed subject.
- W4 live qualification contract (the repaired *discharge* branch and the repaired
  *done* branch are both still unexercised in a live extension host).
