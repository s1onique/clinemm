# ACT-CLINEMM-OPD-01-C3-C4 — Terminal Ingress and Owner Authority Qualification

- **ACT_ID**: `ACT-CLINEMM-OPD-01-C3-C4-TERMINAL-INGRESS-AND-OWNER-AUTHORITY-QUALIFICATION-01`
- **DATE**: 2026-12-21
- **PREDECESSOR**: `ACT-CLINEMM-OPD-01-C3-C3-PRODUCTION-COMPOSITION-AND-CANONICAL-GATE-CLOSURE-01`
- **DISPOSITION**: **D1 — `OPD01_C3_C4_HOST_TERMINAL_INGRESS_SOURCE_QUALIFIED`** (bounded host/runtime D1; `OPD01_OVERALL=D2`)
- **PRODUCTION RUNTIME DELTA**: **NONE** (qualified participant bytes unchanged; see §6)
- **Classification**: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (real `AgentRuntime`, real stagnation policy/decision, real trace sink, real retention in the COMPILED `@cline/core` dist artifact, real `RuntimeEventAdapter`, real coordinator/tracker/resolver; ONLY the model transport is a deterministic scripted `AgentModel`). NOT LIVE (no paid provider, no UI, no VSIX/dogfood).

## 1. Identity and custody

| Item | Value |
| --- | --- |
| ENTRY HEAD | `651f5cb0fed7931953c660ffedc5d62f97adf499` |
| ENTRY TREE | `045484559b1607d8aa8eb68850ef862e36128312` |
| SOURCE_SUBJECT_HEAD | `7ed553fbde53e9eabfbe4d1e5c642043cb2bede9` (ACT-owned tests/tooling/evidence commit; qualified participant bytes unchanged; supersedes the earlier ACT-owned commits `75aad6c604bedf3c62a1b750d9dcb5c6a8b0431e` and `ef3008ef00054f3aed4a9ca3f7629ca2d6832d7f`) |
| SOURCE_SUBJECT_TREE | `12924720427653e7ddd255e4e8a536b060ae60e2` |
| FINAL identity | committed at the evidence-only follow-up commit that adds this binding (recorded in the work-ledger attestation); qualified participant bytes unchanged (report/SHA256SUMS only; no source, test, route-config or evidence bytes change) |
| Branch / workspace | `main`, `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Tracked tree at ENTRY | clean (`git status --short` empty) |
| Frozen C3-C3 custody | `shasum -a 256 -c docs/acts/ACT-CLINEMM-OPD-01-C3-C3-.../SHA256SUMS` → all OK (predecessor report, evidence, oracle, harness, manifests, M1–M10 mutants, model `f0cda86b215235009b44e621540452b50eea60f7c4f5626d30a3299e201dddcd`) |

Predecessor formal bytes are byte-exact and untouched. No Dafny run, no canonical gate run, no full adversarial roster in this ACT (frozen checksums suffice for custody; C3-C5 owns the registered gate).

Qualified participant source bytes (unchanged):

| File | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/opd01c3c3.terminal-application-authority.dfy` | `f0cda86b215235009b44e621540452b50eea60f7c4f5626d30a3299e201dddcd` |
| `apps/vscode/src/sdk/turn-abort-origin.ts` | `3a29d52cfb8170c54c418c4f6535b98371363e44db084ea616badde2ea5b7bf6` |
| `apps/vscode/src/sdk/model-behavior-trace-runtime.ts` | `dd38d2004233f9ac4e71e5ba062f6361b27da02166101e1cd58cba66bf5d8905` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `d74c4ac0d10f2cd58bfedbd96064e90f6b9d1f7e25d149658661ffc552381973` |
| `sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts` | `c22929b5258598e40ed29353124f43af87879b475e7fbbf0b3fe15916190bf05` |
| `sdk/packages/agents/src/agent-runtime.ts` | `d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f` |

ACT-owned delta (tests / route config / guard-control tooling only):
`apps/vscode/src/sdk/__tests__/opd01c3c4.terminal-ingress-owner-authority.test.ts`,
`apps/vscode/vitest.config.opd01c3c4.ts`,
`tools/formal-verification/verification/opd01c3c4.route-control.ts`,
plus the base-route exclusion entry in `apps/vscode/vitest.config.ts` (the base `@cline/core` stub
is a DIFFERENT module instance, so the base vitest route never runs this witness).
`apps/vscode/tsconfig.json` is byte-identical to ENTRY: an earlier revision excluded the witness
from the base tsc (deep relative import outside `rootDir` → TS6059); that was withdrawn once the
witness loaded the REAL `RuntimeEventAdapter` through a runtime-resolved absolute module path, so
the base `tsc --noEmit` now typechecks the witness itself (0 ACT-owned errors).

## 2. G1 — Selected artifact route (W1)

