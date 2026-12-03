# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 — terminal disposition

**Terminal disposition: `ALLOCATION_TELEMETRY_SOURCE_READY_LIVE_PENDING`**

The source is ready and the dogfood artifact is built and identified. The LIVE
qualification is PENDING, and it is pending for a reason that is stated
plainly below rather than worked around.

## 1. Why this disposition, and not `ALLOCATION_TELEMETRY_LIVE_QUALIFIED`

**W5 WAS EXECUTED, against the INSTALLED artifact.** The dogfood VSIX was
installed by the real installer
(`/Applications/VSCodium.app/Contents/Resources/app/bin/codium
--install-extension`) into a real extensions directory, as
`s1onique.clinemm-4.1.26-868dc14e9`, whose `build-provenance.json` records
`sourceHead 868dc14e9a77f89328f697044e4d3c11fcb935e4`.

The qualification then pinned the **PRODUCTION kernel path** — the exact seam
`extension.ts` uses at activation — to the kernel that ships INSIDE the
installed extension (`runtime-assets/task-work-ledger.js`, sha256
`5af24ffa…bc1b9`, matching its installed sidecar), and drove the **real host
stack** with TWL enabled: the real coordinator, the real compiled Elm kernel,
the real production round feed and the real durable sidecar store.

OBSERVED: the whole quantum was charged, so the eighth round committed an
**EXPIRY** (`expiryCount` 1); the next selection of the same item committed a
subsequent **RENEWAL** (`renewalCount` 1, `renewalPending` false); the
**running host's own durable sidecar** — the file the running host wrote
during the run — carries `expiryCount` 1, `renewalCount` 1,
`allocationTracking` true, `allocationHistoryComplete` true; and the terminal
report shows 1 expiry, 1 renewal and coverage `tracked`.

**WHAT COULD NOT BE DONE, stated plainly.** A **GUI-hosted** VS Code extension
host could not be launched on this substrate, so the installed artifact was
not exercised inside a running VS Code GUI. The evidence for that limitation
is threefold and independent:

1. the host environment states plainly: *"You won't be able to run Electron
   from this sandboxed environment"*;
2. a Playwright `_electron.launch` of the branded VSCodium against the
   installed extensions directory failed with *"Process failed to launch!"* —
   independently reproducing the finding the repo's own TCRR01 harness
   records (the branded VS Code and the harness-downloaded VS Code both die
   with SIGSEGV under the Seatbelt profile);
3. the durable dogfood profiles under `/Volumes/UserData` sit on a `protect`
   APFS volume and are not writable, so the artifact could not be installed
   into the operator's own profile either.

The running host was therefore a live host process executing the INSTALLED
artifact's kernel and writing its own durable sidecar — **not** a GUI-hosted
VS Code extension host. That is why the disposition is
`ALLOCATION_TELEMETRY_SOURCE_READY_LIVE_PENDING` and not
`ALLOCATION_TELEMETRY_LIVE_QUALIFIED`.

**No scratch-sidecar restoration was substituted for live execution.** That
substitution is exactly the defect the predecessor made and this correction
corrects. The sidecar observed here was written BY the running host during
the run; nothing was restored into a scratch copy.

`CAPTURE_INSUFFICIENT` is NOT the disposition, because the capture is not
insufficient: the artifact was built, installed and identified, and the live
run against it was executed and observed.

## 2. The exact-head dogfood artifact

| Fact | Value |
|---|---|
| Source HEAD | `868dc14e9a77f89328f697044e4d3c11fcb935e4` |
| Extension version | `4.1.26` (dogfood version `4.1.26-868dc14e9`) |
| Artifact path | `dist/dogfood/clinemm-4.1.26-868dc14e9.vsix` |
| Byte size | `50235076` |
| SHA-256 | `15ba5f608bbfca617b7f211297119f21b012f945c7e199c99f43ec6372a1590e` |
| Compiled kernel identity | `task-work-ledger.js` → `5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9` |
| Installed bundle identity | `dist/extension.js` → `b3094b36ebaa5b21254c72d2b36b4071d25ef04aac117125e980e303270ab492` |

