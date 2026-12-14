# DEV-01 / W0 — Repository and board reconciliation

ACT: `ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01` (short ID `DEV-01`, provisional)
Epic (proposed): `EPIC-CLINEMM-VERIFIED-EXECUTION-01` (provisional)
Class: production reconnaissance with executable witness — **no production source change in W0**
Captured: 2026-12-14, working directory `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`

## 1. Repository identity (observed, not asserted)

| Fact | Command | Value |
| --- | --- | --- |
| ENTRY_HEAD | `git rev-parse HEAD` | `4a349f02b47758d9d37ced143ff666e461571442` |
| ENTRY_TREE | `git rev-parse HEAD^{tree}` | `1d4a7a4665e71c6222a430487c95275185285c8c` |
| Branch | `git branch --show-current` | `main` |
| HEAD commit | `git log -1 --format='%H %ci %s'` | `4a349f02b477…` — 2026-12-14 09:20:33 +0300 — `evidence(bctl-01-c1): record the bounded conservation and settlement-ownership correction and its dispositions` |
| Tracked/untracked dirt | `git status --porcelain=v1 \| wc -l` | `0` (clean at W0 capture) |
| Protected stashes | `git stash list --format='%gd %gs'` | `stash@{0} On main: SEP01-baseline-vscode` — **PRESERVED, untouched** |

The `SEP01-baseline-vscode` stash is a protected historical artifact of a different
workstream. It was read only through `git stash list`; it was not applied, popped,
dropped or inspected. No unrelated workstream was repaired.

## 2. Ledger / board authority (observed)

| Fact | Command | Value |
| --- | --- | --- |
| Ledger authority mode | repository contract + ledger metadata | `LEDGER_AUTHORITATIVE` — `.leamas/ledger/` is the sole mutable engineering-state authority |
| `leamas` executable | `leamas --version` | `/usr/local/bin/leamas`, `0.1.0+dev.2b8587fa8d6f.20261130T235101Z`, declared `dev`, commit `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` |
| Canonical ledger validity | `leamas ledger validate` | **`ledger validation PASSED`** |
| Generated board | `.factory/generated/ledger-board.md` | 261 lines, **173 canonical work items** |
| Board drift gate | `bash factory/scripts/fwl/ledger-render-board.sh --check` | **`OK: generated board matches the canonical ledger`** (no drift) |
| ACT document archive | `ls .factory/acts/ \| wc -l` | **336** documents |
| Evidence archive | `ls .factory/evidence/ \| wc -l` | **477** entries |

## 3. Reconciliation of the proposed DEV identifiers

The proposed epic and short IDs are **NOT canonical ledger state** in this
checkout:

* `grep -rIl 'EPIC-CLINEMM-VERIFIED-EXECUTION-01' .leamas .factory` → **no match**.
* `grep -ri 'VERIFIED-EXECUTION' .factory/generated/ledger-board.md` → **no match**;
  the generated board lists 173 items across the canonical epics and none of them is
  a verified-execution epic.
* `ls .factory/acts/ | grep -iE 'EQI|EQISC|DQDA|CSQ01|CSQ02|LQAI|LQS01|LQRA|QAS01'`
  → **no match**: no canonical ACT document is named after these workstreams.

Consequences carried into W1–W7:

1. `DEV-01` and `DEV-02` remain **provisional short IDs**. They do not address, and
   must not be confused with, a canonical ledger item. This ACT therefore cannot
   claim canonical ledger lifecycle authority; its closure authority is the task-level
   semantic attestation plus this evidence artifact.
2. `EPIC-CLINEMM-VERIFIED-EXECUTION-01` is a proposed epic. Registering it is an
   operator/ledger mutation (`leamas ledger …`) and is **outside DEV-01 scope**
   ("No new verification framework, scheduler or work ledger").
3. No existing canonical item is superseded, reopened or rewritten by DEV-01.

## 4. EQI-03 deficiency status — corrected or superseded?

The question is answerable only from the artifacts that actually exist. **No ACT
document named `EQI-03` exists in `.factory/acts/`.** The EQI family lives in
production source and in focused suites:

| Surface | Observed artifact |
| --- | --- |
| Production modules | `apps/vscode/src/sdk/task-work-ledger/executable-qualification-producer.ts`, `…-consumer.ts`, `…-predicate.ts`, `committed-subject-qualification.ts`, `local-working-copy-qualification.ts`, `local-qualification-authority.ts`, `local-qualification-selection.ts` |
| Focused suites | 15 files matching `eqi0[123]` under `apps/vscode/src/sdk/__tests__/`, including `…adversarial02.eqi03`, `…producer01.eqi03`, `…consumer01.eqi03`, `…trust-boundary01.eqi03`, `…runtime-composition01.eqi03`, `…positive-path-red01.eqi03`, and the correction series `…authority-repair01.eqi03c1.red`, `…authority-closure01.eqi03c1.w1`, `…same-invocation01.eqi03c1.w2`, `…recovery-liveness01.eqi03c1` |
| Subject-binding successors | `committed-subject-qualification01.csq02a{,.integrity,.lifecycle,.clinemm-subject}.test.ts`, `executable-qualification-admission-authority01.csq01.w0.test.ts`, `executable-qualification-scope-containment01.eqisc01.w1w2.test.ts`, `executable-qualification-producer-authenticity01.eqisc01.w0.test.ts` |
| Local-working-copy authority | `local-qualification-{authority-binding,completion,consumption,host-integration,recovery,recovery-containment,selection,freshness}01.*.test.ts`, `local-working-copy-qualification01.lqs01.test.ts`, `local-qualification-activation.lqra-c1-a1.test.ts` |

