# ACT-CLINEMM-VTK-RID-C4-C1-CANONICAL-CORRESPONDENCE-FAILURE-CAPTURE-AND-REPAIR-01

Date: 2026-12-17
Parent: ACT-CLINEMM-VTK-RID-C4-CORRESPONDENCE-EXECUTION-AUTHORITY-REPAIR-01
Disposition at entry: GO — canonical failure capture; packaging HALTED.

## Terminal disposition

**D2 — RID_CANONICAL_FAILURE_CAPTURE_READY_OPERATOR_PENDING** — capture controls
PASS; the operator-owned canonical witness (W2) has NOT been executed in this
agent session; packaging remains HALTED. No canonical failure was reproduced or
captured; no root-cause or repair claim is made.

## Identity fields

- ENTRY_HEAD = dc27c0632ba6fdd4dc9914fd562d576bbabcd643
- ENTRY_TREE = f60a427e9d8cbfecc7acb060c54d36715fdde53c
- HISTORICAL_FAILED_SUBJECT_HEAD = UNKNOWN (not independently recovered)
- DIAGNOSTIC_SUBJECT_HEAD = 6254a7d1ed635b767033c01b2a57795fdc8b8c19
- DIAGNOSTIC_SUBJECT_TREE = d56f299f857d2bf1d46d927848f92604aad5458a
- CAPTURE_CONTROLS = PASS (synthetic E01–E04; see controls.json)
- CANONICAL_REPRODUCTION_EXIT = NOT_RUN (W2 is operator-owned)
- CANONICAL_REPRODUCTION_SUBJECT = NOT_APPLICABLE
- FIRST_FAILED_BOUNDARY = NOT_ESTABLISHED
- FIRST_FAILED_PREDICATE = NOT_ESTABLISHED
- RAW_EVIDENCE_LOCATION = unset (operator supplies an absolute private path
  outside the disposable worktree via `--failure-capture-dir`)
- ROOT_CAUSE = NOT_ESTABLISHED
- RED = NOT_ESTABLISHED (conditional on a reproduced defect)
- GREEN = NOT_ESTABLISHED
- NECESSITY = NOT_ESTABLISHED
- AUTHORITY_CONTROLS = NOT_APPLICABLE (no repair made)
- TEMPORARY_DIAGNOSTICS_DISPOSITION = RETAINED as explicit opt-in diagnostics,
  default OFF; no qualification-semantic delta
- QUALIFICATION_SUBJECT_HEAD = 6254a7d1ed635b767033c01b2a57795fdc8b8c19
- QUALIFICATION_SUBJECT_TREE = d56f299f857d2bf1d46d927848f92604aad5458a
- CANONICAL_EXIT = NOT_RUN
- CANONICAL_RECEIPT_SHA256 = NOT_ESTABLISHED
- FINAL_HEAD = 6254a7d1ed635b767033c01b2a57795fdc8b8c19 plus the closure
  evidence commit that adds this file
- FINAL_TREE = diagnostic subject tree d56f299f857d2bf1d46d927848f92604aad5458a
  (evidence commit adds only .factory/evidence files)
- PROTECTED_STASHES = cb839fdfc7e47df720c924c98b9ec6a744b0226d,
  7e501263a5a52a1793458e4d273ab29f9622461d (both intact)
- FROZEN_EVIDENCE = untouched
- WORKTREE_STATUS = clean at subject commit; closure evidence commit follows
- PACKAGING_AUTHORITY = HALTED
- REOPEN_CONDITION = operator executes W2 and supplies the complete failure
  bundle (or an exact-subject canonical PASS)

## W0 — reconcile and inspect (established facts)

- HEAD dc27c0632ba6fdd4dc9914fd562d576bbabcd643, tree
  f60a427e9d8cbfecc7acb060c54d36715fdde53c, branch main, tree clean.
- Protected stashes by object identity: cb839fdfc7e47df720c924c98b9ec6a744b0226d
  (`stash@{0}` daf01-wip) and 7e501263a5a52a1793458e4d273ab29f9622461d
  (`stash@{1}` WIP on main). Both preserved untouched.
- Canonical builder path: `scripts/build-dogfood-vsix.py` →
  `scripts/build_dogfood_vsix_lib.py::build_dogfood_vsix` → detached worktree →
  frozen install → `build:sdk` → `vscode:prepublish` → pinned nix
  `npm ci --prefix tools/formal-verification` → `qualify.sh --adversarial` →
  RID external gates (formal-verify, mutation-campaign, correspondence) →
  correspondence seam suites → packaging. `finalize_worktree` removes the
  worktree + tempdir in `finally`.
- Pre-existing capture/permeability gaps found (before this change):
  - `vtk_rid.correspondence.ts`: seam loop used `spawnSync` merged
    stdout+stderr (`out`), retained only a 300-char `tail=` in the failure
    entry; compile/exec log tails were truncated (1200/4000); receipt
    mismatches truncated to 40.
  - `vtk-qualify.ts`: `run()` merged stdout+stderr; `executeRidExternalGate`
    wrote merged `out` to `<gateId>.process.log` and threw
    `RID_EXTERNAL_GATE_EXECUTION` with a 300-char tail; no separate raw streams,
    argv/cwd/timing, or exact failure reason were preserved.
  - Builder had no failure-retention option: the worktree was unconditionally
    removed and no builder manifest/stage record survived.
- No existing failure-retention option was sufficient, so an opt-in,
  default-off capture was added in the existing execution seams.

