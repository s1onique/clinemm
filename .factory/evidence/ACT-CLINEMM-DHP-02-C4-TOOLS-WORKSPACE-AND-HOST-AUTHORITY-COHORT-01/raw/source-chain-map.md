# ACT-CLINEMM-DHP-02-C4 — shared source-chain map (cohort D)

Pins (frozen; no advance):

| Side | Commit | Tree |
|---|---|---|
| DSH | 9e7a0955611d0ce6ad198b8b750cbb90ee1d120b | 50ec9a28326696d59225d524c65c8470f795f14d |
| ClineMM | f53b976a1c92ebdb8b5c46627863230267dfefa2 | 106c808d43845e331a75b7d0e705dd6e63db909b |

Product-contract scope only. No bypass design, no attack procedure, no payload, no
credential, no target-specific weakness is recorded here. DSH default source scope is
the component-level shipped headless composition (dsh-base + dsh-headless); rows that
need another shipped bundle record that bundle's profile explicitly (web-app for
workspace-changes, sdk-app for tool-ask-user) and rows whose plugins are mounted only by
an optional/experimental bundle record profile null with a limitation.

## Chain D1 — read / search (4 IDs)

DSH: packages/fs/tool-fs (package.json REGISTRATION; src/index.ts register read,
  read_image, write, edit, apply_patch; src/read.ts bounded window READ_LIMIT 2000,
  per-line cap, byte cap, 10 MiB streaming threshold; src/read-render.ts; src/read-target.ts
  regular-file guard emitting fs/observed)
  packages/fs/tool-fs-search (src/glob.ts ripgrep argv, VCS excludes, mtime order,
  GLOB_MAX_RESULTS 100, spill on overflow; src/grep.ts JSON record parsing, GREP_MAX_MATCHES
  250, line preview cap; src/search-core.ts shared retention/spill)

ClineMM: sdk/packages/core/src/extensions/tools/constants.ts (DefaultToolNames:
  read_files, search_codebase, run_commands, fetch_web_content, apply_patch, editor,
  skills, ask_question, submit_and_exit) -> definitions.ts -> executors/file-read.ts
  (batch paths/ranges, MAX_READ_LINES/MAX_READ_OUTPUT_CHARS, volatile tool-result cache
  with cline:// recovery address) / executors/search.ts (ripgrep --json, 10 MiB stdout
  cap, MAX_SEARCH_OUTPUT_CHARS). No glob tool in the catalogue.

## Chain D2 — edit / write / patch (3 IDs)

DSH: tool-fs src/edit.ts (literal old_string/new_string, unique match, replace_all,
  sandbox escalation fields advertised only under a confining backend) / src/write.ts
  (whole-file create-or-overwrite, no stat, Created/Updated envelope) / src/apply-patch.ts
  (preflight then ordered apply, no rollback) / src/sandbox.ts (FsSandboxController:
  per-call policy resolution and denial mapping). Unmounted siblings at the pin:
  tool-str-replace-editor, fs-patch.

ClineMM: tools/definitions.ts editor (old_text/new_text replace, create when old_text
  omitted, insert_line) and apply_patch (canonical patch grammar) -> executors/editor.ts,
  executors/apply-patch.ts, executors/apply-patch-parser.ts, executors/edit-target-resolution.ts,
  executors/edit-observation.ts, executors/edit-write-verification.ts, schemas.ts.
  No dedicated whole-file write tool.

## Chain D3 — shell / web / interaction (4 IDs)

DSH: packages/shell/tool-bash (sandbox escalation args, job registry, background.ts) over
  packages/shell/bash-local (bash -c via subprocess seam, ENV_OVERRIDES, SIGTERM->SIGKILL
  grace); packages/web/tool-web (web_search + web_fetch, HTML->markdown, readiness gate)
  over packages/web/web-fetch-http (policy.ts: http/https only, no embedded credentials,
  2048 URL cap) and packages/web/web-search-deepseek (provider readiness without credential);
  packages/browser-use/browser-use (present, mountedBy empty);
  packages/interaction/tool-ask-user (mounted by dsh-sdk-app only) + user-questions
  (mounted by base and cua-mcp; question projection, deadline, timed wait).

