# ACT-CLINEMM-AA-02-C1 — W0 contract discovery and seam map

## Real production seam (unchanged; verified on current subject)
`evaluateCommandToolApprovalWithPlan` (apps/vscode/src/sdk/sdk-tool-policies.ts)
 -> `evaluateCommandPolicy` (@cline/core `runtime/command-policy/command-policy.ts`)
    -> `normalizeForPolicy` (canonical `normalizeRunCommandsInput`)
    -> `resolvePerCommand` -> `evaluateOne`
       precedence:
         1. explicit deny rules            -> DENY  (host_hard_deny)
         2. explicit allow rules (R0 safe) -> realpath gate (R0 path-bearing) -> ALLOW or ASK
         3. mode "all"                     -> ALLOW (host_mode_all / host_mode_all_seatbelt_required)
         4. mode "safe-only"               -> ALLOW on rule match else ASK
         5. mode "manual"                  -> ASK
 -> `evaluateCommandRiskWithParser` (V2/R5, downgrade-only / promotion-only)
 -> `buildCommandExecutionPlan`

## Authority ownership
- User/operator grant: `SessionAutoApprovalStore` override `"all"` -> `resolveSessionHostAuthorization`
  composes `{ mode: "all", explicitAllowRules: base ?? DEFAULT_COMMAND_HOST_ALLOW_RULES, ... }`.
- Resource authority: host-produced `pathAuthorityEvidence` (`buildPathAuthorityEvidence`, real fs/realpath).
- Semantic request identity: host `normalizeRunCommandsInput` (array elements = separate commands;
  a single `{command:"..."}` string = ONE command; opaque shell operators are not decomposed).
- Policy composition / admission: `evaluateCommandPolicy` + `evaluateCommandToolApproval*`.
- OS containment: Seatbelt executor layer — SEPARATE defense, NOT inferred from policy decisions.

## Bounded governing resource class (frozen)
- resource class: passive read (`cat`) of a file OUTSIDE configured workspace roots.
- representation A (REFERENCE / conservative): array form `{commands:["cat OUT_A","echo ---","cat OUT_B"]}`.
- representation B (OPAQUE): single-string compound `{command:"cat OUT_A; echo ---; cat OUT_B"}`.
- policy state: task ALL override composed over DEFAULT; workspace root W; operand outside W.
- expected conservative outcome (per accepted parent AA-02 invariant "task ALL does NOT override the
  workspace resource boundary"): **ASK** (`host_workspace_realpath_authority`).

## Causal mechanism (which layer differs)
- `isOpaqueShellRendered` (command-safe-rules.ts) treats `;`, `&&`, `||`, `|`, `$(`, backtick, redirects, etc.
  as opaque; `findSafeRuleMatch` returns `undefined` on any opaque rendering.
- Array form: `cat OUT` element is non-opaque -> matches `host_safe_cat` (R0) -> `evaluateOne` step 2
  runs the realpath gate -> operand outside W -> ASK; aggregate lattice = ASK.
- Compound form: opaque -> no rule match -> step 2 skipped -> step 3 `mode:"all"` -> ALLOW `host_mode_all`.
- Layer of inconsistency: **policy precedence** (step 2 gate is scoped to R0-rule-matched shapes; opaque
  commands fall through to step 3 mode-all). Not a translation or admission bug.

## Explicit sharing of the same behaviour elsewhere (context, not a legitimate distinction)
- The 2026-12 `seatbelt-all-workspace-realpath-authority-correction02` witness suite pins the same behaviour
  as current: in-workspace compound `wc -l IN && cat IN` -> ALLOW; single-string `cat OUT` -> ASK;
  the opaque-compound-step-3 fall-through is documented as "encoding dependence" (OUT-OF-SCOPE then, NOT
  a declared legitimate authority distinction).
- `command-safe-rules.ts` header: "Shell composition operators ... never match a rule. They degrade to ASK
  unless an explicit user rule overrides them." (i.e. opaque is intended to be conservative, not more permissive.)

## Observability gaps / exclusions
- No OS executor invoked; no OS containment qualification; no LIVE qualification.
- The AA-02 differential is established for the parent fixture; no live incident cause is claimed here.
- Arbitrary shell semantic equivalence, parser rewrite, and arbitrary command analysis are OUT OF SCOPE.