## W1 — opt-in failure capture implemented (default OFF)

Opt-in mechanism (single switch, zero delta when absent/empty):

- CLI: `python3 scripts/build-dogfood-vsix.py --failure-capture-dir <ABS_DIR>`
- Env (propagated): `VTK_FAILURE_CAPTURE_DIR=<ABS_DIR>`

Normal canonical operator invocation (unchanged, no opt-in):

```bash
python3 scripts/build-dogfood-vsix.py --force
```

Diagnostic canonical operator invocation (only the opt-in differs):

```bash
python3 scripts/build-dogfood-vsix.py --force \
  --failure-capture-dir "$HOME/clinemm-c4c1-failure-bundle"
```

Capture contents (private: directories 0700, files 0600):

- `builder/manifest.json` — run id, exact source HEAD/tree, tracked state,
  worktree path.
- `builder/context.json` — allowlisted non-secret env (CI/color/TERM/PATH/
  NODE_PATH/SHELL/LANG/TMPDIR), argv, cwd, TTY flags, CPU count.
- `builder/tool-identity.json` — resolved executables + versions (git, nix,
  bun, node, npm, dafny, python3; unavailable noted).
- `builder/stages.jsonl` — stage argv/cwd/exit/duration/error.
- `builder/qualification-receipt.json` — copied out of the worktree BEFORE
  cleanup if present.
- `builder/summary.json`, `builder/file-hashes.json` — outcome + SHA-256 hashes
  of every captured file.
- `rid-gates/<gateId>.stdout.log`, `.stderr.log`, `.process.log`,
  `.meta.json`, `.receipt.txt` — raw separate streams, argv/cwd/start/end/
  duration, status/signal/spawnFailed, exact failure boundary+detail, allowlisted
  context.
- `correspondence/seams/<id>.stdout.log`, `.stderr.log`, `.meta.json` — for
  CP06_CP09_CODEC_HOST_RUNTIME, CP07_RETENTION_COMPACTION,
  CP09_OBSERVER_ATTEMPT_IDENTITY: argv, cwd, raw streams, exit/signal/spawn
  error, expected vs parsed counts, regex/predicate outcomes, summary, failure.
- `correspondence/model-build.*`, `correspondence/model-exec.*` — raw compiler/
  execution streams and status.
- `correspondence/failures.txt`, `mismatches.txt`, `compile-output.log`,
  `exec-output.log`, `summary.json` — untruncated lists and final verdict/exit.

Retention cleanup instructions (operator, after reviewing/redacting):

```bash
# raw capture is private and outside the worktree; remove when done
rm -rf "$HOME/clinemm-c4c1-failure-bundle"
```

Context difference disclosure (capture ON only): the child gate environment
gains `VTK_FAILURE_CAPTURE_DIR`; no predicate reads it, and with capture OFF the
environment, argv, cwd, ordering, predicates, receipts and exit decisions are
unchanged. Capture write failures are swallowed with a stderr warning and never
change a verdict.

### Reusable seam-bridge helper

`tools/formal-verification/verification/vtk_rid.seam-bridge.ts` centralises the
seam acceptance predicate (`evaluateSeamBridge` — exit 0 AND both vitest summary
regexes AND passed==total for files and tests, identical to the prior inline
predicate) plus the capture writer (`writeCaptureFile`, `failureCaptureDir`,
`allowlistedEnvironment`, `captureContext`).

## W1 controls (fast executable controls, synthetic)

- E01 success: valid gate accepted identically with capture OFF and ON
  (vtk-qualify.test.ts) and builder result identity equal OFF/ON
  (TestFailureCaptureControls).
- E02 failure: child emits PASS text but exits 1 → rejected; full streams and
  actual status preserved beyond the 300-char tail (seam-bridge + gate tests).
- E03 earlier seam failure + later passing summary: first failing predicate
  remains attributed (seam id + `files:4/5`), later seam passes.
- E04 evidence survives actual cleanup; capture write failure cannot authorize
  success; allowlisted env excludes tokens/keys (no secret dump).

These are SYNTHETIC controls over the real helpers; they do NOT prove the
incident RED.

## Gate results (engineering evidence; not host oracle)

- Repository hygiene: `bun run verify:repository-hygiene` → exit 0
  ("repository-root hygiene gate PASS: 18573 tracked paths, 0 ephemeral root
  fixtures").
- Extension typecheck: `apps/vscode bun run check-types` → exit 0 (protos + tsc
  + compat + webview).
- Focused tests: seam-bridge 9/9 pass; vtk-qualify.test.ts 40/40 pass;
  test_build_dogfood_vsix_vtk_gate 45/45 OK.
- Pre-existing (not introduced): `test_build_dogfood_vsix.py` has failures
  present on pristine HEAD too (ELM kernel fixtures), verified by running the
  same tests against pristine `git show HEAD:` copies.

## W2/W3/W4 — NOT EXECUTED (operator-owned)

- W2 canonical operator witness: NOT_RUN. Operator must perform one normal
  canonical build with capture opt-in and supply the complete bundle.
- W3 discriminate/repair: NOT_STARTED (conditional on a captured defect).
- W4 final canonical unscoped qualification: NOT_RUN; packaging HALTED.

## Honest limitations

- The historical failed subject HEAD/tree and environment are unknown; the
  failed executable predicate has not been observed.
- No raw failure bundle exists yet; RAW_EVIDENCE_LOCATION is unset.
- Capture is opt-in; a canonical run without the flag produces no new bundle
  (behaviour is unchanged).