**Route config**: `apps/vscode/vitest.config.opd01c3c4.ts` — identical to the base config EXCEPT
`@cline/core` is aliased to the COMPILED artifact `node_modules/@cline/core/dist/index.js`
(realpath `sdk/packages/core/dist/index.js`), `setupFiles: []` (the base setup imports the
stub-only `resetModelsFileState`), include = the ACT witness only, and the base-exclude entry for
this file removed (this dedicated route is its owner). The base config aliases `@cline/core` to
`src/test/cline-core-vitest-stub.ts` — a DIFFERENT module instance; the ACT route makes producer,
sink, retention and resolver share ONE instance.

**Freshness guard command** (canonical guard CLI, explicit supported route):

```
bun factory/scripts/sdk-artifact-freshness.ts \
  --config apps/vscode/vitest.config.opd01c3c4.ts --base-dir apps/vscode \
  --specifiers '@cline/shared,@cline/llms,@cline/agents,@cline/core'
```

**Receipt** (`evidence/w1-freshness-receipt.json`): `outcome=FRESH_AFTER_REBUILD`, `ok=true`,
`subjectHead=651f5cb0…`, `subjectTree=04548455…`, closure order `@cline/shared → @cline/llms →
@cline/agents → @cline/core` (canonical dependency order, all build status 0).

| Specifier | kind | realpath | fileSha256 |
| --- | --- | --- | --- |
| `@cline/shared` | compiled-dist | `sdk/packages/shared/dist/index.js` | `c4e30949e075304a46f89fd7b6ebf72449b0779d43fb9544c610b1409b412718` |
| `@cline/llms` | compiled-dist | `sdk/packages/llms/dist/index.js` | `b5d3a9a85d21a7e9c0eef0c957177e38333d8e52307e2bf81b322ab44baf113e` |
| `@cline/agents` | compiled-dist | `sdk/packages/agents/dist/index.js` | `3824b5d1f6722b526b2dcb5efc20f282b0d26e53defc476130aeb7fc7fe57d96` |
| `@cline/core` | compiled-dist | `sdk/packages/core/dist/index.js` | `51d5de5f72aa5ec94cd4ef273ad411a220a6e36efd3455eb4acd925b62358542` |

**Selected import match (executed witness)**: the ACT fixture test
`the ACT route's @cline/core resolves to ONE compiled dist module instance (the freshness receipt
artifact)` asserts (a) realpath of the aliased dist ends with `/sdk/packages/core/dist/index.js`,
(b) `getSdkAbortCauseSnapshots()` imported via the route alias is the SAME array object as the
direct import of that compiled file (module-instance identity — a stub/source-direct module
would return a different object), (c) `@cline/agents` realpath is `sdk/packages/agents/dist/index.js`.
The witness ran against the freshly rebuilt artifacts (the suite was re-run after the rebuild).

**Negative + positive controls** (`tools/formal-verification/verification/opd01c3c4.route-control.ts`,
`evidence/w1-route-control.txt`, exit 0):
- PASS positive: the fresh receipt re-verifies against live state (`reverifyReceipt` → null).
- PASS negative: modified `@cline/core` artifact content identity → refused (`artifact content changed for @cline/core: …/sdk/packages/core/dist/index.js`).
- PASS negative: divergent `@cline/core` realpath (the source stub) → refused (`artifact realpath changed for @cline/core: …/cline-core-vitest-stub.ts -> …/sdk/packages/core/dist/index.js`).
- PASS negative: the DEFAULT gate-owned profile refuses the widened 4-specifier ACT route (`UNSUPPORTED_ROUTE ok=false`) — the ACT route is an explicit separate route; the default profile and its 24/24 contract are untouched.

**Guard suite**: `bun test factory/scripts/sdk-artifact-freshness.test.ts` → **24 pass / 0 fail** (182 expect() calls, `evidence/w1-guard-suite.txt`).

`AFV_SELECTED_CORE_AND_PRODUCER_ROUTE = PASS`.

## 3. G2 — Real producer → adapter → coordinator → tracker/retention → committed publication (W2)

Fixture: `apps/vscode/src/sdk/__tests__/opd01c3c4.terminal-ingress-owner-authority.test.ts`.
Command: `cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.opd01c3c4.ts`
→ **11 passed (11)**, exit 0 (`evidence/g5-act-fixture.txt`). Observed identities:
`evidence/w2w3-observed-identities.jsonl` (captured with `OPD01C3C4_OBSERVATION_FILE`).

**W2 immediate** (real `AgentRuntime` + production policy 5/2/4 + `createHostExecutionProgressClassifier`
+ `decideExecutionStagnationTermination`; model transport is the ONLY substituted boundary):

