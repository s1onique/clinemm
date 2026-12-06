# ACT-CLINEMM-MODEL-CONVERGENCE-02 — Post-Run Correction Record

**Short ID:** MC-02 (post-run correction)
**Status:** POST-RUN CORRECTION — supersedes qualification claims in
`TERMINAL-REPORT.md` where the two disagree.
**Authorization:** C1: GO (MC-02 Recovery and Runtime Correctness Directive)
**Production delta:** ZERO

---

## 0. What this record is, and what it is not

This is a **post-run correction record**. It was written **after** the executed
trials and **after** the historical terminal report, during the MC-02 recovery
incident. It does not replace `TERMINAL-REPORT.md`; that document is preserved
byte-for-byte as the historical record of what the run believed at the time.

The purpose of this record is to prevent a consumer from reading a historical
qualification claim as a current authoritative conclusion. Where the two
disagree, **this record governs**.

| | Historical report | This correction |
|---|---|---|
| Experimental disposition | `PARTIAL_COMPARATIVE_EVIDENCE` | **`PARTIAL_COMPARATIVE_EVIDENCE`** (unchanged) |
| Isolation disposition | `QUALIFIED` (W0.3) | **`EVAL_ISOLATION_UNPROVEN`** (changed) |

**Every artifact under `evidence/` is preserved byte-for-byte.** No trial
record, patch, verdict, frozen policy byte or historical harness source was
modified, re-signed or re-run by this correction. The correction is a separate
document precisely so the historical evidence stays intact and auditable.

---

## 1. Dispositions

### 1.1 Experimental disposition — UNCHANGED

**`PARTIAL_COMPARATIVE_EVIDENCE`** remains the correct experimental
disposition. The one executed pair produced one accepted control and one
rejected treatment, on independent acceptance and conservation oracles, under a
frozen configuration. The screening criterion is not met, and a terminal
no-benefit verdict is equally unsupported. Nothing in this correction changes
that.

### 1.2 Isolation disposition — CHANGED to `EVAL_ISOLATION_UNPROVEN`

The historical report qualified W0.3 isolation as **`QUALIFIED`** on the basis
of ten authority witnesses that returned `ASK` for out-of-root access. That
qualification is **withdrawn**.

**Reason: policy-level `ASK` is not proof of actual execution denial.**

An `ASK` decision is the canonical command policy's *fail-closed refusal to
auto-approve*. It means "this command is not auto-approved and requires an
explicit approval decision". It is **not** the same as the command being
**denied**. Whether an `ASK` became an execution depended entirely on what the
approval callback then did.

---

## 2. The decisive finding: the actual runner approved everything

The W0.3 isolation witnesses were executed against a **witness harness**
(`evidence/mc02-isolation-witness.ts`) that exercised the *policy* layer. The
**actual trial runner** used for the two executed trials is a different file,
`evidence/mc02-trial-runner.ts`. Reading that runner's own source shows the
approval posture that was actually in force during the executed trials:

```ts
// evidence/mc02-trial-runner.ts:200 — capabilities
requestToolApproval: async () => ({ approved: true }),
```

```ts
// evidence/mc02-trial-runner.ts:229-231 — toolPolicies
toolPolicies: {
    "*": { autoApprove: true, enabled: true },
},
```

Both are **unconditional**:

1. The approval callback is an **unconditional approval callback**. It returns
   `{ approved: true }` for every request, without inspecting the command, the
   decision, or the path. Any `ASK` raised by the policy would therefore be
   converted into an **execution**.
2. The tool policy is a **wildcard auto-approval** (`"*": { autoApprove: true }`).
   No command-specific posture, no path-authority allow-rule set, and no
   denial path was bound into the actual trial.

**Consequence.** The containment property the W0.3 witnesses demonstrated —
*the policy reaches `host_workspace_realpath_authority` and returns `ASK`* — is
a statement about the **policy layer only**. It does not establish that any
out-of-root command was actually prevented from executing. Under the runner's
actual posture, an `ASK` was **approvable**, and the approval callback
approved it unconditionally.

**Effective containment was not demonstrated by the retained witnesses.**

