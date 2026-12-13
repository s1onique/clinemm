# ACT-CLINEMM-DETERMINISTIC-QUALIFICATION-DOGFOOD-ACTIVATION-01 — Evidence

**Alias:** DQDA-01 · **Epic:** Deterministic Engineering Qualification
**Mode:** BOUNDED_CAPABILITY_ACTIVATION_AND_CONSERVATION · **Priority:** P1

```text
VERDICT=HALT
DISPOSITION=HALT_QUALIFICATION_ACTIVATION_AUTHORITY_AMBIGUOUS
```

> The mission — make deterministic qualification **available** by default in
> dogfood while **not mandatory for every task** — is unachievable against the
> incumbent mechanism, because the incumbent mechanism has **exactly one** bit
> for both propositions. The W0 halt clause applies verbatim:
> *"If an incumbent mechanism cannot distinguish capability activation from
> mandatory task qualification, halt."* No production change was made.

---

## 1. Repository and source identity

| Field | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| Entry HEAD | `84932263ba7aee9e7478019fe81b64423f774b50` |
| Subject HEAD | `84932263ba7aee9e7478019fe81b64423f774b50` (no production change) |
| Sibling checkout `…/clinemm` | `main` @ `8e180d252d0495731a82f895336e3432b510bcec`, worktree clean |

`REFERENCE_HEAD=5a77a9fb325ef72651df0a1340902de633fad260` **does not exist** in
this checkout's object database (`fatal: bad object`). It is not forced into
existence, no ancestry floor is introduced and no history is rewritten.

**Source transferability is measured, not assumed.** The three files the ACT's
authority question depends on are **byte-identical** between the two checkouts:

```text
activation-policy.ts         fourth=53fda3117523adc8373d85fe1d65c9421c38aa86  clinemm=SAME

---

## 2. W0 — The measured activation and qualification path

| Boundary | File / symbol | Input | Effective decision | Authority owner |
| --- | --- | --- | --- | --- |
| Runtime profile | `dogfood-runtime-profile.ts` → `resolveClineMmRuntimeProfile` | `CLINEMM_RUNTIME_PROFILE` | `dogfood` \| `stable` | Operator (env) |
| Capability + requirement (ONE bit) | `task-work-ledger/activation-policy.ts` → `resolveEffectiveExecutionPolicy` / `readExecutableQualificationEnvironmentOverride` | `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` (tri-state) | `executableQualification.enabled` — **both** "capability on" **and** "every task in this session is mandatory" | Operator (env) |
| Qualification profile | same file → `resolveExecutableQualificationProfile` / `readExecutableQualificationProfileOverride` | `CLINEMM_TWL_QUALIFICATION_DEMONSTRATION` | `"none"` \| `"experimental-demonstration"`; any other non-blank token ⇒ explicit `none` | Operator (env) |
| Composition refusal | same file → `isQualificationAdmissionIncompatible` | effective policy | `true` iff qualification ON and ledger OFF | Host |
| Task applicability | `session-host.ts:3208`, `cline-session-factory.ts:1409` | effective policy only | `qualificationRequirement = REQUIRED` iff `executableQualification.enabled` | Host — **no separate applicability input exists** |
| Demonstration binding | `session-host.ts:3266` | policy (requirement **and** profile) | binds demo credit to task + subject root | Host |
| Evidence producer | `executable-qualification-producer.ts` → `admitAuthorizedExecutablePredicate` | task id + **required** profile (no default) | one experimental predicate, exact-subject, host-owned oracle | Host |
| Qualification decision | `elm/task-work-ledger/src/Transition.elm` → `evaluateCompletion` | committed model `qualificationStatusFor` | `HoldParentCompletion` when `QualificationUnproven` | Elm kernel |
| Completion authority | same `evaluateCompletion` + `completion-hold-dead-end.ts` | kernel verdict | refuses `completed`; truthful termination | Elm kernel |
| Dogfood registry | `dogfood-feature-profile.ts:527` | registry table | `twl-executable-qualification` = `EXPLICIT_OPT_IN`, `dogfoodDefault:false` | Registry **declaration only — no production consumer** |

### Answers to the load-bearing questions

- **Is the qualification capability already dogfood-default-on?** No. Both the
  registry entry and the effective policy are OFF in dogfood (log 01).
- **Which value represents explicit opt-out?** `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=0`
  (or `false`); tri-state, and any uninterpretable token is an explicit disable.
- **Which component chooses the qualification profile?** The operator, through
  `CLINEMM_TWL_QUALIFICATION_DEMONSTRATION`. Note the ACT hypothesised
  `CLINEMM_TWL_QUALIFICATION_PROFILE`; **that name does not exist** — the real
  channel is the `_DEMONSTRATION` selector. No duplicate control was invented.
- **Is profile selection independent of task applicability?** The *profile* is,
  but it grants nothing without the requirement. The **requirement is not
  independent of capability availability** — they are the same field.
- **What authorizes mandatory executable qualification?** Exactly one thing:
  `executableQualification.enabled`, read from the operator switch. There is no
  host applicability predicate, no per-task contract selector, no
  supported/unsupported classification at admission.
- **Can an ordinary task complete without invoking the producer?** Yes — today,
  because qualification is off by default everywhere. In dogfood with the bit
  on, **no**: every task in the session is mandatory.
- **What happens when qualification is requested but unsupported?** The task
  keeps the requirement and terminates truthfully `unproven`; no fabricated
  PASS. But there is no *classification* distinction between "no applicable
  requirement" and "required but unsupported" at admission time.
- **What happens when TWL is disabled?** `isQualificationAdmissionIncompatible`
  ⇒ admission is **refused** (`executable_qualification_requires_twl`), logged
  as an error, session not admitted (log 03, C09).
- **Does the completion authority consume the qualification result?** Yes — the
  Elm kernel holds on `QualificationUnproven`.
- **Which producer is experimental rather than real engineering
  qualification?** `eqi03.fixed-regression-suite.v1`, the single
  `experimental-demonstration` predicate. It is a demonstration witness, not
  committed-subject engineering qualification (EQI-SC-01 §7; CSQ-01).

dogfood-feature-profile.ts   fourth=38c60d10159040424b05256c65aa0d1516e51c74  clinemm=SAME
dogfood-feature-activation.ts fourth=41304b76d3ea07641f630e3358259f5b98eb1219 clinemm=SAME
```

