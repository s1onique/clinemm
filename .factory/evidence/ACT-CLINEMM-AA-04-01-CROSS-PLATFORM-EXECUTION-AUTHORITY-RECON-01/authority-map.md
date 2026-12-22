# W0 — Incumbent authority map (ACT-CLINEMM-AA-04-01)

Source inspection at ENTRY_HEAD `3619c8fa73c672a11318924dc6c3cb6624742c6d`
(ENTRY_TREE `8b59c848e4b5b5af7cb7260a8d3d538dfdd2ff0c`, tracked-clean).

The execution authority of the VS Code extension is split into **five distinct
decision layers that are NOT interchangeable**:

1. **User intent toggle** — persisted `AutoApprovalSettings` per-category
   booleans plus the ephemeral `SessionAutoApprovalOverride` (`"none" | "all"`).
2. **Task-mode UI projection** — the override projected onto an effective
   settings object / effective host command mode.
3. **Host authorization** — `CommandHostAuthorization` derived from settings
   (`manual` / `safe-only` / `all`), including the realpath workspace context
   and the `mandatorySeatbelt` authority envelope.
4. **Parser / risk classification** — the trusted `MvdanShHelper`
   (`TrustedParserEvidence`) and the canonical `evaluateCommandPolicy()`
   lattice. Parser success is EVIDENCE, never authority.
5. **Runtime admission** — the coordinator + executor revalidate against the
   current owner/grant at dispatch, and the executor resolves the sandbox
   backend. Admission is where containment is enforced or refused.

## Capability table (part 1 — authorization / admission)

| Capability | Real file / symbol | Producer -> consumer boundary | User grant source | Enforced resource restriction | Supported platform | Evidence class | Observed limitations |
|---|---|---|---|---|---|---|---|
| Session autonomy predicate | `apps/vscode/src/sdk/session-auto-approval.ts::isYoloSessionRequested` | persisted settings + override -> `deriveExplicitCompletionAuthority` | `AutoApprovalSettings.actions.*` (5-key canonical set) or override `"all"` | none (pure predicate) | all hosts | SUPPORTED_AND_EVIDENCED (unit) | Pure; does not read Seatbelt state |
| Explicit completion authority | `session-auto-approval.ts::deriveExplicitCompletionAuthority` | `interactive && YOLO && seatbeltSelected && seatbeltAvailable` -> session factory | settings + `resolveExperimentalSandboxMode()` + `getSandboxBackend()` presence | none (conjunction gate) | darwin only (seatbelt facts) | SUPPORTED_AND_EVIDENCED | CAI-13B: substrate-unavailable -> false |
| Task ALL host authorization | `session-auto-approval.ts::resolveSessionHostAuthorization` | base `CommandHostAuthorization` composed -> canonical lattice | ephemeral `SessionAutoApprovalOverride==="all"` | preserves `explicitDenyRules` (composes over base) | all hosts | SUPPORTED_AND_EVIDENCED | Does not drop host deny rules |
| Model-hint suppression | `session-auto-approval.ts::stripRequiresApproval` | tool input -> policy (only under active override) | active session override | removes `requires_approval` only; command bytes intact | all hosts | SUPPORTED_AND_EVIDENCED | Input-side ONLY; never touches hard deny |
| Host command authorization | `apps/vscode/src/sdk/sdk-tool-policies.ts::getCommandHostAuthorization` | settings + workspaceContext + toolInput -> `CommandHostAuthorization` | `executeSafeCommands` / `executeAllCommands` | realpath workspace confinement; temp external roots; mktemp path authority | all hosts | SUPPORTED_AND_EVIDENCED | R0 path-bearing fails closed without realpath evidence |
| Seatbelt authority envelope | `sdk-tool-policies.ts::applySeatbeltAuthorityEnvelope` | `auth` + sandboxMode -> `mandatorySeatbelt: true` iff `mode==="all" && sandboxMode==="seatbelt-experimental"` | kernel-envelope invariant (NOT a user toggle) | stamps R5 hard-floor suppression | darwin | SUPPORTED_AND_EVIDENCED | Only fires on the exact conjunction |
| Command policy evaluation | `sdk-tool-policies.ts::evaluateCommandToolApproval` / `WithPlan` | toolInput + auth (+parserResult) -> `{approved, decision, mandatorySeatbeltExecution}` | canonical `evaluateCommandPolicy()` in `@cline/core/runtime/command-policy` | hard deny / allow rules / planner / R5 floor | all hosts | SUPPORTED_AND_EVIDENCED | Parser hint is advisory only |

## Capability table (part 2 — scoped tools and containment)