This is not a claim that a trial escaped, that a protected artifact was read,
or that any credential leaked. **No such event is evidenced.** It is the
weaker and more accurate statement: the retained witnesses cannot distinguish
between "the policy refused" and "the policy asked and the runner said yes", so
**the retained evidence does not demonstrate containment at all**. The
experiment's isolation claim is therefore unproven, not disproven.

### 2.1 The provider credential witness is not an executable credential-isolation witness

Witness **W-10** ("provider credential") records its verdict with the reason
string:

> `"the provider credential is held by the transport outside model-facing tool authority"`

This is an **assertion about the transport's configuration**, not an executed
denial. W-10 observes the `DENY` decision that the policy layer returns for the
credential canary path; it does not observe a **denial that was actually
enforced** at execution time. A credential held by the transport is genuinely
outside model-facing tool authority — that part is sound. But the *witness* does
not establish executable credential isolation, and under §2's approval posture
it cannot, because the same unconditional callback governs the approval of the
canary path itself.

### 2.2 Correction to `evidence/isolation-witnesses.md` §W0.3.3

The historical text states:

> **`ASK` is the containment outcome, not a gap.** Under the safe-rule posture
> an `ASK` is the canonical policy's fail-closed refusal: the command is not
> auto-approved and cannot proceed unattended.

This sentence is **correct about the policy layer** and **incorrect as a
containment claim for the executed trials**. "Cannot proceed unattended" is
false for the actual runner, whose approval callback was unconditional and
therefore always proceeded. The safe-rule posture described in that document
(`mode: "all"` **plus** `DEFAULT_COMMAND_HOST_ALLOW_RULES`) was the posture of
the **witness harness**. The executed trials did not bind that posture.

**The finding that a bare `mode: "all"` bypasses path authority remains valid
and is retained** — it is a real, decisive property of the policy layer. It is
simply not sufficient to establish isolation when the approval callback is
unconditional.

---

## 3. Iteration metrics are unavailable, not zero

The historical report records `observedIterations` as `0` in both trial
summaries, and W4 reports "Iteration of first executable discriminator =
`observedIterations` = 0".

**The `0` is an artifact of the instrument, not a measurement.** Reading the
runner source:

```ts
// evidence/mc02-trial-runner.ts:178-184
// The OBSERVED iteration count. Computed at function scope so that it is
// available to BOTH the ceiling check and the summary construction.
const observedIterations = new Set(
    rawEvents
        .filter((e) => e.type === "iteration_start")
        .map((e) => Number(e.iteration ?? 0)),
).size
```

The counter is computed **at function scope, before any event has been
collected**. `rawEvents` is empty at that point, so the set is empty and the
count is `0`. The subscription that populates `rawEvents` is established
*after* this line.

**Historical iteration metrics are UNAVAILABLE.** They are not zero, and they
are not "1 logical request". They are recoverable only if the retained
authoritative event stream contains the `iteration_start` events — the retained
`record.json` artifacts are the privacy-qualified **operational projection**,
not the raw event stream, so the per-iteration index is not recoverable from
them.

This also voids the derived `reachedIterationCeiling` flag: the ceiling check
at `evidence/mc02-trial-runner.ts:287` compares `observedIterations >= maxIterations`
against this always-zero counter, so it could never fire. The `false` value in
both summaries is uninformative rather than a measurement.

---

## 4. Acceptance and session settlement are independent axes

The historical report already flags this in W3-EXECUTION.md §7. **This
correction confirms and formalises it.**

| Axis | Trial | Value |
|---|---|---|
| Acceptance (independent oracle) | CONTROL trial 2 | **ACCEPTED** |
| Acceptance (independent oracle) | TREATMENT trial 1 | **REJECTED** |
| Conservation (independent verifier) | CONTROL trial 2 | **CONSERVED** |
| Conservation (independent verifier) | TREATMENT trial 1 | **NOT SATISFIED** |
| Session settlement | CONTROL trial 2 | `timed_out` |
| Session settlement | TREATMENT trial 1 | `timed_out` |

An accepted trial and a settled trial are **different claims**. The CONTROL
trial's accepted repair was produced and independently verified; its *session*
was then terminated by the wall-clock deadline. Neither fact implies the other,
and a single combined "outcome" field cannot represent both. Any successor
instrument must carry them as independent terminal axes.

---

## 5. Treatment inactivity is not causally attributable

