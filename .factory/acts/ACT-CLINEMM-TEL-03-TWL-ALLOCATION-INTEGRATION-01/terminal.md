# ACT-CLINEMM-TEL-03-TWL-ALLOCATION-INTEGRATION-01 — terminal disposition

**Terminal disposition: `TWL_FLIGHT_RECORDER_SOURCE_READY_LIVE_PENDING`**

The source is ready: the implementation is committed, the scoped regression
gates pass, and the combined artifact is built by the repo's own dogfood
builder and BOUND to its source HEAD, version, path, byte size and SHA-256.

The LIVE (GUI-hosted) qualification is PENDING, and it is pending for a
reason that is stated plainly below rather than worked around.

## 1. The combined artifact

| Fact | Value |
|---|---|
| Source HEAD | `2673a7d3d6c1e069cee694185d377ea6fdb2b9b4` |
| Extension version | `4.1.26` (dogfood version `4.1.26-2673a7d3d`) |
| Artifact path | `dist/dogfood/clinemm-4.1.26-2673a7d3d.vsix` |
| Byte size | `49628695` |
| SHA-256 | `69e36bf46ba842574a7624d8a28875ff4ecff2e13ea7fca56ee2eb9b847029f0` |
| Compiled kernel identity | `task-work-ledger.js` — Elm `0.19.2` from `/opt/homebrew/bin/elm` (`3e65ac3e…3dc8b`) |

The artifact was produced by the repo's OWN dogfood builder
(`scripts/build-dogfood-vsix.py`) from a DETACHED WORKTREE at that exact
HEAD, so it provably contains this work's committed source and not the
working tree. The builder ran with the typecheck gate ENABLED
(`skip_typecheck: false`), so the artifact was built from a source that
typechecks.

The byte size and the SHA-256 were re-verified INDEPENDENTLY of the
builder's own report (`shasum -a 256` and `ls -l` on the emitted file), and
they agree.

### The commits the artifact carries

| Commit | Subject |
|---|---|
| `9131ac030` | feat(tel03): include TWL allocation telemetry in the Flight Recorder pack (preserved) |
| `b226341d5` | test(tel03): qualify the TWL allocation telemetry against the installed artifact (preserved) |
| `778c9bcd8` | fix(tel03): never publish a DISABLED ledger that was never observed (F1) |
| `4ba1ea92e` | test(tel03): witness the automatic incident-opening seam end to end (F2) |
| `2673a7d3d` | docs(tel03): classify the W3 installed-artifact witness explicitly (F3) |

The two implementation commits named by the review are PRESERVED unchanged.

## 2. The W3 evidence classification

**EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.**

The two legs that justify it:

- **INSTALLED-KERNEL EXECUTION** — the allocation boundaries are committed
  by the kernel that SHIPS INSIDE the installed extension, reached through
  the PRODUCTION kernel-path pin (the exact seam `extension.ts` uses at
  activation). That is REAL execution of the shipped kernel.
- **STRUCTURAL BUNDLE VERIFICATION** — the qualification is bound to the
  SHIPPED bytes by asserting that the bundle carries the canonical source id
  (`twl_allocation_telemetry`) and the canonical archive member
  (`evidence-twl-allocation.jsonl`), so the evidence cannot silently come
  from the source tree instead.

The stimuli are synthetic (the model's decisions are issued through the real
`task_work_ledger` tool) while the boundaries under test are the production
ones.

## 3. The limitations, preserved

**The Electron SIGSEGV limitation.** A GUI-hosted VS Code extension host
could not be launched on this substrate — Electron dies with SIGSEGV — so
this is NOT a GUI-hosted live run. The limitation is recorded rather than
papered over. What IS live is the installed artifact's shipped kernel and
the production capture/export boundary, driven against a real written
archive.

**The dogfood-builder limitation.** The builder requires a clean canonical
worktree and a full production build, and it does NOT itself install or
launch the artifact. Packaging therefore BINDS the artifact to its identity;
it does not qualify it. The GUI qualification remains ordinary operator
dogfood.

## 4. The gates

| Gate | Result |
|---|---|
| Focused Flight Recorder suite | PASS — 18 files, 132 tests |
| Scoped regression (Flight Recorder + automatic-incident + task-work-ledger) | PASS — 66 files, 622 tests |
| Typecheck | PASS for this work — `tsc --noEmit` reports no diagnostic from any changed file. One PRE-EXISTING, unrelated diagnostic remains (`background-notify-coordinator.ts`: `AgentRuntimeControlCondition` is not exported by `@cline/shared`); it reproduces with these changes STASHED and is therefore not this work's regression. |
| Biome | PASS — no new findings; one pre-existing warning (`LEGITIMATE_TURN_PHASES`) is untouched and present in the predecessor |
| Elm kernel compilation | PASS — Elm `0.19.2`, built from the tracked sources by the repo's own `build-elm.sh` resolver |
| Dogfood packaging | PASS — `scripts/build-dogfood-vsix.py`, exit 0, typecheck gate enabled |
| Artifact identity | BOUND — HEAD, version, path, byte size and SHA-256 recorded above and independently re-verified |

## 5. What this closure corrected

### F1 — availability integrity

The canonical evidence inventory published the `twl_allocation_telemetry`
source as `DISABLED` whenever no ledger snapshot was captured. That asserted
a fact the evidence never established: a ledger that was never attached, or
whose retained snapshot was evicted, was published as if the Task Work
Ledger had been switched off.

The capture boundary now returns EITHER the captured evidence OR a
classified absence, and the availability follows the classification:

| Situation | Availability |
|---|---|
| Positively established disablement | `DISABLED` |
| Positively established enablement, nothing observed | `ENABLED_NO_EVENTS` |
| Ledger not observed | `LIVE_UNOBSERVABLE` |

The positive disablement is established through the SAME authority order the
terminal telemetry resolver already uses — the bound, session-scoped
execution policy — so the two surfaces cannot disagree. NO new persistence or
discovery subsystem was introduced. The evidence index additionally publishes
the `armed` observation, so an armed collector with no events is
distinguishable from a disarmed one in the published artifact.

### F2 — the automatic incident witness

Every earlier TEL-03 witness opened its incident through the MANUAL capture.
The new witness opens it through `captureAutomaticIncident` — the production
seam the completion/hold boundary itself uses — commits a real expiry,
advances the ledger past the capture boundary (a renewal), and exports the
ORIGINAL incident selected by its explicit id. It asserts the captured
ledger revision (and asserts it is NOT the advanced revision), the
allocation counts, the task identity and the archive/index parity, and it
reads the exported incident id back from the archive so the artifact is
proven to be the requested incident rather than a substitute.

## 6. What remains

The one thing this closure does NOT establish is a run of the installed
artifact INSIDE a running VS Code GUI. That is ordinary operator dogfood, and
the W3 witness ships with an explicit SKIP when no installed artifact is
present, so it can be pointed at any installed artifact on any host through
`TEL03_LIVE_EXT_DIR`.