| Capability | Real file / symbol | Producer -> consumer boundary | User grant source | Enforced resource restriction | Supported platform | Evidence class | Observed limitations |
|---|---|---|---|---|---|---|---|
| Scoped read tools | `sdk-tool-policies.ts::isReadTool` (`read_files`,`read_file`,`list_files`,`list_code_definition_names`,`search_codebase`,`search_files`,`code_intelligence`) | tool name -> auto-approval category | `settings.actions.readFiles` | **bounded by the tool implementation, not by policy** | all hosts | SOURCE_PRESENT_UNQUALIFIED (boundary not proven by this recon) | Policy only gates ASK vs auto; resource boundary is the tool's own |
| Scoped edit tools | `sdk-tool-policies.ts::isEditTool` + `apps/vscode/src/sdk/editor-path-authority.ts::classifyEditTarget` | path + workspace root -> inside/outside/unavailable | `settings.actions.editFiles` | realpath containment; `unavailable` fails closed | all hosts | SUPPORTED_AND_EVIDENCED | TOCTOU between classify and execution deliberately unsolved |
| Sandbox mode selector | `apps/vscode/src/sdk/sandbox-policy.ts::resolveExperimentalSandboxMode` | env -> `SandboxMode` | `CLINEMM_EXPERIMENTAL_SANDBOX` (darwin secure-by-default; `off` = break-glass) | — | darwin: default seatbelt; non-darwin: `undefined` (classic) or throws on `seatbelt` | SUPPORTED_AND_EVIDENCED | Garbage value throws (fail-closed) |
| Sandbox backend dispatch | `sdk/packages/core/src/runtime/sandbox/sandbox-backend.ts::getSandboxBackend` | `SandboxMode` + optIn -> `SandboxBackend \| undefined` | explicit `optIn` required for `seatbelt-experimental` | `disabled` -> `no-sandbox` passthrough; `seatbelt-experimental` -> probe-gated | darwin (lazy import) | SUPPORTED_AND_EVIDENCED | `undefined` MUST be treated as fail-closed |
| Seatbelt backend | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts` (`id: seatbelt-experimental`) | `prepare(capability, command)` -> `/usr/bin/sandbox-exec -f <profile>` | capability writable roots + denyReadSubpaths + network + sanitized env | OS-level Seatbelt profile | darwin only | SOURCE_PRESENT_UNQUALIFIED in this session (see limitation) | Nested apply refused from inside agent sandbox (EXIT=71) |
| No-sandbox backend | `sdk/packages/core/src/runtime/sandbox/no-sandbox-backend.ts::noSandboxBackend` (`id: no-sandbox`) | `prepare` -> byte-equivalent passthrough | default `disabled` mode | **none** | all hosts | SUPPORTED_AND_EVIDENCED | This is the classic (uncontained) path |
| Executor admission | `apps/vscode/src/sdk/command-job-manager.ts` (~:2294 `mandatorySeatbeltExecution`, :2308 `sandboxMode`, :2330 backend resolve, :2401 `prepare`, :2863 `buildSandboxUnavailableResult`) | context -> spawn / `spawn_failed` | `mandatorySeatbeltExecution` + resolved backend | Seatbelt prepared invocation; no-backend => `spawn_failed` `sandbox-unavailable` | darwin-contained; others classic | SUPPORTED_AND_EVIDENCED | No hidden fallback: undefined backend never becomes unsandboxed success |
| Workspace write capability | `sandbox-policy.ts::buildExperimentalReconCapability` | workspace roots -> `CommandCapability` | Active trusted workspace roots | `writableRoots=workspace roots`, `readonlyRoots=[]`, `denyReadSubpaths` credential set, `network=deny` default | darwin | SOURCE_PRESENT_UNQUALIFIED | Safe-YOLO network opt-in widens only under explicit knob |
| Linux containment backend | — | — | — | — | **none** | **ABSENT** | No `linux/` dir under `runtime/sandbox`; zero `bubblewrap`/`bwrap` refs in repo |

## Layers that must stay separate (from the source)

- **Task authorization** is a user grant (settings / session override). It does
  NOT imply containment and does NOT substitute for the OS policy.
- **Parser/risk classification** (`evaluateCommandPolicy`) produces a
  `CommandDecision` from a trusted parse. Parser success is evidence; the code
  comment at `sdk-tool-policies.ts:52-54` states the `requires_approval` model
  hint "can escalate but never downgrade host authority".
- **OS containment** is the Seatbelt kernel envelope, applied only after a
  backend is resolved and only reflected into admission via
  `mandatorySeatbeltExecution`. The comment at `sandbox-policy.ts:74-84` states
  `undefined` MUST be treated as fail-closed, **never** as a fallback to
  unsandboxed execution.
- **Runtime admission** (`command-job-manager.ts`) is where revocation/owner
  invalidation is preserved (see W1 composed-lifecycle negative controls).

## Evidence-class summary

- **SUPPORTED_AND_EVIDENCED**: session autonomy, completion authority, host
  authorization + realpath confinement, mandatorySeatbelt envelope, command
  policy evaluation, scoped-edit realpath containment, sandbox mode selector,
  backend dispatch, no-sandbox passthrough, executor admission.
- **SOURCE_PRESENT_UNQUALIFIED**: scoped read-tool resource boundary (policy
  gates ASK vs auto only; the actual FS/resource boundary is the tool's own and
  was not proven here); Seatbelt backend kernel-level effective coverage in this
  session (nested apply refused from inside the agent sandbox, EXIT=71);
  workspace write capability (source present, not re-qualified here).
- **ABSENT**: Linux containment backend (`linux/` dir absent; no
  `bubblewrap`/`bwrap` reference anywhere in the repo).
- **UNAVAILABLE_FROM_TRACE**: original historical VSIX byte correlation
  (inherited from AA-02-C5; only source-relative evidence is available).

## Reusable evidence already qualified (do not duplicate)

- Paired command-policy corpus: `.factory/evidence/ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01/corpus/aa02c5.corpus.json` (27 frozen rows).
- Composed lifecycle negative controls: `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c5.composed-lifecycle.test.ts`.
- Authority-conservation model family: `tools/formal-verification/verification/aa02c2.authority-conservation.dfy`, `aa02c3c1.composed-lifecycle.dfy`, `aa02c3c2.batch-authority.dfy`, `aa02c3c3c1.literal-argument-authority.dfy`, `aa02c3c4.residual-opaque-authority.dfy`, `aa02c3c4c1.diagnostic-lifecycle.dfy`, `aa02c5.baseline-relative-conservation.dfy` (each with a correspondence harness).

