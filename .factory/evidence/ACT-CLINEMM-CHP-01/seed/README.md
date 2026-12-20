# Continuous Harness Parity — discovery seed

Snapshot date: 2026-12-20.

This is a portable starting point for ACT-CLINEMM-CHP-01, not a finished parity audit.
It does not modify either upstream repository. The intended canonical home is a
small data-and-generator directory in ClineMM, extending the existing Factory
inventory/schema and docs/upstream-parity conventions.

## Contents

- source-map.json — observed pinned Git tree objects, expanded and unexpanded directories.
- documentation-headings.json — headings indexed from 26 English OpenCode V2 documentation files at the release commit.
- capabilities.json — 94 manually normalized capability candidates, 78 OpenCode-first and 16 ClineMM-first.
- matrix.csv and matrix.md — generated views of those candidates, not independently edited authorities.
- validate-render.mjs — dependency-free Node script; checks seed consistency and regenerates the views.
- ACT-CLINEMM-CHP-01-SOURCE-INVENTORY-AND-COVERAGE-BASELINE.md — bounded local implementation contract.
- SHA256SUMS — integrity of bundle contents.

## Source custody

OpenCode: anomalyco/opencode v2.6.6, commit bd15a6c20e7fc1af357e209f5627f184e644c40c,
tree 2ecf21f6f88ff20ee383e342f582af77cd90c9a2.
OpenCode dev observed separately: b31fddf907b2580efa5ad8c6026b1119d94ccb74,
tree 8defd8818a43feb19012d7c6dad577e7f9a6e668; no development feature matrix populated.
ClineMM: s1onique/clinemm main, commit 455fb95cc3813430fecfe50dea4879d2a79eb3e4,
tree c1828b0a5e88ebca0cfc0ed68295e40d53d80e26.

The GitHub API supplied nonrecursive tree listings at these pinned tree objects.
The full recursive tree request failed; only the explicitly expanded directories
were enumerated. The source map contains 823 OpenCode and 953 ClineMM observed
entries (files AND directories), not a total repository file count.
The 373 headings include prose headings and occasional example headings, not
373 distinct features. Blob and tree IDs are Git object IDs, not SHA-256.
No builds, runtime tests or live behavior checks of either harness were executed.

Candidate anchors are not necessarily the actual implementation seam.
A candidate with no anchor in one harness is UNMAPPED, never ABSENT.
Documentation claims and README descriptions are leads, not proof.
Zero parity determinations are qualified in this seed. The validator enforces
that fact instead of allowing an accidental promotion.

## Run

    node validate-render.mjs

This validates the included snapshot/registry correspondence and regenerates
the two views; it does not fetch upstream or verify implementation behavior.
It was executed successfully on this seed. A production refresh generator,
semantic review, and source qualification are work for the ACT sequence.
