# AAR-01-C3 W2 — strict shared validator, executable oracle and controls

QUALIFYING COMMITS
- W1 witness checkpoint: `c17cf1ff0` (admitted C2 witness, corrected, committed)
- W2 additive harness + checker: `805908b7c`
- W2b oracle compiled in a temp dir (no dafny build artifact in the audited tree): `1a85d3e21`

## Carried source findings (RED evidence, from the OLD C1 comparator) — superseded

The frozen C1 comparator `tools/formal-verification/verification/aar01c1.correspondence-check.ts`
(hash `a0875cd0…`) is preserved byte-identically and its 8/8 comparison is NOT
inherited as C3 qualification. Source-established defects (line references in
that frozen file):
- it walks only the selected keys, so an extra row is not rejected by the
  comparison itself (extra-row check exists only inside one control, L166-176);
- duplicate JSON property detection is a regex over `"KEY":{` matched keys
  (L178-189), not a strict parser (RFC 8259 §4), and runs only inside the control;
- subject checks are performed only inside the C_WRONG_SUBJECT control (L223-235);
- child exit statuses are recorded but never gate the verdict (L265-287);
- `ROOT` is a hard-coded absolute path (L17);
- N02B is omitted from the roster (L21 `ROSTER = [P01, P03, N02, N07]`).

## C3 shared path (ONE admission / validation / compare path)

`tools/formal-verification/verification/aar01c3.correspondence-check.ts`
(`validateAndCompare`) is used for the genuine run AND for all 30 controls:

1. child receipt gates — nonzero exit, signal, timeout, spawn error and a
   missing receipt are rejected BEFORE comparison, even with valid-looking rows;
2. complete-emission admission — exactly ONE `AAR01C3_OBSERVED` emission is
   required (missing / duplicated / truncated / malformed are rejected);
3. strict JSON parser (recursive descent, RFC 8259 §4) rejects duplicate
   member names AFTER unescaping at every depth (same-valued, nested and
   escaped-name collisions all rejected);
4. oracle row admission — exact 10 rows (5 keys × 2 arms), unique
   `key|arm`, exact field roster, no duplicate oracle field;
5. observed shape admission — `declaredKeys` roster equality, exact row/arm
   roster, exact `MODEL_INPUT_FIELDS` roster per arm, no extra fields;
6. typed comparison of the declared projection per row (5 fields):
   `parseState`, `decision`, `armBound`, `supplementObeys`, `inputs`
   → 50 expected matched fields, no coercion, no substring comparison;
7. identity/subject/binding admission — unique `runId` / `invocationId` /
   `toolCallId`, foreign-tool-call rejection, declared command subject
   equality, effective snapshot projection (single root, cwd==root, mode=all,
   grantLive, subjectMatches), baseline must NOT claim a supplement;
8. committed-blob binding — for every bound file the working-tree blob
   (`git hash-object`) must equal `git rev-parse HEAD:<path>`, so the
   qualification binds to the exact COMMITTED content;
9. no hard-coded machine path: the repository root is discovered from the
   checker's own location; `<dafny>` comes from `DAFNY_BIN` or `PATH`.

## Projection domain (declared, honest)

- `parseState`: oracle `ParseName` vs observed captured `parseState`.
- `decision`: oracle `PromoteBaseline`/`PromoteRepaired` vs observed captured
  `decisionKind` (the actual production decision).
- `armBound`: oracle `PathBearingBound(leaves, ev)` (baseline) /
  `PathBearingBound(leaves, ev + extra)` (repaired) vs the SAME predicate
  derived from the observed captured leaves + evidence (+ actual supplement).
- `supplementObeys`: oracle `ProducedSupplementObeys(ps, leaves, extra)` vs
  `literalInventoryComplete && every extra entry resolved+contained+in a leaf`
  derived from the observed capture.
- `inputs`: canonical input encoding (`parseState%mode%grant%subject%leaves%
  evidence%extra`) emitted by the oracle and rebuilt from the observed capture.

The model snapshot's `roots`/`cwd`/`generation` are abstract and NOT compared;
the effective mode/grant/subject ARE compared. N07 residual: the unchanged C1
model has no redirect/leaf-refusal vocabulary, so the model reaches `ask`
through the observed unbound literal predicate (NOT through a `hardFloor`
premise); the surplus observed refusal class `composition-leaf-refusal` is
recorded as an unreformed runtime detail (bounded residual, see terminal report).

## Harness (additive, HARNESS_DELTA=CONCRETE_INPUT_EMISSION_ONLY)

`tools/formal-verification/verification/aar01c3.correspondence-harness.dfy`
includes the FROZEN C1 model (`include "aar01c1.exact-parsed-operand-authority.dfy"`)
and adds only concrete input assembly, emission and serialization for the
five keys × both arms. No new contract, theorem, lemma or assumption.
Concrete inputs are transcribed from the ACTUAL captured arm inputs of the
admitted witness (leaves, evidence entries, actual baseline/repaired
supplement, effective mode/grant/subject).

## Mandatory control families (C01–C12), all through the shared path

30 controls across 12 families; each records its exact intended cause and is
required to be rejected BY THAT CAUSE (`errors.includes(intended)`):

C01 missing row · C02 extra row · C03 identical/conflicting duplicate oracle
row · C04 duplicate JSON property (identical, nested same-valued, escaped-name
collision) and duplicate oracle field · C05 foreign family/arm/shape ·
C06 missing/extra field and absent-vs-false · C07 wrong type · C08 wrong
decision and wrong binding projection · C09 wrong subject and wrong oracle
input digest · C10 foreign run/tool-call id and missing receipt ·
C11 truncated/duplicate/missing complete emission · C12 nonzero child exit
despite valid-looking rows, oracle signal, oracle spawn failure.

One-site guard ablation: the single `childGate` nonzero-exit guard is removed
in a TEMP COPY of the checker only (`--ablation-probe`), the C12 exit control
is shown to SURVIVE (`errorCount: 0`, 50/50 matched), the source file is
verified byte-identical before/after (SHA-256 equality), and the control is
then rejected again in-process by the same intended cause.