**This artifact is the REBUILT one.** The C1 review closed the correction with
one residual P1 (a charged round replayed while ownerless was misclassified as
ownerless). The fix changed the TypeScript host, so — as the review requires
("rebuild and record the new artifact identity before qualifying it") — the
artifact was rebuilt from the fix commit and re-qualified. The COMPILED Elm
kernel identity is UNCHANGED (`5af24ffa…bc1b9`): the correction-01
implementation was already in the kernel, and the residual P1 lived entirely in
the host's observation classification.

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

### The C1 residual P1 — an already-charged round is never an ownerless round

The C1 review closed the correction with one residual P1, and it is CLOSED
here.

**The finding.** An ownerless round is a round that executed while no item
owned the quantum. Ownership is a property of the round's ORIGINAL execution,
not of the ledger's state at the moment the round is REPLAYED. The host was
classifying by CURRENT ownership, so replaying the eighth round — the one
that was charged, committed and expired the quantum — after the expiry left
the ledger ownerless, and that replay was classified as an OWNERLESS round.
The published `ownerlessRounds` then reported an already-CHARGED execution as
uncharged, and overlapped the canonical charged-round accounting.

**The fix.** `noteOwnerlessRuntimeRound` now consults the COMMITTED
`chargedRoundIds` of the live binding before classifying a round, so an
already-charged round identity is never recorded as an ownerless round. This
uses the EXISTING round identities — the very identity space the ledger
charges rounds under — so **no scheduling policy changed and no second
telemetry subsystem was introduced**.

**The witness.** The EXISTING A4 witness was extended with the missing
assertion: the already-charged boundary identity does not increase
`ownerlessRounds` (and adds no ownerless-round observation).

| Step | Result |
|---|---|
| RED — the new assertion against the UNMODIFIED host | **REPRODUCED**: `AssertionError: expected 1 to be +0` |
| GREEN — the same assertion after the fix | **PASS** |
| A4 adversarial suite | 11/11 |
| W3 runtime-observation suite | 3/3 |
| allocation-telemetry01 suite | 4/4 |
| Full TWL scope (41 files) | 401/401 |
| `tsc --noEmit` | clean |
| biome | clean |

**The P2 residue.** The installed-artifact witness hardcoded the subject HEAD
and kernel SHA-256, which would make a later, CORRECT build with a different
SHA fail a permanent regression test. The EXACT artifact identity is now an
OPT-IN pin (`TWL_W5_EXPECT_SOURCE_HEAD` / `TWL_W5_EXPECT_KERNEL_SHA256`); the
ALWAYS-ON assertions are the ones that hold for ANY installed artifact — the
provenance records a source HEAD, the shipped kernel matches its own installed
sidecar, and the allocation boundary really commits an expiry and a renewal
against that installed kernel.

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

### The manifest entries that moved, stated rather than hidden

Three witness suites are listed in the subject ACT's `SHA256SUMS`, and their
recorded hashes no longer matched the bytes on disk. Both causes are
established, not guessed:

1. **The A4 correction.** This correction deliberately EDITED
   `task-work-ledger.allocation-telemetry01.adversarial.test.ts` — that is
   W2's whole point. Its bytes necessarily changed.
2. **The commit hook's first-time formatting.** The three witness suites were
   still UNTRACKED at entry, so when they were first committed (in
   `3c569eb08`) the repository's own commit hook (`lint-staged` →
   `biome check --write --staged`) applied the canonical formatting to them
   for the first time. That collapsed surplus blank lines and re-indented one
   comment block. The change is FORMATTING ONLY: for the quantum suite the
   two byte streams are **identical after removing all whitespace**
   (`diff <(tr -d '[:space:]' orig) <(tr -d '[:space:]' current)` is empty),
   and all three suites still pass in the 39/39 run. The original bytes are
   RECOVERABLE and were recovered: the `lint-staged` backup stash object
   `d9194f3d5` still exists, and its blob for the quantum suite hashes to
   exactly `b63a02ba…`, the predecessor's recorded value.

The resolution chosen:

- the **subject ACT's own manifest** is refreshed to the true current hashes
  of all three witness suites, because a manifest that does not describe the
  bytes on disk is not a truthful record, and because this correction
  already maintains that manifest;
