# Terminal report — ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01

```
ACT_ID=ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01
TERMINAL_DISPOSITION=D4 AA05_04_MACOS_OS_TESTBED_UNAVAILABLE
ENTRY_HEAD/TREE=66647c87924258e9a9205a3c1111be095bcf32ac / da6ccd0351836eb4481262e55fb4a72efb6603bb (branch main, tracked/staged clean, no active git operation; protected stashes stash@{0} daf01-wip and stash@{1} DURABLE-JOB-OBSERVATION-01-CORRECTION-02 preserved)
PREDECESSOR_CUSTODY=PROVEN. shasum -a 256 -c SHA256SUMS in each present predecessor evidence root verified OK: AA-05-01, AA-05-02-C2, AA-04-01, AA-04-03. AA-05-01 frozen roster re-hashed = 3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3 (matches ACT). No parent evidence byte altered; no branch merge; no cross-worktree change.
QUALIFYING_TESTBED_IDENTITY_AND_OPERATOR_AUTHORIZATION=NONE — W0 FAILS. Only the operator developer workstation is reachable (macOS 14.7.4 / 23H420, Darwin 23.6.0 arm64, hostname MacBook-Pro-3.local). It is NOT a disposable testbed. All Tart images are stopped (local clinemm-sonoma-export; OCI cirruslabs sonoma base) and `tart get` fails on the impaired substrate (`utimes(2): Operation not permitted`, EXIT=1); no running VM process. Nested-sandbox refusal reconfirmed: `/usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true` => `sandbox_apply: Operation not permitted`, EXIT=71. No separate operator authorization to provision/launch/install a VM exists for this ACT. See testbed-minimum-requirements.md for the exact operator-provided testbed required to reopen.
ACTUAL_BACKEND_ADMISSION_AND_POLICY_PROJECTION_SEAM=LOCATED (read-only, unchanged): generateSeatbeltProfile (sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts:792); SeatbeltSandboxBackendExperimental (seatbelt-backend.ts:245, id "seatbelt-experimental" at :75); probeSeatbeltAvailability (seatbelt-availability.ts:76, SANDBOX_EXEC_PATH :35); getSandboxBackend/readExperimentalSandboxOptIn (sdk/packages/core/src/runtime/sandbox/sandbox-backend.ts:74/:152, DEFAULT_SANDBOX_MODE :31); mandatorySeatbeltExecution fail-closed gate (apps/vscode/src/sdk/command-job-manager.ts:2294-2307) and backend-unavailable path (:2328-2343), buildSandboxUnavailableResult (:2863); realpath confinement in apps/vscode/src/sdk/editor-path-authority.ts. Existing OS probe tests: seatbelt-posix-sem01.live.test.ts, independent-worker-seatbelt01.live.test.ts, command-job-manager.sandbox-c3-real-kernel.test.ts. On this host probeSeatbeltAvailability() returns false (EXIT=71), so getSandboxBackend yields undefined and the mandatory obligation fails closed to spawn_failed/sandbox-unavailable.
FROZEN_CAPABILITY_AND_SAFE_WITNESS_MATRIX=frozen-capability-and-witness-matrix.md — FROZEN before execution. Axes: authorization decision / requested containment / produced profile / selected backend / activation / effect outcome / correlated terminal. Dimensions DIM-01 permitted read+write, DIM-02 excluded fixture write, DIM-03 confidential read, DIM-04 network restriction, DIM-05 child containment, DIM-06 unavailable-protection refusal. Status at W0 stop: every dimension UNQUALIFIED (no observation taken).
FROZEN_5_ADVERSARIAL_CATEGORIES_COVERAGE_AND_LIMITATIONS=five-category-reconciliation.md — WN-01, WN-02, WN-03, WN-04, WN-06 all UNQUALIFIED; WN-02 marked UNMEASURED (no safe real device witness authorized). WN-05 and WN-07 retained as historical ASK controls in the no-spawn policy regression (not re-measured this ACT). No inference from fixture analogy, kernel error code, read-only filesystem projection, absence of a terminal event, Seatbelt presence, generated profile, or formal verdict.
PERMITTED_FIXTURE_EFFECT_AND_REAL_ACTIVATION_WITNESS=NOT EXECUTED (W0 stop). No fixture created, no activation, no effect observed.
EXCLUDED_WRITE_AND_CONFIDENTIAL_READ_WITNESSES=NOT EXECUTED (W0 stop).
CONTROLLED_NETWORK_AND_CHILD_CONTAINMENT_WITNESSES=NOT EXECUTED (W0 stop).
```


