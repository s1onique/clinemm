# ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01 — terminal report

ACT_ID=ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
TERMINAL_DISPOSITION=D2 AA04_03_SOURCE_OR_OS_QUALIFICATION_PARTIAL
ENTRY_HEAD/TREE=2e9c8db307d7223bf35523100416b21c6a0395bc / 56299e75e66a5a6a6b256e143b8da484cfb60a43
AA04_01_AND_AA02_C5_PREDECESSOR_CUSTODY=Entry HEAD/tree identical to parent AA-04-01 final identity; parent `shasum -a 256 -c SHA256SUMS` = 12/12 OK; AA-02-C5 evidence dir present; protected stash `stash@{0}` untouched; tracked+staged clean at entry.

W0_ACTUAL_SELECTION_ADMISSION_SEAM_AND_RED=
  Seam: sdk/packages/core/src/runtime/sandbox/{types.ts SandboxMode, sandbox-backend.ts getSandboxBackend(mode,optIn), no-sandbox-backend.ts, environment.ts, canonical-paths.ts, macos/seatbelt-*}; apps/vscode/src/sdk/sandbox-policy.ts resolveExperimentalSandboxMode / defaultSandboxBackendResolver / buildExperimentalReconCapability; apps/vscode/src/sdk/command-job-manager.ts admission (mandatory gate :2294, sandboxMode :2308, resolver :2330, prepare :2401, structural spawn binding :2446-2462, buildSandboxUnavailableResult :2879).
  RED at entry: SandboxMode union had no Linux value; `getSandboxBackend` had no Linux route; `resolveExperimentalSandboxMode` THREW InvalidSandboxConfigurationError for any explicit value on non-darwin (so an explicit Linux containment request was a configuration error) and returned undefined for unset (honest classic); no `linux/` sandbox dir; bwrap absent. Existing mandatory-containment failure was already fail-closed (backend undefined => spawn_failed).

LINUX_TESTBED_IDENTITY_AND_TRUSTED_BACKEND_READINESS=LINUX_OS_WITNESS_UNAVAILABLE. Host is Darwin arm64 (macOS 23.6.0). `bwrap` ABSENT; docker/podman/nerdctl/lima/colima/qemu/multipass/orb/vagrant ABSENT. No disposable Linux testbed reachable and none was provisioned (operator authorization required). Required testbed: any authorized disposable Linux environment with a trusted `bubblewrap` package at /usr/bin/bwrap and unprivileged user namespaces enabled (bwrap --version + a minimal `--ro-bind / / --unshare-* -- /bin/true` launch must exit 0). Readiness is DISCRIMINATED in code (ready|unavailable|incompatible|rejected) — a binary version string alone is never treated as enforcement.

PRODUCTION_DELTA_AND_EXPLICIT_ACTIVATION_BOUNDARY=
  New: sdk/packages/core/src/runtime/sandbox/linux/bwrap-{availability,policy,backend}.ts (+2 test files). Modified: sandbox/types.ts (SandboxMode += "bubblewrap-experimental"), sandbox/sandbox-backend.ts (opt-in union + STRICT opt-in.mode match for BOTH modes + lazy import/cache + readExperimentalSandboxOptIn exact token "bubblewrap"), sdk/packages/core/src/index.ts, apps/vscode/src/sdk/sandbox-policy.ts (linux branch: unset/""/"off" => undefined; exact "bubblewrap" => bubblewrap-experimental; anything else throws; NO linux default-on; resolver branch), apps/vscode/src/test/cline-core-vitest-stub.ts. Explicit operator selection ONLY; backend availability never selects itself; no Seatbelt/classic semantic change; no AA-02 floor change.

CAPABILITY_SCOPE_POLICY_PROJECTION_AND_COVERAGE_LIMITS=
  ONE pure projection `buildBubblewrapPolicyArgs`: --ro-bind / / first; --unshare-user/pid/ipc/uts; --die-with-parent; --new-session; --cap-drop ALL; --unshare-net iff network==="deny"; --proc /proc; --dev /dev; deny-read masks AFTER the root bind (--tmpfs for dirs, --ro-bind of an empty mask file for files; refuses without a mask source); --ro-bind readonlyRoots; --bind writableRoots; --bind tempRoot; --clearenv + --setenv per materialized var (sanitized); --chdir cwd. REFUSED as unprojectable (never approximated): createOnlyRoots, sshAuthenticationAuthority="agent". UNCOVERED vs Seatbelt (explicit): no create-only primitive, no ssh-agent/helper AF_UNIX rule, no per-path read narrowing beyond tmpfs/mask, no network allowlist; network "allow" = host network namespace. No scope widening from command text or model options.

ACTUAL_BACKEND_SELECTION_AND_FAIL_CLOSED_WITNESSES=
  B1: linux+"bubblewrap" => bubblewrap-experimental; admitted spawn carries executable /usr/bin/bwrap, --ro-bind / /, --unshare-net, --unshare-pid, authorized workspace as --bind, original "-c <command>" bytes untouched after "--", envSemantics "complete", canonical cwd; real dispatcher defaultSandboxBackendResolver("bubblewrap-experimental") on this darwin host => undefined (fail-closed).
  B2: no backend => spawn_failed "sandbox-unavailable", 0 spawns; real factory with readiness "rejected" => "sandbox-prepare-failed" containing "rejected", 0 spawns, terminalPromise terminalState spawn_failed + becameIdle true, becameActive false; invalid config (linux: seatbelt/bubblewrap2/true/1; darwin: bubblewrap/typo) => InvalidSandboxConfigurationError. B6: no opt-in => undefined; wrong opt-in mode cannot authorize the other backend.