So the finding below holds for both trees; nothing was copied, merged or

---

## 3. The decisive discriminator (log 02)

Four branches were executed against the **production** resolver. Each
corresponds to a way the frozen activation contract could be satisfied.

| Branch | Experiment | Measured result | Verdict |
| --- | --- | --- | --- |
| **E1** | Set `dogfoodDefault:true` on the registry entry (hypothetically) | Registry resolves `enabled=true`, but `resolveEffectiveExecutionPolicy().executableQualification.enabled` stays **false** | The registry default is **INERT** — it has no production consumer, so registry-only activation changes nothing |
| **E2** | Requirement ON, ledger left opt-in (incumbent dogfood default) | `isQualificationAdmissionIncompatible=true` | **Every dogfood session is refused admission** — a whole-runtime ordinary-task regression (`HALT_ORDINARY_TASK_COMPLETION_REGRESSION`) |
| **E3** | Requirement ON **and** ledger ON | `incompatible=false`, every task mandatory | **Executable qualification becomes mandatory for every dogfood task** — prohibited by §2.3/§11 |
| **E4** | Default the profile selector alone | Demonstration credit obtained without the operator selecting the profile | **Re-collapses the two channels** EQI-SC-01 deliberately separated to close containment finding **F12** |

There is no fifth branch. Making the capability reachable requires turning on
the **same bit** that declares every task mandatory. The ACT's §2.3 forbids
"derive mandatory qualification solely from runtime profile", §11 forbids "make
executable qualification mandatory for every dogfood task", and required
behaviour DQDA-C02/C03 requires ordinary tasks to complete with no requirement
— these cannot hold simultaneously against one shared field.

**Introducing a separate capability-availability bit was rejected**, not
overlooked: §11 and §3 both prohibit introducing a new feature-flag system or a
new configuration layer, and it would relocate, not remove, the authority
ambiguity.

---

## 4. Conservation controls (log 03, production resolver)

| Control | Configuration | Result |
| --- | --- | --- |
| C01 dogfood default | profile=dogfood, env unset | qualification=`false/disabled_default`, profile=`none` — **identical to C10** |
| C08 explicit opt-out | dogfood, switch=`0` | qualification=`false/environment` — operator opt-out honoured |
| C10 non-dogfood default | env unset | qualification=`false/disabled_default` |
| C11 non-dogfood explicit activation | switch=1, demo profile, ledger=1 | `true/environment`, profile `experimental-demonstration` — incumbent precedence intact |
| C07 unsupported profile token | switch=1, demo=`1`, ledger=1 | profile=`none/environment` — **fail-closed**, requirement retained, no PASS manufactured |
| C09 TWL disabled + requirement | switch=1, ledger unset | `incompatible=true` — truthful refusal, not silent drop |

**C01 ≡ C10 is the measurement that closes the question:** the dogfood profile
currently contributes **nothing** to qualification activation. There is no
latent dogfood default to "fix".

---

## 5. Incumbent qualification corpus — green (not a defect)

Executed against the entry commit, unmodified:

```text
FOCUSED_TEST_PROCESS_EXIT=0
Test Files  3 passed (3)
Tests       23 passed (23)
  executable-qualification-scope-containment01.eqisc01.w1w2.test.ts  12 passed
  executable-qualification-runtime-composition01.eqi03.test.ts        5 passed
  executable-qualification-operator-activation01.eqi02c1.test.ts      (included)
```

