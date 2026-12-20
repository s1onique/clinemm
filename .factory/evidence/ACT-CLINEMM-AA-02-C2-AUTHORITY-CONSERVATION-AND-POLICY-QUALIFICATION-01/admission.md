# ACT-CLINEMM-AA-02-C2 — W0 admission, custody, seam map

## Repository custody (discovered, not assumed)
- repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- remote: `origin git@github.com:s1onique/clinemm.git`
- branch: `main`
- ENTRY_HEAD: `ad8e499f963d9bb168ff48fe45bd13c96d297ab6`
- ENTRY_TREE: `1b056505079e82fb0119a079b235b13d3947cfd5`
- tracked/staged state at entry: clean (`git status --short` empty), no merge/rebase/cherry-pick in progress
- protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`
- worktrees: main checkout + two prunable detached temporaries (unrelated, untouched)

## Parent AA-02-C1 custody
- parent evidence root: `.factory/evidence/ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01/`
  - `shasum -a 256 -c SHA256SUMS` → all 9 entries OK (admission, raw/01..03, terminal-report,
    w0-contract, w1-witness, w2-disposition, w3-dafny). Preserved byte-for-byte by this ACT.
- reported parent final-identity hints reconciled against real git objects:
  - `2c89b5d387ca7b764f08096b242bb53386f56518` is a commit object in this repository; it is
    NOT the current C1 tip on `main` (that is `ad8e499f9`, the C1 commit whose tree is
    `1b0565050`). The hint is treated as custody information only; the current checkout's C1
    commit and its evidence root are the operative parent.
  - `553102b46df37c0454b3bc0af00ebd6bf9e0928b` is a tree object in this repository.
- No intervening correction between C1 and ENTRY_HEAD touched the command-policy seam
  (HEAD == the C1 commit for the policy files).

## Real production seam (verified on current subject)
`evaluateCommandToolApprovalWithPlan` (apps/vscode/src/sdk/sdk-tool-policies.ts)
  -> `evaluateCommandPolicy` (sdk/packages/core/src/runtime/command-policy/command-policy.ts)
      -> `normalizeForPolicy` (canonical `normalizeRunCommandsInput`)
      -> `resolvePerCommand` -> `evaluateOne`  (per-command host base resolution)
         precedence: 1 explicit deny -> DENY; 2 explicit allow rules (R0) -> realpath gate;
                     3 mode "all" -> ALLOW; 4 "safe-only"; 5 "manual" -> ASK
  -> `evaluateCommandRiskWithParser` (V2/R5 downgrade-only / promotion-only)
  -> `buildCommandExecutionPlan`

## Authority ownership / trust boundary
- Delegated grant: `SessionAutoApprovalStore` override `"all"` -> `resolveSessionHostAuthorization`
  composes `{ mode:"all", explicitAllowRules: base ?? DEFAULT_COMMAND_HOST_ALLOW_RULES, ... }`.
- Resource authority: host-produced `pathAuthorityEvidence` (`buildPathAuthorityEvidence`, real
  fs/realpath; trusted host input, never model-supplied).
- Representation metadata: `isOpaqueShellRendered` (command-safe-rules.ts) — shell composition
  tokens (`;`,`&&`,`||`,`|`,`$(`,backtick,`bash -c`,redirects,...) make `findSafeRuleMatch`
  return `undefined`.
- Policy composition / admission: `evaluateCommandPolicy` + `evaluateCommandToolApproval*`.
- OS containment (Seatbelt): a SEPARATE executor defense; NOT inferred from policy decisions.

## Frozen governed decision domain
- resource class: passive read (`cat`) of a file OUTSIDE configured workspace roots.
- representation A (determinate): array `{commands:["cat OUT","echo ---","cat OUT"]}`.
- representation B (opaque): single-string compound `{command:"cat OUT; echo ---; cat OUT"}`.
- policy state: task ALL composed over DEFAULT; workspace root W; operand outside W.
- expected conservative outcome (parent AA-02 invariant): **ASK**.

## The established C1 inconsistency (cause)
`evaluateOne` step-2 R0 realpath gate only fires when `findSafeRuleMatch` matches. An opaque
command never matches (isOpaqueShellRendered short-circuit), so it skips the gate and falls to
step-3 `mode:"all" -> ALLOW (host_mode_all)`. Array form: element `cat OUT` matches `host_safe_cat`
-> realpath gate -> outside -> ASK. Differential: same authority, same resource, only
representation differs; the opaque form was MORE permissive. Frozen policy (option C) closes this.

## Observability gaps
- No OS executor invoked; no OS containment qualification; no LIVE qualification.
- Bounded to the policy/admission decision seam. Arbitrary shell semantic equivalence / parser
  rewrite / arbitrary command analysis are OUT OF SCOPE.
