# W0 — Custody, freeze, route matrix and frozen roster

ACT: `ACT-CLINEMM-AA-05-30-C2-C1-SESSION-EVIDENCE-AUTHORITY-COMPOSITION-AND-FORMAL-QUALIFICATION-CLOSURE-01`
Continuation of C2 D2 (`AA05_30_C2_PARTIAL_EXACT_REOPEN_REQUIRED`).

## W0.1 Repository custody

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Origin | `s1onique/clinemm` |
| Branch | `main` |
| ENTRY HEAD | `3458591c0a57783eb51efc4686b260147ac7d694` |
| ENTRY TREE | `e805e35a5cae23ec4619fea57bf440f5505647b9` |
| Entry working tree | clean |
| Git operation markers | none |
| Protected stashes | 2 preserved (unread, unmodified) |
| Worktrees | 15 prunable worktrees preserved |
| HALT | none |

No fetch / push / checkout / reset / merge / switch / stash mutation / worktree
cleanup was performed.

## W0.2 Stale C2 digest premise — resolved

C2's recorded repair digests:

- `apps/vscode/src/sdk/editor-mutation-scope.ts` = `658588f92c2c7ecfeb6fc279ae7e347319b28e24ab89846cffff6fbac6c075e0`
- `apps/vscode/src/sdk/task-work-ledger/evidence-location.ts` = `ed294c48a850da52e10cde7eb2ed532f6bd7e8a0f98921440a0d8e2861b13742`

Those values are **stale** relative to the integrated HEAD. Actual digests at HEAD
(byte-identical at hinted C2 commit `9de9600e1`):

- `editor-mutation-scope.ts` = `9222e3df4d14e60f4f0eb5df572622fa87ba7aa6c1d802ffb11ed60cde502b36`
- `task-work-ledger/evidence-location.ts` = `16fcdf739445903ee234a182bc7320cce459612b1a0259a27f61b0b77ae1ad36`

Hinted commit `9de9600e123663d11a50c3e59b0a8f81f05d8a89` is **not an ancestor of
HEAD** — HEAD is a replay of the same C2 change onto the integrated line. C2 repair
content is conserved byte-identically; no integrated work was rolled back.
Conservation proven, not assumed.

## W0.3 Route inventory (source-level, actual current host route)

| Route | Caller / authority source | Host namespace binding | Root/grant establishment | Approval→dispatch boundary | Selected constraint | External premise | Observed key / OPEN |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary `run_commands` (Safe-YOLO experimental sandbox capability) | `sdk/command-job-manager.ts:2361` → `sandbox-policy.ts buildExperimentalReconCapability` (L982–1008) | `resolveSessionDataDir()` (absolute under `$HOME/.cline`) canonicalized by `resolveRealPath` (host-verification.ts:212) | `resolveActiveWorkspaceRootsForSandbox` L569 / `filterWorkspaceRootsForWritable` L510 (drops only `/`, `$HOME`, `$HOME`-parent; a CHILD of HOME passes) | ordinary task admission/approval precedes capability selection | `writableRoots: [...workspaceRoots]`; after this ACT's repair `readonlyRoots: [...reservedHostSessionEvidenceRoots(workspaceRoots)]` (deny-subpath emitted LAST, last-match-wins in `seatbelt-profile.ts buildWriteRule` L393) | OS enforcement of emitted profile (external, not native-tested) | E1/E2 (`E_RESERVED_STORE`, `C_CONTAINS`, `C_DISJOINT`, `P_AUTHORIZED*`) |
| Editor scope (preapproval + dispatch) | `editor-mutation-scope.ts` central evaluator (C2 repair) | `isHostManagedSessionEvidenceTarget` → `canonicalSessionsDirectory()` → `resolveRealPath` | canonical containment + independent nested-repository boundary | preapproval refusal, then dispatch ownership check | whole-request refusal when any member protected/indeterminate | canonicalization + nearest-existing-ancestor (external) | E2/E3 (`S_RESERVED_APPROVAL_SAT`, `S_LAWFUL_APPROVAL_SAT`) |
| Guidance | `leamas ledger inspect` corrected notice | policy predicate (not a live store probe) | n/a | n/a | no routine host-store probe/write/alternate access | rendered-output binding only, no cognition claim | E1 (`G_OLD_PREFERENCE`) |
| Host producer / parked publisher | abstract host producer with independent owner/context/capability | host namespace identity | containment required | write/read/replay withheld | capability absence / unsupported containment refuses | AA-05-29 publication OPEN/PARKED | E6 (`P_AUTHORIZED`, `P_NO_CAPABILITY`, `P_UNSUPPORTED_CONTAINMENT`) |
| References / settlement | TWL evidence-location / retained-job / reference predicates and host verification | reference resolver + executable verification | n/a | settlement transition | existence/legacy/foreign ≠ trusted receipt | incumbent test contracts | E5 (`V_*` MODEL_ONLY at this seam) |

Unsupported/unavailable and externally enforced modes are distinguished above; no
new text scanner and no Cartesian matrix were designed.

## W0.4 Frozen roster (frozen BEFORE the campaign)

Strict keyed typed comparator:
`tools/formal-verification/verification/aa0530c2.comparator.py`.

Fields (4 typed): `verdict` (string), `stage` (string or `-`), `withhold` (bool),
`settled` (bool).

**DIRECT mandatory roster (11 keys)** — each observed at a real owning seam:

`E_RESERVED_STORE`, `E_LOOKALIKE`, `E_OUTSIDE`, `E_MIXED_RESERVED_LAWFUL`,
`S_RESERVED_APPROVAL_SAT`, `S_LAWFUL_APPROVAL_SAT`, `C_CONTAINS`, `C_DISJOINT`,
`G_OLD_PREFERENCE`, `P_AUTHORIZED`, `P_AUTHORIZED_NAMESPACE`.

**MODEL_ONLY roster (13 keys, declared with per-key reasons, never substituted):**

`E_UNRESOLVED`, `S_RESERVED_APPROVAL_UNSAT`, `S_LAWFUL_APPROVAL_UNSAT`,
`C_EQUAL`, `C_INSIDE`, `G_CORRECT`, `G_NO_ALTERNATIVE`, `V_ELIGIBLE`,
`V_EXISTENCE_ONLY`, `V_FOREIGN`, `V_ATTESTATION_ONLY`, `P_NO_CAPABILITY`,
`P_UNSUPPORTED_CONTAINMENT`.

## W0.5 Approved tools and exact commands

- Excluded (never run): new dependencies/registries, arbitrary home/host searches,
  actual operator session-store reads/writes/listings, real sandbox escape attempts,
  native enforcement campaign, VM/Tart/LQA, paid models, VSIX/build/install, full
  `qualify.sh`, prepublish, unrelated CQ/OPD fixes.
- Dafny pinned at 4.11.0 (`tools/formal-verification/flake.nix`), binary
  `/run/current-system/sw/bin/dafny`.
- Bun 1.4.2 (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`).
- Incumbent vitest runner for witnesses.

