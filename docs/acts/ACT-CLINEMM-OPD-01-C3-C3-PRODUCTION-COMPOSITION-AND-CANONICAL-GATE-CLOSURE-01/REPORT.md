# ACT-CLINEMM-OPD-01-C3-C3 — Production Composition and Canonical Gate Closure

**ACT_ID** `ACT-CLINEMM-OPD-01-C3-C3-PRODUCTION-COMPOSITION-AND-CANONICAL-GATE-CLOSURE-01`
**EPIC** OPD-01 Operator Pause Diagnostics
**DATE** 2026-12-21
**PREDECESSOR** ACT-CLINEMM-OPD-01-C3-C2-SEMANTIC-CORRESPONDENCE-AND-CANONICAL-QUALIFICATION-CLOSURE-01

## Disposition

**D2 — OPD01_C3_C3_QUALIFICATION_PARTIAL** (useful executed evidence, named unclosed scope).

`OPD01_OVERALL=D2`, `DURABILITY=NOT_DELIVERED`, `INCIDENT_EXPORT=NOT_DELIVERED`, `LIVE_QUALIFICATION=PENDING_OPERATOR`.

## Custody (W0 admission)

- Root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, branch `main`.
- ENTRY HEAD `fbd2118b54290ed99bd7391dbd01104b45fd5af9`, TREE `12f6ac90d9ded25b678f0ab29988521aa63b7e66`.
- Clean tracked/index (`git status --porcelain` empty); no active git operation (`index.lock`, `rebase-*`, `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG` absent).
- Protected stashes PRESERVED untouched: `stash@{0} daf01-wip`, `stash@{1} WIP on main: b2bf0c6c1`.
- 12 prunable foreign worktrees PRESERVED untouched.
- Predecessor C3-C2 `SHA256SUMS` verified BYTE-EXACT: 8 formal artifacts + `REPORT.md` + 6 evidence files all OK.
- Pinned toolchain (via `path:./tools/formal-verification`): dafny 4.11.0, z3 4.16.0, node 22.22.3; bun 1.4.4.

## PRODUCTION_RUNTIME_DELTA = NONE

No source defect was demonstrated in this ACT, so no production change was made. **No production source file was edited.** All changes are ACT-owned formal-verification artifacts + this evidence.

## W1a / Q1 — Fresh artifact + freshness guard

- `bun run verify:sdk-artifact-freshness` -> outcome `FRESH_AFTER_REBUILD`, `ok=true`, subjectHead `fbd2118b…`, subjectTree `12f6ac90…`, bun 1.4.4, vitest 4.1.1.
- closureOrder `[@cline/shared, @cline/llms, @cline/agents]`.
- Resolved compiled artifacts (real paths):
  - `@cline/agents` -> `sdk/packages/agents/dist/index.js` sha `61f400a6ff1440cb…`
  - `@cline/shared` -> `sdk/packages/shared/dist/index.js` sha `4d42c32427ae9df6…`
  - `@cline/llms` -> `sdk/packages/llms/dist/index.js` sha `c5251ee2d61d8a4a…`
- receiptDigest `5834d998a5b8f97abed3b4f18df4c0255f5c39e18d90ba0e8c65ccf9a1718332`. Raw: `evidence/w1a-freshness-receipt.json`.
- Canonical freshness guard negative/positive test: `bun test factory/scripts/sdk-artifact-freshness.test.ts` -> **24 pass / 0 fail** (includes AFV-02 stale-source-rebuilt, AFV-04 modified/missing artifact, G01/G02/C2-G01/C2-G02 refuse-then-accept, C2-Q01 launcher refusal).
- **Important finding (W3)**: predecessor C3-C2 manifest hardwired `artifact:shared-dist = c4e30949…`; the fresh rebuild yields `4d42c324…` though `sdk/packages/shared` source is byte-identical to predecessor tree `aa9d02bcb` (`git diff` empty). A historical dist hash must NOT be hardwired; the successor manifest is SOURCE-BOUND only.

## W2a / P1 — independently optional accounting fields

Pre-model-change executable control against INCUMBENT kernel + incumbent oracle (REAL_PRODUCTION_SEAM + SYNTHETIC_REAL): `evidence/incumbent-mixed-validity.txt`.
- Result: **incumbent mismatches 2/4**.
  - MIXED-E10 (5.5 | -1 | NaN | 2 | 3 | 4): production omits ONLY the invalid scalars, preserves valid siblings `[episodeRecoveryLimit=2, runRecoveryCharged=3, runRecoveryLimit=4]` + stopReasonCode; incumbent oracle passes raw `5.5`/`-1` through -> MISMATCH.
  - ONE-INVALID-MISSING: production omits only `unproductiveRoundThreshold`; oracle behaves differently -> MISMATCH.
  - ALL-VALID match; ALL-INVALID match (masking B01m).