ClineMM: tools/executors/bash.ts + runtime/command-policy/command-policy.ts +
  apps/vscode/src/sdk/sandbox-policy.ts (declared darwin seatbelt default with explicit
  CLINEMM_EXPERIMENTAL_SANDBOX=off opt-out); tools/executors/web-fetch.ts +
  apps/vscode/src/services/browser/UrlContentFetcher.ts; browser service surface
  (BrowserSession, BrowserDiscovery, proto/cline/browser.proto); ask_question definition +
  schemas.ts. Web search: only sdk/examples/plugins/web-search.ts (unshipped example).

## Chain D4 — programmatic tool calling and semantic navigation (2 IDs)

DSH: packages/core/tool-registry-ptc + packages/ptc-runtime/ptc-runtime(-node) mounted by
  base; packages/lsp/tool-lsp over ctx.lsp with providers lsp-stdio (mountedBy empty).

ClineMM: no ptc/code-mode implementation located at the pin;
  apps/vscode/src/sdk/code-intelligence-tool.ts (read-only code_intelligence over the
  editor's existing language providers, fixed command union, 5 s deadline, 50 locations)
  + hosts/vscode/code-intelligence-editor-host.ts + code-intelligence-session-authority.ts.

## Chain D5 — workspace worktree / snapshot / diff (3 IDs)

DSH: packages/experimental/tool-worktree + packages/experimental/worktree (mounted by the
  experimental forge bundle; enter/exit moves the Session working directory, sandbox git
  policy, created/entered projection records, reclamation);
  packages/deliverables/workspace-changes (mounted only by dsh-web-app; per-turn Git
  snapshot + file-tool captures, turn number only in the Session log, comparisons expire
  with the Session) alongside packages/session/session-checkpoint-policy (mounted by base:
  semantic durability checkpoints for model requests, tool dispatch and agent steps).

ClineMM: apps/vscode/src/utils/git-worktree.ts + worktree-include.ts + controller/worktree/*
  (create/list/delete/merge/switch/checkout branch/defaults/include status RPCs);
  sdk/packages/core/src/hooks/checkpoint-hooks.ts + session/checkpoint-restore.ts +
  session/checkpoint-diff.ts + controller/checkpoints/checkpointRestore.ts +
  sdk/sdk-checkpoints.ts; sdk-diff-edit-coordinator.ts + hosts/vscode/VscodeDiffContentProvider.ts
  (hostbridge/diff/openDiff.ts throws unsupported in this host).

## Chain D6 — host authority: permissions, directory, approval, sandbox, remote host (5 IDs)

DSH: packages/interaction/permission-presets (base) + user-approval (base; session policy
  before answerers, allowed-once is the only grant, fail-closed, late answer discarded) +
  experimental/exec-host-policy (mounted only by client-ui-exec-host);
  packages/sandbox/sandbox-policy + packages/sandbox/sandbox-local (base, sdk-minimal,
  cua-mcp) + session/working-directory + fs/fs-sandbox + util/bwrap (mountedBy empty);
  experimental/exec-host, exec-host-ssh-config (client-ui-exec-host) and exec-host-ssh,
  ssh, subprocess-ssh, fs-ssh, sandbox-ssh (mountedBy empty).

ClineMM: apps/vscode/src/sdk/sdk-tool-policies.ts + runtime/command-policy/command-policy.ts
  + shared/AutoApprovalSettings.ts + sdk/session-auto-approval.ts (declared ephemeral
  projection over the canonical authority, not a new authority) + editor-auto-approval-policy.ts;
  sdk/editor-path-authority.ts + sdk/workspace-root.ts; sdk/approval-request-identity.ts
  (occurrence-bound identity: sessionId + epoch + monotonic messageTs + toolCallId;
  cleared on settlement/teardown); sdk/command-job-manager.ts + sdk/sandbox-policy.ts +
  core/runtime/sandbox/sandbox-backend.ts.

## Facts that stay authoritative vs model-visible (summary)

- DSH: mutation guard and sandbox policy are services; approval grants are allowed-once and
  fail closed; workspace-changes compares per turn and expires with the Session, while
  session-checkpoint-policy is a durability checkpoint for the session log, not a
  filesystem snapshot.
- ClineMM: the host mints an occurrence-bound approval identity and validates it against the
  live pending owner before any settlement; the session auto-approval projection is not an
  approval authority; the declared darwin seatbelt default is configuration, not observed
  enforcement.
- Three cohort-D rows carry comparison UNQUALIFIED because the DSH-side slot is
  declared-only at the shipped compositions (browser-use, tool-lsp, SSH exec-host
  providers): a settled scope finding, not an unresolved evidence question.
