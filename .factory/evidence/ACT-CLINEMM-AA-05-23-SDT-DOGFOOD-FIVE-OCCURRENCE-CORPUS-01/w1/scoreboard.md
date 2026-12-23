# W1 — FIVE-ROW SCOREBOARD (AA-05-23, actual observations)

Source domain only. Every value below was produced in THIS ACT (`w1/witness.log`,
`w1/observed-rows.txt`, `w1/q03-q04-execution-context.log`). The witness is
`apps/vscode/src/sdk/aa0523.sdt-dogfood-workload.witness.test.ts` — **16/16 passed**
(vitest 4.1.10) — driving the REAL production composition on a disposable inert
fixture under `os.tmpdir()`: dogfood activation -> `createVscodeExtraTools` -> the
REAL `list_repository_files` tool -> `createVscodeRepositoryInspectionHost` -> the
REAL `.clineignore` read authority; the REAL `read_files` tool +
`createFileReadExecutor`; the REAL `deriveToolchainFailureDiagnostic`.

Historical denominator: **64** (AA-05-22 frozen ledger, sha256 `8729ac92…`).
Appended cohort Q: **Q01..Q05** -> denominator **69** (cohort Q = 5).

**Shell route vs structured route are reported separately.** Every Q row entered
the transcript as a SHELL command on a pending approval card under a displayed
task-scoped ALL. A typed/authorized structured-route result does NOT prove that
the original shell request was admitted.

| key | screenshot/occurrence identity | material objective | historical visible state | original-shell decision (bound?) | typed-route registration & current authority | observed dispatch/admission/invocation/terminal | complete material result | comparator verdict | consent required | actual card publication | distinct committed waits | open prerequisite |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q01 | elapsed `00:13`; occurrence id `UNAVAILABLE_FROM_TRACE` | grouped 5-group bounded workspace inventory (root, apps, packages, apps/vscode/src, apps/vscode/src/sdk) with truthful missing/truncated/refused statuses | pending approval card under displayed task-ALL | `UNAVAILABLE_FROM_TRACE` (not bound to the occurrence) | `list_repository_files` + `inspect_git` REGISTERED in the dogfood profile ALONE (no opt-in var); the 5 groups are 5 separate typed calls; authority = session read authority + active owner + editor trust + per-path disclosure boundary | dispatched 5x, admitted under fixture authority, kernel invoked 5x, terminal = per-group status | **DELIVERED**: root=`complete` (apps, package.json; secret.txt excluded), apps=`complete` [vscode], packages=`not_found` (ABSENT dir), src=`complete` [main.ts, sdk], sdk=`complete` [alpha,beta,gamma] at limit 60; limit 2 -> `truncated` (returned 2, matchedCount>2); `no_matches`/`not_found`/`unsupported_input`/`refused` distinct; cancellation -> `cancelled`, 0 entries | MATCHED (q01-groups, q01-bounded, q01-statuses, q01-cancelled) | ordinary read consent (preserved; registration alone refuses) | NOT_OBSERVED | UNKNOWN | none for the material objective on the authorized registered source seam. SDT-01 glob NOT reused: not merged at entry HEAD |
| Q02 | elapsed `03:22`; occurrence id `UNAVAILABLE_FROM_TRACE` | exact matching config names + explicit package.json presence/absence AND first <=60 manifest lines of an authorized file | pending approval card under displayed task-ALL | `UNAVAILABLE_FROM_TRACE` | `list_repository_files` (namePattern `vitest*`, `package.json`) + the REAL `read_files` tool (start_line/end_line) — TWO independent material facts on TWO different capabilities | dispatched 2 typed routes, admitted under fixture authority, both invoked, terminal = per-call outcome | **DELIVERED**: exact pattern `vitest*` -> `complete` with exactly 3 names [vitest.cloud.config.ts, vitest.config.ts, vitest.helpers.js]; near-misses `my-vitest.config.ts`/`run-vitest.sh` NOT matched (substring filter over-matches 5 -> the exact whole-basename pattern is the repair); `package.json` present=`complete`, absent=`no_matches`, missing dir=`not_found`; bounded read of a 72-line manifest = exactly the first 60 lines (first line verified, `"private": true` NOT present) | MATCHED (q02-vitest-pattern, q02-package, q02-manifest-preview, q02-material-facts) | ordinary read consent; a glob result is a name set (fields name,path,type only), never file content | NOT_OBSERVED | UNKNOWN | none for the material objective. A read of an absent path fails (success=false), distinct from `no_matches` |
| Q03 | elapsed `07:19`; occurrence id `UNAVAILABLE_FROM_TRACE` | a focused TEST result with independently recorded test outcome, exit status and bounded output preview | pending approval card under displayed task-ALL | `UNAVAILABLE_FROM_TRACE` | a test runner is CODE EXECUTION, not an inspection/read capability: no `run_tests`/`run_commands` tool is registered among the inspection tools (asserted). The Q03 request names `src/sdk/sdt01.native-workspace-glob-discovery.witness.test.ts` which does NOT exist at entry HEAD (SDT-01 not merged) | structured inspection route: NOT DISPATCHED (cannot execute). Ordinary authorized execution path (this ACT shell, `bunx vitest`): **invoked**; exact Q03 shape -> `No test files found`, **exit 0**; the ACT-owned inert fixture -> 16/16 passed, **exit 0** | **NOT COMPLETE for Q03's objective**: exit status was captured SEPARATELY from the bounded tail, and exit 0 with "No test files found" proves a tail/exit code alone cannot establish a focused test result | MATCHED (q03-boundary) | execution admission (not read consent) — unchanged, no new shell admission rule | NOT_OBSERVED | UNKNOWN | **OPEN**: the SDT-01 witness file the Q03 command targets is absent at entry HEAD. No new shell admission rule, auto-install, executable discovery-and-launch or generic executor was introduced |
| Q04 | elapsed `07:30`; occurrence id `UNAVAILABLE_FROM_TRACE` | reliable readiness information for `bun node npx` in the relevant authorized execution context | pending approval card under displayed task-ALL (the 07:51 completed command of this shape is a SUPPORTING OBSERVATION, excluded from the denominator) | `UNAVAILABLE_FROM_TRACE` | `deriveToolchainFailureDiagnostic` readiness seam present; **no host readiness producer exists**, so readiness is `UNKNOWN` by construction; discovery != presence != availability != invocation != verified readiness | dispatched 0 in the witness (the diagnostic is pure); readiness never asserted | **BOUNDARY PROVEN, NOT COMPLETE**: reported `REPORTED_COMMAND_NOT_FOUND` with attempt outcome `EXITED` still yields readiness `UNKNOWN`; a PATH string / directory listing / found executable yields `UNKNOWN`; only a host-supplied context-matched evidence value yields `KNOWN_AVAILABLE`. In the ACT shell `which bun node npx` -> bun resolvable only after PATH augmentation, node/npx `not found`, exit 1 — an observation of THIS context, never the operator's readiness | MATCHED (q04-reported-not-found, q05-readiness) | none (the diagnostic carries no authority) | NOT_OBSERVED | UNKNOWN | **OPEN**: no context-matched approved readiness receipt for the operator's dogfood occurrence. Readiness remains `UNKNOWN` — not a failed installation, not established readiness |
| Q05 | elapsed `07:51`; occurrence id `UNAVAILABLE_FROM_TRACE`; **home prefix redacted in the transcription and NOT reconstructed** | establish toolchain availability relevant to Q03 (NOT enumerate the operator home directory) | pending approval card under displayed task-ALL | `UNAVAILABLE_FROM_TRACE` | repository inspection of an external path -> `refused`/`out_of_scope`, 0 entries disclosed; repository read authority is NOT extended to home directories or the Nix store; readiness seam as for Q04 | dispatched 1 typed call (the external path), refused before traversal; 0 invocation of any filesystem discovery | **BOUNDARY PROVEN, NOT COMPLETE**: external path `refused`/`out_of_scope`; listing-without-evidence readiness `UNKNOWN`; with host-supplied context-matched evidence `KNOWN_AVAILABLE` (demonstrating that only such evidence can establish it) | MATCHED (q05-external-scope, q05-readiness) | repository-scope read consent; consent is NOT inferred from ALL, PATH presence, a symlink or a screenshot | NOT_OBSERVED | UNKNOWN | **OPEN**: same readiness prerequisite as Q04 (distinct occurrence, shared readiness family) |