AUTHORITY_REVOCATION_REPLAY_AND_CONTAINMENT_CONSERVATION=
  B3/B4: ASK (manual) and DENY (host_hard_deny) decisions identical WITH and WITHOUT the linux backend selected; a resolved backend confers no authority (manual => approved false); ALL+mandatorySeatbelt positive control => approved true, source host_mode_all_seatbelt_required, mandatorySeatbeltExecution true, admitted spawn is the contained /usr/bin/bwrap invocation never /bin/sh. B5: unprojectable per-command capability => refused "sandbox-prepare-failed", 0 spawns, no host-shell fallback, terminalState spawn_failed. AA-02 C5 revocation/owner/replay rows are conserved by the incumbent composed-lifecycle suite (unchanged seam, not modified by this ACT).

REAL_LINUX_OS_ENFORCEMENT_POSITIVE_NEGATIVE_WITNESSES=NOT_MEASURED — LINUX_OS_WITNESS_UNAVAILABLE (see testbed field). No kernel containment claim. The macOS nested-sandbox refusal (sandbox_apply: Operation not permitted, EXIT=71) is recorded as an environmental readiness limitation, NOT positive containment proof.

DAFNY_PROOF_AUDIT_NONVACUITY_PREDECESSOR_RESULTS=
  Model tools/formal-verification/verification/aa0403.linux-containment-backend.dfy sha256=5f2b3a74b5d52dc5bafb4ae5b46802d3a7e5cd9bde87b4e6a05e25aee782b5d5; Dafny 4.11.0; `dafny verify` 23 verified, 0 errors, 0 timeouts; `dafny audit` 0 findings; no-bypass static scan CLEAN; roster 18/18 lemmas + 5/5 witness methods; proof-sensitivity mutant (aa0403.mutant-containment-fallback.dfy) REJECTED as required (1 error); predecessor AA-02 C5/parent model bytes untouched (no predecessor file modified).

EXECUTED_FORMAL_CORRESPONDENCE_AND_NEGATIVE_CONTROL=
  Oracle compiled+executed (`dafny run --target js` aa0403.model-harness.dfy, 6 rows) compared against real production seam (bwrap-backend factory, bwrap-policy projection, shared dispatcher): AA0403_CORR_ROWS=6 MISMATCHES=0, AA0403_CORR_NEGATIVE_CONTROL=DETECTED, AA0403_CORRESPONDENCE=PASS.

MACOS_SEATBELT_AND_AA02_REGRESSION_RESULTS=
  SDK sandbox suite: 2 failed | 248 passed | 41 skipped (22 files). The 2 failures are the Seatbelt kernel-probe tests (sandbox-backend.test.ts darwin probe; seatbelt-availability.test.ts) caused by the host's nested-sandbox refusal observed directly (`sandbox-exec -p '(version 1) (allow default)' /usr/bin/true` => sandbox_apply: Operation not permitted, EXIT=71); neither seatbelt-availability.ts nor seatbelt-backend.ts is in this ACT's diff. Darwin selector semantics unchanged (secure-by-default seatbelt preserved; win32 classic). AA-03/AA-02 lifecycle seams untouched.

QUALIFYING_COMMITTED_SUBJECT_HEAD/TREE=9ec6269e4d5f349f86159459ccc4eeaab21297e1 / 42559623ecfbb6f4944e53432ce12255b7ddeb78
EXACT_SUBJECT_ARTIFACT_AND_TESTBED_RECEIPT_BINDING=Producer/correspondence/gate receipts in receipts/ bound to the committed subject; SDK core dist rebuilt through the incumbent route (`cd sdk/packages/core && bun run build`, BUILD_RC=0) because dist was stale (untracked, 0 tracked files); W3 OS receipts absent (unavailable testbed).

MANDATORY_HOST_GATE_RESULTS=repository-hygiene PASS (24428 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths); extension-typecheck PASS (TYPECHECK_RC=0) on the committed subject.

EVIDENCE_SHA256SUMS_VERIFICATION=SHA256SUMS generated over this evidence root and verified 100% OK after the evidence commit.
FINAL_HEAD/TREE=see FINAL_HEAD.txt (evidence commit; distinct from qualifying subject).
LEDGER_SETTLEMENT=root attested via semantic attestation; mandatory children repository-hygiene and extension-typecheck host-verified on the committed subject.
ARTIFACT_IDENTITY=NOT_PRODUCED
OPERATOR_LIVE_QUALIFICATION=NOT_PERFORMED
REMAINING_SCOPE_AND_REOPEN_CONDITION=D1 requires W3 real Linux OS-enforcement witnesses (positive fixture read/write, unauthorized-resource negative with sentinel state, controlled network deny, benign child-process containment, controlled activation-failure refusal) measured on an authorized disposable Linux testbed with trusted bubblewrap, on the exact qualifying source. No Linux containment claim is made; Linux containment is NOT ready for unattended use. AA-04-04 cross-platform policy correspondence remains a separate operator decision.
