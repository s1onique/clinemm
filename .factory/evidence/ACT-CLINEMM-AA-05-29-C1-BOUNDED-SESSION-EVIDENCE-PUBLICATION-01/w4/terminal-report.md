# Terminal report — ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01

Disposition: **D1 AA05_29_C1_BOUNDED_SESSION_EVIDENCE_PUBLICATION_SOURCE_QUALIFIED**

## Identity

| Fact | Value |
| --- | --- |
| ENTRY HEAD / tree | `86889e6f8deafb392e21e48a3f89c8d3339da9b0` / `0cc33f315ec8cf13d529b1f37c9e58a9b2d02588` |
| QUALIFYING (source) HEAD / tree | `f590225c0937663ec27ec0019ebf0645e3ac493c` / `fa9f74152f5107451147392e879d2067dd4513f5` |
| FINAL HEAD / tree | the evidence-only successor recorded in `w4/final-identity.txt` |
| branch | `main` (no switch/merge/reset/stash/fetch/push performed) |

## Frozen corpus and conservation

- FROZEN_DENOMINATOR = 90 unique keys; distribution I7 J7 K25 L5 M5 N6 O5 P4 Q5 R9 S7 T3 U2.
- `workload-ledger.json` SHA-256 `b925dc3e635f3f95fc93d8db8112ad1eaa1e74f942c79ec54a60d2e28bdc8e20`
  conserved byte-for-byte; no occurrence added, no retrospective admission.
- U01 successor source coverage refined only (typed durable publication now
  source-qualified); exact porcelain count/literal text remains OPEN.
- U02 write feasibility OPEN; independent authority/cleanliness BOUNDARY unchanged.
- All AA-05-27/C1 and AA-05-29 evidence, models and manifests untouched.

## Production delta and necessity

PRODUCTION_DELTA = 5 files (2 new + 3 wiring), 1 new closed tool.
Necessity RED reproduced at the real entry seam: the incumbent registered read route
returns complete custody facts and creates 0 artifacts; extra publication fields are
refused; removing only the publication capability makes the same objective fail
(`entry-red-incumbent`, `entry-red-extra-field`, `entry-ablation`).

## Route and authority

`capture_repository_custody({ operationId })` — strict closed input. Requires BOTH the
live observation authority AND a separate host-owned publication capability bound to
the same session/task, re-checked at the commit boundary. Publication authority is
derived from the live session read authority plus the same live pinned
session-evidence grant; never from input, task ALL, approval, activation, readiness.

## Destination, receipt, bounds

- Destination: `<sessions dir>/<sessionId>.evidence`, pinned incarnation revalidated
  at use (`getLiveTWLEvidenceLocation` + `roots()`); outside the audited workspace.
- Receipt: `cline.custody-observation.receipt.v1`, `assurance =
  non_authoritative_shared_workload_filesystem`, host-minted ids, opaque repository
  identity, canonical JSON, ≤ 8192 bytes, digest bound to the observation payload.
- Commit: `O_CREAT|O_EXCL|O_NOFOLLOW`, nlink check, fsync, fresh-descriptor readback
  equality; identical logical replay is an idempotent success; different bytes at the
  same name is a collision refusal; capacity ≤ 32 per incarnation; no deletion.

## Formal layer (fresh, on the successor model)

| Gate | Result | Log |
| --- | --- | --- |
| `dafny verify` model (P1–P7) | 0 errors | `w3/model-verify.log` |
| `dafny audit` model | 0 findings | `w3/model-verify.log` |
| `dafny verify` correspondence harness | 0 errors | `w3/harness-verify.log` |
| semantic mutants | 13/13 killed; base digest restored | `w3/mutants.log` |
| compiled oracle (`dafny run --target:py`) | 26 rows regenerated | `w3/model-rows.txt` |
| comparator | baseline GREEN, 18/18 negative controls rejected, BASE_RESTORED_GREEN | `w3/comparator-run.log` |

## Direct observation

26 required material cases frozen in `w2/case-roster.md`; 26 direct rows in
`w2/direct-rows.txt`, produced from production results + independent Git/filesystem
readback (never from the oracle). Witness 26/26 green (`w2/w2-witness-green.log`).
Model-only rows are labelled separately and do not satisfy any direct-row obligation.

## Short gates on the committed subject

| Gate | Exit | Log |
| --- | --- | --- |
| repository-hygiene | 0 (27267 tracked paths, 0 ephemeral fixtures) | `w4/repository-hygiene.log` |
| extension-typecheck (`tsc --noEmit`) | 0 | `w4/extension-typecheck.log` |
| focused biome lint | clean (2 pre-existing warnings in existing file) | recorded in session |

## Honest boundaries and labels

MODEL_SELECTION=NOT_EXECUTED, LIVE=NOT_OBSERVED, ARTIFACT=UNBOUND,
UX_IMPROVEMENT=UNMEASURED.
Trusted external boundary: filesystem/kernel, fsync, host clock, sha256;
**concurrent ancestor retarget is NOT prevented** (sequential incarnation checks
only) — recorded as a BOUNDARY, not claimed as prevention.
No claim that the 90 original commands were admitted, that 90 objectives completed,
that an exact text artifact was delivered, that native enforcement is proven, or
that approvals were reduced. Operator-owned steps (dogfood-feature conservation
script, vscode:prepublish, full qualify.sh, VSIX packaging/install, LQA, Tart,
native enforcement, testbed, paid model trial, live replay) are NOT_EXECUTED.
