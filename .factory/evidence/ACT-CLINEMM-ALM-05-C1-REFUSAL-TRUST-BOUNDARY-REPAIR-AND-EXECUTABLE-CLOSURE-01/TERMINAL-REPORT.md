# ACT-CLINEMM-ALM-05-C1 — TERMINAL REPORT

Date: 2026-12-31 · Short ID: ALM-05-C1
ACT: ACT-CLINEMM-ALM-05-C1-REFUSAL-TRUST-BOUNDARY-REPAIR-AND-EXECUTABLE-CLOSURE-01

## 1. Identities

| Role | Value |
| --- | --- |
| ENTRY HEAD | `131c3ed96221690c789d620b13fbc123a3ac344e` |
| ENTRY tree | `dcadc76c5347a7cecbdf9eb54a5908a2555ccc50` |
| W1 (R1) repair | `3f2be52d9` — ALM-05 fixture/type integrity + closed semantic reason admission |
| W1 (R3) witness/negatives | `b3056c8a5` |
| W1 (R3) presentation | `d1a54cc1a` — trusted policy-refused presentation carrier + UI status label |
| **QUALIFYING (repaired source)** | `d1a54cc1a` (load-bearing source bytes unchanged by every later evidence-only commit) |
| W2 evidence | `205e7fa0f` |
| W3 evidence | `484ab407e`, `6d54956c4` |
| **FINAL HEAD** | the evidence-only seal commit carrying this directory (see `SHA256SUMS` and §7) |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` (PUSH = NONE, no merge) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — intact |
| Working tree at seal | only exempt untracked `tools/formal-verification/verification/alm05...oracle-py/` (dafny build artifact); no tracked drift |

## 2. Toolchain admission (this session)

Operator-provisioned paths, used for every command:
`PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"`

| Tool | Observed |
| --- | --- |
| bun | 1.4.4 (`~/.bun/bin/bun`) — package.json pin is bun@1.4.2: **drift disclosed** |
| node | v26.0.0 (`/opt/homebrew/bin/node`) |
| vitest | 4.1.10 |
| tsc | 5.9.3 |
| dafny | 4.11.0 |

The W0 HALT_TOOLCHAIN_UNAVAILABLE blockers (node/bun absent) were therefore
resolved by the operator and are superseded by the executed evidence below; the
recorded blocker history is preserved unchanged, not rewritten.

## 3. Four defect dispositions

