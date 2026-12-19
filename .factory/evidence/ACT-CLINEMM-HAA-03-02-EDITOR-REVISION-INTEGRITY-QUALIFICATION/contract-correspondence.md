# ACT-CLINEMM-HAA-03-02 — Contract correspondence (E1–E5)

Compared against the frozen HAA-03-01 contract (`contract.md`) at the current
subject. The selected route is the ordinary editor executor; the revision
precondition interface is absent, so E2–E4 are obligations, not established
guarantees.

| Obligation | Status | Evidence | Boundary |
| --- | --- | --- | --- |
| **E1 — submitted text** | ESTABLISHED_FOR_SCOPE | Q01–Q05 (real ordinary) — only an exact, uniquely-matching `old_text` is replaced; `text_not_found`/`multiple_matches` refuse; unaffected content conserved | REAL selected writer (`replaceInFile`) |
| **E2 — source revision** | SOURCE_GAP_CANDIDATE | No revision captured at read/approval; `EditFileInputSchema` has no revision field; edit schema/carrier absent | source + schema; no executed production failure |
| **E3 — admitted plan** | SOURCE_GAP_CANDIDATE | A revision, if added, must bind the admitted plan/source proposition to incumbent occurrence/argument authority; re-resolution may require re-admission (HAA-01-C1 authority unchanged) | source/authority seam; not executed here |
| **E4 — effect precondition** | SOURCE_GAP_CANDIDATE | `replaceInFile` enforces only the submitted `old_text` against its own fresh read; no revision/hash/etag precondition; `fs.writeFile` is a plain write | source; not executed (no race authorized) |
| **E5 — result conservation** | SOURCE_GAP_CANDIDATE | No refusal/unavailable-proof path encodes revision-qualified success today (there is no revision contract to represent); the ordinary diff result is unaffected | source; E5 becomes live only once E2/E4 exist |

## Real vs abstract boundaries

- **Real, executed**: Q01, Q05 (new ACT-owned tests) and incumbent Q02–Q04 on the
  genuine `createEditorExecutor`. Assertions read the fixture back from disk.
- **Abstract, synthetic**: the Q06 revision-invariant double. It classifies the
  DESIRED contract (matching → eligible; mismatching → refuse / re-admit; no
  success claim). It is NOT the production editor, NOT a reproduced stale-overwrite
  failure, and NOT evidence that the editor implements revision binding.
- **Not established**: A3 real production correspondence (no revision boundary to
  exercise); no unsupported external-writer race was attempted (not authorized).

## Candidate decision

- **C11 / strict source revision + exact preimage binding**: `ADOPT_FOR_WITNESS`
  remains the incumbent candidate (per HAA-03-01). This ACT confirms its preimage
  half is real and executed (E1) and its revision half is absent (E2–E4 source
  gaps). No candidate is promoted to a production guarantee.

## One successor recommendation

Recommend a bounded **revision-precondition design/qualification ACT** (new
correctness capability — explicitly a NEW capability, NOT a causally-proven
repair of an observed defect): introduce an attributable source revision from the
read → approval → `replaceInFile` handoff under a defined scope, with refusal or
fresh re-admission on mismatch. Authority ownership: HAA-03 / HAR C11 (revision
semantics); HAA-01/VTK-AA keep approval/authority; HAA-02/EAC/TOCA keep durable
admission/effect recovery. Do not prescribe a production patch here.

Deferred: stateful stable anchors, automatic rebase, insertion/deletion redesign,
ALS span integration, alternate writers (`apply_patch`, `delete_file`, terminal),
cross-process atomicity, durable effect recovery. No formal Dafny/Elm program; no
new public schema, feature flag, or infrastructure.
