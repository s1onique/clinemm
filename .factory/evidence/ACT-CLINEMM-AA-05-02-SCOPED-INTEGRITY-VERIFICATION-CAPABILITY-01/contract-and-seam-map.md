# W0 — Production seam map and frozen capability contract

ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01
ENTRY_HEAD/TREE = 9bfee8c44a21084c6303d136e04524d6f9162e86 / 4c2ac9f5664c7095f53294f091130dba9247ac25
(Ancestry note: the AA-05-01/C5 GENESIS anchors are not this checkout's HEAD; legitimate
successor work — including AA-04-03 commits — is present, so ENTRY_HEAD is the assigned checkout
HEAD and the AA-05-01 evidence root is present and reusable.)

## Actual scoped read-tool / authority seam (discovered, not assumed)

- `apps/vscode/src/sdk/sdk-tool-policies.ts`
  - `buildToolPolicies()` — `set([...])` registers scoped read tools with `autoApprove: false`
    (`read_files`, `read_file`, `list_files`, `list_code_definition_names`, `search_codebase`,
    `search_files`, `code_intelligence`).
  - `isReadTool(toolName)` — approval-policy classification (`actions.readFiles`).
  - `isEditTool`, `isCommandTool`, `isToolAutoApproved`.
- `apps/vscode/src/sdk/editor-path-authority.ts` — canonical `fs.realpathSync` containment
  (the incumbent canonical path authority idiom reused for scope/protection).
- `apps/vscode/src/sdk/tool-mechanism-classifier.ts` — mechanism projection (`classifyToolMechanism`).
- `apps/vscode/src/sdk/__tests__/fixtures/aa02c3c1.composed-lifecycle-seam.ts` — composed lifecycle seam.
- `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` — host seam.

### Existing integrity helpers inspected (no incumbent typed capability)

`createHash("sha256")` appears only inside internal hashing helpers (incident export, model catalog
fingerprint, local working-copy qualification, redact-url, telemetry, etc.). None is a scoped,
authority-bound, caller-invoked integrity-verification operation. **No already-usable typed
checksum/manifest verification capability exists** — so a NEW bounded capability is the minimal
path (no duplicate of an existing capability).

## Frozen compact interface (`apps/vscode/src/sdk/scoped-integrity.ts`)

- `ScopedIntegrityAuthority { approvedRoots, taskId, ownerId, grantEpoch, decisionEpoch, valid,
  protectionInForce }` — explicit, independently established authority (never derived from a label
  or a task ALL grant).
- `ScopedIntegrityRequest { operationId, members?: [{path, expectedSha256?}], manifest?: {manifestPath} }`
  — a declared data-integrity operation; NOT shell command text or a shell fragment.
- `runScopedIntegrityVerification(request, authority, limits?, deps?) -> ScopedIntegrityResult`
  — per-member outcome (`verified | mismatch | invalid_input | refused | io_failure | cancelled`)
  plus a correlated aggregate (`all_verified | mismatch | failed | refused | cancelled`).
- Read-only & local: `node:crypto` + `node:fs` only. No child_process, no network, no mutation.
- Fail-closed: uncertain identity / unsupported path type / out-of-scope / protected resource /
  unavailable required protection / invalid or stale authority never become approval or verification.
- Protected resources are never disclosed on refusal (path omitted from refusal result).
- Bounded `DEFAULT_SCOPED_INTEGRITY_LIMITS` for members, manifest bytes, per-file bytes, total
  bytes, elapsed ms.

## Registration delta (additive)

`sdk-tool-policies.ts`: added `"scoped_integrity_verify"` to the read-tool set in
`buildToolPolicies` and to `isReadTool` (governed by the incumbent `actions.readFiles` authority).
The operation independently validates its own approved-roots authority inside the module, so the
label alone never confers file authority. Original shell route and all shell ALL/ASK/DENY policy
behaviour are unchanged (no edit to command-policy evaluation).
