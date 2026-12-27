# ACT-CLINEMM-AA-05-33 — W1 row matrix (cohort X: X01..X05)

Subject: clean main checkout `0ef43ea0516991e70fdc306496116600e0a7f10c` (tree
`5247d000e419c818338bb56e9bdcf684f8ecd6bb`). Denominator = 103 (98 frozen + 5 cohort X).

Disposition vocabulary: SOURCE_COVERED / REPRODUCED_GAP / EXPECTED_AUTHORITY_REFUSAL / INDETERMINATE.

| Key | Material objective | Actual registered route | Admission facts | Output bound | Terminal fact | Unmet criterion | Incumbent handles it | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| X01 | Repository custody AND context-bound prerequisite readiness in ONE long compound shell request | `evaluateCommandPolicy` (host lattice) for the compound shape; supported routes: registered `inspect_git` (custody) and `deriveContextBoundToolchainReadiness` (readiness) | Composed shell text is a single subject: manual => `ask` (`host_mode_manual`), safe-only => `ask` (`host_mode_safe_only_fallthrough`). NOT ALLOW in either mode | n/a (no dispatch) | No dispatch: composed shape never admitted; custody facts come from `inspect_git` `status=complete`, `authorityApplied=true` | A compound request cannot acquire authority from its safe leaves; readiness is never inferred from a clean Git result (UNKNOWN, `NO_TRUSTED_OBSERVATION`) | YES — two incumbent tools cover the two objectives separately | SOURCE_COVERED (composed card) + EXPECTED_AUTHORITY_REFUSAL (blanket composite admission correctly refused) |
| X02 | Readiness of the configured Bun identity, not enumeration of user/system installs or PATH printing | `evaluateCommandPolicy` for `ls -la ~/.bun/bin /opt/homebrew/bin/bun; echo "$PATH"` and leaves; `deriveContextBoundToolchainReadiness`; host provider intake | Manual => `ask`; safe-only => `ask`; external path listing and raw PATH display are never ALLOW | n/a | No dispatch on refusal; readiness stays UNKNOWN until a host-minted observation exists | No implicit enumeration/PATH exposure authority; a UI SKIPPED state is not DENY and not success | YES — refusal is intended, readiness route exists and is separately governed | EXPECTED_AUTHORITY_REFUSAL (+ SOURCE_COVERED for the readiness route) |
| X03 | Verify the operator-suggested Bun candidate in its actual context; inspect the local manifest separately | `mintOperatorToolchainVerificationAuthorization` (host-only) -> `createToolchainVerificationProducer` -> `createHostToolchainReadinessObservationProvider` -> consumer; registered `list_repository_files` / `read_workspace_matches` for the manifest | An unminted look-alike fails `hasOperatorToolchainVerificationAuthorization`; producer returns `executed=false`, every result `VERIFICATION_REFUSED`; nothing recorded | Bounded identity evidence (`identityPattern`), bounded report, no path or raw output | Minted authorization => `VERIFIED_AVAILABLE` recorded (`isHostMintedToolchainObservation` true); mismatched context => `context_changed`, `executed=false`; disposed provider => consumer UNKNOWN | Candidate selection is not a capability; a neighbouring external directory stays unadmitted; revocation drops readiness to UNKNOWN | YES | SOURCE_COVERED (positive + negatives) + EXPECTED_AUTHORITY_REFUSAL (neighbouring external directory) |
| X04 | Execute the admitted targeted CLI test in the project context with bounded presentation and independent producer status | Registered `run_commands` (backgroundExec) over real `CommandJobManager` + real `SdkInteractionCoordinator`; `evaluateCommandPolicy` for the composed shape | Composed `cd apps/cli && bun run test -- vitest 2>&1 \| tail -45`: `ask` (never ALLOW); cwd respelling `bun --cwd apps/cli …` yields the SAME decision kind; structured argv form is its own parsed subject | Delivery is a bounded prefix (not exact whole output); `[Command exited with code 2]` surfaces the producer status | Refusal (`noButtonClicked`) => measured 0 prepare attempts and 0 fixture starts; approval => measured exactly 1 prepare + 1 fixture start; approval alone is not a dispatch | Composition is not authorized by a cwd respelling; a nonzero producer exit is not masked by bounded delivery | YES | SOURCE_COVERED (receiving seam) + EXPECTED_AUTHORITY_REFUSAL (pipeline composition) |
| X05 | Same semantic workload after an edit, with a different display bound (tail-30) | Same registered route as X04 | `tail -30` vs `tail -45` produce the SAME decision kind AND the same reason: the display bound cannot alter authority | Bounded prefix; not complete output | A second DISTINCT submission (different tool-call identity) is a fresh unresolved request with its own pending id; duplicate settlement of the first request returns `false` and re-dispatches nothing | Identical text shape is not a correlated retry; no fabricated retry correlation | YES | SOURCE_COVERED |

## Executable witnesses (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL; never LIVE)

- `sdk/packages/core/src/runtime/command-policy/aa0533.cohort-x.composed-shape.witness.test.ts` — 8 tests passing.
- `apps/vscode/src/sdk/aa0533.cohort-x.witness.test.ts` — 8 tests passing.

## Avoidable-workflow-gap classification

No avoidable workflow gap was reproduced at the current production seams. The five captured
cards are compound/composed shell requests combined with an external-directory or readiness
objective. The incumbent behaviour is: (a) refuse blanket composite admission, (b) expose a
separately governed custody route (`inspect_git`), (c) expose a separately governed
context-bound readiness route (mint -> producer -> provider -> consumer), and (d) govern a
concrete execution through the ordinary approval lattice and the registered receiving seam.
Decomposing a request is NOT a recommendation: each newly submitted request must be
independently admitted or await operator consent.

## Historical unknowns (never reconstructed)

owner identity, grant epoch, publication identity, original request bytes, structured
decision, terminal identity, distinct committed waits, artifact identity, screenshot digest.
`LIVE=NOT_OBSERVED`.