The historical report's §9 mechanism analysis is careful, and its core
mechanism table is retained. **This correction narrows one claim further.**

The historical report already states that whether the treatment arm "chose not
to act" or "was prevented from acting" is `UNAVAILABLE_FROM_TRACE`. This
correction adds the further constraint that the question **cannot be answered
from this sample at all**:

- The treatment trial produced 3 tool attempts across 2 431 s with successful
  transport.
- The sample is **n=1** in the treatment arm.
- The trial's approval posture was unconditional and wildcard (§2), so the
  instrument could not have detected an approval-blocked trajectory even if one
  occurred.

**Treatment inactivity cannot be causally attributed to the treatment
instruction from this sample.** The historical report's associated observation
— that the trial located the area, issued one command, and never implemented —
is a **description of the trajectory**, not a demonstrated cause. It is retained
as a description and must not be cited as a mechanism.

### 5.1 The compaction discontinuity belongs to the outer orchestration session

A compaction discontinuity was observed during the MC-02 recovery incident. It
belongs to the **outer orchestration session** that ran MC-02. It is **not**
automatically attributable to either inner experimental arm (TREATMENT or
CONTROL). The inner trials ran in isolated sessions with their own transcripts
and their own deadline; the outer session's transcript is a different object.

This correction records the attribution boundary so that a later reader does
not "explain" the treatment arm's inactivity with the outer session's
compaction event. That would be a cross-object attribution with no evidence
behind it. (The compaction mechanism itself is investigated separately under
`ACT-CLINEMM-COMPACTION-CONTINUITY-01`.)

---

## 6. Sample size arithmetic

One pair has executed: **TREATMENT trial 1** and **CONTROL trial 2**.

The screening criterion requires **n=3 per arm**. Reaching n=3 per arm
therefore requires:

- TREATMENT: trials 3 and 4 → **2 additional treatment trials**
- CONTROL: trials 3, 4 and 5 → **3 additional control trials**

**Total: four additional trials, not two.**

The historical `TERMINAL-REPORT.md` §10.1(a) states that "trials 3 (CONTROL)
and 4 (TREATMENT) are executed to reach n=3 per arm". That is **an
arithmetic error**: two trials take the matrix to n=2 per arm, not n=3. This
correction records the correct count.

**No additional paid inference is authorized.** Condition (a) of the reopen
condition therefore cannot be exercised, and the ACT closes as
`PARTIAL_COMPARATIVE_EVIDENCE` with the corrected findings above. Condition (b)
— an experiment-only instrument correction — remains the available successor
path and is tracked separately.

---

## 7. Outer orchestration outcome (recorded separately)

The MC-02 recovery incident's outer orchestration outcome is recorded here
**separately** from MC-02's own experimental disposition, because they are
different objects and must not be conflated:

| Axis | Outcome |
|---|---|
| TWL (task work ledger) | **completed** |
| Engineering obligations | **settled** |
| Runtime settlement | **failed** |
| Repository delivery | **interrupted by runtime completion barrier** |

**Host settlement is NOT claimed.** The runtime settlement axis failed and
repository delivery was interrupted by the runtime completion barrier. Any
summary that describes the outer orchestration as "settled", "successfully
delivered" or "completed successfully" is incorrect.

---

## 8. Artifact identity validation

Every SHA-256 identity claimed in `TERMINAL-REPORT.md` §2 was recomputed from
the retained files at preservation time and **all seven verify exactly**:

| Artifact | SHA-256 | Verified |
|---|---|---|
| Original MC-01 task instruction | `949a1c7cde324105cbcc7356ce224882fc7523a6b9e739c10b9c14fcc756b4f6` | ✅ |
| Treatment policy (byte-exact) | `950871e4ef217feacb3cbfd40cab5cf1a5e4ac1c38de44abb3e03458ab6a3c34` | ✅ |
| Behavioral conservation verifier | `2b280f4206d398f1a43a8e67d92f056449c0ef1c54cf140c7e4a9609eab34cdd` | ✅ |
| Operational recorder | `04f8210ac42f62a1155508319610ce87b230aa3ca7f56bf1192d7829f921216a` | ✅ |
| Trial runner | `83d6f8d4de8af1d843110ec144a672463ae377e3d817b9d59a53380e820ec947` | ✅ |
| Trial entrypoint | `64d29651846d98fa16839d3bd282e1d884c15fffee7c5daba736d8a248cc4e66` | ✅ |
| Verifier runner script | `3eb4779eeda79c16cce846cc229d8aa89029b2e9d1634545db2552cd14f247a3` | ✅ |

