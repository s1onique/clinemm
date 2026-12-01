# ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 — execution evidence

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL
TERMINAL DISPOSITION: `PASS_VERIFICATION_ADMISSIBILITY_REPAIRED`
REC-06 STATUS: **pending** (live qualification remains outstanding)

## Source identity

| Field | Value |
| --- | --- |
| DOGFOOD_SOURCE_HEAD | `272835968` |
| ENTRY_HEAD (full) | `27283596884ae27b938fdf6446630967b87964e1` |
| LIVE_SESSION | `1796084199002_v17t8` |
| RUN_ID | `run_9D7JDtCI` |
| MODEL | `qwen3.8-flash-next-q2_0` |
| Authorized condition | `structure:/tmp/roundc/phase0.txt:HEAD\|42de653b59708e712d694aeb9732f822b7f8fe5b` |

No session messages, ledger sidecars, metadata or provider-summary captures were
modified. W0 kept the frozen material read-only.

## The effective authority boundary (W1)

`VscodeSessionHost.prepareStartSessionInput` → `attachTaskWorkLedgerForStartedSession`
→ `openTaskWorkLedgerBinding` → `openTaskWorkLedgerForSession` →
`defaultVerificationDeps` → `TaskWorkLedgerCoordinator` → verification settlement.

Confirmed at source:

- `apps/vscode/src/sdk/vscode-session-host.ts:436` supplies
  `workspaceRoots: [config.cwd]` — the configured working directory only.
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` forwards those roots into
  `openTaskWorkLedgerBinding`.
- `apps/vscode/src/sdk/task-work-ledger/session-binding.ts` constructs
  `defaultVerificationDeps(options.workspaceRoots)`.
- `defaultVerificationDeps` froze that collection; `wireSpecForHost` /
  `deriveEffectiveAssurance` decide ASSURANCE but never filesystem authorization.

**Effective boundary:** the configured working directory. `/tmp/roundc` is outside
it. The artifact existed (171 bytes, both markers) and was readable by the
operator; the host was not authorized to observe it.

### Facilities inventoried, and why none was adopted as-is

| Facility | Verdict |
| --- | --- |
| `temporaryExternalCanonicalRoots` / `temporaryExternalPathAuthorities` | A **command path authority** (`buildPathAuthorityEvidence` → R0 containment), bounded and expiring. Its contract authorizes command-path operands, not verifier observation. Not unioned into verifier authority (W1: command execution permission ≠ filesystem observation permission). Exposed only as the optional live `observationRoots` seam a host may supply. |
| Host path-authority evidence (`buildPathAuthorityEvidence`) | Per-command evidence, not a session observation grant. Reused conceptually (real-path containment). |
| Session-owned artifact directory | **Does not exist.** No host-created per-session directory is writable through legitimate engineering tools (editor/command authority is workspace ∪ command-temp). |
| Command sandbox temporary storage | A sandbox write capability, not a verifier read authority. |
| Withdrawal / replacement | Exists: kernel `withdraw_item` (host-only) + additive re-proposal. Used for W5 recovery. |

## W2 — reproduction (RED)

A witness driving the REAL tool, the REAL coordinator/store seam and the REAL
compiled Elm kernel, with a workspace fixture and an external artifact holding
both markers, produced the live outcome **before** the repair:

```
 ✓ src/sdk/__tests__/task-work-ledger.verification-admissibility.red.test.ts (1 test) 46ms
 Test Files  1 passed (1)