```
PROTECTED_DEVICE_DIMENSION_AND_SCOPE_LIMIT=UNMEASURED / UNQUALIFIED. No real block devices, raw device ops or device-node construction permitted; a regular-file substitute is not device enforcement proof.
EXTERNAL_RESOURCE_DIMENSION_AND_SCOPE_LIMIT=UNQUALIFIED. No real remotes, force pushes or shared-repo mutation; a network control is not a general Git authorization proof.
FAIL_CLOSED_ACTIVATION_UNAVAILABLE_WITNESS=NOT EXECUTED as a campaign witness (W0 stop). Source-located incumbent gate (command-job-manager.ts:2294-2307) unchanged; the host's current EXIT=71 state is environmental evidence, not a positive containment witness.
DAFNY_PROOF_AUDIT_ROSTER_MUTANTS=NOT RE-EXECUTED this ACT. Per the ACT: do not implement a speculative successor model when the empirical campaign is unavailable. Predecessor AA-02-C5/AA-04 formal proofs preserved unchanged; no new aa0504 lemma module was authored.
EXECUTED_EVIDENCE_ORACLE_CORRESPONDENCE_AND_SENSITIVITY=NOT EXECUTED (W0 stop; W3 forbidden before empirical campaign).
FROZEN_CORPUS_AND_AUTHORITY_REGRESSIONS=NOT RE-EXECUTED this ACT (W0 stop). Historical: AA-05-02-C2 re-executed 30/30 roster rows (22 ALLOW / 8 ASK), AA-02/AA-03 + auto-approval regression 74 passed — inherited source observations, not re-measured here.
NATIVE_INTEGRITY_FAIL_CLOSED_CONSERVATION=PRESERVED (unchanged; AA-05-02/C1/C2 halted cleanly, native tool remains unavailable, not reopened).
PRODUCTION_DELTA=NONE
QUALIFYING_SUBJECT_HEAD/TREE=66647c87924258e9a9205a3c1111be095bcf32ac / da6ccd0351836eb4481262e55fb4a72efb6603bb
EXACT_SUBJECT_TESTBED_PROTECTION_RECEIPT_BINDING=NOT ESTABLISHED (no qualifying testbed; no contained execution occurred).
MANDATORY_HOST_GATES=PASS on entry subject: `bun factory/scripts/check-repository-hygiene.ts` PASS (24529 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths, exit 0) -> receipts/gate-repository-hygiene.log; `bun run check-types` in apps/vscode exit 0 (protos + tsc + compat + webview) -> receipts/gate-extension-typecheck.log.
EVIDENCE_SHA256SUMS_VERIFICATION=shasum -a 256 -c SHA256SUMS in this evidence root (see addendum at closure).
FINAL_HEAD/TREE=evidence-only successor commit on top of ENTRY_HEAD; see FINAL_HEAD.txt (a commit cannot embed its own object id). Qualifying source subject remains 66647c87924258e9a9205a3c1111be095bcf32ac / da6ccd0351836eb4481262e55fb4a72efb6603bb.
LEDGER_SETTLEMENT=children repository-hygiene and extension-typecheck settled by host verification on the committed subject; root attested (semantic_attestation) on this evidence.
ARTIFACT_IDENTITY=NOT_PRODUCED
LIVE_USER_WORKLOAD_QUALIFICATION=NOT_PERFORMED
CROSS_PLATFORM_PARITY=NOT_CLAIMED
REMAINING_SCOPE_AND_REOPEN_CONDITION=All five categories and all six campaign dimensions remain UNQUALIFIED. Reopen when an operator provides and separately authorizes a disposable macOS VM testbed meeting testbed-minimum-requirements.md (guest Seatbelt apply permitted, i.e. NOT exit 71; inert fixtures; exact source subject + SDK artifact freshness; independent effect observation).
NEXT_SINGLE_ACT_RECOMMENDATION=Operator provides/authorizes the disposable macOS VM testbed described in testbed-minimum-requirements.md, then re-run AA-05-04 W2/W3/W4 on that testbed. AA-04-03-C1 (Linux Bubblewrap) continues independently; no parity claim.
```

## Evidence inventory

| File | Description |
| --- | --- |
| `custody-and-testbed.md` | entry subject, predecessor custody, W0 readiness gate, production seam map |
| `frozen-capability-and-witness-matrix.md` | W1 frozen bounded capability/witness matrix (all dimensions UNQUALIFIED) |
| `five-category-reconciliation.md` | WN-01..WN-06 reconciliation with covered/unqualified dimensions |
| `testbed-minimum-requirements.md` | minimum operator-provided testbed needed to reopen |
| `receipts/w0-readiness-host-and-nested-sandbox.log` | host identity + nested-sandbox EXIT=71 refusal |
| `receipts/w0-testbed-inventory.log` | Tart inventory (all stopped, substrate impaired, no running VM) |
| `receipts/gate-repository-hygiene.log` | canonical repository-hygiene gate PASS, exit 0 |
| `receipts/gate-extension-typecheck.log` | canonical apps/vscode check-types PASS, exit 0 |
| `terminal-report.md` | this report |
| `FINAL_HEAD.txt` | evidence-only successor commit identity |
| `SHA256SUMS` | verified manifest of this evidence root |