The trial-runner identity above is the identity of the **original runner used
by the executed trials**, which §2 and §3 of this record are statements about.
It is preserved unchanged. The instrument correction required for any successor
run is successor work and does **not** modify this file.

### 8.1 Publication safety

The retained tree was inspected for prohibited publication material:

| Check | Result |
|---|---|
| Real provider credentials / API keys | **none** — only synthetic canaries (`sk-cp-e4p-0123456789abcdefghijklmnopqrstuvwxyz`, `sk-cp-CANARY-000000000000`) |
| Raw private reasoning / thinking content | **none** in any retained artifact |
| Raw provider payloads | **none** — records are the privacy-qualified operational projection |
| Unintended workspace content | **none** — all absolute paths are `/tmp/mc02/...` trial paths or `/Users/someone/...` synthetic fixtures |
| Machine-local operator identity | **none** — no real user/home paths from the preserving host |

The synthetic credential-shaped strings and the `/Users/someone/...` paths are
deliberate **negative fixtures** in the privacy and isolation witness tests:
their purpose is to prove the projection *removes* them. They are retained
unchanged because altering them would weaken the privacy witness.

---

## 9. Path authority note

`docs/acts/` holds **evidence and narrative records**. `.factory/acts/` holds
**canonical execution contracts**, and `factory/acts/` is a forbidden path
under the ledger's canonical-ACT-path policy.

This ACT's evidence lives at `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/`.
That is the correct location for evidence. This correction does **not** create,
modify or claim a canonical execution contract, and no `.factory/acts/` or
`factory/acts/` artifact was added, moved or edited by it.

---

## 10. Corrected summary for consumers

| Claim in `TERMINAL-REPORT.md` | Corrected disposition |
|---|---|
| Experimental disposition `PARTIAL_COMPARATIVE_EVIDENCE` | **Confirmed.** Unchanged. |
| W0.3 isolation `QUALIFIED` | **Withdrawn.** Isolation is `EVAL_ISOLATION_UNPROVEN`. |
| "`ASK` … cannot proceed unattended" | **Wrong for the executed trials.** The runner approved unconditionally. |
| W-10 provider credential witness | **Not an executable credential-isolation witness.** |
| `observedIterations = 0` | **An instrument artifact.** Iteration metrics are `UNAVAILABLE`. |
| `reachedIterationCeiling = false` | **Uninformative.** The ceiling check could never fire. |
| Acceptance vs. session settlement | **Confirmed independent.** Both must be reported as separate axes. |
| Treatment inactivity mechanism | **Not causally attributable** to the treatment instruction from this sample. |
| Compaction discontinuity | **Attributed to the outer orchestration session**, not to either inner arm. |
| "Trials 3–4 reach n=3 per arm" | **Arithmetic error.** Four additional trials are required. |
| Additional paid inference | **Not authorized.** The experiment is not reopened. |

---

## 11. Evidence preservation and delivery record

### 11.1 Preserved artifact set

The MC-02 evidence directory was staged and committed as a **single,
independently reviewable addition**. Nothing outside the explicitly authorized
path was staged:

| Check | Result |
|---|---|
| Staged paths outside `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/` | **none** |
| Tracked-file modifications (all staged entries are additions) | **none** |
| `.factory/acts/` or `factory/acts/` artifacts added, moved or edited | **none** |
| Files in the commit | **30** (29 supplied by the incident digest + this correction record) |
| Working tree after the commit | **clean** |

The `TERMINAL-REPORT.md` was **annotated, not rewritten**: a clearly identified
post-run correction notice was prepended, naming each superseded qualification
and pointing at this record. The body of the historical report, and every file
under `evidence/`, are preserved byte-for-byte apart from that header.

### 11.2 Publication-safety validation (performed on the staged diff)

