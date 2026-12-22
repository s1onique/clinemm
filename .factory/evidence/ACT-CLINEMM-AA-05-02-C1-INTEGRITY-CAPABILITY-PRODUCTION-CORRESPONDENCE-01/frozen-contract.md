# W0 — Frozen production contract (ACT-CLINEMM-AA-05-02-C1)

## Authority provenance (parent kernel fields → incumbent trusted boundary)

| `ScopedIntegrityAuthority` field | Incumbent production source (read by the host adapter) |
| --- | --- |
| `approvedRoots` | task-authorized session `cwd` (`inputWithRemoteConfig.config.cwd`, the same root `code_intelligence` consumes) |
| `taskId` | incumbent active-owner resolver `resolveActiveOwner().taskId` (empty/undefined → fail closed) |
| `ownerId` | incumbent active-owner resolver `resolveActiveOwner().sessionId` |
| `grantEpoch` | live session read authority identity (`SessionCodeIntelligenceReadAuthority.identity`, monotonic) |
| `decisionEpoch` | epoch captured at request entry by the tool; a changed use-time epoch is refused by the kernel (`authority_epoch_stale`) |
| `valid` | `authority.isLive()` (initialized ∧ ¬disposed / revoked on session replacement & host dispose) |
| `protectionInForce` | host-established editor workspace trust (`resolveWorkspaceTrust() === true`) |

The model cannot supply any of these: the tool schema is strict with `additionalProperties:false`
and has no authority field. A tool NAME confers no file authority.

## Parent kernel/model agreement

The parent `aa0502.scoped-integrity-authority.dfy` (`Authority(taskBound, ownerBound, live,
protectionInForce, scopeOk, epoch, decisionEpoch)` → `AuthorityValid`) agrees with the kernel's
`validateAuthority()`. Fresh re-verification PASSED (49 verified, 0 errors, 0 timeouts; audit 0;
no-bypass CLEAN; roster 20 successor lemmas / 8 witnesses / 5 mutants; predecessor aa02c5 digest
unchanged `e4328586…`). No kernel or model byte was rewritten by this ACT.

## Required protection and fail-closed conditions

- Protected-resource exclusion, approved-scope realpath containment, regular-file-only,
  protected resource never disclosed (preserved from the parent kernel).
- Missing grant / manual / deny → incumbent refusal; no premature admission.
- Revocation / owner invalidation / stale epoch → refuse.
- Missing required protection → truthful refusal, no less-protected fallback.
- Duplicate / stale replay → identical terminal outcome (kernel stateless).
- Shell non-interference: no shell-policy, parser, ALL/ASK/DENY or approval-default source changed.

## Scope of this ACT (bounded)

Only the bounded, read-only integrity capability is delivered. No VSIX packaging/installation,
no live qualification, no dogfood activation, no approval-default change, no shell-authorization
expansion, no shell-to-tool translation layer, no arbitrary execution, no credential/network access,
no file mutation. Live qualification remains separate.
