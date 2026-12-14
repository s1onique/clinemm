# DEV-01 / W5 — Executable capability witness

ACT: `ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01` (DEV-01, provisional)
Bound to ENTRY_HEAD `4a349f02b47758d9d37ced143ff666e461571442`
Method: the INCUMBENT regression suites were **executed**, not re-authored. No new
test file and no new harness was created for this ACT.

## Executed runs (real terminal receipts)

| Run | Command (from `apps/vscode`) | Result | Receipt |
| --- | --- | --- | --- |
| R1 | `bun run test:vitest src/sdk/__tests__/task-work-ledger.executable-qualification-{trust-boundary01,consumer01,producer01,runtime-composition01}.eqi03.test.ts` | **4 files / 17 tests passed, exit 0**, 54.45s | `w5-receipts/w5-eqi03-focused.txt` |
| R2 | `bun run test:vitest src/sdk/__tests__/task-work-ledger.executable-qualification-adversarial02.eqi03.test.ts` | **1 file / 3 tests passed, exit 0**, 4.08s | `w5-receipts/w5-eqi03-adversarial.txt` |

Toolchain: `bun` at `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` (the
non-interactive PATH does not include it; `node` is absent from PATH entirely).
Total executed witnesses: **5 files / 20 tests, 0 failures.**

### Fixture disclosure (mandatory labelling)

These suites drive the **real production seam** — the incumbent
`CommandJobManager`, the real producer/consumer modules, the real Elm kernel
transition — but the SUBJECT under evaluation is a **synthetic fixture**: the
authorized predicate's own `eqi03.subject.v1.ts` / `eqi03.oracle.v1.ts` /
`eqi03.subject.v1.test.ts` inside the package's closed evaluation root. They are
therefore **synthetic-fixture witnesses of a real production seam**, not
qualifications of arbitrary repository work. No witness below establishes that an
arbitrary engineering obligation was independently verified.

## AC classification — only what was observed

| ID | Witness actually executed | Observed result | Classification |
| --- | --- | --- | --- |
| **AC-01** Execute a real passing predicate | `producer01`: *"the CORRECT implementation produces a PASSING, condition-bound observation"* (424 ms) | A real invocation ran through the manager and produced a passing, condition-bound observation | **WITNESSED** |
| **AC-01n** Real failing predicate | `producer01`: *"the DELIBERATELY INCORRECT implementation produces a FAILING observation"* (363 ms) | A real execution whose subject is wrong yields a FAILING observation, not a pass | **WITNESSED** |
| **AC-02** Associate result with an obligation | `consumer01`: *"an APPLICABLE trusted PASSING result moves the authority to satisfied"*; `trust-boundary01`: *"qualification-bearing state is NOT transplantable between tasks"* | Credit lands on the task/session it was produced for and does not transfer | **WITNESSED** |
| **AC-03** Consume authoritative evidence | Same `consumer01` witness, driven through `consumeExecutableQualificationEvidence` → kernel | The existing production authority was exercised; no new authority was introduced | **WITNESSED** |
| **AC-04** Supply fabricated success | `trust-boundary01`: *"a FABRICATED persisted satisfied status grants NO qualification credit"*; `adversarial02`: *"a SUBSTITUTED executable, argument vector or oracle grants NO credit"* | A fabricated persisted status and a substituted producer component both grant nothing | **WITNESSED** |
| **AC-05** Supply unrelated successful check | `consumer01`: *"evidence for ANOTHER task or ANOTHER predicate grants NO credit"*; `adversarial02` W5.2: *"the SAME positive fixture earns credit ONLY under the applicable subject AND the authorized predicate"* | An unrelated successful check cannot qualify the target obligation | **WITNESSED** |
| **AC-06** Supply incorrect subject identity | `consumer01`: *"STALE evidence is invalidated when the subject changes"*; `adversarial02` W5.2 | Credit is withheld/withdrawn when the subject identity no longer matches | **WITNESSED** |
| **AC-07** Supply unexecuted check | `producer01`: *"an UNREADABLE subject produces an UNAVAILABLE observation, never a pass"*; `runtime-composition01` D: *"a GENUINE dead end (no authorized producer) terminates TRUTHFULLY with the qualification unproven"* | An unavailable/dead-end path never settles as qualified | **PARTIALLY WITNESSED** — the closest executed witnesses are "subject unreadable" and "no authorized producer"; neither is literally "a check that was never executed" |
| **AC-08** Mutate relevant subject | `consumer01`: *"STALE evidence is invalidated when the subject changes"* | Existing invalidation behaviour = credit withheld AND stale authority revoked | **WITNESSED** (behaviour classified) |
| **AC-09** Duplicate terminal result | `adversarial02`: *"a REPLAYED receipt from another task is refused, and a MODEL-facing operation cannot mint one"* | Cross-task replay is refused and the model-facing surface cannot mint a receipt | **PARTIALLY WITNESSED** — a literal duplicate delivery of the SAME obligation's terminal result was NOT isolated; only cross-task replay was |
| **AC-10** Observe asynchronous completion | `runtime-composition01` C: *"a REPAIRABLE qualification failure permits productive continuation, not premature termination"* (48 057 ms real async); B: failure repaired then reaches QUALIFIED completion; D: genuine dead end terminates truthfully | Continuation behaviour classified: repairable failure continues, genuine dead end terminates unproven | **WITNESSED** (behaviour classified) |
| **CONS-1** Conservation of ordinary and semantic obligations | `runtime-composition01` E: *"a LEGACY task (no qualification requirement) keeps the EXACT incumbent outcome"*; `trust-boundary01`: *"a LEGACY task is not made qualification-required by a model-authored sidecar"*; `consumer01`: *"a LEGACY task is NOT made qualification-required by an observation"* | Ordinary/legacy obligations are NOT converted into executable qualification requirements | **WITNESSED** |