- Correction (successor model): `Detail` is the FIELDWISE projection (`OptScalar = Absent | Present(v)`, `Project`/`ToOpt`); one malformed scalar no longer discards valid siblings; link prerequisite (unique same-run same-evaluation) and omission when absent/ambiguous UNCHANGED.

## W2b / P1 — bind owner to independently expected occurrence

- Premise from actual production source (source-backed): accepted identity `TurnStateWriterIdentity {writerId, taskId (= sessionId per SdkController.writerIdentity), epoch, interruptionOccurrence?}`. `TurnStateTracker.buildPauseReason` stamps taskId/epoch and calls `resolvePauseCause(identity.writerId, identity.interruptionOccurrence)` from the SAME identity. Resolver wired as `resolvePauseCauseForWriter(writerId, getActiveSession()?.sessionId, expectedOccurrence)` (SdkController.ts:2513). Coordinator binds `interruptionOccurrence` per accepted transition (immediate: messageTranslatorState.turnInterruptedOccurrence(); deferred: marker.interruptionOccurrence). Therefore the expected occurrence is a field of the SAME accepted writer identity that stamps the owner — NOT a free parameter.
- Correction (successor model): expected occurrence DERIVED from accepted owner `ExpectedOf(owner)` for Deposit/Advance, and from the current deferred marker run for ReleaseDeferred; free `exp` parameter REMOVED.

## W2 — successor formal subject (verified)

- Model: `tools/formal-verification/verification/opd01c3c3.terminal-application-authority.dfy` (sha256 `f0cda86b…`), module `Opd01C3C3TerminalApplicationAuthority`.
- `dafny verify` -> **70 verified, 0 errors**; `dafny audit` -> **0 findings** (`evidence/dafny-model-verify.txt`, `evidence/dafny-model-audit.txt`).
- 10 mutants M1–M10 each REJECTED by `dafny verify` with an expected SEMANTIC postcondition failure (not parse/type): `evidence/dafny-mutants.txt` (10 postcondition errors).
  - M9 (owner-expected unbound) falsifies QF4b W2b; M10 (invalid scalar discards siblings) falsifies QF3/QF5 W2a.
- Historical C3-C2 artifacts remain byte-exact (untouched).

## W3 — source-bound correspondence (executed)

- `tools/formal-verification/verification/opd01c3c3.formal-verify.ts` -> **29/29 rows PASS** (`evidence/correspondence.txt`). Oracle sha256 `25cbe6ac…`.
- Rows: A01 (verify/audit), A02 source-bound manifest (12 source subjects; NO hardwired dist hash), B01a–r (18 production-vs-oracle fieldwise detail), MV1–MV4 W2a mixed-validity, W2b owner-bound expected (oracle-level), QF4a idempotence, D02a/b real TurnStateTracker publication, QF7 selection coherence.
- **Canonical gate**: OPD is NOT a registered kernel in `tools/formal-verification/gate/kernels.ts`; there is no native OPD gate stage. The OPD layer is executed through this identity-bound correspondence runner with receipts.

## W4 — regression / hygiene

- OPD host suites: 4 files, **29/29 tests PASS** (`evidence/opd-host-suites.txt`).
- `bun run verify:repository-hygiene` -> PASS (23267 tracked paths, 0 ephemeral root fixtures).
- (extension typecheck and canonical gate outcomes recorded in the terminal ledger settlement.)

## P1–P10 status

- P1 partial (freshness + guard + real resolver/tracker/publication; real agent-runtime producer NOT driven).
- P2/P4/P5/P8/P9 covered at the resolver/oracle/tracker seam (SYNTHETIC_REAL records injected).
- P3/P6/P7 (real producer, detail-only ablation, real React render/action) **NOT_EXECUTED**.
- P10 host suites 29/29 + hygiene PASS.

## Unclosed scope (reopen conditions)

1. Real producer witness: drive the actual `agent-runtime` terminal application boundary -> real `translateRunFinished`/adapter -> controller/coordinator ingress (Q1 steps 3–5). REOPEN: build that fixture.
2. W1b/Q2 real accepted-owner / supersession / deferred-marker-replacement executable witness at the real controller/coordinator ingress (current coverage is oracle-level + trackers seam only). REOPEN: drive real SdkController/coordinator.
3. W1c/Q2b isolated detail-only ablation (RED/GREEN) — NOT_EXECUTED. REOPEN: ACT-owned disposable ablation.
4. W1d/Q6 real React TaskHeader + ActionButtons render/action dispatch — NOT_EXECUTED. REOPEN: real component mount harness.
5. Canonical gate registration for an authoritative OPD kernel + full canonical adversarial run — OPD not registered; full roster gate attempted. REOPEN: register OPD kernel.

## Evidence class disclaimer

Any `SYNTHETIC_REAL`/`REAL_PRODUCTION_SEAM` label above is NOT `LIVE`. No paid provider, no live UI, no VSIX/dogfood used.