**Determination (source-grounded, not speculative).**

* The **EQI-03 capability family is present in production** and has an explicit
  **correction series** (`EQI-03C1`: authority-repair RED, authority-closure W1,
  same-invocation W2, recovery-liveness). A present correction series is evidence
  that EQI-03 defects were **corrected in place**, not abandoned.
* The **authority conflation** that EQI-03 exposed was **superseded by DQDA-01 and
  settled by QAS-01 W2**. `apps/vscode/src/sdk/task-work-ledger/activation-policy.ts:154-185`
  records that `DQDA-01` established ONE bit carrying TWO independent propositions
  ("capability available for this runtime" vs "THIS task must be qualified by
  executed evidence"), and that they are now `resolveQualificationCapability`
  (never creates a requirement) and `resolveTaskQualificationRequirement`
  (host-owned, per task). `…/activation-policy.ts:587-618` records the corrected
  admission predicate `isTaskQualificationAdmissionIncompatible`, which is a pure
  function of the *requirement*, not of capability availability.
* `QAS-01` is the ACT identity named in that source comment
  (`ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01`), and it has **no document in
  `.factory/acts/`**. The only surviving in-checkout record of DQDA-01/QAS-01 and of
  the CSQ family is production source plus suites. Honest classification: these
  workstreams are **implemented and tested but not ACT-documented in this checkout**.
* **Subject binding** is addressed by the CSQ-01/CSQ-02A and LQS-01/LQAI-01/LQRA-01
  families, which is exactly the W4 property "what exact source or artifact was
  verified".

**Therefore:** EQI-03's *capability/requirement* deficiency is **corrected and
superseded** (DQDA-01 → QAS-01 W2 in `activation-policy.ts`), and EQI-03's residual
defects have an in-place **EQI-03C1 correction series**. There is **no outstanding
EQI-03 authority defect that must block DEV-01**, but this determination is made from
source comments and test identities, **not** from an executed gate — W5 must confirm
executable behaviour rather than inherit this inference. W6 must not classify the
family `PRESENT_QUALIFIED` on the strength of file existence alone.

## 5. Incumbent cross-reference (a real, ACT-documented verification authority)

`ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01` is CLOSED with terminal disposition
`TWL_VERIFICATION_AUTHORITY_SOURCE_QUALIFIED_LIVE_PENDING`. It establishes, on the
real production seam, that the machine-condition grammar is atomic (`exists:` /
`structure:`), that a compound-shaped condition is refused as
`malformed_machine_condition` and grants **no** verified authority, and that the host
issues an `unavailable` observation rather than `verified` when a condition is
malformed. Its V01–V12 witnesses are the closest documented negative controls to
DEV-01's AC-04/AC-05/AC-06/AC-07. They are **prior-ACT evidence, not DEV-01
evidence**; W5 must produce its own witnessed run bound to
`4a349f02b47758d9d37ced143ff666e461571442`.

`ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01` and
`ACT-CLINEMM-P0-VERIFIED-SUBMISSION-TERMINAL-NONCONVERGENCE01` also exist in
`.factory/acts/` and are relevant to AC-09/AC-10 (duplicate settlement and
continuation), to be read in W1–W3.

## 6. W0 conclusion

| W0 requirement | Disposition |
| --- | --- |
| Actual HEAD / tree status | **ESTABLISHED** — `4a349f02b477…` / `1d4a7a46…`, clean tree |
| Protected stashes | **ESTABLISHED and PRESERVED** — `stash@{0} SEP01-baseline-vscode` |
| Existing ACT identities | **ESTABLISHED** — 336 ACT docs, 477 evidence entries, 173 ledger items, `validate` PASSED, board drift OK |
| DEV identifier reconciliation | **ESTABLISHED** — DEV-01/DEV-02 and the epic are provisional; absent from the canonical ledger |
| EQI-03 vs DQDA/CSQ | **ESTABLISHED (source-grounded)** — corrected in place via EQI-03C1, superseded on the capability/requirement conflation by DQDA-01 → QAS-01 W2; subject binding via CSQ/LQS/LQAI/LQRA; **no blocking authority defect**, but not yet executed-verified |

W0 is **not** a capability qualification. It authorizes W1–W4 tracing only.