## What this run does NOT establish

1. **No engineering obligation was independently verified.** Every witness operates
   on the predicate's own synthetic fixture. AC-02 witnessed that credit binds to a
   task/session, not that an arbitrary ACT's obligation can be settled by executed
   evidence.
2. **AC-07 and AC-09 are only partially witnessed.** "Unexecuted check" was reached
   only as *subject unreadable* and *no authorized producer*; "duplicate delivery"
   was reached only as *cross-task replay*. A literal duplicate delivery of the same
   obligation's terminal result was not isolated by any executed witness.
3. **The positive path is not reachable in ordinary dogfood.** All positive witnesses
   run under `TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE`. W1–W4 established
   from source (`executable-qualification-predicate.ts:562-569`, `session-host.ts:518/524/2678-2686/4040-4042`)
   that outside that profile the same path yields `unavailable`
   (`positive_qualification_requires_experimental_profile`) — so the vertical slice
   is **present and behaviourally sound, but not enabled for ordinary work**.
4. **No worktree-subject witness exists.** No executed witness binds the live,
   possibly dirty, working tree; the subject is a closed fixture set or an exact
   committed tree (W4.2).
5. **No live-model behaviour was observed.** These are deterministic test-driven
   activations, not autonomous model selection.

## W5 conclusion

| Question | Answer |
| --- | --- |
| Does a real execution happen? | **YES** — witnessed (AC-01, 424 ms real invocation) |
| Is the result bound to an obligation? | **YES for task/session identity** — witnessed (AC-02) |
| Can fabricated/substituted/unrelated evidence authorize settlement? | **NO** — witnessed (AC-04, AC-05, AC-06, AC-08) |
| Can an unexecuted or replayed check authorize settlement? | **Mostly NO, partially witnessed** (AC-07, AC-09) |
| Does asynchronous continuation behave? | **YES, classified** (AC-10) |
| Do ordinary/semantic obligations stay unconverted? | **YES** — witnessed (CONS-1) |
| Is the whole vertical slice usable for ordinary engineering work? | **NO** — the positive path is admitted only inside the experimental profile |

W5 therefore supports **one** of the episode's terminal dispositions only if W6
confirms the missing seam is bounded; it does **not** support
`VERIFICATION_VERTICAL_SLICE_ALREADY_AVAILABLE`, because the available slice cannot
qualify an arbitrary engineering obligation and is not enabled outside the
experimental profile.
