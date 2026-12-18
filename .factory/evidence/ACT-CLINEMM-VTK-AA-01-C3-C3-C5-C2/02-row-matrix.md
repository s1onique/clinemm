# ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2 — executed row matrix

Final execution: `raw/04-c5-witness-final.log` — **47/47 tests PASS, EXIT=0**, at source
commit `0f8e4d04aaa55056f8188002fffb42a65483e163` / tree
`52f32cc4a635e1b9fe21a1e456de9e584636fac3` (one file changed, test-only).

Layer legend:
- **REAL** = production authority factory (`buildSdkControllerResolveHostAuthorization` ->
  `getCommandHostAuthorization`), real policy/plan evaluator
  (`buildSdkControllerEvaluateCommandToolApproval` -> `evaluateCommandToolApprovalWithPlan`),
  real `SdkInteractionCoordinator`, real `AgentRuntime`.
- **CTRL-PROBE** = selective controlled Darwin probe substitution: `process.platform`,
  `fs.realpathSync` for the explicit executable pathname and the getconf root string ONLY,
  and the `/usr/bin/getconf` response. `spawnSync` is recorded; `/usr/bin/which` is refused
  and thrown (no real subprocess is ever launched). No real `/usr/bin/mktemp` invocation.
- **CTRL-BACKEND / CTRL-SUPERVISOR** = `CommandJobManager`'s own DI seams
  (`sandboxBackendResolver` / `spawnFactory`). Not an OS spawn; not native Seatbelt proof.

## W1 — MKT-2 / MKT-3 / MKT-1 supplement (CTRL-PROBE where the Darwin probe is involved)
| Row | Test name (prefix) | Layer | Observed result |
| --- | --- | --- | --- |
| MKT-2a | `MKT-2a: controlled Darwin probe — explicit /usr/bin/mktemp -d under bound ALL` | REAL + CTRL-PROBE | platform darwin; executablePath/realpath=/usr/bin/mktemp; darwinUserTempRoot=raw, canonicalDarwinUserTempRoot=canonical; getconf calls `["DARWIN_USER_TEMP_DIR"]` (1); which calls 0; realpath saw `/usr/bin/mktemp` and raw root; decision allow source `host_mode_all_seatbelt_required`, matched rule `host_safe_mktemp_default_temp`, `mandatorySeatbeltExecution=true`; plan capability `{kind:"filesystem-create-only", roots:[canonical]}` present in admitted prepared context; SDK admissions = 1 |
| MKT-2b-i | non-Darwin platform | REAL + CTRL-PROBE (linux) | ASK `host_mktemp_temp_authority_unbound`; tempAuthorityEvidence undefined; getconf 0; no `/usr/bin/mktemp` realpath; 0 admissions |
| MKT-2b-ii | getconf non-zero status / thrown error | REAL + CTRL-PROBE | ASK `host_mktemp_temp_authority_unbound`; evidence undefined; getconf 1; realpath executable yes, root no; retained plan entry carries NO executionCapability; 0 admissions |
| MKT-2b-iii | wrong executable realpath (gmktemp) | REAL + CTRL-PROBE | identity gate fails; getconf 0; root realpath not called; ASK `host_mktemp_temp_authority_unbound`; 0 admissions |
| MKT-2b-iv | empty / whitespace-only getconf stdout | REAL + CTRL-PROBE | ASK `host_mktemp_temp_authority_unbound`; evidence undefined; 0 admissions |
| MKT-2b-v | root realpath failure at canonicalization | REAL + CTRL-PROBE | catch fallback keeps HOST-SOURCED getconf root; allow `host_safe_mktemp_default_temp`; capability roots=[raw host root]; 1 admission. Preconditions (platform, identity, getconf) held; no model-sourced root |
| MKT-2c-i | default manual base | REAL + CTRL-PROBE | ASK `host_mode_manual`; probe occurred (1 getconf); retained plan has no capability; 0 admissions |
| MKT-2c-ii | persisted safe-only base (`executeSafeCommands: true`) | REAL + CTRL-PROBE | allow `host_mode_safe_only_rule` + `host_safe_mktemp_default_temp`; capability roots=[canonical]; which 0; 1 admission |
| MKT-2c-iii | bare `mktemp -d` + unreviewed `/usr/bin/mktemp -u` with model hint under ALL | REAL + CTRL-PROBE | bare: ASK `host_mktemp_shell_resolution_unbound`, no evidence, no probe, 0 admissions; unreviewed: allow `host_mode_all_seatbelt_required`, NO create-only capability in plan |
| MKT-3 | mixed plan `[/usr/bin/mktemp -d, cat <pkg>]` + separate later occurrence | REAL + CTRL-PROBE | 2 decisions; plan command 0 capability roots=[canonical]; command 1 `host_safe_cat` no capability; 1 getconf; 2 admissions; later occurrence no capability, no temp evidence |
| MKT-1a/b | inherited rows | REAL | no tempAuthorityEvidence for unrelated/bare/non-command/cancel-jobId shapes |
| MKT-1c | controlled probe counts | REAL + CTRL-PROBE | unrelated, bare `mktemp`, `list_files`, `cancel_command {jobId}`: getconf 0, `/usr/bin/mktemp` realpath absent, which 0, no temp evidence |

