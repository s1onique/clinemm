# ALM-05-C1 W3 — fresh executable D/E/R/V/T correspondence, canonical gates, corpus readback

Date: 2026-12-31 · Short ID: ALM-05-C1 ·
Subject: the repaired committed tree (HEAD 205e7fa0f at the time of these runs).

## Tool identity (observed in this session)

- `dafny --version` -> 4.11.0
- bun 1.4.4 (`~/.bun/bin/bun`), node v26.0.0 (`/opt/homebrew/bin/node`), vitest 4.1.10, tsc 5.9.3
- Every command ran with `PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"`.

## Arm disposition (honest, executed-this-session)

| Arm | What ran | Result |
| --- | --- | --- |
| **D** | `dafny run tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy --target py` | 1 verified / 0 errors; **13 oracle rows** (see `w3-d-arm-rows.txt`), identical to the predecessor D-arm roster |
| **E** | `node_modules/.bin/vitest run sdk/packages/agents/src/alm05.policy-refusal.test.ts` | **12 passed / 0 failed** — the production runtime pure helpers, strict closed decode and the real approval seam |
| **R** | same suite: real `AgentRuntime` approval path, real tool-execution negatives (Q04b/Q04c), and the real provider-visible projection (Q14/Q14b) | executed inside the 12 above |
| **V** | `vitest run src/components/chat/chat-view/utils/messageUtils.test.ts` (cwd `apps/vscode/webview-ui`) | **15 passed / 0 failed**; `getPolicyRefusedStatusLabel` renders "Policy refused" only for a trusted `policyRefusal`, never from the free-text error body |
| **T** | incumbent ALM-03 regression: 11 discovered `alm03*.test.ts` files under `apps/vscode/src/sdk/__tests__` | **11 files / 83 passed / 0 failed**, exit 0 (identical to the C6 baseline) |

## Canonical host gates (executed in this session)

| Gate | Command | Result |
| --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — 30950 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths, exit 0 |
| extension-typecheck | `bun run --cwd apps/vscode check-types` (= `bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`) | **exit 0** after the shared-package rebuild described below |

### Defect found and repaired by the extension-typecheck gate

The gate FIRST FAILED with exactly one diagnostic:

```
src/sdk/message-translator.ts(2697,41): error TS2339: Property 'policyRefusal' does not exist on type 'AgentContentEndEvent'.
```

Root cause (observed): W1 added `policyRefusal?: PolicyRefusal` to the shared **source**
(`sdk/packages/shared/src/agents/types.ts:211`), but the extension resolves `@cline/shared`
through the **gitignored build artifact** `sdk/packages/shared/dist`
(`dist/agents/types.d.ts` had 0 occurrences, `dist/index.d.ts` 0). The build output was
stale, not a source error.

Repair (no source change, no bypass): rebuilt the shared package with its own
repository-defined command `bun run build` (`BUILD_MODE=package bun bun.mts`), exit 0.
Afterwards `dist/agents/types.d.ts` has `policyRefusal`=1 and `dist/index.d.ts` has
`decodePolicyRefusal`=1, and the gate exits 0 (protos + tsc + compat + webview all clean).
`git status --short` still shows only the exempt untracked `alm05...oracle-py/` dafny
build artifact.

## Frozen 108-entry corpus — actual canonical digest readback

