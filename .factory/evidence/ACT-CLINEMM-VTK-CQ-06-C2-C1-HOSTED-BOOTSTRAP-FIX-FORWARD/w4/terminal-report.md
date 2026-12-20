# ACT-CLINEMM-VTK-CQ-06-C2-C1 — TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-CQ-06-C2-C1-HOSTED-BOOTSTRAP-FIX-FORWARD

TERMINAL_DISPOSITION=D2 CQ06_C2_C1_BOOTSTRAP_SOURCE_FIXED_HOSTED_PENDING — F1 and
F2 corrected in one commit, B01–B04 executable GREEN locally, canonical gates
receipted on the committed subject; the NEW hosted admission run is absent
because the sandbox cannot authenticate to `s1onique/clinemm` (`gh` token
invalid; SSH publickey denied, key load `Operation not permitted`). Exact
remaining operator action is in `w3/operator-handoff.md`; activation stays OFF.

ENTRY_HEAD/TREE=e057d234a04df8a8dd8806e7cc7a9460e0110e80 / a7c9143e164fc1f298d51aa238d696f3ecde3ffe

SUBJECT_HEAD/TREE=97541f97123156e4bdc999e1900f7c3beaa5f5dc / e630cbb81f101f636d118726e398663f26b63f15

FINAL_HEAD/TREE=the evidence commit carrying this report on top of SUBJECT (the
report cannot embed its own SHA); reported in the attestation account.

PREDECESSOR_AND_PROTECTED_CUSTODY=hosted RED source 2767b0f3797b2278df961dd3edd9eeefcbe8f62c is an
ANCESTOR of ENTRY (git merge-base --is-ancestor). C2 SHAs 398c236ae and 640123546 are absent as objects
in this clone (bad object); their content is present through the 6fafaed9b/2767b0f37 lineage in ENTRY
(verified by reading the working files). Predecessor evidence roots CQ-06-C1/C2/unattended are untouched;
single worktree; no stashes; no active Git operation; C1 A05/A06 and C6 evidence not re-run.

HOSTED_RED_RUN/ATTEMPT/COMMIT/JOB_IDS/FAILURE=run 50640663627 (workflow vtk-qualification-freshness.yml,
workflow_dispatch, mode=runner-admission, evaluated source 2767b0f3797b2278df961dd3edd9eeefcbe8f62c),
enrolled job 156262507060, dedicated admission job 156262507489. Observed (operator-quoted, REAL hosted):
"… while fetching the input 'path:/private/var/folders/.../T/tmp.eAO6tCtPZ6/tools/formal-verification' /
error: opening file ".../tmp.eAO6tCtPZ6/tools/formal-verification": No such file or directory /
CQ06_BOOTSTRAP_REFUSED: disposable Elm dependency warm-up build failed". P1 deterministic path-resolution
defect; not a theorem/build-proof/rebinding failure. CQ-04 renewal-budget jobs failed separately (out of
scope). The defective SHA was NOT re-dispatched; no attempt to activate publication.

F1_CAUSAL_DISCRIMINATOR_AND_REPAIR=RED reproduced locally on the intake source: from a `git archive HEAD`
disposable extraction `nix develop path:./tools/formal-verification` exit 1 with the same
`…/tmp.UvVcp9w4vr/tools/formal-verification does not exist` error. Repair: new shared seam
`tools/formal-verification/status/ci-nix-env.sh::ci_devshell_path_ref` resolves
`path:$ROOT/tools/formal-verification` against the canonical repository root before any `cd`; bootstrap and
admitted wrapper both use it (one flake, one lock, no second flake, no copied source, no pin change, no build
at the canonical vendor path). Quoting preserved everywhere. Space-containing root: INFEASIBLE for nix
`path:` (URL-like ref) — demonstrated with real nix; the seam refuses it explicitly (exit 2).

F2_SEPARATE_STEP_PATH_CONSERVATION=source-derived, NOT a hosted observation (F1 aborted first).
`ci-nix-env.sh::ci_bind_nix_path` derives the effective dir of the discovered `nix`
(`pwd -P` of its dir), prepends it to PATH in the current shell, and when `GITHUB_PATH` is present validates
it (`ci_nix_bin_dir_is_trusted`: absolute, single line-safe token, dir holding executable `nix`, owner root
or invoking user, not group/world-writable) and appends it once so later Actions steps inherit it. Without
`GITHUB_PATH` only the current-shell binding happens. Missing nix → rc 1; untrusted/unwritable → rc 2;
bootstrap fails closed; wrapper still refuses with `CQ06_ADMITTED_ENV_REFUSED` when nix is missing under the
marker. Bootstrap logs `CQ06_BOOTSTRAP_NIX_BIN_DIR=…`.

B01_B04_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=B01 expected/executed/PASS (source seam from root and
unrelated CWD + refusals; real pinned flake from disposable extraction and root; retired relative ref kept as
RED control; space-path condition INFEASIBLE-demonstrated). B02 expected/executed/PASS (fixture nix only in
discovered dir; handoff writes exact GITHUB_PATH line; fresh shell resolves it; ACTUAL wrapper selects that
nix and the canonical flake; missing nix refuses exit 1; world-writable dir refuses rc 2; local no-GITHUB_PATH
binds current shell only). B03 expected/executed/PASS (complete bootstrap entrypoint exit 0 + admitted
wrapper/probe exit 0 in a separate process). B04 expected/executed/PASS (4 admission + 7 unattended controls
pass; policy/index/receipts/scope/CQ-04/proof-model/history unchanged). NOT_EXECUTED: fresh-Nix
installer branch; hosted run; A08a/A08b.

