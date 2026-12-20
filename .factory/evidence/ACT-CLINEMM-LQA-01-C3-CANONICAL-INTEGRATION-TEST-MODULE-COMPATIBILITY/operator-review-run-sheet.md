# Operator review / run sheet — ACT-CLINEMM-LQA-01-C3 (supersedes the C2 run sheet)

Operator-owned. **Preparing, sealing and delivering this sheet does not authorize execution.**
This sheet is delivered only after an actual CM02/CM03 success. Execution is permitted only after
an independent operator/environment approval (Gate A) that this package cannot grant on the
operator's behalf. No automatic retry, no fallback to a broader suite or another test selection.

## 0. Gate A — the sole remaining operator precondition

An independently approved, isolated test environment must exist with its own containment:

- dedicated disposable VM / container / OS account; no production or personal IDE profile or session;
- no user credentials, no unrelated workspace access, no arbitrary agent-selected executables;
- only disposable fixture data; network isolation and filesystem containment enforced by the
  environment, not assumed from a recipe name;
- the environment has `bun` and a Node >= 22 runtime on PATH.

A separate checkout, a temp `--user-data-dir`, a recipe name, a mutable repository path or a Git
HEAD are **not** security boundaries and do not constitute authorization. Gate B (canonical
compile) is **now met** — see `cm-matrix.json` CM02/CM03. If no approved environment is available,
that is the ONLY open operator precondition: it is not evidence of test failure.

## 1. Reviewed subject and executable closure (C3)

- `SUBJECT_HEAD=8f50b9a09199652c6afdb4fc6f45da73b9344e16`
- `SUBJECT_TREE=5ee071c325d9f0a89f75f82bcee07e1c4d4b12b2`
- Reviewed witness: `apps/vscode/src/hosts/vscode/code-intelligence-extension-host-witness.test.ts`
  (unchanged from C1, sha256 `dc66d48b...`).
- C3 subject change (7 files, see `changed-files-conservation-map.md`): 5 SDK modules
  (module-relative locator compatibility) + `scripts/build-tests.js` (`--noEmitOnError`) +
  `test-setup.js` (JSONC parse).
- Approved emitted closure and digests: `reviewed-expectation.json` — **rebound to the successful
  SUBJECT_HEAD compile** (`compile_exit = 0`), digests in `raw/CM03-final-artifact-digests.txt`.
- The C2 reviewed expectation is superseded by this root's file; the C2 dossier is unchanged.

## 2. Local binding agreement vs authentic execution authority (preserved from C2)

`assessLqa01c2WitnessEvidenceBinding({ expectation, observation, runnerTerminal })` remains the
strongest available assessment, and its strongest disposition is `LOCAL_BINDING_AGREEMENT`. It is
NOT a real-execution PASS and NOT a host-verified receipt. Every result still reports
`resolved_module_identity_not_loaded_artifact` (digests come from `require.resolve`, i.e. resolved
files, not proof of loaded artifacts) and
`terminal_evidence_operator_supplied_no_host_receipt_channel`. No host-signed receipt channel
exists in this route.

## 3. Exact commands (operator, inside the approved environment)

```
REPO=<absolute path of the reviewed SUBJECT_HEAD checkout>
CAMP=<operator-chosen evidence dir outside the repo>
cd "$REPO"
git rev-parse HEAD HEAD^{tree}     # expect 8f50b9a0... / 5ee071c3...
git status --short                 # expect empty

# preparation gates
bun factory/scripts/check-repository-hygiene.ts
cd "$REPO/apps/vscode"
bunx tsc --noEmit
bun test src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts     # expect 14 pass

# canonical compile (NOW EXPECTED TO EXIT 0)
bun run compile-tests
echo "COMPILE_EXIT=$?"            # expect 0; non-zero => STOP, do not qualify
shasum -a 256 out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js \
  out/src/sdk/code-intelligence-tool.js out/src/sdk/code-intelligence-vscode-host.js \
  out/src/sdk/code-intelligence-session-authority.js \
  out/src/hosts/vscode/code-intelligence-editor-host.js
#  compare against reviewed-expectation.json; any mismatch => STOP

LQA01C1_RUN_ID="LQA01C3-<unique-run-id>" \
LQA01C1_SUBJECT_HEAD="$(git rev-parse HEAD)" \
LQA01C1_SUBJECT_TREE="$(git rev-parse HEAD^{tree})" \
LQA01C1_OBSERVATION_FILE="$CAMP/lqa01c1-observation.json" \
bunx vscode-test --grep "ACT-CLINEMM-LQA-01-C1" 2>&1 | tee "$CAMP/runner.log"
echo "EXIT=${PIPESTATUS[0]}" >> "$CAMP/runner.log"
```

Record the exact runner outcome. Do not re-run on failure to obtain a better result.

## 4. Outputs to return

1. `$CAMP/lqa01c1-observation.json` (schema `lqa01c1.witness-observation.v1`).
2. `$CAMP/runner.log` with the terminal outcome and `EXIT=<n>`.
3. `COMPILE_EXIT`, the recomputed artifact digests, and environment facts: editor version, OS/arch,
   `runId`, `SUBJECT_HEAD`/`TREE`, command actually run, confirmation the tree stayed clean, and the
   approved-environment statement (who approved it).

## 5. Stop conditions / reopen

- Stop (no retry) on: environment not approved, `COMPILE_EXIT != 0`, runner failure, oracle
  mismatch, any subject/artifact digest mismatch, or any missing required output.
- Reopen the package if `SUBJECT_HEAD` changes materially (test source, production seam, harness,
  test tsconfig, build script). A pure evidence commit does not require re-execution.
- On a matching `LOCAL_BINDING_AGREEMENT`, HAA-03-05 SB01 may be reopened with this evidence;
  SB02–SB08 and the rest of ALS-05 S08 are NOT closed by it. HAA-03-05 SB01 and ALS-05 S08 remain
  NOT_EXECUTED / NOT_REUSED until a separate independently approved matching real execution.

## 6. Expected fixed oracle

```json
{ "status": "ok", "operation": "definition",
  "locations": [{ "path": "definition-witness.ts",
                  "range": { "startLine": 2, "startColumn": 17, "endLine": 2, "endColumn": 30 } }] }
```

The fixed test asserts this itself; do not judge it by eye.

## 7. One operator-owned next step

Approve and provision the isolated environment of §0, then run §3 exactly once and return §4.
