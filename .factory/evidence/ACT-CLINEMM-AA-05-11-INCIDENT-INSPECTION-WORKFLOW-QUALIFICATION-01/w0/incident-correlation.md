# W0 incident correlation (ACT-CLINEMM-AA-05-11)

EVIDENCE CLASS: transcript-recovered request bytes + screenshot (PRELIMINARY_LIVE_UI). Per-occurrence decision/reason is NOT recorded in the transcript (UNOBSERVABLE) and is only a RECOMPUTED-CLASS.

## incident session
- session id: 1797956873145_4bo5f
- path: /Volumes/UserData/Users/chistyakov/.vscodium-clinemm/cline-data/sessions/1797956873145_4bo5f/
- started_at: 2026-12-22T16:27:53.724Z (local 19:27:53, UTC+3); screenshot clocks 19.28.01-19.28.58 fall inside this session window
- cwd / workspace_root: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm (the sibling canonical checkout)
- prompt header: ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01 (Status: READY FOR EXECUTION — live regression observe)
- origin.version: 4.1.26-6d98a3d09
- model deepseek-v4.1-flash; provider openai-compatible; enable_spawn=false; enable_teams=false
- transcript: 143 messages; tool_use blocks = run_commands / task_work_ledger / read_files / search_codebase

## correlation result
- Request bytes RECOVERABLE (run_commands inputs). K01-K07 map to concrete tool_use messages:
  - K01 msg 7   ts 1797956876214 (+2490 ms)
  - K02 msg 9   ts 1797956884770 (+11046 ms)
  - K03 msg 11  ts 1797956893602 (+19878 ms)
  - K04 msg 13  ts 1797956899450 (+25726 ms)
  - K05 msg 15  ts 1797956906514 (+32790 ms)
  - K06 msg 17  ts 1797956913096 (+39372 ms)
  - K07 msg 39  ts 1797956934038 (+60314 ms); msg 41 ts 1797956940877 (+67161 ms); msg 75 ts 1797957040558 (+216834 ms)
- Per-occurrence DECISION / decision-source / reason / approval-publication / phase-commit: UNOBSERVABLE in the transcript (it carries only tool_use + tool_result blocks). Baseline decisions below are RECOMPUTED-CLASS via the incumbent no-spawn evaluator.
- No recorded command text was executed by this ACT. No ~/Downloads enumeration, archive extraction or private capture access was rerun.

## baseline decisions (RECOMPUTED-CLASS; see baseline-decisions.json)
- evaluator: public no-spawn `evaluateCommandRisk` (V1-only, parserResult stripped) with host `mode: safe-only` + `DEFAULT_COMMAND_HOST_ALLOW_RULES`.
- recovered command occurrences N = 25 across K01-K07. Result: 24 ASK / 1 ALLOW.
- the single ALLOW: K05 `git log --oneline -15` (host_mode_safe_only_rule; auto-approve-eligible).
- All other 24 are `host_mode_safe_only_fallthrough` ASK: external paths (~/Downloads, /tmp), compound pipelines/composition (`&&`, `|`, `;`), archive extraction, or git metadata commands not in the safe allowlist. This is conservative policy, not a parser defect.
