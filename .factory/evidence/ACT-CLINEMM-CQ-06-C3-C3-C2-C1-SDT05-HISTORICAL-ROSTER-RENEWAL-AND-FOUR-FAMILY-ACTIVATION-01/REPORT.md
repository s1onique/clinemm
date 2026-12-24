# ACT-CLINEMM-CQ-06-C3-C3-C2-C1-SDT05-HISTORICAL-ROSTER-RENEWAL-AND-FOUR-FAMILY-ACTIVATION-01

Two products: (1) a valid SDT-05 HISTORICAL stale baseline over the conserved
154-path closure plus (2) one genuine selective renewal accepted over the grown
156-path current closure, committed as a supersession, and (3) activation of the
EXPLICIT four-member mandatory CI cohort. Production runtime delta: NONE. No
dedicated testbed, no remote/hosted configuration change. Hosted enforcement:
operator handoff pending (never observed).

All gate/test outputs below are OBSERVATIONS of executed commands; none is a
synthetic re-proof and no SDT-02 campaign was re-run.

## W0 — entry custody

Branch `main`, origin `git@github.com:s1onique/clinemm.git`, entry HEAD
`6771134146715ed28d4f68fd9695d464ade92b4c`, tree
`c0a6b1402b7999ea09d4dd9ad2fe37906428dc83`, clean working tree, no stashes,
single worktree, no in-progress git operation. Accepted index SHA256
`e5ccc4300228f0b55ce6cc49ff1ee7685d9b30d88179ae750d22f0335f5b1be7` (six rows).
Immutable Git objects resolved: `5adf4dfc2244b909fc00798a0f32396bbbfe8e95`,
tree `c18912e05d05b60ff57c4b6980870065584ea83c`,
`b8db5d3668ded65e1179a8f5d66d306dc5946cd5` (confirmed local ancestor).

## W1 — historical 154-path read authority over a grown 156-path current roster

Actual closure probe on the entry subject: 132 discovered value-import paths,
154 recorded canonical roster paths, 2 missing —
`apps/vscode/src/sdk/workspace-read-composition-decision.ts`,
`apps/vscode/src/sdk/workspace-read-composition.ts`. The canonical roster is now
156 unique required inputs.

W1b RED (captured with only the roster addition applied, `w1/w1b-red-freshness-sdt05.json`):
`freshness-status.ts --ref HEAD --strict --require sdt05.exact-content-search`
exited 1 with SDT-05 applicability UNKNOWN and reasons
`ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE`, `SDT05_SOURCE_ROSTER_ENTRY_MISSING`
(two new paths), `KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE`, `INPUT_CHANGED`
(4 real production files), `LEGACY_UNRECORDED_REQUIRED_INPUTS`.

Repair (commit `1afb1538b025b2d96db86a85ec36c8e28734526f`, tree
`8f7cfcbe8c9d8b40dc9cc83a2a53221b0d15e974`): one source-owned conserved
154-path historical prefix (`SDT05_HISTORICAL_SOURCE_INPUTS_154`) from which
the current 156-path roster is DERIVED; a typed source-owned historical roster
identity on each authorized historical read tuple resolved at call time (no
TDZ); a narrow `historicalRequiredInputPaths` option threaded from the trusted
accepted read context through the SDT-05 typed parser into the freshness-status
F5 fingerprint + subject-binding (same trusted path set for both); the
incumbent `7ef732059c02` tuple appended under its own owner/root/commit/tree;
the C3-C2-C2 root sealed; the fresh SDT-05 transport owner/root and the
selective destination allowlist rebound to the C3-C2-C3 dependency act.
Fresh candidate preparation and post-acceptance validation always use the full
current roster; the historical option exists only on the exact authorized
historical committed read.

W1 GREEN (commit `29e92e0981f6fc8454f87f2ab1226da217f2da50`, tree
`13cb233de8665836b9686dc8302ebb1be248bc0e`): all 22 SDT-05 W1 focused tests
pass (`w1/w1-green-sdt05-focused-tests.txt`), including the exact original CQ
index fingerprint `99dd61d2387eb8978f695893e3024e6188507aef8ac0f2f5343ca395ee02a63e`
reproduced ONLY over the authorized 154-path historical roster; the incumbent
baseline stays valid and is observed STALE with explicit unrecorded new
required paths (never UNKNOWN, never CURRENT); refusals for wrong
tuple/digest/roster/omitted/duplicated roster/old or mixed write pair.
W1-16 is aligned to a deterministic discriminator (historical read context ->
honest STALE; fresh successor -> CURRENT + REUSE) instead of a blind number.

