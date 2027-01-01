# W5 — CQ capability boundary and handoff to CQ-GATE-TARGET-01

ACT: ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3-EXECUTABLE-QUALIFICATION-CLOSURE-01
This is a DEPENDENCY STATEMENT. It is NOT authorization to change CQ
infrastructure in C3, and C3 does not carry out the successor ACT.

## Affected registered subject / scope

- Subject: `vtk-target.vtk-aa-01-auto-approval-authority`.
- C2_ENTRY observation (preserved raw, unchanged): `../w0` of the C2 evidence
  root — 28 subjects, applicability CURRENT 0 / STALE 18 / UNKNOWN 8 /
  NOT_QUALIFIED 2; the affected subject is STALE, `supported=false`,
  `route=null`, supported reason `UNSUPPORTED_GATE_TARGET_ROUTE`.
- Blocker anchor: `tools/formal-verification/status/selective-requalify.ts`
  rejects the GATE_TARGET class — the target text receipt does not bind the
  load-bearing toolchain identity, so completeness/CURRENT is structurally
  unreachable for this subject. There is an incumbent test for that behaviour.
- Evidence that the blocker is pre-existing drift, not C1/C3-caused: the six C1
  changed paths (ClineFileStorage.ts, StateManager.ts, updateSettings.ts,
  updateSettingsCli.ts, the C1 witness suite, rp18.dfy) are NONE of the reported
  `INPUT_CHANGED` paths (`sdk-interaction-coordinator.ts`, `sdk-tool-policies.ts`,
  `gate/kernels.ts`, `gate/vtk-qualify.ts`).
- `rp18.persistent-private-tmp-projection.dfy` appears in NO subject registration;
  it is referenced only by
  `tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts`
  (PM-RP18-EXPIRY, PM-RP18-SNAPSHOT) and `aa01c3c4c1.required-coverage.ts`. RP-18
  is a production PROTECTION inside the AA-01 kernel with no standalone status
  subject.

C3 did NOT re-run the plan-only selective-requalify loop (no scope expansion, no
repeated unsupported probe). The earlier blocker evidence is reused because the
exact subject and its tool inputs are unchanged by C3 (C3 changed no production,
model, registration, runner or policy byte).

## Required input closure for the successor

Current registered inputs (observable via freshness-status):
- the AA-01 gate kernels (`tools/formal-verification/gate/kernels.ts`),
  `gate/vtk-qualify.ts`, `sdk/sdk-interaction-coordinator.ts`,
  `sdk/sdk-tool-policies.ts`.

MISSING required inputs the successor must bind:
- `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
  (sha256 `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`) —
  the RP-18 formal model is not in any load-bearing input closure today.
- Production seams the feature relies on:
  `apps/vscode/src/shared/storage/ClineFileStorage.ts`,
  `apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts`,
  `apps/vscode/src/core/storage/StateManager.ts`,
  `apps/vscode/src/core/controller/state/updateSettings.ts`,
  `apps/vscode/src/core/controller/state/updateSettingsCli.ts`,
  `apps/vscode/src/sdk/SdkController.ts`.
- Qualification suites and mutants: the C1 durable-revocation suite, the new C3
  executable-qualification suite, the three incumbent suites
  (temporaryExternalPathAuthorities, cross-instance, c2-production-seam) and the
  PM-RP18 mutant roster rows.
- Toolchain/environment lock: the pinned Dafny 4.11.0 / Z3 4.16.0 / Node
  v22.22.3 dev shell (`tools/formal-verification/flake.nix`, `flake.lock`).
- Runner and status policy (`tools/formal-verification/status/*`).

Independently justified non-load-bearing: the repository-hygiene gate script and
the webview UI spec are qualification evidence only, not load-bearing inputs of
the AA-01 kernel.

## Successor acceptance (what would make this genuine)

A typed, toolchain-identity-bearing gate-target receipt + validation (a
registration and receipt-schema change), complete dependency binding of the
inputs above, canonical selective execution, validated accepted-receipt
publication, and a strict exact-subject native CURRENT. No unsupported kernel
substitution and no hand-written CURRENT. The successor should expose the
pre-existing drift rather than perform a broad freshness repair.

## Native status verbatim

C3_ENTRY native status is unchanged from C2 (C3 changed no production/model/
registration/policy byte): the affected subject remains STALE with
`UNSUPPORTED_GATE_TARGET_ROUTE`. C3 makes NO CURRENT claim and published NO
acceptance receipt. Feature-wide disposition remains `D2_NATIVE_CQ_ONLY` until a
separately authorized native campaign earns genuine CURRENT.
