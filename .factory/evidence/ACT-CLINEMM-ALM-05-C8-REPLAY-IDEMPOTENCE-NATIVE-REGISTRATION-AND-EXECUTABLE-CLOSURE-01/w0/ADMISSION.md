# C8 W0a — Admission and entry custody

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Date: 2027-01-01
Disposition scope: SOURCE-only; LIVE_BEHAVIOR_NOT_OBSERVED; PUSH=NONE.

## Entry repository subject (observed)

| Fact | Observed value |
| --- | --- |
| HEAD | be9cb219414a3f06c5f54509e7b7cb2a01943826 |
| HEAD^{tree} | 5ef67979ed0f39ba815f3927137ee127b52df889 |
| Branch | main |
| origin | git@github.com:s1onique/clinemm.git |
| status --short | clean (0 lines) |
| protected stashes | stash@{0} cb839fdfc7e47df720c924c98b9ec6a744b0226d (On main: daf01-wip); stash@{1} 7e501263a5a52a1793458e4d273ab29f9622461d (WIP on main: b2bf0c6c1 …) |

HEAD is a later integrated subject than the last observed C7 subject
674ec0710697f8b9fe9ce317f5c611df3d78d7f7. `git merge-base --is-ancestor`
reports the C7 subject is **not** an ancestor of HEAD, so admissibility was
resolved by direct actual load-bearing content verification, not ancestry:

- C7 delivery commits exist in the object database:
  05e719bd4de8ea78c9d62f2b58bda51da1b272ac (replay characterization),
  6dbca30a1a4953bbf612f9a1a686ebb62391aeb3 (mixed-batch variants),
  674ec0710697f8b9fe9ce317f5c611df3d78d7f7 (recovery controls).
- All three C7 witness files are present at HEAD
  (alm05c7.q08-terminal-replay-receiving.test.ts,
  alm05c7.q06-mixed-batch-dispatch.test.ts,
  alm05c7.q07-q11-recovery-controlplane.test.ts).
- 74 C7 evidence files are tracked at HEAD (73 SHA256SUMS members +
  the manifest itself); zero tracked files match `oracle-build`.
- `shasum -a 256 -c SHA256SUMS` inside the C7 evidence dir: 73 members,
  0 non-OK lines. D2 preserved, no committed generated oracle-build tree.

No unexpected tracked dirt, no unrelated untracked work. Custody accepted.

## Frozen inputs (observed at entry)

| Input | Required | Observed |
| --- | --- | --- |
| workload-ledger.json bytes | 196249 | 196249 |
| workload-ledger.json SHA-256 | bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad | identical |
| occurrences / unique keys | 108 / 108 | 108 / 108 |
| alm05.typed-policy-refusal.dfy | 4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade | identical |
| alm05.typed-policy-refusal.oracle.dfy | fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1 | identical |
| compiled Learn asset | 5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1 | identical, matches committed `.sha256` sidecar |

Corpus roster: `occurrences` length 108, distinct key set 108, denominators
block reports positive_occurrence_rows 108. Canonical workload ledger file:
.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json.

No edits, ingestion, relabeling, new corpus entries, asset changes or
candidate promotion performed.

## Actual ledger (declared before any substantive work)

Mandatory decomposition recorded under root, revision 6, per W0b table:
c8-admission, c8-checkpoint, c8-replay, c8-native-registration,
c8-receiving-witnesses, c8-correspondence-implementation, c8-formal-mutants,
c8-native-toolchain, c8-correspondence-run, c8-native-current, c8-seal, with
root and the two canonical host children (repository-hygiene,
extension-typecheck).

## Authorized scope

R1 (replay idempotence at the actual receiving/settlement owner) and R2
(ALM-05 native qualification registration/parser/selector). Qualification
work is mandatory and independent of native CQ readiness.
No ALM-03/ALM-04/TWL/IWAD or unrelated repair; no push, VSIX, live
activation, branch switch, or host/permission bypass.
