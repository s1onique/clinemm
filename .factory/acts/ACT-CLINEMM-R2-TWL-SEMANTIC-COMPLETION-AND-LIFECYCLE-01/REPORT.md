# ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
ENTRY_HEAD: `202ab03ca69f354a794b3a51c9c24b75fe7c613a`
AUTHORITY: `LEDGER_AUTHORITATIVE`
EVIDENCE CLASS: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM` (not LIVE)
TERMINAL DISPOSITION: **PARTIAL_TWL_IMPLEMENTATION** (see §7)

## 1. Entry state

`PARTIAL_TWL_IMPLEMENTATION`: the ledger enforced host-verification-only
completion. An ordinary engineering task whose root obligation is SEMANTIC (a
prose completion condition with no host predicate) could not reach authorized
completion at all — the host answers `unavailable`, the item stays
`awaiting_verification`, and `evaluateCompletion` holds forever. The only escape
was an operator scope withdrawal, i.e. fabricating success to leave the loop.

## 2. W2 discriminator: RED on the predecessor kernel, GREEN after the amendment

`RED-GREEN-DISCRIMINATOR.ts` builds the predecessor bundle deterministically
from the predecessor Elm sources (`git show HEAD:…src/*.elm`) with the SAME
pinned Elm 0.19.2 compiler (no second toolchain), then runs the SAME sequence
through the production bridge (`elm-bridge.ts`) against both bundles.

Receipt: `RUN-RECEIPT-RED-GREEN.txt`

| kernel | authorized completion | observed hold |
|---|---|---|
| predecessor | `false` | `items_awaiting_verification` |
| repaired | `true` | — (root attested, then authorized) |

The machine-checkable child was host-verified in BOTH runs, so the difference is
exactly the semantic disposition.

## 3. The Elm amendment (sole transition authority preserved)

`apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec}.elm`

- `AssuranceRequirement = RequireHostVerification | AllowSemanticAttestation`,
  decided by the HOST when the item enters the ledger (default
  `RequireHostVerification`; stamped on root and on every breakdown child).
- `CompletionPolicy = HostVerificationOnly | SemanticAttestationAuthorized`,
  established by the HOST before model execution. **No operation accepts a
  policy argument**, so the model cannot grant itself one.
- `WorkState.Attested` — a disposition established by an evidence-backed MODEL
  attestation. It is deliberately a DIFFERENT state from `Verified`: attested
  work is never counted as host-verified work.
- `AttestCompletion` with seven guards: policy authorized; item declared
  `semantic_attestation` (a host-verification requirement can never be
  downgraded); item awaiting verification (the host was asked first); condition
  identity match; exact verification-request identity match; non-empty bounded
  account; at least one evidence reference and NO unresolved reference;
  non-replayable attestation identity.
- `evaluateCompletion`: root completion requires a `verified` **or** `attested`
  root — an explicitly WITHDRAWN root is never completion — and any outstanding
  child continues to hold. The new `ItemsAwaitingSemanticAttestation` hold makes
  the hold ACTIONABLE: when every remaining obligation is semantic, the model is
  told to attest rather than to demand an unavailable host verifier.
- `breakdown` now stamps the child's `parentItemId` (see §5.1).
- schemaVersion 3 with deterministic v2 upgrade: every v2 item becomes
  `RequireHostVerification` with no attestations and the ledger becomes
  `HostVerificationOnly`, so a predecessor host-verification requirement is
  never silently converted into an attestation. v1 and unknown versions fail
  closed; an initialized ledger is never reset.

Compiled through the existing pinned toolchain (`scripts/build-elm.sh`).
Kernel digest of the tested bundle:
`9d714565b104ca982842152f548e45851778e4d1ecb070ca108b54de850688b5`
(`RUN-RECEIPT-ELM-COMPILE.txt`).

## 4. Runtime integration (no new tool)

`task_work_ledger` gains ONE operation, `attest_completion` (name and schema
family unchanged). The host supplies the trusted inputs — the committed
`conditionId`, the actual evidence-reference resolution and the effective policy
— and the Elm kernel decides admissibility. A failed or mismatched persistence
still publishes nothing (`commit_failed`, state ambiguous, reconcile required).

## 5. Witnesses

`src/sdk/__tests__/task-work-ledger.semantic-completion.test.ts` (12 tests).

PRIMARY (W6): real `AgentRuntime`, real SDK tool dispatch, the real `editor`
tool, the real `task_work_ledger` tool, the real `SidecarTWLSnapshotStore`, the
real completion gate and the compiled kernel. Only model transport is scripted.
Sequence: artifact produced by the real editor → decomposition through the tool
(semantic root + semantic docs child + machine-verifiable impl child) →
selection → PREMATURE completion HELD → host verifies `impl` through its
authorized structure predicate → `docs` and `root` attested with resolved
evidence → runtime returns `completed` → durable sidecar, committed model and
runtime disposition agree, with `verifiedCount = 1` and `attestedCount = 2`.

CONTROLS (W7): unauthorized attestation refused under `host_verification_only`;
host-verification requirement not downgradable; missing/unresolvable evidence
refused; smuggled authority fields (policy/source/verdict/assurance) leave the
policy unchanged and produce no host receipt; unresolved child holds; stale
revision refused; failed persistence publishes nothing; predecessor v2 snapshot
upgraded without converting assurance; interruption conserves scope and the
resumed projection is reconstructed without a fabricated notice; stale binding
cannot mutate its successor; truthful incomplete termination reachable and
never completion.

### 5.1 Defect found and repaired during qualification

`breakdown` recorded `childItemIds` without stamping the child's
`parentItemId`, so a breakdown whose spec omitted `parentItemId` produced a
committed ledger that its OWN restore invariant rejected — the task could not be
resumed. Repaired in the Elm kernel (`buildChild`), which is the authority for
the parent link.

## 6. Qualification

| gate | result |
|---|---|
| TWL suites (7 predecessor files + 1 new) | 8 files / **94 tests passed** (`RUN-RECEIPT-TWL-SUITES.txt`); the 82 predecessor witnesses are preserved |
| typecheck (`tsc --noEmit`) | clean (`RUN-RECEIPT-TYPECHECK.txt`) |
| lint (biome, touched files) | clean (`RUN-RECEIPT-LINT.txt`) |
| format (biome, touched files) | clean (`RUN-RECEIPT-FORMAT.txt`) |
| Elm compilation | success, digest above (`RUN-RECEIPT-ELM-COMPILE.txt`) |
| elm-test | **UNAVAILABLE** — `HALT_ELM_TEST_NOT_ON_PATH` (`RUN-RECEIPT-ELM-TEST.txt`). The amended transitions are therefore qualified through the REAL COMPILED KERNEL, not as Elm-native tests. |

Retained obligations: no VSIX build, no live-provider experiment, no forced live
compaction (all excluded by this ACT).

## 7. Terminal disposition: PARTIAL_TWL_IMPLEMENTATION

Concrete unresolved obstacle: W5's "actual compaction / task-contract boundary"
and W6 step 6 ("compact with outstanding obligations") require the PRODUCTION
SESSION FACTORY — `SdkController` + `SdkCompactionCoordinator` + the `beforeModel`
composition — while the witness harness instantiates `AgentRuntime` directly.
The existing compaction fixtures are selector-level (`selectCanonicalRestorePhase`
truth tables), not a session drive, so the compaction boundary is not reachable
from the current harness.

Precise continuation condition: instantiate the production session factory in a
witness, run a REAL compaction while obligations are outstanding, and assert that
(a) the committed ledger is byte-unchanged by compaction and (b) the resumed
model receives `taskWorkLedgerSuffix` reconstructed from the committed ledger
(not from a transient notice). Then re-run W6 with step 6 included and re-close.

Established here: the semantic-completion contract, its Elm authority, the
model-callable integration, predecessor compatibility, the adversarial controls,
and the production-runtime witness for steps 1-5 and 7-15.

## 8. Not done (explicitly out of scope for this ACT)

- No PCK, Kurchatov, Factory or Leamas development beyond this closure.
- No durable scheduling counter was introduced; the revision-baseline scheme is
  retained because the suite proves it distinguishes a genuine new activation
  from a replay.
- `coordinator.ts` (689) and `session-host.ts` (874) exceed the 500-line policy;
  both were already above it at ENTRY_HEAD (627 / 821). Disclosed, not hidden.
