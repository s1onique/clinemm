# W2 — Frozen common capability contract and formal-proof obligation map

## Part A — Frozen common contract (platform-neutral, five invariants)

**I1 — No conferred capability.** No capability is conferred from parser
success, labels, diagnostics, historic ALLOW, or sandbox presence alone. Every
capability requires explicit authority AND current request/owner binding.
- macOS: `evaluateCommandPolicy()` (parser hint advisory only) +
  `getCommandHostAuthorization` realpath evidence + `mandatorySeatbelt` envelope
  conjunctively.
- Linux: identical policy layer (platform-neutral); must NOT infer a capability
  from the absence of a backend.

**I2 — Fail-closed survival.** Unknown or unavailable authority stays subject to
the existing fail-closed policy; real ASK/DENY, revocation and hard constraints
survive composition and replay. No diagnostic-only change may grant authority.
- Existing evidence: `aa02c2.authority-conservation.dfy`,
  `aa02c3c1.composed-lifecycle.dfy`, `aa02c3c4.residual-opaque-authority.dfy`,
  `aa02c3c4c1.diagnostic-lifecycle.dfy`; executed composed-lifecycle negatives.

**I3 — Truthful backend selection.** Capability/backend selection is truthful;
the required containment obligation is preserved at executor admission.
Unsupported/missing/unverified containment must NOT silently become successful
containment; no fallback weakens the incumbent contract.
- macOS: `getSandboxBackend` returns `undefined` => `spawn_failed`
  `sandbox-unavailable` (`command-job-manager.ts`). `mandatorySeatbeltExecution`
  forces fail-closed when `sandboxMode===undefined`.
- Linux: selector returns `undefined` (classic, honest) or throws on explicit
  `seatbelt`.

**I4 — Separate platform qualification.** macOS and Linux implementations are
separately qualified against the same abstract capability requirements, with
limitations explicit. A Linux backend that is not present/qualified is reported
honestly. No kernel-equivalence claim from matching names / common API.
- macOS: Seatbelt (`seatbelt-experimental`).
- Linux: **ABSENT** — must be qualified by its own ACT before any containment
  claim.

**I5 — Reuse of scoped operations; new capability is separate.** Existing scoped
operations may be reused under the actual pre-existing grant. Any new capability
or altered permission is a separate operator-reviewed contract. An arbitrary
shell command is NOT interchangeable with a typed scoped operation.

## Part B — Proof obligation map (reuse existing Dafny; new lemmas future)

| Contract invariant | Reusable existing Dafny obligation | Executed now? | New obligation for AA-04 implementation |
|---|---|---|---|
| I1 no conferred capability | `aa02c2.authority-conservation.dfy` (authority conservation), `aa02c3c3c1.literal-argument-authority.dfy` | NO (not executed in this recon; prior ACT receipts cover them) | None required for reuse; extend only if a new typed capability is added |
| I2 fail-closed survival / ASK-DENY-revocation-replay | `aa02c3c1.composed-lifecycle.dfy`, `aa02c3c2.batch-authority.dfy`, `aa02c3c4.residual-opaque-authority.dfy`, `aa02c3c4c1.diagnostic-lifecycle.dfy` | NO (prior receipts); re-observed behaviourally via composed-lifecycle test (6/6) | Lemma: revocation/owner-invalidation conserves 0-admission across a NEW backend selection path |
| I3 truthful backend selection / containment obligation at admission | `aa02c5.baseline-relative-conservation.dfy` (baseline-relative conservation) | NO (prior receipt in C5 evidence) | New lemma: `backend==undefined => terminal is fail-closed, never a successful uncontained run`; obligation preserved under admission |
| I4 separate platform qualification | — (no existing model qualifies a Linux backend) | NO | A NEW backend-qualification model + executable correspondence ONLY when a Linux backend is proposed (not in this recon) |
| I5 shell != typed scoped operation | `aa02c5.baseline-relative-conservation.dfy` (baseline-relative), `aa02c3c2.batch-authority.dfy` | NO (prior receipt) | Lemma only if a new typed repository-inspection capability is introduced |

### Requirements for AA-04 implementation (not satisfied here)

1. Executable model–production correspondence for any new lemma (a
   correspondence harness that drives the real production seam against the
   model, like `aa02c5.correspondence-check.ts`).
2. Identity-bound receipts (source HEAD/TREE + parser-helper sha256 + exact
   subject) attached to each formal receipt.
3. Non-vacuity controls (ablation / mutant) proving the model is not trivially
   satisfied.
4. Real isolated OS-level enforcement witnesses per backend BEFORE any claim of
   containment coverage.

### Honest statement

- Proofs actually executed in this recon: **NONE**. No Dafny model was run.
  The existing AA-02 model family is reused as the qualified contract but was
  not re-executed here.
- A Dafny model is NOT a kernel proof. Seatbelt coverage is evidenced by the
  production source and prior ACT receipts; live kernel confirmation was
  UNAVAILABLE_FROM_TRACE this session (nested `sandbox_apply` EXIT=71).
- No speculative model was created to qualify an unimplemented (Linux) backend.