## W2 — one genuine selective SDT-05 renewal

Committed subject `29e92e0981f6fc8454f87f2ab1226da217f2da50`. Pinned environment
measured at execution: dafny 4.11.0, z3 4.16.0, node v22.22.3, bun 1.4.4,
python3 3.12.14; flake.lock SHA256
`28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` (nixpkgs rev
`8c91a71d13451abc40eb9dae8910f972f979852f`). One invocation, exit 0
CANDIDATE_PREPARED; no duplicate execution.

Phases: MODEL_VERIFY_AUDIT PASS (10 commands; 5 models 41/0, 51/0, 2/0, 25/0,
8/0), ORACLE_GENERATION PASS (3 commands, 48 fresh rows 22+16+10),
CORRESPONDENCE_WITNESS PASS (1 structured report, 123 named passing tests),
ADVERSE PASS (9 semantic mismatch controls), FINAL_COMPOSED_QUALIFICATION
derived PASS with zero reasons, 23 child commands, 31 unique phase artifacts,
source closure 156 before == after with no drift/failures.

Successor receipt `33936111ffd130dfc0e4f85dea633ea0ea2a7b005b9760fd6c12bd5a429f2a64`,
acceptance `ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-b8e6920eda8e` superseding
`ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-7ef732059c02`, input fingerprint
`783e11c070ad00b535e90f1867a57d452ddcfdbc22ac87f1399a2260f07360ef`. Committed
together with the 31 artifacts and the generated index row at
`7bc25ee2cfdc8ac8d1075eee0d363923ab44c563` (tree
`0056f9255b39b572884e431e1988b18f3be22f05`). Index 6 -> 6 rows with all five
other rows (including SDT-02 `ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-07411289433e`)
conserved byte-identically. Independent family validation over committed bytes:
acceptance valid, zero reasons, 156 recorded == 156 required.

## W3 — four-family mandatory cohort activation

Pre-activation on the committed W2 subject: strict 4/4 CURRENT via
`ACCEPTED_INDEX_ENTRY` and the aggregate no-selector check exit 0 with the
3-member mandatory cohort (`w3/preactivation-*.json`).

Policy (commit `e83688d90e7c0b15ab5f6c018708677fdd834c5a`, tree
`5ad90b8a2d7846c5f7b627cbb664ae895742e37b`): exactly one imported member
appended (`SDT02_SUBJECT_ID` / `SDT02_CANONICAL_SCOPE`), version
`cq06-four-family-mandatory-cohort-v1`, prior members and scopes conserved, no
auto-enrollment, no new gate/job/trigger/authorization change. Existing
3-member assertions aligned to the precise 4-member policy; COHORT-12..14 add
the focused four-member discriminators.

## Final committed-subject gates

- strict: exit 0, 4/4 CURRENT via `ACCEPTED_INDEX_ENTRY` (`w3/final-strict-4-of-4.json`).
- aggregate no-selector check: exit 0, `verdict PASS`, stage `REUSE_CURRENT`,
  denominator 4, `resolved true`, all four CURRENT, `guard.ok true`, `gaps []`,
  `proofInvocations 0`, `publicationCount 0`; full census still incomplete
  (`fullCensusOk false`, pending out-of-cohort gaps `CQ_ENROLLMENT_MISSING`,
  `PROOF_ROUTE_MISSING`, `ROUTE_UNSUPPORTED`) — no whole-population claim
  (`w3/final-ci-4-member.json`).
- post-renewal read-only plan: `REUSE` / `SELECTION_REUSE_CURRENT`, zero
  execution (`w2/post-renewal-read-only-plan.json`).

## Custody and conservation

- SDT-05 dependency evidence root (sealed, conserved):
  `.factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01`
  (33 files, REPORT.md + SHA256SUMS).
- SDT-02 enrollment root finalised evidence-only: REPORT.md + SHA256SUMS added,
  all 50 prior invocation bytes unchanged, 49/49 phase artifacts and the
  accepted receipt digest verified against committed bytes; no re-run.
- Sealed prior SDT-05 manifests and the original SDT-02 standalone manifest
  conserved untouched.
