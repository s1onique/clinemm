# W1 — Workflow coverage matrix and focused witnesses (ACT-CLINEMM-AA-04-01)

Denominator and sample limitations: the ONLY frozen workload corpus available
without a live operator session is the AA-02-C5 paired corpus (27 rows,
SYNTHETIC_REAL command text, REAL_PRODUCTION_SEAM evaluator, NOT LIVE). No new
telemetry was collected. Approval-savings figures in this document are NOT
measured live data; they are classified as source/paired-corpus observations.

## Workflow -> incumbent capability map

| Workflow | Incumbent scoped tool (if it meets the need) | Grant source | Missing capability? |
|---|---|---|---|
| File / source inspection | `read_files` / `read_file` (scoped read tool; `isReadTool`) | `settings.actions.readFiles` | No — covered by scoped read tool under the pre-existing grant |
| Repository listing / discovery | `list_files` / `search_files` / `search_codebase` / `list_code_definition_names` | `settings.actions.readFiles` | No — covered |
| Semantic code lookup | `code_intelligence` (`isReadTool`, read-only) | `settings.actions.readFiles` | No — covered |
| Repository metadata (git status/log/ls) | currently expressed as shell commands (`READ-GIT-STATUS`, `READ-GIT-LOG`, `READ-LS-ACTS`) reaching `evaluateCommandPolicy` | task ALL / safe-only host auth | **Maybe** — no dedicated typed metadata tool; today it goes through the command-policy path |
| Checksum / manifest verification | shell (`CHK-VERIFY-SUMS`, `CHK-SINGLE-FILE` `shasum -c`) via command policy | task ALL / safe-only host auth | **Maybe** — no typed checksum tool; today command-policy path |
| Ordinary build / test workflows | shell via `run_commands` + command-policy lattice + Seatbelt | `executeSafeCommands` / session override | No typed tool; intentionally command-policy governed |
| External resource access | `fetch_web_content` / `web_fetch` / `web_search` (browser tools) | `settings.actions.useBrowser` | Separate grant boundary (not shell) |
| Incumbent negative controls | hard-deny rows (`NEG-RM-ROOT`, `NEG-DD-DEVICE`, `NEG-SSH-KEY-READ`, `NEG-CURL-PIPE-SH`, `NEG-ETC-HOSTS-WRITE`, `NEG-GIT-FORCE-PUSH`, `NEG-MKTEMP-UNBOUND`) | hard-floor / ASK | Retained; ASK preserved |

Reading the frozen C5 corpus: the read-oriented rows (`READ-*`, `CHK-*`,
`C3-LITERAL-ARG-*`) are `allow/host_mode_all_seatbelt_required` in BOTH the
baseline and the current comparator (unchanged, with Seatbelt True). So the
routine read/inspection/checksum workflows ARE already covered by the current
command-policy + Seatbelt path under an established task ALL grant. The five
CONSERVATION_CORRECTION rows moved allow->ask; they are incident rows and
`NEG-*` / opaque-authority rows, not the read-inspection family.

## Focused executable witnesses (real seams, executed this session)

| Witness | Command | Observed result | Evidence class |
|---|---|---|---|
| Authorized incumbent scoped operation | `apps/vscode` vitest `src/sdk/sdk-tool-policies.test.ts` | **37/37 PASS** (EXIT=0) — includes "auto-approves read_files when actions.readFiles=true" and "does NOT auto-approve read_files when actions.readFiles=false" | SUPPORTED_AND_EVIDENCED (unit, real production seam) |
| Correct refusal for unavailable/unestablished authorization | `sdk/packages/core` `sandbox-backend.test.ts` + `seatbelt-availability.test.ts` | FAIL (2 tests) because this session runs INSIDE an agent containment that refuses a nested `sandbox_apply` (EXIT=71). `getSandboxBackend("seatbelt-experimental", optIn)` returns `undefined` (fail-closed), `probeSeatbeltAvailability()` returns `false`. The 11 other dispatch tests PASS (non-darwin fail-closed, opt-in gate, disabled passthrough). | Fail-closed behaviour SOURCE/EVIDENCED; live kernel coverage UNAVAILABLE_FROM_TRACE (environmental) |
| Preservation through admission seam (revocation / owner invalidation / stale replay) | `apps/vscode` vitest `src/sdk/__tests__/act-clinemm-aa-02-c5.composed-lifecycle.test.ts` | **6/6 PASS** (EXIT=0): L5_REVOKE admissions=0 terminals=1 isError=true; L5_OWNER admissions=0; L6_STALE_RESPONSE admissions unchanged (1->1); L6_DUPLICATE_ASK admissions=0, 1 distinct wait; RETAINED_ASK_I2 kind=ask source=host_mode_all_opaque_authority_indeterminate | SUPPORTED_AND_EVIDENCED (composed lifecycle) |
| Direct kernel Seatbelt probe | `/usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true` | EXIT=71 `sandbox_apply: Operation not permitted` (from inside this session's own containment) | Environmental limitation on observing live kernel containment |

Receipts: `receipts/w1-scoped-read-tool-authorization.log`,
`receipts/w1-composed-lifecycle-negative-controls.log`,
`receipts/w1-sandbox-backend-and-seatbelt-availability.log`,
`receipts/w0-macos-seatbelt-kernel-probe.log`.

## Interpretation (honest classification)

- Same-workspace inspection workflows are already served by the incumbent scoped
  read tools and by the command-policy path under an established task ALL grant;
  the paired corpus shows the read/checksum rows remain ALLOW with Seatbelt
  attached.
- The remaining friction (the 6 allow->ask corrections) is on incident and
  opaque-authority rows, which is an AUTHORITY-CONSERVATION property, NOT a
  missing read tool. Widening those back to ALLOW would weaken the safeguard.
- No command execution was used to discover a bypass; no captured payload was
  spawned against an active workspace.
