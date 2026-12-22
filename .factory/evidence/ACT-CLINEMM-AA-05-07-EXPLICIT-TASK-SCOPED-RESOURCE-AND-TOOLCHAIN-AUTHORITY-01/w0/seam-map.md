# AA-05-07 W0 seam map (actual production seams)

## Entry custody
- branch main; HEAD 614300ff802c8e964313bb8d5c589f4fe9868c69; tree c89d947f713942c28e07b6c8a26bd2dccec0bf9e; clean; no active git ops.
- 2 pre-existing stashes preserved (stash@{0} daf01-wip; stash@{1} b2bf0c6c1 durable-job-observation).
- Predecessor manifests re-verified from repo root: AA-05-01 SHA256SUMS OK; AA-05-05-C1 18/18 OK; AA-05-05-C2 OK; AA-05-06 OK.
- AA-05-06 committed lineage local: 8881a0ea4 (source, 3 formal files) -> 5c70c79d0 (evidence) -> 614300ff8 (evidence addendum).

## Resource-scope seams (inspected, unchanged)
- apps/vscode/src/sdk/session-auto-approval.ts
  - SessionAutoApprovalOverride = "none" | "all" ONLY (no "selected" variant; comment says future ACTs may add one).
  - resolveEffectiveAutoApproval / resolveEffectiveHostMode / resolveSessionHostAuthorization / isYoloSessionRequested.
  - => NO incumbent explicit per-resource task grant mechanism exists.
- apps/vscode/src/sdk/sdk-tool-policies.ts
  - isReadTool includes scoped_integrity_verify; isToolAutoApproved; evaluateCommandToolApprovalWithPlan; applySeatbeltAuthorityEnvelope.
  - read authority is governed by incumbent settings.actions.readFiles.
- apps/vscode/src/sdk/code-intelligence-session-authority.ts
  - SessionCodeIntelligenceReadAuthority (incumbent scoped read authority; .clineignore controller bound to session cwd; fail-closed).
- apps/vscode/src/sdk/scoped-integrity.ts + scoped-integrity-tool.ts + scoped-integrity-host.ts
  - incumbent qualified read-only scoped operation scoped_integrity_verify.
  - authority: approvedRoots<-session cwd, taskId/ownerId<-resolveActiveOwner, grantEpoch<-authority.identity, valid<-isLive(), protectionInForce<-deriveProtectionInForce(resolveProtectionEvidence()).
  - PROTECTION: production supplies NO resolveProtectionEvidence for in_host_native_read (per AA-05-02-C2 fail-closed); the capability truthfully refuses (authority_unbound). No less-protected fallback.
  - => lawful positive production scoped-read witness is UNAVAILABLE (fail-closed).
- apps/vscode/src/sdk/sdk-session-config-builder.ts
  - resourceGrant* only concerns AER-02 execution-resource budgets, not read-scope selection.

## Toolchain readiness seams (inspected, unchanged)
- No host-owned toolchain READINESS diagnostic seam found in apps/vscode/src/sdk or sdk/packages/core.
- sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots.ts is cache-root write authorization (trusted host context), not readiness/availability.
- apps/vscode/src/sdk/sandbox-policy.ts references backend availability probes but not a toolchain readiness report.
- apps/vscode/src/sdk/vscode-runtime-builder.ts / command-job-manager.ts: no readiness report seam.
- => readiness must be a proposed contract (operator review), not an implemented authority change.

## Containment / admission seams (unchanged)
- sandbox-policy.ts Seatbelt authority envelope; AA-05-02-C2 native integrity fail-closed preserved.

## Conclusion
- No production permission/shell/sandbox change is justified. The deliverable is a reviewed
  contract + formal model + executed correspondence + frozen regression re-runs => D2.
