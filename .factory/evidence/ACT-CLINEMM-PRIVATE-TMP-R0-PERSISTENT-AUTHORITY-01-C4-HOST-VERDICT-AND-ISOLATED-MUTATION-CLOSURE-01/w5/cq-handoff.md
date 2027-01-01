# W5 — native CQ dependency and exact closure handoff (C4; NOT an authorized change)

This is a DEPENDENCY STATEMENT. C4 makes NO native registration, runner,
schema or receipt-policy change, and fabricates NO accepted receipt and NO
strict CURRENT.

## 1. Bounded native observation (one observation, no plan-only loop)

Command (cwd = repository root, one run):

```
~/.bun/bin/bun tools/formal-verification/status/freshness-status.ts \
  --subject vtk-target.vtk-aa-01-auto-approval-authority
```

Raw output and exit recorded in `aa01-native-status.out`
(`STATUS_EXIT=0`, header carries `head` and `tree` of the observed ref).

Observed facts in that raw output:

- `applicability.status = "CHANGED"` for the affected AA-01 subject, i.e. the
  subject is NOT `CURRENT` at the observed ref: incumbent registered inputs
  changed after the last accepted qualification.
- The blocking findings are incomplete load-bearing toolchain identity:
  `TOOLCHAIN_IDENTITY_INCOMPLETE` with detail
  `solver,pinned_environment,pinned_environment_lock,node,lemmascript`
  (and the target text binding lacks the complete toolchain identity), plus an
  incomplete binding naming `tools/formal-verification/package-lock.json`.
- `action.class = "REGISTERED_REQUALIFICATION_CANDIDATE"` with action detail
  `tools/formal-verification/qualify.sh --target vtk-aa-01-auto-approval-authority`.
- `observerEnvironment` reports `dafny/node/bun: null` with
  `probeErrors: ["observer-host-suppressed"]` — the observer could not probe
  the live toolchain in this environment; the C4 W2 observation
  (dafny 4.11.0, z3 4.16.0) is the available toolchain evidence.

This reproduces the C2/C3 blocker class (`UNSUPPORTED_GATE_TARGET_ROUTE` /
incomplete toolchain identity) on the CURRENT integrated ref. The historical
C3 observation `w5/requal-aa01.json` is NOT reused as current because the
registration, accepted-receipt index and runner inputs changed after it was
taken (see W0 §3).

## 2. Exact closure to hand to the separately authorized canonical CQ campaign

- Final source identity: `FINAL_HEAD` / `FINAL_TREE` recorded at delivery (see
  `w4/final-identity.txt`); the frozen qualifying input is the same commit's
  tree plus the ACT-owned test/evidence delta recorded in `w4/allowed-delta.txt`.
- RP-18 model: `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
  sha256 `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`
  (dafny verify 35 verified / 0 errors, dafny audit 0 findings — `w2/`).
- Affected production inputs (unchanged by C4): `apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts`,
  `apps/vscode/src/shared/storage/ClineFileStorage.ts`,
  `apps/vscode/src/core/storage/StateManager.ts`,
  `apps/vscode/src/core/controller/state/updateSettings.ts`,
  `apps/vscode/src/core/controller/state/updateSettingsCli.ts`,
  `apps/vscode/src/sdk/SdkController.ts`,
  plus the generated presence-aware codec `apps/vscode/src/shared/proto/cline/state.ts`.
- Witness corpus: the C4 W1 witnesses (`act-clinemm-private-tmp-r0-persistent-authority01-c4.decisive-closure.test.ts`,
  E14-C4 arms in `TemporaryExternalPathsSection.spec.tsx`) plus the incumbent
  RP-18 corpus, with the pre-existing baseline failures and the canonical
  T02/T04 status recorded in `w4/correspondence-matrix-c4.md`.
- Mutant evidence: the canonical roster `tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts`
  (PM-RP18-EXPIRY → T02, PM-RP18-SNAPSHOT → T04) is unchanged; C4 could NOT
  earn custody-qualified isolated kills (W3 blocked, see `w3/isolation-attempt.md`).
- Trusted toolchain: dafny 4.11.0, z3 4.16.0, node v26.0.0 (nix node 22.22.3
  available), bun 1.4.4 (repo pin 1.4.2 — recorded drift).

## 3. Explicit non-claims

- No CQ claim from local T02/T04 alone; no accepted-receipt publication.
- Feature-wide closure remains `D2_NATIVE_CQ_ONLY` until a separately
  authorized CQ campaign earns the accepted receipt and genuine strict CURRENT.
- No invented pre-C1 observation and no reconstructed historical receipt.