- producer `status=aborted`, termination reason `execution_stagnation_recovery_exhausted`, `rounds=15`, `runId=run_UwLFFb8-` (minted by the runtime)
- the producer's own `run-finished` event translated through the REAL `RuntimeEventAdapter` → `done.reason=aborted`, `done.runId === producer.runId` (never hand-written)
- ingress: `SdkSessionEventCoordinator.handleSessionEvent` (`agent_event`) → `setTurnPhase` → `TurnStateTracker` → `resolvePauseCauseForWriter(writerId, activeSessionId, expectedOccurrence)`
- committed: `phase=resumable`, `writerId=session-event-turn-complete-interrupted-resumable`, `cause=execution_stagnation_exhausted`, `sourceOccurrence=run_UwLFFb8-`, label `Paused due to stagnation`, detail `{stopReasonCode: execution_stagnation_recovery_exhausted, finalUnproductiveRounds: 5, unproductiveRoundThreshold: 5, episodeRecoveryCharged: 2, episodeRecoveryLimit: 2, runRecoveryCharged: 2, runRecoveryLimit: 4}` (the fixture's real six accounting values from the actual policy)
- retention snapshot present for the producer runId (`snapshots: ["run_UwLFFb8-"]`)

**W2 deferred (Q5)**: with `hasRunningBackgroundJobForOwner()=true` the ingress deposits the deferred marker and commits NO terminal phase; after the owned job settles, `reevaluateDeferredContinuation()` releases it exactly per policy → `phase=resumable`, same writerId, `cause=execution_stagnation_exhausted`, `sourceOccurrence=run_oJbwlKtJ`, same detail `{… finalUnproductiveRounds: 5 …}`.

**W2 negative** (LABELED narrower seam — records driven through the REAL retention observability API, not a second producer run): a request-only record with counts and NO applied terminal → `unavailable`; a terminal with `stagnationTerminalOutcome="not_applied"` → `unavailable`. No fabricated known stagnation reason.

## 4. G3 — Accepted-owner / supersession authority (H1–H5, W3)

All through the REAL coordinator/ingress/tracker/resolver harness wired as `SdkController` wires it
(`getActiveSession().sessionId` supplies the session; `writerIdentity` carries taskId/epoch/interruptionOccurrence;
the resolver is given the active session, not a test parameter).

- **H1**: same accepted application A: re-resolution returns the same `cause/sourceOccurrence/detail` (idempotent, no consumed cache); a duplicate `done` for A leaves `phase=resumable` and the identical pauseReason (no unrelated pause).
- **H2**: retained A (`run_ihdC_IoD`) is in retention; B runs with tracing unarmed → B has NO retained applied evidence → ingress yields `cause=unavailable` (A cannot donate). Then B's own retained applied evidence (`run_gJ6zsrMY`) → `sourceOccurrence=run_gJ6zsrMY`, never A, with B's own detail.
- **H3**: B committed; a late/foreign A terminal event through the REAL ingress is refused by the committed `resumable` phase (straggler guard) — B's `sourceOccurrence` (`run_gmeQnGLs`) unchanged; a foreign-SESSION event (`1797830000001_opdc4B`) changes nothing; an epoch bump (`epoch=1`) + unknown occurrence → `unavailable`; a foreign session lookup → `unavailable`.
- **H4**: deferred A marker deposited; epoch bump supersedes the deferral; `reevaluateDeferredContinuation()` discards the stale marker (no phase commit, no reason, no resume). Then legitimate B's own marker releases exactly once → `phase=resumable`, `cause=execution_stagnation_exhausted`, `sourceOccurrence=run_NF2e21Mw` (not A); a second re-evaluation is a no-op (`second_reevaluation_same_reason=true`).
- **H5**: accepted manual cancel (`controller-cancel-task`) → `operator_interruption`; a runtime-interrupted writer with an unknown occurrence → `unavailable` (never manual); resume (`controller-resume-task`, phase `streaming`) clears the old reason (`pauseReason` undefined), continuation eligibility preserved.

Undischarged premise: none observed at this boundary. `TaskHeader`/`ActionButtons`/webview dispatch
is NOT in scope here (C3-C5).

## 5. G4 — Detail-only causal discriminator (W4)

Frozen committed C3 source was used; the ONLY delta was a scoped ablation in
`apps/vscode/src/sdk/turn-abort-origin.ts` (`linkedRequestPayload`): numeric-presence + last request
of the same run instead of exact evaluation identity (`stagnationTerminalEvaluationSeq` match) and
ambiguity rejection (`evidence/w4-ablation.diff`).

- before: `3a29d52cfb8170c54c418c4f6535b98371363e44db084ea616badde2ea5b7bf6`
- ablated: `1d70903a05b65f59b58035e54752d2793e6b20e01b5e52b7f88f2fa59bb10f95` (`evidence/w4-ablated-source.sha256`)
- **RED** (`evidence/w4-ablated-red.txt`, exit 1): exactly ONE test failed —
  `W4 detail-only discriminator > wrong evaluation with distinct valid sibling counts OMITS counts but keeps the known headline`
  with `AssertionError: expected 4 to be undefined` at the detail assertion (`finalUnproductiveRounds`)
  — the earlier assertions in that test (cause `execution_stagnation_exhausted`, `sourceOccurrence=run_w4_wrong_eval`,
  `detail.stopReasonCode=execution_stagnation_recovery_exhausted`) had ALREADY passed, so this is a
  DETAIL-join RED, not a missing-cause/transport failure.
- restored: `git checkout -- apps/vscode/src/sdk/turn-abort-origin.ts` → `3a29d52c…` (`evidence/w4-restored-source.sha256`), **GREEN** 11/11 (`evidence/w4-restored-green.txt`).
- valid control: unique correctly-linked evaluation → all six counts `{5,5,2,2,2,4}`.
- mixed control: `{5.5, -1, NaN}` invalid fields individually omitted, valid siblings preserved
  (`episodeRecoveryCharged:2, episodeRecoveryLimit:3, runRecoveryLimit:4`), no fabricated zero.

## 6. G5 — Gates, receipts, ledger

| Gate | Command | Result |
| --- | --- | --- |
| OPD prior host suites (4 files) | `vitest run --config vitest.config.ts` on opd01c1/opd01/opd01c2/opd01c3 | **29/29 PASS** (`evidence/g5-opd-host-suites.txt`) |
| ACT fixture | `vitest run --config vitest.config.opd01c3c4.ts` | **11/11 PASS** (`evidence/g5-act-fixture.txt`) |
| Guard suite | `bun test factory/scripts/sdk-artifact-freshness.test.ts` | **24/24 PASS** (`evidence/w1-guard-suite.txt`) |
| Repository hygiene | `bun run verify:repository-hygiene` | **PASS** — 23309 tracked paths, 0 ephemeral root fixtures (`evidence/g5-repository-hygiene.txt`) |
| Extension tsc | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` | 1 pre-existing UNRELATED baseline error (`darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts(211,10) TS2322`); **0 ACT-owned errors** (`evidence/g5-extension-typecheck.txt`) |
| Changed-participant lint | `biome lint` on the ACT test (apps/vscode config), ACT route config, ACT route-control script (root config) | clean (`Checked 1 file … No fixes applied` ×3) |

Host child verification (work ledger, executed by the host against the committed working copy):

- `repository-hygiene` — **verified**, host receipt `executable-evidence:cmd_mxwxuw9hqr0rubcq` (verdict
  `verified`, revision 216).
- `extension-typecheck` — **unverified / cause `fail`**, host receipt
  `executable-evidence:cmd_mxwybkdvec4o7dm9` (exit code 2; command
  `bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`).
  The ONLY diagnostic is the pre-existing UNRELATED baseline error
  `src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts(211,10) TS2322`
  (`CommandDecision["source"]` gained `host_mode_all_opaque_authority_indeterminate` in ancestor commit
  `85efe8a31` (2026-12-20); that foreign test file is unchanged since `38876d66b` (2026-08-30) and is
  byte-identical at ENTRY `651f5cb0`). 0 ACT-owned errors. Recorded in the work ledger as an explicit
  blocker on the `extension-typecheck` child: clearing it requires an operator-authorized repair of that
  out-of-scope foreign test file (FORBIDDEN here: production runtime delta NONE) or a baseline-tolerant
  host check definition.

Base-config sync: only `apps/vscode/vitest.config.ts` keeps an exclude entry for this witness (the base
`@cline/core` stub is a different module instance, so the base route cannot satisfy the route-identity
witness). `apps/vscode/tsconfig.json` is byte-identical to ENTRY — the witness loads the real
`RuntimeEventAdapter` through a runtime-resolved absolute path instead of a static deep import, so it
typechecks under the base project. The ACT route removes that one exclude entry from its inherited list.

**Production runtime delta: NONE** — no production source file changed; the ablation was restored byte-exact.
No production counterexample was observed, so no formal requalification is indicated.

## 7. Remaining work (C3-C5) and overall status

- **C3-C5 remaining**: real React `TaskHeader` / `ActionButtons` / resume dispatch and conservation;
  canonical OPD kernel registration + adversarial execution against the frozen qualified subject;
  full EPIC integration; durability/provenance export.
- **OPD01_OVERALL = D2**; **DURABILITY = NOT_DELIVERED**; **INCIDENT_EXPORT = NOT_DELIVERED**;
  **LIVE_QUALIFICATION = PENDING_OPERATOR**.
- **Reopen conditions**: an observed production counterexample invalidating a modeled premise
  (would require formal requalification — none here); or a selected-route artifact mismatch at
  re-verification (`opd01c3c4.route-control.ts`).