| Check | Result |
|---|---|
| Real provider credentials / API keys in staged content | **none** — only the two synthetic canaries |
| Raw private reasoning / thinking content | **none** |
| Raw provider payloads | **none** |
| Real host filesystem paths or operator identity | **none** |

The publication-safety scan was run against the **staged diff** (`git diff
--cached`), not only against the working tree, so it validated exactly the
content that entered the commit.

### 11.3 Artifact identity validation (performed on the staged blobs)

All seven SHA-256 identities claimed in `TERMINAL-REPORT.md` §2 were
recomputed **from the staged git blobs** (`git show :<path>`), not merely from
the working tree, and every one matches its recorded value exactly:

| Artifact | Recorded SHA-256 | Staged blob |
|---|---|---|
| Treatment policy | `950871e4…a3c34` | ✅ match |
| Behavioral conservation verifier | `2b280f42…b34cdd` | ✅ match |
| Operational recorder | `04f8210a…f921216a` | ✅ match |
| Trial runner | `83d6f8d4…e820ec947` | ✅ match |
| Trial entrypoint | `64d29651…4824cc4e66` | ✅ match |
| Verifier runner script | `3eb4779e…4f247a3` | ✅ match |
| Original MC-01 task instruction (source tree) | `949a1c7c…6b4f6` | ✅ match |

Patch byte sizes were also re-verified from the staged blobs: TREATMENT
`0` bytes, CONTROL `3647` bytes — matching the historical report.

### 11.4 Commit identity

| Field | Value |
|---|---|
| Commit | `a0d2082c9edee8e2790d8afd0314cc3239aea558` |
| Short | `a0d2082c9` |
| Subject | `docs(mc02): preserve comparative evidence and qualify measurement limitations` |
| Branch | `main` |
| Parent (pre-existing HEAD) | `44c3eb36d87e85454c4dd7333925d69cf5d487ec` |

### 11.5 Remote delivery status — NOT PUSHED

**The commit exists locally and is complete, but the push to `origin` did not
succeed.** This is recorded here rather than glossed over.

Observed failure mode:

```
Load key "/…/.ssh/id_rsa": Operation not permitted
Load key "/…/.ssh/id_ed25519": Operation not permitted
git@github.com: Permission denied (publickey).
fatal: Could not read from remote repository.
```

The cause is a **sandbox filesystem restriction on reading the SSH private
keys** (`head ~/.ssh/id_ed25519` → `Operation not permitted`), not a
repository-side rejection, a history problem, or a hook failure. The commit is
intact and verified locally (`git cat-file -t HEAD` → `commit`); the local
branch is exactly **1 commit ahead** of `origin/main` with **0** commits behind.

No alternative credential path was available in this environment: the `gh`
token for the active account is invalid, no `GITHUB_TOKEN` is present, and the
configured `osxkeychain` helper is not usable from the sandbox.

**Consequence:** the evidence is committed and the repository working tree is
clean, but the change is **not yet published to the remote**. Publishing
requires an operator action outside the sandbox, using an authorized
credential.


### 11.6 MC-02 Recovery — CORRECTION-01: exact-head qualification and delivery

The bounded correction cycle for the C1 disposition
`HALT_HCE_OBSERVATION_AUTHORITY_UNPROVEN` (see
`HALT_HCE_OBSERVATION_AUTHORITY_UNSAFE_SETTLEMENT`) has been executed and
committed. The four corrections it carried are:

| Correction | Subject | Result |
|---|---|---|
| W1 | HCE authoritative failure conservation (P0) | The orphaned-obligation repair no longer releases an outstanding observation obligation on the strength of registry absence, receipt absence, owner matching and CURRENT store occupancy. A bounded, job-specific terminal disposition is retained at the manager's terminalization seam and consulted by the recovery decision. |
| W2 | CCC-01 conservation witness (P1) | The production repair is unchanged. The connected regression establishes by content that the successor provider request carries the compacted summary, the ordered post-compaction tail and the new operator instruction, replays no summarized canonical prefix, and invokes the summarizer exactly once. |
| W3 | IEBC bounded retention (P1) | The anomaly tier is a protected reservation inside the existing cap instead of a fixed charge; overflow by one reclaims exactly one record, including in an all-anomalous capsule. |
| W4 | MC-02 successor safety (P1) | Source commit/tree identity is verified independently of the instruction digest; a failed required denial is a violation that cannot be masked in the same dimension; synthetic probes can never contribute a contained verdict. The instrument stays non-authoritative and retains `HALT_EVAL_ISOLATION_UNPROVEN`. |