The runtime-composition suite includes **E — a LEGACY task (no qualification
requirement) keeps the EXACT incumbent outcome**, which is the ordinary-task
conservation witness the ACT asks for. **The HALT is an authority-scope finding,
not a regression.** The existing machinery does exactly what it declares; the
mission asks it to declare something it has no field for.

### Pre-existing, NOT ACT-owned

```text
src/sdk/__tests__/dogfood-all-features01.daf01.test.ts  1 failed / 19 passed
  listUnqualifiedDogfoodDefaultOnFeatureIds() expected [hep-compaction-shadow,
  hep-twl-allocation-shadow], received + "provider-request-capture"
```

Reproduced at the **entry commit with no ACT delta** (this ACT modified zero
production and zero test files). Cause is an unrelated registry/test drift over
`provider-request-capture` (`DOGFOOD_DEFAULT_ON` / `OBSERVES` / `authorityImpact:NONE`).
**Disclosed, not absorbed** — out of scope per §9.

### Recurrence guard (pre-existing finding, disclosed)

```text
bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
FAILED — CLINEMM_TWL_QUALIFICATION_DEMONSTRATION is a runtime capability switch
that is NOT registered in the dogfood feature profile.
```

This is a **pre-existing** gap in the EQI-SC-01 amendment, disclosed rather than
repaired: repairing it would mean either enabling the experimental profile in
dogfood (E4 — prohibited) or inventing a justification for an authority-bearing
switch, both outside this ACT's authority. It is the concrete residue the
successor must own.


---

## 6. Binding conservation (honest classification)

```text
ORDINARY_TASK_COMPLETION_CONSERVED=YES            (structural: no production change;
                                                   witnessed by runtime-composition E)
CAPABILITY_ACTIVATION_DISTINCT_FROM_TASK_REQUIREMENT=NO   <-- THE HALT
HOST_QUALIFICATION_AUTHORITY_CONSERVED=YES         (no change)
EXPLICIT_OPERATOR_OPTOUT_CONSERVED=YES             (C08 measured)
NON_DOGFOOD_DEFAULTS_CONSERVED=YES                 (C10/C11 measured)
TWL_PREREQUISITES_CONSERVED=YES                    (C09 measured: truthful refusal)
MANDATORY_EXECUTABLE_EVIDENCE_CONSERVED=YES        (kernel hold untouched)
UNSUPPORTED_REQUIRED_QUALIFICATION_FAILS_CLOSED=YES (C07 measured: explicit none)
SEMANTIC_ATTESTATION_NOT_A_MECHANICAL_BYPASS=YES   (no change)
QUALIFICATION_RESULT_CORRELATION_CONSERVED=YES     (producer/task binding untouched)
EXPERIMENTAL_EVIDENCE_SCOPE_CONSERVED=YES          (no promotion; no change)
TERMINAL_WAKE_AUTHORITY_CONSERVED=YES              (structural: activation change is
                                                    zero, so TWSR-01/A1 boundaries are
                                                    provably untouched)
```

`CAPABILITY_ACTIVATION_DISTINCT_FROM_TASK_REQUIREMENT=NO` is the measured fact
that terminates this ACT. It is reported, not manufactured into a YES.

---

## 7. Verification class of this document

| Claim | Class |
| --- | --- |
| Effective-policy values (logs 01, 03) | **EXECUTED** — production resolver |
| E1–E4 branch consequences (log 02) | **EXECUTED** — production resolver |
| Incumbent corpus 23/23 green | **EXECUTED** — vitest, exit 0 |
| Ordinary-task / TWSR-01 conservation | **STRUCTURAL** (zero production delta) |
| Live installed-artifact dogfood behaviour | **NOT_EXECUTED** (operator-owned) |

No VSIX was packaged, installed or launched. Nothing was pushed or merged. No
protected stash was touched (`stash@{0} SEP01-baseline-vscode` preserved).

---

## 8. Frozen successor

```text
RECOMMENDED_NEXT_ACT=ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-02A)
PREREQUISITE_INTRODUCED_HERE=
  A HOST-OWNED TASK APPLICABILITY AUTHORITY, distinct from the activation bit:
  the mechanism must be able to say "the CAPABILITY is reachable" while saying
  "THIS task has no applicable mandatory contract". Today one field carries
  both, so no dogfood default can be safe.

SUCCESSOR_MUST_ALSO_OWN=
  - registration (or a justified exclusion) of CLINEMM_TWL_QUALIFICATION_DEMONSTRATION,
    which currently fails the dogfood conservation guard;
  - the real committed-subject producer (no experimental substitution).

CSQ02A_IMPLEMENTED=NO
CSQ02B_IMPLEMENTED=NO
CSQ03_LIVE_QUALIFICATION=NOT_EXECUTED
DQDA01_ENGINEERING_CLOSURE=HALTED_ON_AUTHORITY_AMBIGUITY (see section 3)
```

Per section 3: *"Freeze the smallest justified successor instead of globally
activating an unsafe contract."* That is what this ACT does. It is a successful
**finding**, not a failed delivery.

cherry-picked between them.
