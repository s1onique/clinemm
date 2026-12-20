# ACT-CLINEMM-AA-02-C2-C1 — W0 admission, custody, seam map

## Repository custody (discovered, not assumed)
- repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- remote: `origin git@github.com:s1onique/clinemm.git`; branch: `main`
- ENTRY_HEAD: `85efe8a31fd44a464f4ae92c4469acf8b8b64237` (AA-02-C2 commit)
- ENTRY_TREE: `bb11136d0a6c6de50d93a2fa15b0713ffa53bc3f`
- tracked/staged state at entry: clean (`git status --short` empty); no merge/rebase in progress
- protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`
- worktrees: main checkout + two prunable detached temporaries (unrelated, untouched)
- toolchain: Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), bun 1.4.x (`~/.bun/bin/bun`)

## Parent AA-02-C2 custody
- parent evidence root:
  `.factory/evidence/ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01/`
- `shasum -a 256 -c SHA256SUMS` -> all 10 entries OK; parent bytes preserved untouched.
- reported parent subject `dc626e4736fb47b7d2fbbb3de642f7429d62991d / b57bde5664ce30a58424960d7a78657ca7881ee1` is
  the review-cited subject; the operative parent commit in this checkout is the C2 commit
  `85efe8a31` (tree `bb11136d0`) whose parent is the C1 commit `ad8e499f9`. Ancestry reconciled against
  the actual checkout, not against a speculative SHA.
- the accepted C2 production runtime delta is NOT reopened (PRODUCTION_RUNTIME_DELTA=NONE here).

## Review findings verified at ENTRY_HEAD (both still hold)
1. `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2.authority-conservation.test.ts`
   defines a hand-written TS `modelDecide` but the reviewed file has NO call comparing its
   value with the observed production decision. The cases are direct `expect(...)` regression
   assertions; the advertised "model-to-production correspondence" was not executed.
2. `F6_TaskBinding` in `aa02c2.authority-conservation.dfy` asserted `!taskValid => Deny`,
   while the C2 production witness used a fresh store (override `"none"`) in an otherwise
   valid context and observed ASK. Absence of a delegation and invalid task/authority
   identity are distinct states; the C2 witness did not establish the invalid-identity state.

## Real production seam at the authority boundary (verified on current subject)
- Command-policy decision seam: `evaluateOne` (sdk/packages/core/src/runtime/command-policy/
  command-policy.ts), reached through `evaluateCommandPolicy` <-
  `evaluateCommandToolApprovalWithPlan` (apps/vscode/src/sdk/sdk-tool-policies.ts).
- Task/delegation identity boundary: `SessionAutoApprovalStore` (apps/vscode/src/sdk/
  session-auto-approval.ts): `getOverride(sessionId)` is PURE and returns `"none"` when the
  bound session id is missing / differs from the live active task id; `resolveSessionHostAuthorization`
  composes `{ mode: "all", ...base }` ONLY when the override answers `"all"`. Revocation is
  `clearActiveOverride()` (task-clear/cancel choke-point); a stale bound authority after a task
  identity change yields `getOverride(newId) === "none"`.
- Production composition order (SdkController `buildSdkControllerResolveHostAuthorization`):
  `buildPathAuthorityEvidence` -> `getCommandHostAuthorization` -> `resolveSessionHostAuthorization`
  -> `stripRequiresApproval` -> `applySeatbeltAuthorityEnvelope` -> policy evaluation.
- The production boundary represents invalid/stale/mismatched identity as REMOVAL OF THE
  DELEGATION (override "none"), not as a hard policy DENY. The formal model is therefore bounded
  to NON-USE of the invalid authority, not to a fictional identical terminal enum result.

## Reused incumbent infrastructure (no new engineering infrastructure)
- Dafny executable-oracle route already used in this repository:
  `dafny translate js --include-runtime <harness>.dfy` + `bun <out>.js`
  (cfp04/cfp05/vtk_rid incumbents). Reused verbatim.
- Formal producer reuse: `aa02c2.formal-verify.ts` (verify + audit + no-bypass scan + roster).
- Production seam fixtures: the C2 correspondence suite's inert temp-path fixture pattern.

## Frozen repair contracts (W1/W2)
- W1: every claimed model-to-production comparison carries (a) governing facts established
  through the real authority seam on an inert fixture, (b) model outcome produced by an
  EXECUTABLE artefact compiled from the verified Dafny contract, (c) observed production
  decision, compared for equality; plus a deliberate-disagreement comparator control.
- W2: F6 separates task-identity validity from delegation applicability and proves the
  precise contract mapped to production (invalid identity => delegation NOT applied, base
  policy applies, no automatic admission), with valid-task, absent-delegation and
  invalid/stale/mismatched/missing/revoked witnesses through the real store boundary.

## Observability limits
- No OS executor invoked; no OS containment qualification; no LIVE qualification.
- Only inert fabricated policy inputs and local test fixtures were used; no real user files,
  secrets, sessions or unauthorized command execution.
