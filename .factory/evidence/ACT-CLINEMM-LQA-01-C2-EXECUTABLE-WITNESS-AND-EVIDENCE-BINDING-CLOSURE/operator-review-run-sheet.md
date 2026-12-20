# Operator review / run sheet — ACT-CLINEMM-LQA-01-C2 (supersedes the C1 run sheet)

Operator-owned. **Preparing, sealing and delivering this sheet does not authorize execution.**
Execution is permitted only after an independent operator/environment approval (Gate A) that this
package cannot grant on the operator's behalf. No automatic retry, no fallback to a broader suite.

## 0. What must be true before any command below is run

An independently approved, isolated test environment must exist with its own containment:

- dedicated disposable VM / container / OS account; no production or personal IDE profile or session;
- no user credentials, no unrelated workspace access, no arbitrary agent-selected executables;
- only disposable fixture data; network isolation and filesystem containment enforced by the
  environment, not assumed from a recipe name;
- the environment has `bun` and a Node >= 22 runtime on PATH.

A separate checkout, a temp `--user-data-dir`, a recipe name, a mutable repository path or a Git HEAD
are **not** security boundaries and do not constitute authorization.

## 1. Isolation properties: configuration-mapped vs executable observation

| Property | Status | Source |
| --- | --- | --- |
| user extensions disabled | configuration-mapped | `.vscode-test.mjs` `--disable-extensions` |
| workspace trust disabled => `vscode.workspace.isTrusted === true` | configuration-mapped | `@vscode/test-electron` `--disable-workspace-trust` |
| no GPU/sandbox helper processes (`--no-sandbox`, `--disable-gpu-sandbox`) | configuration-mapped, **weakens OS sandboxing** | `@vscode/test-electron` `runTest.js` |
| temp user-data dir keyed by checkout hash (darwin) | configuration-mapped | `.vscode-test.mjs` |
| updates/welcome/cached-data suppressed | configuration-mapped | `@vscode/test-electron` |
| fixture written to a disposable `os.tmpdir()` mkdtemp workspace | configuration-mapped | witness test |
| filesystem containment, credential absence, network isolation, absence of personal profile/workspace/executables | **NOT established by the configuration — must be executable observations of the approved environment** | operator |
| which editor build/provider version actually answered | executable observation | witness `environment.editorVersion` / `environment.provider` |

## 2. Reviewed subject and executable closure

- `SUBJECT_HEAD=75d2b1c4717dda8fb346d60981bd9195443036b8`
- `SUBJECT_TREE=bcafbd1844fd5025830570c579c8a7451eef6d97`
- Reviewed files: `apps/vscode/src/hosts/vscode/code-intelligence-extension-host-witness.test.ts`
  (unchanged from C1, sha256 `dc66d48b…`), `apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts`,
  `apps/vscode/src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts`,
  `apps/vscode/tsconfig.test.json`.
- Approved emitted closure and digests: `reviewed-expectation.json` (test module + 4 required modules).
- No production source is modified by this ACT.

## 3. Exact commands (operator, inside the approved environment)

```
REPO=<absolute path of the reviewed SUBJECT_HEAD checkout>
CAMP=<operator-chosen evidence dir outside the repo>
cd "$REPO"
git rev-parse HEAD HEAD^{tree}     # expect 75d2b1c4... / bcafbd18...
git status --short                 # expect empty

# preparation gates
bun factory/scripts/check-repository-hygiene.ts
cd "$REPO/apps/vscode"
bun x tsc --noEmit
bun test src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts     # expect 14 pass

# compile + ONE witness execution
bun run compile-tests
#  STOP CONDITION: this is expected to exit non-zero at the reviewed subject (5 pre-existing
#  TS1343 import.meta diagnostics — see defect-disposition.md F2). Record the exit code.
shasum -a 256 out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js \
  out/src/sdk/code-intelligence-tool.js out/src/sdk/code-intelligence-vscode-host.js \
  out/src/sdk/code-intelligence-session-authority.js \
  out/src/hosts/vscode/code-intelligence-editor-host.js
#  compare against reviewed-expectation.json; any mismatch => STOP

LQA01C1_RUN_ID="LQA01C2-<unique-run-id>" \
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
3. Environment facts: editor version, OS/arch, `runId`, `SUBJECT_HEAD`/`TREE`, command actually run,
   confirmation the tree stayed clean, and the approved-environment statement (who approved it).

## 5. How the returned package is assessed (three inputs, no self-declaration)

```ts
assessLqa01c2WitnessEvidenceBinding({ expectation, observation, runnerTerminal })
```

- `expectation` = `reviewed-expectation.json` (input 1, fixed at review time);
- `observation` = the returned observation record (input 2);
- `runnerTerminal` = `{ runId, testTitle: "ACT-CLINEMM-LQA-01-C1 — real extension-host code_intelligence definition witness", outcome: passed|failed|timed_out|cancelled|environment_unavailable|not_executed, exitCode }`
  taken from `runner.log` (input 3).

The strongest possible disposition is `LOCAL_BINDING_AGREEMENT`. It is NOT a real-execution PASS and
NOT a host-verified receipt; no receipt channel exists in this route. Every result states
`resolved_module_identity_not_loaded_artifact` (the record's module digests come from
`require.resolve`, i.e. resolved files, not proof of loaded artifacts) and
`terminal_evidence_operator_supplied_no_host_receipt_channel`.

## 6. Stop conditions / reopen

- Stop (no retry) on: environment not approved, runner failure, oracle mismatch, any
  subject/artifact digest mismatch, or any missing required output.
- Reopen the package if `SUBJECT_HEAD` changes materially (test source, production seam, harness,
  test tsconfig). A pure evidence commit does not require re-execution.
- On a matching `LOCAL_BINDING_AGREEMENT`, HAA-03-05 SB01 may be reopened with this evidence;
  SB02–SB08 and the rest of ALS-05 S08 are not closed by it.

## 7. Expected fixed oracle

```json
{ "status": "ok", "operation": "definition",
  "locations": [{ "path": "definition-witness.ts",
                  "range": { "startLine": 2, "startColumn": 17, "endLine": 2, "endColumn": 30 } }] }
```

The fixed test asserts this itself; do not judge it by eye.
