# W0 — Entry custody, P0 source, protection contract and boundary map

ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01

## Entry custody (observed on the assigned checkout)

- ENTRY_HEAD = `cb11ed3b41ff2a605b3177e999e3a67b84475066`
- ENTRY_TREE = `ebbffa31f3473667530b0ee808ebd7da3b2120c5`
  (= reported AA-05-02-C1 final; verified with `git rev-parse`, not assumed.)
- Tracked/staged cleanliness at entry: clean (only the never-tracked residue of the
  intermediary commits noted below).
- Protected stashes preserved unchanged:
  - `stash@{0}: On main: daf01-wip`
  - `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency`
- Predecessor evidence roots present and untouched (parent bytes preserved; no parent
  SHA256SUMS entry was edited):
  - `.factory/evidence/ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01/`
  - `.factory/evidence/ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01/`
  - `.factory/evidence/ACT-CLINEMM-AA-05-02-C1-INTEGRITY-CAPABILITY-PRODUCTION-CORRESPONDENCE-01/`
- Frozen roster `roster/aa05c1.command-roster.json` sha256 =
  `3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3` (matches reported).
- Model digests observed: `aa0502.scoped-integrity-authority.dfy` =
  `2c22a2101b8f0675756c911ef8d876844de14b8ddae0aa58e571da1c32033b03` (matches the
  historical observation; bytes unchanged by this ACT);
  `aa02c5.baseline-relative-conservation.dfy` =
  `e43285864217f9fc80a04c566cb33ab6c0b3caeba13dc3c48d63d9e771f37e14` (unchanged).
- SDK dist: the focused vitest suites execute TypeScript source through the repo's
  Vitest config; the canonical extension typecheck gate ran exit 0 on the committed
  subject without requiring a dist rebuild (`gate-extension-typecheck.log`, 0 bytes =
  clean tsc output).

## P0 — the actual source of the protection-evidence substitution

At ENTRY_HEAD `apps/vscode/src/sdk/scoped-integrity-host.ts:74`:

    protectionInForce: options.resolveWorkspaceTrust?.() === true,

`protectionInForce` is consumed by the integrity admission contract
(`scoped-integrity.ts:297` `if (!auth.protectionInForce) return "authority_unbound"`,
and the model predicate `AuthorityValid` in `aa0502.scoped-integrity-authority.dfy:38`).
Editor Workspace Trust (`vscode.workspace.isTrusted`) is the editor's decision about
executing workspace code. It is not an enforcement boundary and not a protection
witness for an in-host native file read.

## The required protection contract inherited from AA-05-02

- Required fact: `ScopedIntegrityAuthority.protectionInForce` — "whether the approved
  protection is actually in force for this route" (frozen kernel contract, unchanged).
- What may establish it: an INDEPENDENTLY QUALIFIED enforcement mechanism whose
  protection applies to THIS operation and is currently in force.
- What may NOT establish it: model/tool input (strict schema still rejects any
  authority/protection field), editor workspace trust, a task ALL grant, a platform
  name, backend discoverability or a test fixture constant.
- Where it is consumed: the typed tool's use-time authority resolution
  (`scoped-integrity-tool.ts` → `host.resolveAuthority(decisionEpoch)`) and the kernel
  admission predicate (`validateAuthority` → `runScopedIntegrityVerification`).

## Boundary map (differentiated, as required)

| Fact | Incumbent production source | Establishes protection? |
| --- | --- | --- |
| editor workspace trust | `vscode.workspace.isTrusted` via `resolveEditorWorkspaceTrust()` | NO — separate prerequisite only |
| read scope | task-authorized session cwd + realpath containment + approved roots | NO — scope, not protection |
| read policy | `ClineIgnoreController` via `SessionCodeIntelligenceReadAuthority` | NO — read scope/policy |
| task grant / mode ALL | session auto-approval override (`driveSessionAutoApprovalOverride`) | NO — authority, not protection |
| authority validity / epoch | live session read authority identity, monotonic, revoked on dispose | NO — authority validity |
| protected execution (OS enforcement) | Seatbelt/`sandbox-exec` wraps SPAWNED shell commands only; bubblewrap likewise | NOT APPLICABLE to an in-host `node:fs` read |
| in-host native-read protection | **no independently qualified incumbent mechanism exists** | UNAVAILABLE |

Conclusion (W0 exit): the P0 is real at the reviewed source; the required protection
for the in-host native-read operation has NO independently qualified incumbent source.
Do NOT assume a native tool inherits shell sandboxing. The activation path stops at
fail-closed unavailability; a distinct native-read protection contract would require a
separate operator-reviewed decision and is NOT improvised here.