## W2 — S01–S04 real manager consumption
Path exercised: REAL runtime-issued obligation -> REAL `createVscodeRunCommandsTool`
(`vscodeTerminalExecutionMode: "backgroundExec"`) -> REAL `CommandJobManager.start` ->
CTRL-BACKEND `prepare` -> CTRL-SUPERVISOR `spawnFactory`. Only
`@/core/storage/StateManager` and `@services/telemetry` are stubbed as non-authority import
surfaces.

| Row | Test name (prefix) | Observed counts/outcomes |
| --- | --- | --- |
| S01 | `S01: eligible ordinary operation under bound ALL` | decision allow `host_mode_all_seatbelt_required`, `mandatorySeatbeltExecution: true`; SDK admissions 1 (toolCallId `tc_s01_ordinary`); manager.start 1 with context `mandatorySeatbeltExecution === true` and toolCallId preserved; backend.prepare 1; supervisor 1 observing prepared `/usr/bin/sandbox-exec`, sealed profile args, prepared env `{PATH,LANG,TERM}`, `envSemantics: "complete"`, `cwd: workspaceRoot` — not the original shell invocation |
| S01b | reviewed mktemp on the same route | oracle: decision allow `host_mode_all_seatbelt_required` / `host_safe_mktemp_default_temp`; manager context `perCommandExecutionCapability = {kind:"filesystem-create-only", roots:[canonical]}`; backend.prepare `createOnlyRoots=[canonical]`; supervisor 1; admissions 1 |
| S02 | mandatory decision then `CLINEMM_EXPERIMENTAL_SANDBOX=off` at consumption boundary | decision allow mandatory=true; admissions 1; manager.start 1; prepare 0; supervisor 0; tool result carries `seatbelt-required-but-unavailable`; no host-shell fallback |
| S03a | selected mode, resolver returns undefined | decision mandatory=true; admissions 1; prepare 0; supervisor 0; result carries `no backend resolved` |
| S03b | backend.prepare throws `SandboxError` | decision mandatory=true; admissions 1; prepare 1; supervisor 0; result carries `sandbox-prepare-failed`; positive control (backend ok): 1 admission / 1 prepare / 1 supervisor |
| S04a | hard DENY under ALL with model hint (malformed `cancel_command`, stub cancel tool) | deny; admissions 0; manager.start 0; prepare 0; supervisor 0; cancel executor calls 0 |
| S04b | forged authority fields via model input | strict tool schema rejects input BEFORE approval: decisions 0, admissions 0, start 0, supervisor 0; schema-valid plain command under ALL: host-issued obligation true, `perCommandExecutionCapability` undefined, prepare `createOnlyRoots` undefined, supervisor 1 |
| S04c | genuine manual ASK | pending card; NO: admissions 0, start 0, supervisor 0; YES: admissions 1, start 1, obligation falsy, capability undefined, prepare 1 without `createOnlyRoots`, supervisor 1 |
| S04d | mixed plan `[/usr/bin/mktemp -d, /bin/echo c5c2-neighbor]` through real tool/manager | admissions 1; start 2; prepare 2; supervisor 2; `createOnlyRoots=[canonical]` ONLY on the mktemp prepare; neighbor prepare has none; filtered per-command capability list = one `{filesystem-create-only, roots:[canonical]}` |

## W3 — X14 and T witness corrections (retained X04/X14/T rows preserved)
| Row | Test | Outcome |
| --- | --- | --- |
| X04-1..4 | inherited | green (planner-failure sanctioned seam for X04-1) |
| X14-1, 1b, 2, 2b, 3a | inherited | green |
| X14-2c | corrected to literal `/./` alias | alias input distinct from canonical; operand mapping = alias; same admitted realpath; allow `host_safe_cat`; 1 admission |
| X14-3b, 3c | inherited | green (V1 fallback under controlled throw/malformed; conservative) |
| X14-3be | NEW: helper throw/malformed + outside-workspace operand | ASK `host_workspace_realpath_authority`; 0 admissions (fallback not an escalation) |
| X14-3d | NEW: positive authenticated parser output transport (`joinRunCommandsForParse` digest + structure, `STRUCTURED_PROTO_VERSION`) through the real selected callback | allow `host_mode_all_seatbelt_required` + `host_safe_git_diff`; plan profile `host_safe_git_diff_profile`; hardened transformed input (`--no-pager`, `--no-ext-diff`) admitted once; no capability |
| X14-4a/b/c | trusted-boundary adversarial controls (relabelled) | rejected -> ASK `host_workspace_realpath_authority` |
| X14-4d | NEW: reachable model-supplied competing host facts | host facts win (roots=[workspaceRoot], operand=pkgPath); temp evidence undefined; allow once; outside operand + forged facts still ASK, 0 admissions |
| X14-5a | builder-layer getter timing (limited-scope note added) | cwd=insideDir observed; no new epoch/freeze claim; R11 c3-c3-c3 revocation suite preserved (12/12 green in `raw/05`) |
| T01, T01b, T02, T03 | inherited | green |
| T04 | NEW strengthened: backing-file reader count + controlled change/expiry during path-evidence await | read count 1 for the occurrence with gate observing read=1 before await; pre-await snapshot drove evidence AND authorization (allow); fresh next occurrence read count 2, empty roots -> ASK, 0 admissions |
