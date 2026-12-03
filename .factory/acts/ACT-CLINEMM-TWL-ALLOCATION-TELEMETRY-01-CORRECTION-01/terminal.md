# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 — terminal disposition

**Terminal disposition: `ALLOCATION_TELEMETRY_SOURCE_READY_LIVE_PENDING`**

The source is ready and the dogfood artifact is built and identified. The LIVE
qualification is PENDING, and it is pending for a reason that is stated
plainly below rather than worked around.

## 1. Why this disposition, and not `ALLOCATION_TELEMETRY_LIVE_QUALIFIED`

W5 requires a **newly installed, identified artifact** running in a live
extension host, with at least one committed expiry and one subsequent renewal
observed in the **RUNNING HOST'S OWN** durable sidecar.

Installing the artifact is **reserved for the operator**: the dogfood installer
CLI (`codium-cline`) is not on PATH on this host, so the artifact could not be
installed into a running extension host from here. The artifact is built,
identified and handed over; the installation and the live run are the
operator's.

**No scratch-sidecar restoration was substituted for live execution.** That
substitution is exactly the defect the predecessor made and this correction
corrects, and repeating it here would have reproduced the defect.

`CAPTURE_INSUFFICIENT` is NOT the disposition, because the capture is not
insufficient: the artifact exists, is identified by SHA-256 and byte size,
and embeds this ACT's compiled kernel.

## 2. The exact-head dogfood artifact

| Fact | Value |
|---|---|
| Source HEAD | `3c569eb086e8365ee2e233599be05a723bf9f9e2` |
| Extension version | `4.1.26` (dogfood version `4.1.26-3c569eb08`) |
| Artifact path | `dist/dogfood/clinemm-4.1.26-3c569eb08.vsix` |
| Byte size | `50234931` |
| SHA-256 | `107eaa7c3b82e19a196066e0e2a22225d1b507be75c0244e5545f696a682d4fa` |
| Compiled kernel identity | `task-work-ledger.js` → `5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9` |

SUBJECT_HEAD was discovered dynamically (`git rev-parse HEAD` after the
bounded commit), not written down in advance. The artifact was built from a
DETACHED WORKTREE at that exact HEAD, so it provably contains this ACT's
committed source and not the working tree.

The compiled kernel identity is the decisive one: the kernel compiled inside
the exact-head sandbox worktree carries the SAME SHA-256 as the kernel built
in the working tree (`5af24ffa…bc1b9`). The artifact therefore embeds the
CORRECTED implementation, not the predecessor's.

## 3. The gates

| Gate | Result |
|---|---|
| Focused witnesses | PASS — w1-coverage (12), w3-runtime-observation (3) |
| Adjacent TWL regression suites | PASS — allocation-telemetry01 (4), adversarial (11), quantum-enforcement-recon01 (8) — 38/38 together |
| Typecheck | PASS — `tsc --noEmit`, no diagnostics |
| Compatibility typecheck | PASS — `tsc --project tsconfig.vscode-compat.json --noEmit` |
| Lint | PASS — biome lint, 2213 files checked, no findings at `diagnostic-level=error` |
| Elm compilation | PASS — Elm 0.19.2 through the repo's own `scripts/build-elm.sh` resolver |
| **Native Elm tests** | **PASS — EXECUTED.** `TEST RUN PASSED`, 27 passed, 0 failed. |

The native Elm tests DID execute, so the `NOT_EXECUTED` limitation was **not**
retained: the existing toolchain permitted the run, and it passed.

## 4. What was corrected

### W1 — coverage integrity at the adoption boundary

The pre-correction defect was real and is now closed at BOTH layers. The Elm
codec decoded an ABSENT allocation counter as a zero, and the host validator
checked a counter only when it was already present — so a tracking-enabled
snapshot missing `expiryCount` was ADOPTED and its missing measurement became
an authoritative zero count.

The coverage flags are now resolved BEFORE the items are decoded, so the flags
decide strict versus additive decoding. A tracking-enabled snapshot requires
the COMPLETE allocation field set; contradictory coverage flags, half-declared
coverage sets, malformed flags, malformed counters and contradictory
counter/pending-marker relationships all fail closed; and a genuine legacy
snapshot stays adoptable and reports its history as UNKNOWN, never as a
fabricated zero. **No new schema version was introduced** — the supported
versions remain `[2, 3]`, because a v2 legacy snapshot still decodes and
upgrades and a v3 snapshot written by the pre-correction kernel still carries
the complete field set.

The witnesses were executed against the PRE-CORRECTION code (reconstructed by
reverse-applying the correction, with the kernel rebuilt against it): the 10
contradictory-snapshot witnesses FAILED, while the 2 legitimate-adoption
witnesses PASSED. They then passed 12/12 against the corrected code.

### W2 — the expiry persistence witness

The predecessor's A4 failed the FIRST transition's candidate, never an
eighth-round expiry candidate. It now fails the expiry candidate BY CONTENT
and PROVES that it did — exactly one write attempt failed, and that candidate
carried the raised expiration count. It asserts committed and durable state
conservation across the failure, retries the SAME round identity, replays it,
and asserts exactly ONE committed expiry and EIGHT unique charged rounds. The
generic selection rollback witness is preserved.

### W3 — runtime observation integrity

An ownerless round was counted per DELIVERY, so a duplicate delivery of one
round identity inflated a count published as a count of ROUNDS. The
correction separates OBSERVATIONS from UNIQUE ROUNDS in the published payload
and deduplicates on the runtime's own round identity, using the existing
Set-based identity facility. The observation WINDOW is carried in the payload
as `window: "binding_lifetime"`, so a host-local counter can never be read as
a task-lifetime count. The observations remain outside the canonical ledger
state: never on the snapshot, never in the canonical counts, and never on the
durable sidecar — so a host restart cannot recover them.

## 5. The predecessor's qualification classification, corrected

The subject predecessor recorded itself as `LIVE` /
`ALLOCATION_TELEMETRY_LIVE_QUALIFIED`. That was not supportable, and it is
corrected inline in the predecessor's own records, with its observations
preserved verbatim:

| Leg | Corrected classification |
|---|---|
| The real production sidecar `1796297782580_x0lh9.work-ledger.json` | **REAL** |
| The scripted round-feed execution through the new kernel | **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** |
| A running extension carrying the new implementation | **NOT_EXECUTED** |

The predecessor's live claim rested on a scratch-sidecar restoration — the
very substitution W5 forbids. The HISTORICAL predecessor
(`ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01`) was not touched at all; its
own manifest still verifies 6/6.

## 6. Conservation

- The unrelated tracked modification
  (`.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md`)
  was proven to be a timestamp-only regeneration by that unrelated ACT's own
  evidence generator. It was excluded from every commit, never rewritten and
  never cited. Its SHA-256 is byte-identical before and after this ACT
  (`6e1c2589…ee89b`).
- The historical predecessor's evidence set was not rewritten.
- The bounded commit `3c569eb08` contains 30 files: the subject's
  implementation, the subject's witness suites and the subject's evidence
  records. Nothing unrelated.

## 7. Handoff to the operator

The handoff is in `handoff-to-investigations.md`. It states what the counters
measure, that `renewalCount` includes DEFERRED RESELECTION and not only
immediate continuation, and that these counters do NOT establish stagnation,
causality or waste.

The live qualification that remains: install
`dist/dogfood/clinemm-4.1.26-3c569eb08.vsix`, run a bounded task with TWL
enabled, and read the RUNNING HOST'S OWN durable sidecar for at least one
committed expiry and one subsequent renewal. If a natural renewal is not
observed, that limitation is to be recorded rather than fabricated.