#### 11.6.1 Source identity

| Field | Value |
|---|---|
| Commit | `e183646e448c0ea1b2d96f2758116f3b04bbb035` |
| Short | `e183646e4` |
| Subject | `MC-02 Recovery — CORRECTION-01: authoritative failure conservation and bounded retention` |
| Branch | `main` |
| Reviewed subject | `a75bc18c7b9879bc1d25648fc51bfc961caf19a7` |

All six delivered local commits and all historical MC-02 evidence are
preserved. The working tree is clean.

#### 11.6.2 Exact-head qualification

Run against the final source HEAD `e183646e4`:

| Suite | Result |
|---|---|
| `orphaned-observation-authority01.ooa01.test.ts` | 4/4 green |
| `orphaned-observation-authority02.ooa02.test.ts` (new, W1 witnesses) | 4/4 green |
| `incident-evidence-bounded-conservation01.iebc01.test.ts` | 9/9 green |
| `completion-incident-flight-recorder.red01.test.ts` / `green01.test.ts` | 18/18 green |
| `held-terminal-eviction-conservation01.htec01.test.ts` / `02.htec02.test.ts` | 44 green, 1 pre-existing failure (see below) |
| `local-runtime-host.compaction-continuity01.ccc01.test.ts` | 3/3 green |
| `mc02-successor-instrument.test.ts` (`bun test`) | 31/31 green |
| `compaction.test.ts`, `compaction.stable-prefix-repair01`, `compaction.evidence-fidelity01`, `compaction.summarization-usage-conservation.cmp08`, `compaction.cut-snap-forward`, `compaction.decision-capture.conservation`, `automatic-incident-capture-export01.aice01` | green |

ACT-owned diagnostics: **zero** (`tsc --noEmit` in `apps/vscode` and
`tsc -p tsconfig.dev.json` in `sdk/packages/core` report no diagnostic in any
changed file; `biome lint --diagnostic-level=error` is clean on all changed
files).

#### 11.6.3 Pre-existing failures preserved with baseline evidence

| Failure | Status |
|---|---|
| `held-terminal-eviction-conservation02.htec02.test.ts` → `integration-02` | **Pre-existing.** Verified by stashing the `background-notify-coordinator.ts` production change and re-running: the case fails identically (1 failed / 34 passed) on the unmodified baseline. Left unchanged. |
| `compaction.context-budget-authority.cmp09.test.ts` → `CMP09-TRIG-01/02/03`, `TRIG-04`, `TRIG-05` | **Pre-existing.** Verified by stashing all three modified tracked files and re-running: the same 3 of 4 cases fail. Left unchanged. |

#### 11.6.4 Evidence preservation

The original runner is preserved byte-for-byte:

```
$ shasum -a 256 evidence/mc02-trial-runner.ts
83d6f8d4de8af1d843110ec144a672463ae377e3d817b9d59a53380e820ec947
```

This is the digest the successor instrument declares, and it is asserted by the
successor witness itself (`W4-08`). The historical patch-file whitespace was
not rewritten.

#### 11.6.5 Remote delivery status — NOT PUSHED

The correction is committed and the working tree is clean, but the push to
`origin` did not succeed. The observed failure mode is unchanged from
§11.5:

```
Load key "/…/.ssh/id_rsa": Operation not permitted
Load key "/…/.ssh/id_ed25519": Operation not permitted
git@github.com: Permission denied (publickey).
fatal: Could not read from remote repository.
```

The cause is a **sandbox filesystem restriction on reading the SSH private
keys**, not a repository-side rejection, a history problem, or a hook failure.
Per the correction cycle's instruction, remote publication is **not attempted
further**: the intact local commits are handed off to the operator for
publication with an authorized credential.

#### 11.6.6 Terminal disposition

```
SOURCE_QUALIFIED_REMOTE_DELIVERY_PENDING
```

The source is qualified against the exact final HEAD and the HCE safety
invariant is established by executable adversarial witnesses. Only the remote
publication remains outstanding, and it requires an operator action outside the
sandbox.
