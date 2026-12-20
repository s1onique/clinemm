# ACT-CLINEMM-VE-BRQ-03 — W0 bounded contract / seam map

Revision anchor: ENTRY_HEAD `5140f61716e6150f5af37abafea8cecf9a3e2966`,
TREE `20a59911cdbae699aa273c83d07453c50f0b9359` (branch `main`, origin `s1onique/clinemm`).

## 1. Selected real production route (reused, not replaced)

`apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts`
(`defineCommittedSubjectCheck` → `runCommittedSubjectQualification` → retained manifest + JUnit
artifact → `validateCommittedSubjectQualificationEvidence`) driven through the incumbent
`CommandJobManager`. Family `clinemm.commit-subject.bun-test.v1`. Nothing in that absolute
route changed: the only edits are three ADDITIVE read-only exports (`canonicalJson`,
`inspectEvidenceManifestShape`, `computeCommittedSubjectCheckDefinitionDigest`) so the new
typed evidence-admission path re-derives the SAME identities instead of restating the rules.

New seam: `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts`.

## 2. Who supplies or can mutate each input

| Input | Supplied by | Mutable by workload | Evidence class |
| --- | --- | --- | --- |
| committed subject commit/tree oid, materialized content digest | host (`resolveCommittedSubject`, `git archive`) | no | host observation |
| check definition (family, executable path+digest, argv template, selection, minimum) | host (`defineCommittedSubjectCheck`) | no | host authorization |
| terminal state / exit code / signal / timeout / cancellation | host (`CommandJobManager`) | no | host observation |
| JUnit report bytes | the RUNNER while executing workload code | IN PRINCIPLE YES | workload-written evidence data |
| manifest bytes | host producer, AFTER workload termination | post-hoc only (anchor detects) | host-written record over evidence data |
| anchor digests (manifest + artifact) | HOST reads the bytes itself at capture | no (workload has exited) | host anchor |
| epoch / required inventory / comparison authorization / evaluation id | host authority instance | no | host authorization |
| post-termination rewrite of manifest/artifact on disk | anyone with filesystem authority | detected by anchor | refusal `observation_not_host_bound` |

## 3. Trusted computing base and the explicit P0 statement

TCB = the extension-host process (it creates the authority capability, observes the job terminal
state through `CommandJobManager` and reads the manifest/artifact bytes itself).

P0: receipt integrity (bytes matching an independently recorded digest) is NOT evidence that the
report's claims are true. The JUnit artifact is written while workload code executes; a workload
that writes the report path itself cannot be distinguished here. Therefore:

- the admitted assurance class is `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` — NOT
  "attested execution" and NOT OS isolation;
- `reportProvenance`, `osIsolation`, `continuousIntegrity`, `durableCrossRestartIntegrity` are
  recorded as `NOT_ESTABLISHED` on every admitted handoff;
- observations are admitted only where the host observed a complete, non-empty, all-executed
  report whose case inventory and counts are structurally consistent and terminal-corroborated;
- the anchor registry is in-process and run-scoped: trust is LOST on restart, and no durable
  atomicity or effect-time linearization is claimed.

## 4. Frozen pinned-runner contract (Bun 1.4.4, binary sha256
`0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc`)

Observed with the pinned runner directly (disposable fixture, SYNTHETIC_REAL):

- report shape `<testsuites name tests assertions failures skipped time>` → file-level
  `<testsuite name file tests assertions failures skipped hostname>` → nested `<testsuite name
  file line tests failures skipped>` per `describe` → `<testcase name classname file line
  assertions>` with at most ONE of `<failure type message>BODY</failure>`, `<error>`, `<skipped>`;
- `classname` is the describe hierarchy REVERSED and joined with `" > "` (empty at top level);
- counts are emitted on root, file suite and every nested suite; failures/skipped counts match the
  number of failing/skipped case elements;
- `test.each` yields distinct case NAMES (`param 1`, `param 2`) at the SAME line → the name carries
  the parameter identity; two identically named cases in one file yield a duplicate logical key;
- `it.skip` / `it.todo` emit `<skipped/>` (or `<skipped message="TODO"/>`) and the run can still
  exit 0;
- a module import error exits 1 and writes NO report at all; an unhandled error between tests
  exits 1 with `failures="0"` in the report;
- `--retry=2` did not duplicate the case element in the junit output at this version.

Bounded terminal rule (NOT a universal runner law): exit 0 ⇔ complete non-empty all-executed and
no failing case; exit 1 ⇔ at least one executed failing case and no error/unexecuted case; every
other outcome (other exit code, signal, timeout, cancellation, missing/malformed report,
inconsistent counts, skip/error cases) REFUSES.

## 5. Safe to observe / trust assumptions / not establishable

SAFE: case identity (file, suite path, case name), per-case outcome, bounded failure signature
(type + normalized message digest), declared and observed counts, terminal facts, source/check/
runner identities, artifact/manifest digests.

DELIBERATE TRUST ASSUMPTIONS (local engineering domain): the host process is not compromised; the
pinned runner emits the documented structure for the authorized selection; a deterministic fixture
revision produces the same normalized outcome across repeats (bounded repeat policy).

NOT ESTABLISHED: report provenance authenticity, OS/process isolation, network enforcement,
continuous integrity, durable cross-restart authority, persistence/atomicity, effect-time
linearization, and any production comparison/settlement correspondence (BRQ-04).