| Fact | Observed value |
| --- | --- |
| Path | `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` |
| sha256 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` |
| bytes | 196249 |
| row count | **108** (`occurrences` array length; denominators.positive_occurrence_rows = 108, frozen_predecessor_rows = 103, new_cohort_rows = 5) |
| expected frozen digest | `bfe3fb99…477fad` — **MATCH** |

No corpus file was modified by this ACT (`CORPUS_DELTA = NONE`).

## Q01–Q17 coverage with named subkeys — honest per-key disposition

Legend: **D** = formal oracle row; **E/R** = the 12-test production suite; **V/T** = the
15-test presentation suite / ALM-03 regression.

| Key | Subkeys | Arms observed | Disposition |
| --- | --- | --- | --- |
| Q01 | `Q01_host_pre_dispatch_refusal` | D + E/R | **DISCHARGED** — D: POLICY_REFUSED / admitted / not_started / not_executed / no_retry / no_ask / no_card / no_escalate / blocker / policy_refused. E/R: the real host pre-dispatch policy refusal is typed, actor-neutral and never asks a user. |
| Q02 | `Q02_operator_decline` | D + E/R + V | **DISCHARGED** — D: OPERATOR_DECLINED / not_admitted / card preserved / `rejected`. E/R: genuine operator decline keeps the incumbent operator-rejection rendering. V: unrelabeled. |
| Q03 (+b) | `Q03_tool_failure`, `Q03b_canceled` | D + E/R | **DISCHARGED (D) / PARTIAL (R)** — D: TOOL_FAILURE keeps `retry`; CANCELED is `no_retry`/`cancelled`. E/R Q03: a host deny carrying the operator-rejection sentence is NOT promoted to a policy refusal. |
| Q04 | `Q04_forged_untrusted_payload` (+ `Q04b` real-tool result, `Q04c` nested/text) | D + E/R | **DISCHARGED** — D: forged untrusted payload -> UNKNOWN / not_admitted. E/R: shape decode alone cannot supply trusted provenance; Q04b a REAL tool execution returning a well-shaped forged refusal gets no trusted status; Q04c nested and TEXT-equivalent claims are not promoted. |
| Q05 (+b/c) | `Q05_unknown_reason`, `Q05b_stale_occurrence`, `Q05c_stale_generation`; C1 subkeys: closed membership, authority-vs-top-level mismatch, invented decision reason | D + E/R | **DISCHARGED (D + closed membership/mismatch/invented) / PARTIAL** — D: the three stale/unknown rows -> UNKNOWN / not_admitted. E/R Q05: closed SEMANTIC membership — every authoritative reason admits, invented tokens do not. E/R Q05b: disagreement fails closed to neutral; Q05c: an invented decision reason never becomes a trusted refusal. The runtime negative for a foreign/stale occurrence + authority generation is **NOT independently exercised at the host seam** (carried residual). |
| Q06 (+b/c) | `Q06_unknown_dispatch`, `Q06b_partial_dispatch`, `Q06c_started_dispatch` | D + E/R | **DISCHARGED (D + unknown/malformed reason) / PARTIAL** — D: unknown/partial/started never project `not_executed`. E/R Q06: an unknown or malformed host reason neither claims no-start nor asks a user. The mixed-batch "already-started/unknown sibling not reclassified" runtime negative is **NOT independently exercised** (carried residual). |
| Q07 | — | code + E/R | **PARTIAL / automation N/A** — D row Q01 shows no_retry/no_ask/no_card/no_escalate. The active refusal consumer path offers no automatic retry/escalation route; absence established on the consumer/code, not by a general retry engine. No live model-adherence claim. |
| Q08 | — | — | **NOT_EXECUTED (carried residual)** — no duplicate-callback/replay runtime witness was added by C1; the predecessor had none either. |
| Q09 | — | D (model obligation) | **PARTIAL (model) / NOT_EXECUTED (runtime)** — the model M11 `EquivalenceRequiresWitness` is proved and mutation-killed under W2; the runtime "unproven equivalence stays unknown" positive is not separately driven. |

| Q10 | — | — | **NOT_EXECUTED (carried residual)** — no independent authorized alternative + unauthorized fallback pair driven at the real receiving gate. |
| Q11 | — | — | **NOT_EXECUTED (carried residual)** — no fresh-authority / fresh-OFF occurrence runtime witness. |
| Q12 | — | — | **NOT_EXECUTED (carried residual)** — the owner/task typed blocker boundary was not driven by C1 (an incumbent surface). |
| Q13 | — | T (ALM-03 regression) | **PARTIAL (incumbent regression only)** — the 11-file / 83-passed ALM-03 slice is green and includes the selected-Learn unsupported/OFF behaviour; no new C1 witness was added. |
| Q14 (+ admitted-unknown-exec) | `Q14_admitted_unknown_exec` | D + E/R | **DISCHARGED (D + provider-visible projection)** — D: admitted with unknown exec class. E/R Q14: the provider-visible projection carries the neutral refusal, never "Clarify with user"; Q14b: a genuine operator decline keeps its rejection text. |
| Q15 | — | V | **DISCHARGED (view-model)** — `getPolicyRefusedStatusLabel` renders "Policy refused" only for a trusted `policyRefusal`; a genuine operator decline/failure/cancellation is unrelabeled; the label is never inferred from free-text error. Not a live GUI claim. |
| Q16 (+ non-host-deny) | `Q16_not_host_deny_decision` | D + E/R | **DISCHARGED (D) / PARTIAL** — D: not_host_deny -> UNKNOWN / not_admitted. The legacy text-compatible path safety is code-reviewed and the ordinary-allow control is conserved by the D row set; a dedicated legacy-text negative was not separately driven. |
| Q17 | — | T + gates | **PARTIAL** — the ALM-03 regression (11 files / 83 passed), the repository-hygiene gate and the extension-typecheck gate are green on this subject, and the frozen 108-row corpus digest matches. No extra model call was observed on the refusal path. |

## Carried residuals (explicit, not disguised)

1. No runtime host-seam negative for a foreign/stale occurrence + authority generation (Q05).
2. No runtime mixed-batch "already-started/unknown sibling" negative (Q06).
3. Q08, Q10, Q11, Q12 were not independently driven by C1 (incumbent surfaces, no new C1 witness).
4. Q07/Q09/Q13/Q16/Q17 are PARTIAL as stated above.
5. Source-qualified only: no live model adherence, no OS-level execution claim; the inert
   fixtures are `REAL_PRODUCTION_SEAM / SYNTHETIC_INERT`.
6. The native CQ CURRENT receipt was not obtained in this session; the local verify/audit and
   these gates are not a host CURRENT claim.

## Evidence identities

- D rows: `w3-d-arm-rows.txt` (13 rows + verifier lines).
- W2 formal/mutant closure: `w2/mutant-results.txt` (14/14 intended kills, RESTORE_OK).


## ALM-04 conservation disposition

ALM-04 has **no artifact in this repository checkout**: `grep -rl 'ALM-04' .factory tools apps .leamas`
returned no matches; there is no `.factory/evidence/*ALM-04*` directory, no `alm04*.test.ts`
under `apps/vscode/src/sdk/__tests__`, and no ALM-04 act under `.leamas/ledger/acts/`
(368 acts, none matching `alm`). Disposition: **NOT_PRESENT_IN_THIS_REPO** — this ACT
touched no ALM-04 file and therefore cannot have weakened it. This is a precise
absence statement, not a substituted green claim.

## No oracle import by production arms

The production arms (arm E/R = `sdk/packages/agents/src/alm05.policy-refusal.test.ts`;
arm V = `apps/vscode/webview-ui/.../messageUtils.test.ts`) import only `@cline/shared`
production symbols and the production runtime; none imports the Dafny oracle
(`tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy`) or any
expected-output fixture. The D arm is the only executable that reads the oracle.