COMPLETE_BOOTSTRAP_ENTRYPOINT_RESULT=exit 0 (local, committed subject, nix 2.34.8 ambient, writable
XDG_CACHE_HOME, copied ELM_HOME, bun 1.4.4 from ~/.bun/bin). Phases: durable nix binding
(CQ06_BOOTSTRAP_NIX_BIN_DIR=/nix/store/w93yk548…-system-path/bin), pinned devShell identity check, `npm ci`
(215 packages), `bun install --frozen-lockfile`, disposable Elm warm-up compiled Main.elm with the
CWD-independent reference, summary
`CQ06_BOOTSTRAP_SUMMARY=4.11.0|Z3 version 4.16.0 - 64 bit|v22.22.3|/nix/store/…-Dafny-4.11.0/bin/dafny`,
`CQ06_BOOTSTRAP_ELM=0.19.2|3e65ac3e…`, `CQ06_BOOTSTRAP_FLAKE_LOCK_SHA256=28f6276b…`,
`CQ06_BOOTSTRAP_OK=1`. Tracked state preserved (git status clean after the run).

ADMITTED_WRAPPER_FRESH_SHELL_RESULT=exit 0 in a separate process
(`CQ06_PINNED_DEVSHELL=1 bash ci-admitted-command.sh bun ci-runner-admission.ts --out …`):
`cq06c2-runner-admission-v1`, readOnly true, subject head/tree = SUBJECT, preflight.ok true
(single-host-effective-toolchain, reasons []), dafny 4.11.0 / z3 4.16.0 / node v22.22.3 / elm 0.19.2
sha256 3e65ac3e…, disposableCleanBuild ok artifact sha256 79e2529c… (256124 B), loaderCorrespondence
admitted true (10 methods) + refusedTampered true, canonicalConservation conserved, admitted true — LOCAL
host only (runner.*/github.* null); NOT hosted admission.

INCUMBENT_CONTROLS=ci-runner-admission.test.ts 4/4 pass; ci-unattended-qualification.test.ts 7/7 pass;
new ci-runner-bootstrap.test.ts 5/5 pass. repository-hygiene 9/9 pass exit 0; extension-typecheck
(`cd apps/vscode && bun run check-types`) exit 0.

NEW_HOSTED_RUN_ID/ATTEMPT/HEAD_SHA/ADMISSION_JOB_ID=NOT EXECUTED — no remote access from the sandbox; no
dispatch attempted; old run untouched.

HOSTED_EFFECTIVE_RUNNER_AND_TOOLCHAIN=NOT OBSERVED (hosted pending).

HOSTED_BOOTSTRAP/PROBE/ADMITTED_REPORT=NOT OBSERVED (hosted pending).

DISPOSABLE_BUILD_AND_LOADER_CONSERVATION=local witness only: artifact sha256
79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf / 256124 B; loader admitted with tampered
copy refused; canonical vendor + node_modules digests identical before/after.

ACTIVATION_VARIABLE_STATE=NOT SET and not read; activation remains disabled.

A08_AUTOMATIC_QUALIFICATION/PUBLICATION/REUSE=NOT_EXECUTED

PROOF_MODEL/REGISTRATION/INDEX/HISTORICAL_EVIDENCE_DELTA=0 — no proof model, registration, accepted
index/receipt, required scope, CQ-04 gate policy or historical evidence byte modified. Changed: 1 new shared
seam script, 2 modified CI entrypoint scripts, 1 new targeted test file, this evidence root.

GATES_AND_HOST_RECEIPTS=w2/gate-repository-hygiene.log (exit 0, 9 pass) and
w2/gate-extension-typecheck.log (exit 0) on the committed subject; agent receipts only — the two ledger
child items are host-verification obligations.

EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-06-C2-C1-HOSTED-BOOTSTRAP-FIX-FORWARD/

WORK_LEDGER_OUTSTANDING=root attested semantically (D2). Children `repository-hygiene` and
`extension-typecheck` remain outstanding for HOST verification of the committed gate receipts.

OPERATOR_ACTION_IF_REQUIRED=w3/operator-handoff.md: `git push origin main`; one
`gh workflow run vtk-qualification-freshness.yml --ref main -f mode=runner-admission -f expected_head=<corrected head>`;
observe the new run/attempt/headSha and the dedicated admission job; download
`cq06-runner-admission-<run_id>` and confirm `admitted: true`.

EXACT_REOPEN_CONDITION=a NEW hosted runner-admission run bound to the corrected head exists and its artifact
reports admitted=true (→ D1 CQ06_C2_C1_HOSTED_BOOTSTRAP_ADMISSION_CLOSED); or the artifact reports not-admitted
with a new distinct P0 (→ HALT, preserve); or the admitted runner/setup identity, the pinned flake, the
enrolled scope or the activation/publication policy changes.