## Authorisation controls observed (F4), from the `q00-*` rows

| control | observed |
| --- | --- |
| dogfood default-ON registration | `registered=true`, `optInRequired=false` (dogfood profile ALONE) |
| stable profile | `registered=false` (ablation) |
| explicit operator disable (`CLINEMM_REPOSITORY_INSPECTION=0`) | `activated=false` — disable WINS in dogfood |
| registry entry | `classification=DOGFOOD_DEFAULT_ON_QUALIFIED`, `dogfoodDefault=true`, `stableDefault=false` |
| out-of-scope target (`/etc`, `../`) | `refused` / `out_of_scope` |
| revoked read authority | `refused`, `authorityApplied=false` |
| absent host binding | `refused`/`unsupported_input`, 0 entries |
| protected path (`.clineignore`) | excluded, never disclosed, `filteredProtectedCount>=1` |

## Honest limits

- Screenshot observations are SCREENSHOT domain only. Request bytes, governing
  decision, owner identity, grant epoch, publication/terminal identities are
  `UNAVAILABLE_FROM_TRACE`. Artifact identity `UNBOUND` (the footer marker
  `4.1.26-ce3aa0cf1` is a version marker, not a digest). Elapsed labels are UI
  observations, not timestamps, waits or publication ids. Distinct committed
  waits: `UNKNOWN` in every row.
- **No prompt/approval reduction is claimed**: no comparable observed baseline and
  successor pair was measured in this ACT.
- The 07:30 rejected/guidance-only `bun x` invocation and the 07:51 completed
  Q04-shaped command are SUPPORTING OBSERVATIONS, excluded from the five-row
  denominator and never counted as a Q03 or Q04 result.
- Q03–Q05 are **not** claimed complete: their material objectives remain OPEN on
  the exact prerequisites named above. D1, if recorded, qualifies the bounded
  source coverage and classification only.
- MODEL_ONLY rows (5) are reported separately by the comparator and are NEVER
  counted as production matches. NATIVE/LIVE and installed-artifact behaviour are
  `NOT_OBSERVED_IN_THIS_ACT`.