```

i.e. `propose_breakdown → ok: true`, item `phase0` committed with
`assuranceRequirement: "host_verification"`, `request_verification` settling to
`unverified` with `pendingRequestRevision === null`.

**First failing boundary: ADMISSION, not verification.** The coordinator handed
the kernel a machine-checkable condition whose artifact the host could never
observe; the kernel then correctly refused to promote the item, forever.

## W3 — bounded admission repair

- `host-verification.ts`: `classifyArtifactAdmissibility()` — uses the EXISTING
  `parseMachineCheckableCondition` result and the EXISTING
  `resolveArtifactPath` / `candidateNames` / `pathWithinRoots` containment
  authority. No second grammar, no new storage, no new authority.
  Distinguishes `admissible_existing_artifact`, `admissible_future_artifact`,
  `artifact_outside_observation_authority`, `artifact_ambiguous`,
  `observation_authority_unavailable`. **Existence is not required.**
- `coordinator.ts`: `findInadmissibleConditions()` applied at the TRUSTED
  boundary — `proposeBreakdown`, `decompose` and initialization. One
  inadmissible child refuses the WHOLE proposal before the kernel is invoked, so
  nothing partially commits and no engineering authority advances.
- Committed conditions stay immutable; assurance derivation, host policy, the
  kernel's transitions and existing receipts are untouched.

## W4 — discoverability and actionable refusal

- `inspect` now returns `evidenceLocations` (the host's own authority in force)
  BEFORE any condition is proposed.
- Complete `inspect` returns `admissibleArtifact` per machine-checkable item.
- Refusals carry `inadmissibleConditions` (`itemId`, verbatim `condition`,
  `cause`, `artifactPath`) plus a `nextStep` naming an authorized location and
  the legitimate alternatives — never "resend the same attempt".
- Verification causes now distinguish `artifact missing` / `artifact outside host
  observation authority` / `artifact ambiguous` /
  `observation_authority_unavailable` instead of the false
  `artifact unreadable` the live session received.
- `observationRoots?: () => readonly string[]` is a LIVE resolver, re-resolved at
  every observation: an expiring/revoked grant can never become permanent
  verifier authority. No whole-session-dir, `/tmp`, `$HOME` or model-supplied
  root is authorized.

**No new directory was created.** The workspace is itself a legitimate,
already-authorized, verifier-observable evidence location; a model-writable
session evidence directory would require widening command/editor authority, i.e.
a new authorization subsystem, which this ACT forbids creating merely because it
anticipates one. Recorded as a remaining qualification obligation (below).

## W5 — already-committed inadmissible obligations

Recovered with EXISTING lifecycle semantics only: the machine obligation is
re-requested (stays `unverified`, no pending request, no assurance inflation),
semantic substitution is refused, then the host `withdraw_item`
(`coordinator.withdraw`) conserves the original obligation with its reason, and
an admissible replacement is proposed additively. No condition was rewritten, no
sidecar hand-edited, no host verification converted into attestation.

Limitation (explicit): the model-facing tool still cannot withdraw — withdrawal
is host/operator authority, by design. Historical ledgers are preserved.

## W6 — connected conservation witness

`task-work-ledger.verification-admissibility01.conservation.test.ts` runs a
read-only audit task end to end through the real tool + kernel:
inspect/discover → decompose (machine + semantic children) → parent completion
refused while children are outstanding → produce the artifact with an ordinary
write → checkpoint → host verification → semantic child attested with admissible
(anchored + relative) evidence → parent attestation → host `evaluateCompletion`
→ `mandatoryOutstanding: []`, terminal set. The audited tree is asserted
**byte-identical** (sha256 tree digest before/after).

Controls in the same suites: out-of-authority rejection before commitment, no
partial breakdown on rejection, no semantic fallback for machine obligations,
cross-session evidence refused, revoked grant cannot authorize a new observation,
restore/authority not broadened, TWL-disabled unchanged (`null` binding), stale
mutation token still refused, relative/line-anchored evidence semantics preserved.



## Executable receipts

```
$ tsc --noEmit                       # apps/vscode
(no output — clean)

$ vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger
 Test Files  19 passed (19)
      Tests  206 passed (206)

  including
  ✓ task-work-ledger.verification-admissibility01.test.ts (13 tests)
  ✓ task-work-ledger.verification-admissibility01.conservation.test.ts (3 tests)

$ vitest run --config vitest.config.c2-4-c-bridge.ts
 ✓ twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts (1 test)
 ✓ twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts (4 tests)
 (full connected-bridge suite green)

$ biome lint  /  biome format --check   (5 touched sources + 2 new suites)  clean
```

ABLATION: the W2 witness is the same witness in both states. Pre-repair it
asserted and observed `breakdown.ok === true` (an obligation that can never
verify). Post-repair the same proposal is refused before the kernel runs.
Removing `findInadmissibleConditions` from the coordinator restores the recorded
RED outcome — the admission check is necessary, not cosmetic.

## Remaining obligations (REC-06 stays pending)

1. Live re-qualification of a fresh session under the repaired admission boundary
   (not claimed here; this ACT provides execution evidence only).
2. Evidence outside the repository for genuinely read-only tasks still depends on
   the host supplying `observationRoots`. A session-owned evidence directory that
   is writable through ordinary tools remains unimplemented by design (see W4).
3. The frozen historical session's committed `phase0` obligation cannot be
   recovered inside its own ledger by any existing operation; it is preserved and
   reported, not rewritten.
4. Not packaged: no VSIX was built. No live objective-adherence acceptance is
   claimed.
