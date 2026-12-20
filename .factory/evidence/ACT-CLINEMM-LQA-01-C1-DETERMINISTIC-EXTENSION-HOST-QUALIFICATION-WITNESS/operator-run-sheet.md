# Operator review / run sheet — LQA01-C1-SC01 (real extension-host witness)

Operator-owned. One execution, no automatic retry loop. Preparation by the agent is
complete; the real provider was NOT executed by the agent.

## Preconditions

- Review the exact subject: `SUBJECT_HEAD=acbf191c0ba3dd4827cfd510cb24239424530107`,
  `SUBJECT_TREE=95e4e3bb41b8e589fa8637be229b9fd7868d5110`, clean tracked tree.
- Review the exact executable closure: the 3 committed test-only files
  (`scenario-oracle-manifest.json`) plus the existing harness
  (`apps/vscode/.vscode-test.mjs`, `scripts/build-tests.js`, `tsconfig.test.json`,
  `test-setup.js`). No production source is modified.
- Run inside an **isolated, disposable extension-test environment** (dedicated checkout
  or container/VM; do not use a personal IDE profile as a security sandbox; do not edit
  global settings or install a VSIX).
- Toolchain required: `bun` (1.4.2 per repository contract) and a Node runtime ≥ 22 on
  `PATH` (`scripts/build-tests.js` requires `node`; the agent shell had none).

## Exact commands (from the reviewed subject checkout)

```
REPO=<absolute path of the SUBJECT_HEAD checkout>
CAMP=<operator-chosen evidence output dir outside the repo>
cd "$REPO"
git rev-parse HEAD HEAD^{tree}                # expect acbf191c… / 95e4e3bb…
git status --short                            # expect empty

# preparation gates (must pass before execution)
bun factory/scripts/check-repository-hygiene.ts
cd "$REPO/apps/vscode"
bun x tsc --noEmit
bun test src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts   # expect 11 pass

# mocha test compile (needs node on PATH) + ONE witness execution
bun run compile-tests
LQA01C1_RUN_ID="LQA01C1-<unique-run-id>" \
LQA01C1_SUBJECT_HEAD="$(git rev-parse HEAD)" \
LQA01C1_SUBJECT_TREE="$(git rev-parse HEAD^{tree})" \
LQA01C1_OBSERVATION_FILE="$CAMP/lqa01c1-observation.json" \
bunx vscode-test --grep "ACT-CLINEMM-LQA-01-C1" 2>&1 | tee "$CAMP/runner.log"
echo "EXIT=${PIPESTATUS[0]}" >> "$CAMP/runner.log"
```

Notes for the reviewer:

- `--grep "ACT-CLINEMM-LQA-01-C1"` selects only the witness suite describe title
  (`ACT-CLINEMM-LQA-01-C1 — real extension-host code_intelligence definition witness`).
  If the installed `vscode-test` does not support `--grep`, run `bunx vscode-test`
  (full existing suite) and record that selection was the whole suite — never a
  mutable ad-hoc script.
- `VSCODE_TEST_VERSION` may pin an exact editor version; otherwise the harness
  downloads `stable`. Record the actual editor version observed by the witness
  (`environment.editorVersion` in the observation file).
- The harness launches with `--disable-workspace-trust`, `--disable-extensions`
  (user extensions; built-ins like `vscode.typescript-language-features` stay
  loaded), `--no-sandbox`, `--disable-gpu-sandbox` — recorded in
  `source-seam-map.md`. Do not broaden permissions; do not enable unrelated extensions.

## Expected outcome (fixed oracle)

Test PASS when the real `code_intelligence` `definition` result is exactly:

```json
{ "status": "ok", "operation": "definition",
  "locations": [{ "path": "definition-witness.ts",
                  "range": { "startLine": 2, "startColumn": 17, "endLine": 2, "endColumn": 30 } }] }
```

Any other status, empty/extra/other location, or different range fails the test.
Do not judge the semantic oracle by eye — the fixed test asserts it.

## Outputs to return

1. `$CAMP/lqa01c1-observation.json` (schema `lqa01c1.witness-observation.v1`).
2. `$CAMP/runner.log` (runner terminal outcome + `EXIT=<n>`).
3. Environment facts: editor version, host OS/arch, `runId`, `SUBJECT_HEAD`/`TREE`,
   command actually run, and confirmation the tree stayed clean.

## Local assessment of a returned package

Combine observation + terminal into one record (`terminal: { outcome: "passed" |
"failed" | "timed_out" | "cancelled" | "environment_unavailable" | "not_executed",
exitCode: <n> }`) and assess it with
`assessLqa01c1WitnessEvidence(record, { head: SUBJECT_HEAD, tree: SUBJECT_TREE })` from
`apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts`. `PASS` requires matching
subject, scenario, request, oracle, provider identity, artifact digests, execution
identity and a successful terminal result. A local `PASS` is NOT a host-verified receipt.

## Stop conditions / reopen

- Stop (do not retry) on: environment unavailable, runner failure, oracle mismatch, or
  any subject/artifact mismatch. Preserve logs; report exact missing observation.
- Reopen the package if `SUBJECT_HEAD` changes materially (test source, production seam,
  harness) — re-review and re-bind; a pure evidence commit does not require re-execution.
- On a matching `PASS`, HAA-03-05 SB01 may be reopened with this evidence; SB02–SB08 and
  the rest of ALS-05 S08 are not closed by it.

## Scope limits

Local readiness witness for one definition on one ASCII fixture only. It is not a
production LQA service, not a receipt format, not a formal proof, and not a containment
or permission expansion.
