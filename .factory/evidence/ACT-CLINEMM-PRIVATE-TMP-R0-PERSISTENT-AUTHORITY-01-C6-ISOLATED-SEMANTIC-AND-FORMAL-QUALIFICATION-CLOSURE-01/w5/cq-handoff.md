# W5 — one fresh native AA-01 status observation and honest CQ handoff

## 1. The single observation

```
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
$HOME/.bun/bin/bun tools/formal-verification/status/freshness-status.ts \
  --subject vtk-target.vtk-aa-01-auto-approval-authority
```

Exit **0**; raw typed JSON in `w5/aa01-native-status.out`
(schema `cq02c1-freshness-status-v2`, policyVersion `cq02c1-status-policy-v1`).

**Exit 0 is NOT CURRENT.** This is the observation-mode CLI; `--strict` requires a
non-empty `--require` selection and was deliberately not used, and no qualification
campaign, receipt acceptance, registration/schema/policy edit or selective-requalify
loop was run. C6 is qualification-only.

## 2. Observed exact binding

| Field | Observed |
| --- | --- |
| `evaluatedCommit` | `7b3ea857c06e59be30b0f9503e14e654ef486f4e` (= `FINAL_HEAD`, this subject) |
| `evaluatedTree` | `7bc77e76bf7ea9c60df2bb7a3de7b7e5e46e05c3` |
| `registrationPolicy.established` | `true`, source `LIVE_ROSTER`, 3/3 live==snapshot matches (`freshness-status.ts` `d895a263…`, `registrations.ts` `2c53d62d…`, `gate/kernels.ts` `df9d93cd…`) |
| subject | `vtk-target.vtk-aa-01-auto-approval-authority`, family `VTK-AA`, kind `GATE_TARGET`, declaredScope `vtk-aa-01-auto-approval-authority` |
| `historicalAssurance` | `QUALIFIED` / `GATE_TARGET_CANONICAL`; receiptIdentity `065d933ee29e0719c296cd240d1acc9cec3b2e55b81af16e27ca01150d4172cf`; evidenceRoot `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5` |
| baseline | `valid: true`, receiptPath `…/w1-canonical-receipt2.txt`, selection source `HISTORICAL_REGISTERED_BINDING` |
| **sourceFreshness** | **`CHANGED`**, completeness `LEGACY_PARTIAL`; matched 16, **changed 5**, missing 0, unobservable 0; `requiredInputCount` 22, `recordedInputCount` 21 |
| **readiness** | `REGISTERED` |
| **applicability** | **`STALE`** |

### 2.1 Exact STALE reasons (verbatim codes)

* `INPUT_CHANGED` — `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`,
  `apps/vscode/src/sdk/sdk-interaction-coordinator.ts`,
  `apps/vscode/src/sdk/sdk-tool-policies.ts`,
  `tools/formal-verification/gate/kernels.ts`,
  `tools/formal-verification/gate/vtk-qualify.ts`
* `LEGACY_UNRECORDED_REQUIRED_INPUTS` — `tools/formal-verification/package-lock.json`
* `TOOLCHAIN_IDENTITY_INCOMPLETE` — `solver, pinned_environment, pinned_environment_lock, node, lemmascript`

`observerEnvironment` reports `dafny/node/bun: null` with `probeErrors:
["observer-host-suppressed"]` — the observer could not establish its own toolchain
identity in this host, which is why the toolchain-identity reason fires.

### 2.2 Canonical next action reported by the tool

`action.class` = `REGISTERED_REQUALIFICATION_CANDIDATE`,
`action.detail` = `tools/formal-verification/qualify.sh --target vtk-aa-01-auto-approval-authority`.
C6 does **not** execute it (no qualification campaign in this ACT); it is the handoff.

## 3. Honest conclusion and scope

The subject is **REGISTERED, historically QUALIFIED, and STALE on the current
committed subject** — it is **not CURRENT**. Local qualification suites, the
35-verified Dafny renewal, the 0-finding audit and the two host gate receipts
observed in this ACT do **not** and cannot promote CURRENT: they are source/local
evidence only. **SOURCE_QUALIFIED, NOT_LIVE_QUALIFIED.**

RP-18 remains a **protection inside AA-01**, not a standalone registration; no
registration was invented. The feature-wide disposition therefore stays
`D2_NATIVE_CQ_ONLY`. A separate `CQ-GATE-TARGET` successor owns any native
acceptance.

### 3.1 Required input closure for a future native acceptance

1. Record the two currently unrecorded required inputs (`tools/formal-verification/package-lock.json`,
   plus the 21→22 input-count gap).
2. Re-record whole-file bindings for the five changed inputs listed above, including
   the RP-18 protection's own canonical host file and the `gate/` kernels.
3. Supply the complete toolchain identity (`solver`, `pinned_environment`,
   `pinned_environment_lock`, `node`, `lemmascript`) so `TOOLCHAIN_IDENTITY_INCOMPLETE`
   clears; the observer's `observer-host-suppressed` probe must also be resolvable.
4. Bundle the RP-18 model (`29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`)
   and the production seams (`temporaryExternalPathAuthorities.ts`,
   `ClineFileStorage.ts`, `StateManager.ts`, `updateSettings.ts`,
   `updateSettingsCli.ts`, `SdkController.ts`, `vscode-session-host.ts`) into that
   acceptance closure.
5. Then re-run `tools/formal-verification/qualify.sh --target vtk-aa-01-auto-approval-authority`
   and accept a receipt under `--strict --require` semantics.

## 4. Prior reports preserved as historical (not rewritten)

C2 unsupported route; C4 `CHANGED`/`TOOLCHAIN_IDENTITY_INCOMPLETE`; C5 not observed.
This C6 observation is fresh on `FINAL_HEAD` and records `CHANGED` + `STALE` +
`TOOLCHAIN_IDENTITY_INCOMPLETE` again — consistent with C4, on a newer subject.