| Defect | Disposition |
| --- | --- |
| **C1-P0-01** (fixture syntax, misplaced constructor tail, missing type import) | **REPAIRED + EXECUTED GREEN.** `sdk/packages/agents/src/alm05.policy-refusal.test.ts` now sha256 `1255b76e284286828e5884ebf6ea07c91493c9de97fe90bbfdf256cdcff20396`, git blob `26a9128baaa405e49c3b6b9adc8bbabafdf8a931` (was the reviewer's broken blob `d1b7964af…`, 8018 bytes, syntax error at line 108). Added the missing `PolicyRefusal` type import in `sdk/packages/shared/src/agent.ts`; incumbent `toolPolicies: { "*": { autoApprove: false } }` configured so the approval seam is actually reached. 12/12 focused tests pass (no skips). |
| **C1-P0-02** (regex reason admission; untrusted provenance) | **REPAIRED + EXECUTED.** Closed semantic membership `HOST_POLICY_REFUSAL_REASONS` (the 11 Elm `refusalReasonTag` tags) replaces the regex; regex demoted to a privacy bound only. The runtime deny branch takes the authoritative `approval.decision.reason`; the top-level compatibility text can no longer mint or override a reason; operator-decline discriminated and preserved; an unknown host-deny gets neutral text via `formatUnknownHostPolicyDenialMessage()` (no "Clarify with user"). |
| **C1-P0-03** (no active path / provider-visible result / presentation / spoof negative) | **REPAIRED + EXECUTED.** Trusted carrier `AgentContentEndEvent.policyRefusal` -> adapter `decodePolicyRefusal(result?.policyRefusal)` -> `ClineMessage.policyRefused` -> `getPolicyRefusedStatusLabel()` ("Policy refused" only for a trusted refusal). Provider-visible projection witnesses Q14/Q14b; real-tool forged-refusal negatives Q04b/Q04c. |
| **C1-P0-04** (no executed qualification; audit not run; corpus readback absent) | **EXECUTED THIS SESSION** — see §4, §5, §6. |

## 4. Formal verification, actual audit, 14 mutants (W2)

- `dafny verify tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` -> **33 verified, 0 errors**
- `dafny verify .../alm05.typed-policy-refusal.oracle.dfy` -> **1 verified, 0 errors**
- `dafny audit .../alm05.typed-policy-refusal.dfy` -> **0 findings**
- `dafny audit .../alm05.typed-policy-refusal.oracle.dfy` -> **0 findings**

Model sha256 `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade`
(oracle `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1`) —
byte-identical BEFORE and AFTER the mutation run (`RESTORE_OK`).

**14/14 intended kills, 0 survivals, 0 skipped** — every kill is the intended
semantic postcondition failure ("a postcondition could not be proved on this
return path"), never syntax/type/timeout. Full diagnostics and per-mutant hashes:
`w2/mutant-results.txt`.

## 5. Correspondence (W3), canonical gates, corpus

Full key-by-key dispositions: `w3/W3-correspondence-and-gates.md`.
D-arm oracle rows: `w3-d-arm-rows.txt`.

| Arm | Command | Result |
| --- | --- | --- |
| D | `dafny run .../alm05.typed-policy-refusal.oracle.dfy --target py` | 13 rows, 1 verified / 0 errors |
| E/R | `node_modules/.bin/vitest run sdk/packages/agents/src/alm05.policy-refusal.test.ts` | 12 passed / 0 failed |
| V | `vitest run src/components/chat/chat-view/utils/messageUtils.test.ts` | 15 passed / 0 failed |
| T | ALM-03 incumbent regression (11 discovered `alm03*.test.ts`) | 11 files / 83 passed / 0 failed |

Canonical gates executed on the qualifying subject:

- `bun factory/scripts/check-repository-hygiene.ts` -> **PASS** (30950 tracked
  paths, 0 ephemeral root fixtures, 0 non-portable tracked paths), exit 0.
- `bun run --cwd apps/vscode check-types` -> **exit 0** after repairing a real
  build-artifact gap: the gate first failed with `src/sdk/message-translator.ts(2697,41):
  error TS2339: Property 'policyRefusal' does not exist on type 'AgentContentEndEvent'`.
  Root cause: `sdk/packages/shared/dist` (gitignored) was stale relative to the W1
  shared SOURCE. Repair: `bun run build` in `sdk/packages/shared` (its own
  repository command), exit 0 — no source file changed, no hook bypass; the gate
  then exits 0 (protos + tsc + compat + webview clean).

Frozen 108-row corpus — **actual canonical digest readback**:

- path `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json`
- sha256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`, 196249 bytes
- `occurrences` length **108** (denominators: 108 positive, 103 frozen prefix, 5 new)
- expected frozen digest `bfe3fb99…477fad` — **MATCH**; `CORPUS_DELTA = NONE`

ALM-04 conservation: ALM-04 has no artifact in this checkout (grep over
`.factory tools apps .leamas` => no matches; no alm04 evidence/test/act) ->
disposition `NOT_PRESENT_IN_THIS_REPO` (precise absence, not a substituted pass).

No oracle/expected import by production arms: the production arms import only
`@cline/shared` + the production runtime; only the D arm reads the oracle.

## 6. Limitations (honest, not softened)

1. **Source-qualified only** — no live model adherence claim; no OS-level
   execution claim from inert fixtures (`REAL_PRODUCTION_SEAM / SYNTHETIC_INERT`).
2. **Carried Q residuals** — no runtime host-seam negative for a foreign/stale
   occurrence + authority generation (Q05); no runtime mixed-batch
   already-started/unknown sibling negative (Q06); Q08/Q10/Q11/Q12 not
   independently driven by C1; Q07/Q09/Q13/Q16/Q17 PARTIAL. All dispositioned
   key-by-key in `w3/W3-correspondence-and-gates.md`, no fake N/A.
3. **No native CQ CURRENT receipt** was obtained; local verify/audit and the
   gates are not a host CURRENT claim.
4. **Earlier predecessor hook bypass** stays historically disclosed; every commit
   in this session ran through the normal hooks (no `core.hooksPath` bypass).
5. **Cannot close ALM-03-C6** (`LIVE_BEHAVIOR_NOT_OBSERVED` residual preserved)
   and does not claim ALM-04.
6. The historical predecessor `HALT_TOOLCHAIN_UNAVAILABLE` blockers were
   superseded by operator-provisioned toolchain; blocker history preserved.

## 7. Seal

`SHA256SUMS` lists every evidence file in this directory except itself
(non-self-referential) and is verified against the committed Git blobs.
FINAL HEAD is the evidence-only commit carrying this directory; the load-bearing
source bytes were fixed at `d1a54cc1a` and are unchanged.

