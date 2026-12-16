# ACT-CLINEMM-EAC-11 — W4 operator-owned capture handoff

```text
ACT=ACT-CLINEMM-EAC-11
MISSION=TERMINAL_OBSERVATION_CAUSAL_CAPTURE
PRIMARY_PURPOSE=EVIDENCE_ACQUISITION
AGENT_DISPOSITION_FOR_THIS_ACT=D2
                       (TERMINAL_OBSERVATION_CAPTURE_SOURCE_QUALIFIED)
PRODUCTION_REPAIR=NOT_PERFORMED
LIVE_CAPTURE=NOT_PERFORMED_BY_AGENT
```

## 0. What the agent did and did NOT do

The agent implemented, qualified and committed the capture source. The agent
did **not** package a VSIX, install one, launch VSCodium, drive the GUI, alter
live task history, or push anything. Packaging is operator-only.

Nothing in this handoff is a repair. The completion hold is **not** fixed. The
next live capture must explain *why a legitimate terminal observation fails to
become an authoritatively settled obligation* — not merely confirm that
completion is still held.

## 1. Source identity (discovered, not predicted)

| Field | Value |
|---|---|
| `DOGFOOD_SOURCE_HEAD` | `97ceec1ada068e98b3b41466c22a3681fdc351aa` |
| `DOGFOOD_SOURCE_TREE` | `61c3b7647c2a6cdb1dc8cb844058579b29a99848` |
| Working tree | clean (`git status --short` empty) |
| Protected stashes | `stash@{0}` daf01-wip and `stash@{1}` b2bf0c6c1 both present, untouched |

Committed capture source (three commits on top of the accepted EAC-10 delivery
`a82d517737db6b0d2262f726475d5abf0702f4ed`):

| Commit | Content |
|---|---|
| `f8e42f94` | W1 capture sufficiency contract and coverage table |
| `21469b00` | W2 diagnostic wiring into the incumbent BJLA ring |
| `97ceec1a` | W3 Q01–Q10 witnesses and the Q09 export retention gate |

## 2. Operator-supplied identities (the agent cannot produce these)

Fill these in at packaging time. They are intentionally left UNBOUND so no
predicted value is ever recorded as observed.

**What source qualification DOES establish** (so the operator is not asked for
it): the diagnostic profile *contract*. The BJLA ring is armed if and only if
the dogfood runtime profile is in force
(`applyBackgroundJobLivenessAuthorityDiagnosticProfile(isDogfood)` →
`isDogfood === true` ⇒ ARMED, `false` ⇒ DISARMED). That gate is committed
source at `97ceec1a`, not an operator decision.

**What only the live run can establish**: the *effective* values — which
runtime profile the installed build actually ran under and whether the ring
reported `armed: true` for that subject. Those are observations, not
predictions, which is why they are left blank above.

```text
VSIX_PATH=<operator: absolute path of the packaged VSIX>
VSIX_BYTE_SIZE=<operator: stat -f%z "$VSIX_PATH">
VSIX_SHA256=<operator: shasum -a 256 "$VSIX_PATH">
INSTALLED_EXTENSION_VERSION=<operator: from the installed extension's package.json>
INSTALLED_BUNDLE_SHA256=<operator: shasum -a 256 of the installed dist bundle>
EFFECTIVE_RUNTIME_PROFILE=<operator: the dogfood runtime profile actually in force>
EFFECTIVE_DIAGNOSTIC_PROFILE=<operator: confirm the BJLA ring reports armed>
```

## 3. Packaging and install (operator-executed)

Follow the incumbent `publish-extension` workflow for packaging. The agent has
not run it and must not run it.

1. Check out exactly `97ceec1ada068e98b3b41466c22a3681fdc351aa` (tree
   `61c3b764…`). Do not package from a dirty or different tree.
2. Package the VSIX by the incumbent procedure.
3. Record `VSIX_PATH`, `VSIX_BYTE_SIZE` and `VSIX_SHA256`.
4. Install that exact VSIX and record `INSTALLED_EXTENSION_VERSION` and
   `INSTALLED_BUNDLE_SHA256`.

## 4. Enabling the existing diagnostic profile — there is NO new switch

The capture is armed by the **incumbent dogfood diagnostic profile**, through
the existing `applyBackgroundJobLivenessAuthorityDiagnosticProfile(isDogfood)`
activation helper called from `extension.ts:activate`. The gate is strictly:

```text
isDogfood === true   -> ring ARMED
isDogfood === false  -> ring DISARMED (production default)
```

Consequences you must rely on rather than work around:

- **No new environment variable exists and none may be invented.** Do not add
  `CLINEMM_*` knobs for this capture.
- In an ordinary **dogfood** launch the ring is armed automatically, so no
  manual activation step is an ordinary prerequisite.
- In a **non-dogfood** launch the ring stays off; the capture is a complete
  no-op and no ACT-owned records are produced.