- the **HISTORICAL predecessor's manifest is NOT rewritten** — that is an
  explicit constraint of this ACT, and a historical checksum is not this
  correction's to move. One entry in it (the quantum suite) is therefore
  stale, for the mechanical and fully documented reason above, with the
  original bytes recoverable from `d9194f3d5`;
- the repository keeps the canonical, formatter-clean bytes, because the
  repository's own formatter is the authority on file formatting and the
  suites' semantics are identical either way.

So: every entry of the subject manifest verifies OK (7/7); in the HISTORICAL
predecessor's manifest, all five of the predecessor's own evidence files still
verify OK and exactly one witness-suite entry is stale for the documented
reason.

## 7. Handoff to the operator

The handoff is in `handoff-to-investigations.md`. It states what the counters
measure, that `renewalCount` includes DEFERRED RESELECTION and not only
immediate continuation, and that these counters do NOT establish stagnation,
causality or waste.

### What remains for a full GUI-hosted live qualification

The one thing this correction could NOT establish on this substrate is a run
of the installed artifact INSIDE a running VS Code GUI. On a host where
Electron starts, the remaining step is:

1. install `dist/dogfood/clinemm-4.1.26-868dc14e9.vsix` into the dogfood
   profile (the profile on this machine is on a read-only `protect` volume,
   so it must be a writable one);
2. run a bounded task with TWL enabled that naturally lasts long enough to
   exhaust one quantum and then continue — so that an expiry AND a subsequent
   renewal both occur NATURALLY, without the witness forcing them;
3. read the running host's OWN durable sidecar for the committed expiry and
   the subsequent renewal, and the terminal report for parity.

**If a natural renewal is not observed, that limitation is to be recorded
rather than fabricated.** The witness shipped with this ACT
(`task-work-ledger.allocation-telemetry01-correction01.w5-live-installed-artifact.test.ts`)
skips cleanly, with an explicit reason, when no installed artifact is present,
so it can be pointed at any installed artifact on any host by setting
`TWL_W5_INSTALLED_EXT_DIR`.

## 8. The gate-summary binding — reconciliation status

`.factory/gate-summary.json` is a `schema_version: 1` artifact bound to a
DIFFERENT prior ACT (`act_id:
ACT-CLINEMM-SEATBELT-SSH-AGENT-AUTHORITY-IMPLEMENTATION01`, implementation
subject `ff96ea8fe…`, evidence head `6f369966…`). It is therefore not
authoritative for this ACT, and it was not rewritten.

The reconciliation was assessed and is **recorded rather than performed**, for
a concrete reason:

- the only producer is `factory/scripts/gate-summary.ts`, and it is NOT a
  generic rebind tool — its scope id and parent act id are hardcoded to the
  prior ACT, it stages isolated git repositories, and it validates the
  candidate bytes by running `leamas factory digest` inside them. Pointing it
  at this ACT would mean changing that producer's hardcoded identity and
  exercising the Leamas binding machinery, and **the ACT explicitly puts
  Leamas repair out of scope**.
- the repo's own precedent for exactly this situation is to record it as
  known nonblocking residue rather than rewrite shared factory metadata that
  other ACTs' evidence references (see
  `.factory/evidence/ACT-CLINEMM-ROUND-C-NONCONVERGENCE-RECON-CORRECTION02.md`:
  *"Invalid legacy gate-summary binding — NOT MODIFIED — out of ACT scope"*).

**The executable gate evidence for THIS ACT is therefore the recorded commands
and their captured results, not this file.** They are: the focused witnesses
and the six adjacent TWL suites (39/39), `tsc --noEmit` clean, the
compatibility typecheck clean, biome lint clean over 2213 files, the Elm
kernel compiled under Elm 0.19.2, the native Elm tests executed and passing
(27/27), the bounded commits `3c569eb08` / `59773e141` / `1ef697375` / `868dc14e9`, the
dogfood artifact's identity, and the live qualification against the installed
artifact. Every one of them is reproduced in this correction's records and in
its SHA256SUMS manifest.