Confirm arming before you continue: the incident archive's
`evidence-index.json` reports the `background_job_liveness_authority` source
with `armed: true`. If it reports `armed: false`, STOP — a capture in that
state cannot answer the causal question and must not be submitted.

## 5. What to do — continue normal engineering dogfood work

Do **not** try to reproduce the defect. Do not run loops, retries or
manufactured scenarios. A successful ordinary task is useful *conservation*
evidence and proves the instrumentation did not disturb normal operation, but
it does **not** disprove the historical incident.

1. Continue ordinary dogfood engineering work on the installed build.
2. Work until a completion hold occurs — the Working + Cancel state that does
   not converge.
3. **Export the incident immediately**, BEFORE any destructive task-history
   change and BEFORE repeated retries. A retry can settle the obligation and
   destroy the evidence that explains the failure.
4. Deliver the exported archive plus the §2 identity block to the agent.

## 6. What the exported artifact must contain

The capture is only sufficient if the exported
`evidence-background-job-liveness.jsonl` member preserves this join on
`jobId` (with `invocationId` carrying the middle hops):

```text
PUBLICATION          terminal_observation_publication
                     -> jobId, decisionClass, ownerRelation, executionEpoch
HELD_OBLIGATION      terminal_observation_deferred (phase: registered)
                     -> invocationId, jobId, ownerSessionId
OBSERVATION          the same registration record's invocationId -> jobId bond
COMMITMENT           terminal_observation_commitment
                     -> phase: settled | rejected_error |
                        rejected_tool_mismatch | rejected_result_mismatch |
                        no_pending
SETTLEMENT           the same commitment record's settlementOutcome
                     (resolved | no_marker | absent when none was attempted)
REEVALUATION         stillHeldAtReevaluation (true | false | absent when the
                     barrier was not consulted)
```

`decisionClass` is one of a closed allowlist: `delivered`, `retained`,
`restored`, `settled`, `capacity_refused`, `evidence_unavailable`,
`coalesced`, `superseded_at_delivery`, `unclassified`.

`ownerRelation` is one of: `matching`, `mismatching`, `absent`, `unavailable`.

### Reading the result

- `executionEpoch` will be `null`. This is **not** a missing observation: no
  authoritative epoch identity exists at the publication boundary, and the ACT
  forbids synthesising one. Causal question 10 is therefore classified
  **NOT_SAFELY_OBSERVABLE** by design.
- A field that is **absent** (rather than `null`) means the incumbent export
  projection omitted a null value. `phase` remains the discriminator, so
  "no settlement was attempted" is still readable.
- **Read `evictedRecordCount` before reading any absence.** If it is greater
  than zero, the artifact is TRUNCATED: a `jobId` with no commitment record
  may simply have been evicted, and you must not conclude that the commitment
  never happened. Report truncation to the agent instead of interpreting it.

## 7. The one unproven source link (stated, not hidden)

The Q09 gate proves the records survive the real export, and the classifiers
are proven by Q03/Q04/Q10. What is **not** proven by an executable witness is
the ~30-line, typechecked, side-effect-free closure in `SdkController` that
maps a `NotifyDecisionRecord` onto the ring call, because the witnesses do not
construct an `SdkController`.

If the next capture contains deferred/commitment/settlement records but **no**
`terminal_observation_publication` record at all, that closure is the first
suspect — and that outcome is itself a useful, bounded finding.

## 8. What NOT to do

- Do not package, install or launch on the agent's behalf — that is yours.
- Do not add an environment variable, workspace setting or toggle.
- Do not edit the diagnostic source to "help" the capture.
- Do not submit a capture whose `armed` is false or whose `evictedRecordCount`
  shows loss without saying so.
- Do not retry the failing task more than necessary: the export must be taken
  first.

## 9. Ledger state at handoff

```text
W0 reconcile                     = COMPLETE
W1 capture sufficiency contract  = ATTESTED (committed record)
W2 minimal diagnostic wiring     = ATTESTED (21469b00)
W3 executable qualification      = ATTESTED (97ceec1a; 28/28 tests, tsc 0, lint 0)
W4 operator-owned acquisition    = THIS DOCUMENT (prepared, NOT executed)
W5 live evidence classification  = NOT STARTED (awaits your capture)
W6 temporary diagnostic removal  = TRIGGERED LATER (see below)
```

W5 and W6 must not be marked verified or complete: no live capture exists yet.
On delivery of your capture the agent will identify the first failed
authoritative transition — Path A owner mismatch, Path A classified authority
failure, an unreachable or mis-resolved observation target, observation
admission rejection, missing deferred registration, missing host commitment
delivery, commitment correlation rejection, failed authoritative settlement,
stale completion reevaluation, an epoch-related identity discontinuity, or
another source-established mechanism — and will record the exact RED
reproduction contract for a successor repair ACT. **No repair happens in
EAC-11.**

The temporary diagnostic wiring is removed at the first of: required causal
evidence acquired and root cause isolated, the capture established
insufficient, or successor evidence superseding it. It is not promoted to
permanent architecture without separate authorization.
